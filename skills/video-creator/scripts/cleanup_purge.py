"""Explicit, irreversible purge of a fully verified checkpoint quarantine."""
import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import shutil
import stat
import subprocess
import sys

sys.dont_write_bytecode = True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from cleanup_restore import read_journal, MAX_JOURNAL
from cleanup_quarantine import inv, planner, safe_path, append_record, snapshot_under_lock


def inspect(project, quarantine, plan_sha):
    root=Path(os.path.abspath(project))
    location=Path(os.path.abspath(quarantine))
    snapshot=inv.inventory(root)
    if snapshot["issues"] or snapshot["excluded"] or any(PurePosixPath(f["path"]).name.endswith(".lock") for f in snapshot["files"]):
        raise ValueError("project issues or writer locks present")
    if location.parent!=root.parent or not location.name.startswith(".vc-quarantine-"):
        raise ValueError("not an original sibling quarantine")
    info=location.lstat()
    if inv.linked(info) or not stat.S_ISDIR(info.st_mode) or info.st_dev!=root.stat().st_dev:
        raise ValueError("unsafe quarantine directory")
    journal,plan,expected,intents,restoring,restored=read_journal(location,root,plan_sha)
    journal_sha,size=inv.digest(journal)
    if size>MAX_JOURNAL:
        raise ValueError("journal too large")
    raw=journal.read_bytes()
    if hashlib.sha256(raw).hexdigest()!=journal_sha:
        raise ValueError("journal changed")
    records=[json.loads(line) for line in raw.splitlines()]
    if records[-1]["event"]!="verified" or restoring or restored or intents!=set(expected):
        raise ValueError("purge requires completed, unrestored quarantine")
    report=records[-1]["report"]
    if report.get("plan_sha256")!=plan_sha or report.get("retained_hashes_verified") is not True or report.get("files")!=len(expected):
        raise ValueError("quarantine verification mismatch")
    if snapshot["project_id"]!=plan["project_id"] or snapshot["ledger_sha256"]!=plan["ledger_sha256"]:
        raise ValueError("ledger changed after quarantine")
    retained={f["path"]:[f["sha256"],f["bytes"]] for f in snapshot["files"]}
    if retained!=records[0]["retained_pins"]:
        raise ValueError("retained project changed after quarantine")
    if {p.name for p in location.iterdir()}!={"journal.jsonl"}|{v[0] for v in expected.values()}:
        raise ValueError("unexpected or missing quarantine contents")
    for path,(target,sha,size) in expected.items():
        if os.path.lexists(safe_path(root,path)) or inv.digest(location/target)!=(sha,size):
            raise ValueError("candidate changed or original exists: "+path)
    qa_doc,_=inv.document(root/plan["qa"]["path"])
    checks=qa_doc["technical"]["checks"]
    # Derive inputs from original QA evidence, not arbitrary caller paths.
    inputs={k:checks["artifact:"+k]["detail"] for k in ("video","render-evidence","preflight","mix-evidence")}
    inputs["captions"]=checks["captions"].get("evidence") or "captions/captions.json"
    inputs={k:inv.portable(v) for k,v in inputs.items()}
    if inputs["video"]!=plan["delivery"]["path"]:
        raise ValueError("original delivery binding mismatch")
    proposal=dict(schema="video-creator.purge-proposal",version=1,project_id=plan["project_id"],
        quarantine=str(location),plan_sha256=plan_sha,journal_sha256=journal_sha,
        inventory_sha256=planner.pin(snapshot),inputs=inputs,
        files=len(expected),projected_bytes=sum(v[2] for v in expected.values()))
    return root,location,journal,expected,snapshot,proposal


def propose(project,quarantine,plan_sha):
    return inspect(project,quarantine,plan_sha)[-1]


def live_qa(root,inputs):
    args=[sys.executable,"-I",str(Path(__file__).resolve().parent/"qa.py"),"replay",str(root)]
    for key,value in inputs.items():
        args.extend(["--"+key,value])
    done=subprocess.run(args,capture_output=True,text=True,encoding="utf-8",errors="replace")
    if done.returncode:
        raise ValueError("live QA replay failed: "+done.stderr[-300:])
    return json.loads(done.stdout)


def purge(project,quarantine,plan_sha,authorization):
    root,location,journal,expected,before,proposal=inspect(project,quarantine,plan_sha)
    if planner.pin(proposal)!=authorization:
        raise ValueError("separate exact purge authorization required")
    replay=live_qa(root,proposal["inputs"])
    if (replay.get("schema")!="video-creator.qa-replay" or replay.get("version")!=1 or
        replay.get("project_id")!=before["project_id"] or replay.get("ledger_sha256")!=before["ledger_sha256"] or
        replay.get("inventory_sha256")!=proposal["inventory_sha256"] or replay.get("inputs")!=proposal["inputs"] or
        replay.get("unchanged") is not True or replay.get("report",{}).get("passed") is not True):
        raise ValueError("live QA replay binding or pass missing")
    if propose(root,location,plan_sha)!=proposal:
        raise ValueError("purge proposal changed during QA")
    lock=root/"project.lock"
    payload=json.dumps({"pid":os.getpid(),"operation":"checkpoint-purge","plan":plan_sha}).encode()
    fd=os.open(lock,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600)
    lock_pin=hashlib.sha256(payload).hexdigest()
    removed=0
    try:
        with os.fdopen(fd,"wb") as f:
            f.write(payload); f.flush(); os.fsync(f.fileno())
        if snapshot_under_lock(root,lock_pin)!=before or inv.digest(journal)[0]!=proposal["journal_sha256"]:
            raise ValueError("project or journal changed while locking")
        for path,(target,sha,size) in expected.items():
            if os.path.lexists(safe_path(root,path)) or inv.digest(location/target)!=(sha,size):
                raise ValueError("candidate changed before purge")
        free_before=shutil.disk_usage(location).free
        append_record(journal,{"event":"purge-begin","authorization":authorization,"proposal":proposal,"qa_replay":replay})
        for path,(target,sha,size) in expected.items():
            file=location/target
            if inv.digest(file)!=(sha,size):
                raise ValueError("candidate changed during purge")
            append_record(journal,{"event":"purge-intent","source":path,"target":target,"sha256":sha,"bytes":size})
            file.unlink()
            removed+=size
            append_record(journal,{"event":"purged","source":path,"target":target,"bytes":size})
        if snapshot_under_lock(root,lock_pin)!=before:
            raise ValueError("post-purge retained integrity failed")
        if {p.name for p in location.iterdir()}!={"journal.jsonl"}:
            raise ValueError("unexpected post-purge contents")
        report=dict(schema="video-creator.purge-report",version=1,status="purged",authorization=authorization,
            actual_removed_logical_bytes=removed,observed_volume_free_delta_bytes=shutil.disk_usage(location).free-free_before,
            retained_hashes_verified=True,live_qa_passed_before_purge=True)
        append_record(journal,{"event":"purge-verified","report":report})
        return report
    except Exception as exc:
        raise ValueError(f"purge stopped; preserve journal; removed logical bytes this invocation: {removed}: {exc}") from exc
    finally:
        try:
            if inv.digest(lock)[0]==lock_pin:
                lock.unlink()
        except (OSError,ValueError):
            pass


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("command",choices=["propose","purge"])
    p.add_argument("project")
    p.add_argument("quarantine")
    p.add_argument("--plan-sha256",required=True)
    p.add_argument("--authorize-purge-sha256")
    p.add_argument("--confirm-writers-stopped",action="store_true",required=True)
    a=p.parse_args()
    try:
        if a.command=="propose":
            proposal=propose(a.project,a.quarantine,a.plan_sha256)
            result={"proposal":proposal,"purge_sha256":planner.pin(proposal)}
        else:
            result=purge(a.project,a.quarantine,a.plan_sha256,a.authorize_purge_sha256)
        print(json.dumps(result,indent=2))
        return 0
    except (OSError,ValueError,KeyError,TypeError,AttributeError,IndexError) as exc:
        print("purge refused or stopped: "+str(exc),file=sys.stderr)
        return 1

if __name__=="__main__":
    raise SystemExit(main())

"""Restore pinned checkpoint frames from an interrupted or completed quarantine."""
import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import stat
import sys

sys.dont_write_bytecode = True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from cleanup_quarantine import inv, planner, safe_path, append_record, snapshot_under_lock

MAX_JOURNAL = 64 * 1024 * 1024


def read_journal(location, root, authorization):
    journal = location/"journal.jsonl"
    digest,size = inv.digest(journal)
    if size > MAX_JOURNAL:
        raise ValueError("journal too large")
    raw=journal.read_bytes()
    if hashlib.sha256(raw).hexdigest()!=digest or not raw.endswith(b"\n"):
        raise ValueError("changed or torn journal; operator review required")
    records=[json.loads(line) for line in raw.splitlines()]
    begin=records[0]
    plan=begin["plan"]
    if (begin.get("event")!="begin" or begin.get("schema")!="video-creator.quarantine-journal" or
        begin.get("version")!=1 or begin.get("project")!=str(root) or
        begin.get("plan_sha256")!=authorization or planner.pin(plan)!=authorization or
        plan.get("schema")!="video-creator.cleanup-plan" or plan.get("version")!=1 or
        plan.get("mode")!="minimal" or plan.get("blockers")):
        raise ValueError("journal identity or authorization mismatch")
    candidates=plan["candidates"]
    if not candidates or len(candidates)>inv.MAX_ENTRIES:
        raise ValueError("invalid candidate count")
    expected={}
    for i,item in enumerate(candidates):
        path=inv.portable(item["path"])
        p=PurePosixPath(path)
        if p.parent.name!="frames" or not re.fullmatch(r"\d{6}\.jpg",p.name) or path in expected:
            raise ValueError("invalid checkpoint path")
        expected[path]=(f"{i:06d}.jpg",item["sha256"],item["bytes"])
    intents=set()
    moved=set()
    restoring=set()
    restored=set()
    verified=False
    recovery=False
    for row in records[1:]:
        event=row["event"]
        if event in ("purge-begin", "purge-intent", "purged", "purge-verified"):
            raise ValueError("purge already started; automatic restore or retry refused; preserve journal for operator review")
        if event=="verified":
            if verified or recovery or moved!=set(expected):
                raise ValueError("invalid quarantine verification sequence")
            verified=True
            continue
        if event=="restore-verified":
            recovery=True
            continue
        path=row["source"]
        target,sha,size=expected[path]
        if row["target"]!=target:
            raise ValueError("journal target mismatch")
        if event=="intent":
            if verified or recovery or path in intents or row["sha256"]!=sha or row["bytes"]!=size:
                raise ValueError("invalid quarantine intent")
            intents.add(path)
        elif event=="moved":
            if verified or recovery or path not in intents or path in moved:
                raise ValueError("invalid moved record")
            moved.add(path)
        elif event=="restore-intent":
            recovery=True
            if path not in intents or path in restored:
                raise ValueError("invalid restore intent")
            restoring.add(path)
        elif event=="restored":
            recovery=True
            if path not in restoring or path in restored:
                raise ValueError("invalid restored record")
            restored.add(path)
        else:
            raise ValueError("unsupported journal event")
    return journal,plan,expected,intents,restoring,restored


def restore(project, quarantine, authorization):
    root=Path(os.path.abspath(project))
    location=Path(os.path.abspath(quarantine))
    before=inv.inventory(root)
    if location.parent!=root.parent or not location.name.startswith(".vc-quarantine-"):
        raise ValueError("quarantine must be an original sibling directory")
    info=location.lstat()
    if inv.linked(info) or not stat.S_ISDIR(info.st_mode) or location.stat().st_dev!=root.stat().st_dev:
        raise ValueError("unsafe quarantine directory")
    if before["issues"] or before["excluded"] or any(PurePosixPath(f["path"]).name.endswith(".lock") for f in before["files"]):
        raise ValueError("project issues, exclusions or writer locks present")
    lock=root/"project.lock"
    payload=json.dumps({"pid":os.getpid(),"operation":"checkpoint-restore","plan":authorization}).encode()
    fd=os.open(lock,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600)
    lock_pin=hashlib.sha256(payload).hexdigest()
    try:
        with os.fdopen(fd,"wb") as f:
            f.write(payload); f.flush(); os.fsync(f.fileno())
        locked=snapshot_under_lock(root,lock_pin)
        if locked!=before:
            raise ValueError("project changed while locking")
        journal,plan,expected,intents,restoring,restored=read_journal(location,root,authorization)
        if locked["project_id"]!=plan["project_id"] or locked["ledger_sha256"]!=plan["ledger_sha256"]:
            raise ValueError("project ledger no longer matches original plan")
        allowed={"journal.jsonl"}|{expected[p][0] for p in intents}
        if any(p.name not in allowed for p in location.iterdir()):
            raise ValueError("unexpected quarantine contents")
        # Preflight every candidate before mutation. Never overwrite a destination.
        pending=[]
        original={f["path"]:(f["sha256"],f["bytes"]) for f in locked["files"]}
        for path,(target,sha,size) in expected.items():
            dest=safe_path(root,path)
            source=location/target
            dest_exists=os.path.lexists(dest)
            source_exists=os.path.lexists(source)
            if dest_exists and source_exists:
                # A crash after exclusive hardlink creation but before unlink is recoverable.
                # Refuse ambiguous duplicate paths; no automatic removal of either copy.
                raise ValueError("destination conflict: "+path)
            if source_exists:
                if path not in intents or path in restored or inv.digest(source)!=(sha,size):
                    raise ValueError("unexpected or changed quarantine file: "+path)
                pending.append((path,source,dest,sha,size))
            elif not dest_exists or inv.digest(dest)!=(sha,size):
                raise ValueError("missing or changed original: "+path)
        for path,source,dest,sha,size in pending:
            append_record(journal,{"event":"restore-intent","source":path,"target":source.name})
            # Exclusive creation: unlike rename on POSIX, link cannot replace a target.
            # Both paths briefly exist; if interrupted there, operator review is required.
            os.link(source,dest)
            source.unlink()
            if inv.digest(dest)!=(sha,size):
                raise ValueError("restored file pin mismatch")
            append_record(journal,{"event":"restored","source":path,"target":source.name})
        # Repair journal acknowledgement after a crash between unlink and record.
        for path in sorted(restoring-restored):
            target,sha,size=expected[path]
            if not any(p[0]==path for p in pending):
                append_record(journal,{"event":"restored","source":path,"target":target})
        after=snapshot_under_lock(root,lock_pin)
        expected_pins=dict(original)
        expected_pins.update({p:(sha,size) for p,(_,sha,size) in expected.items()})
        if after["issues"] or after["excluded"] or {f["path"]:(f["sha256"],f["bytes"]) for f in after["files"]}!=expected_pins:
            raise ValueError("post-restore project integrity check failed")
        report=dict(schema="video-creator.restore-report",version=1,status="restored",
            plan_sha256=authorization,restored_now=len(pending),verified_frames=len(expected),
            retained_hashes_verified=True,qa_replayed=False,actual_reclaimed_bytes=0)
        append_record(journal,{"event":"restore-verified","report":report})
        return report
    finally:
        try:
            if inv.digest(lock)[0]==lock_pin:
                lock.unlink()
        except (OSError,ValueError):
            pass


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("project")
    p.add_argument("quarantine")
    p.add_argument("--authorize-plan-sha256",required=True)
    p.add_argument("--confirm-writers-stopped",action="store_true",required=True)
    a=p.parse_args()
    try:
        print(json.dumps(restore(a.project,a.quarantine,a.authorize_plan_sha256),indent=2))
        return 0
    except (OSError,ValueError,KeyError,TypeError,AttributeError,IndexError) as exc:
        print("restore refused or stopped; preserve journal and files: "+str(exc),file=sys.stderr)
        return 1


if __name__=="__main__":
    raise SystemExit(main())

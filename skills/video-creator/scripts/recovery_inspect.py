"""Read-only recovery inspection for a single explicitly selected quarantine."""
import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import stat
import sys

sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from cleanup_restore import read_journal, MAX_JOURNAL
from cleanup_quarantine import inv, planner, safe_path


def inspect(project,quarantine,authorization):
    root=Path(os.path.abspath(project))
    location=Path(os.path.abspath(quarantine))
    before=inv.inventory(root)
    if location.parent!=root.parent or not location.name.startswith(".vc-quarantine-"):
        raise ValueError("not an original sibling quarantine")
    info=location.lstat()
    if inv.linked(info) or not stat.S_ISDIR(info.st_mode) or info.st_dev!=root.stat().st_dev:
        raise ValueError("unsafe quarantine directory")
    journal=location/"journal.jsonl"
    sha,size=inv.digest(journal)
    if size>MAX_JOURNAL:
        raise ValueError("journal too large")
    raw=journal.read_bytes()
    if hashlib.sha256(raw).hexdigest()!=sha or not raw.endswith(b"\n"):
        raise ValueError("changed or torn journal")
    rows=[json.loads(line) for line in raw.splitlines()]
    begin=rows[0]
    plan=begin["plan"]
    if (begin.get("event")!="begin" or begin.get("schema")!="video-creator.quarantine-journal"
        or begin.get("version")!=1 or begin.get("project")!=str(root)
        or begin.get("plan_sha256")!=authorization or planner.pin(plan)!=authorization
        or before["project_id"]!=plan["project_id"]):
        raise ValueError("journal identity or authorization mismatch")
    blockers=[]
    if before["ledger_sha256"]!=plan["ledger_sha256"]:
        blockers.append("ledger changed")
    if before["issues"] or before["excluded"]:
        blockers.append("inventory issues or exclusions")
    if any(PurePosixPath(f["path"]).name.endswith(".lock") for f in before["files"]):
        blockers.append("writer lock present; never remove automatically")
    events=[r["event"] for r in rows]
    # Irreversible states are deliberately not replayed by the existing restore reader.
    # Report observed terminal markers, not a certification of the purge sequence.
    if any(e in ("purge-begin","purge-intent","purged","purge-verified") for e in events):
        if events[-1]=="purge-verified":
            state="purge-terminal-marker"
        else:
            state="purge-interrupted"
        blockers.append("purge started; no automatic restore or retry")
        candidates=[]
    else:
        _,_,expected,intents,restoring,restored=read_journal(location,root,authorization)
        allowed={"journal.jsonl"}|{expected[p][0] for p in intents}
        if any(p.name not in allowed for p in location.iterdir()):
            blockers.append("unexpected quarantine contents")
        candidates=[]
        for path,(target,pin,count) in expected.items():
            dest=safe_path(root,path)
            source=location/target
            exists=os.path.lexists(dest)
            held=os.path.lexists(source)
            status="missing"
            if exists and held:
                status="conflict"
            elif exists or held:
                try:
                    if inv.digest(dest if exists else source)!=(pin,count):
                        status="changed"
                    elif held and (path not in intents or path in restored):
                        status="unexpected-quarantine-file"
                    else:
                        status="original" if exists else "quarantined"
                except (ValueError,OSError):
                    status="unsafe"
            if status not in ("original","quarantined"):
                blockers.append(path+": "+status)
            candidates.append(dict(path=path,target=target,status=status,sha256=pin,bytes=count,
                restore_ack_pending=path in restoring and path not in restored and status=="original"))
        if events[-1]=="restore-verified" and all(c["status"]=="original" for c in candidates):
            state="restored"
        elif "restore-intent" in events or "restored" in events:
            state="restore-interrupted"
        elif events[-1]=="verified":
            state="quarantined"
        else:
            state="quarantine-interrupted"
    if inv.inventory(root)!=before or inv.digest(journal)[0]!=sha:
        raise ValueError("project or journal changed during inspection")
    action="operator-review" if blockers else "no-action" if state=="restored" else "eligible-for-guarded-restore"
    return dict(schema="video-creator.recovery-inspection",version=1,project_id=before["project_id"],
        plan_sha256=authorization,journal_sha256=sha,inventory_sha256=planner.pin(before),
        state=state,last_event=events[-1],candidates=candidates,blockers=blockers,
        recommended_action=action,mutation_authorized=False,
        limitations=["Offline snapshot only; no process liveness determination or lock recovery.",
                     "Purge events are observed markers, not verified removal evidence.",
                     "Restore must independently revalidate all pins and obtain explicit authorization."])


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("project")
    p.add_argument("quarantine")
    p.add_argument("--plan-sha256",required=True)
    a=p.parse_args()
    try:
        result=inspect(a.project,a.quarantine,a.plan_sha256)
        print(json.dumps(result,indent=2))
        return 1 if result["blockers"] else 0
    except (OSError,ValueError,KeyError,TypeError,AttributeError,IndexError) as exc:
        print("recovery inspection refused; preserve all files: "+str(exc),file=sys.stderr)
        return 1

if __name__=="__main__":
    raise SystemExit(main())

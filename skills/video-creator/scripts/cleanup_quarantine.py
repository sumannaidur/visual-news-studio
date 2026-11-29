"""Explicitly authorized reversible frame quarantine; no permanent deletion."""
import argparse
import json
import os
from pathlib import Path
import stat
import sys
import tempfile

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import cleanup_plan as planner
from cleanup_plan import inv


def safe_path(root, relative):
    parts = inv.portable(relative).split("/")
    path = root
    for part in parts[:-1]:
        path = path / part
        info = path.lstat()
        if inv.linked(info) or not stat.S_ISDIR(info.st_mode):
            raise ValueError("unsafe parent: "+relative)
    return path / parts[-1]


def append_record(journal, record):
    with journal.open("a", encoding="utf-8") as f:
        f.write(json.dumps(record, ensure_ascii=True, sort_keys=True)+"\n")
        f.flush()
        os.fsync(f.fileno())


def snapshot_under_lock(root, lock_pin):
    snapshot = inv.inventory(root)
    locks = [f for f in snapshot["files"] if f["path"] == "project.lock"]
    if len(locks) != 1 or locks[0]["sha256"] != lock_pin:
        raise ValueError("cleanup lock changed or missing")
    snapshot["files"] = [f for f in snapshot["files"] if f["path"] != "project.lock"]
    snapshot["total_bytes"] -= locks[0]["bytes"]
    return snapshot


def quarantine(project, release, approved_plan, authorization):
    # Do not use resolve() to hide a linked project root from the inventory.
    root = Path(os.path.abspath(project))
    expected = planner.pin(approved_plan)
    if authorization != expected:
        raise ValueError("exact plan authorization mismatch")
    actual = planner.plan(root, release, approved_plan["mode"])
    if actual != approved_plan or actual["blockers"] or not actual["candidates"]:
        raise ValueError("stale, blocked or empty cleanup plan")
    # Cooperative project ledger lock. Never recover or delete an existing lock.
    lock = root / "project.lock"
    payload = json.dumps({"pid":os.getpid(),"operation":"checkpoint-quarantine","plan":expected}).encode()
    fd = os.open(lock, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    import hashlib
    lock_pin = hashlib.sha256(payload).hexdigest()
    location = None
    try:
        with os.fdopen(fd,"wb") as f:
            f.write(payload)
            f.flush()
            os.fsync(f.fileno())
        before = snapshot_under_lock(root, lock_pin)
        if planner.pin(before) != actual["inventory_sha256"]:
            raise ValueError("inventory changed after acquiring lock")
        candidates = {c["path"]:c for c in actual["candidates"]}
        retained = {f["path"]:(f["sha256"],f["bytes"]) for f in before["files"] if f["path"] not in candidates}
        # Same-volume sibling, outside the project scan. Fresh exclusive directory.
        location = Path(tempfile.mkdtemp(prefix=".vc-quarantine-",dir=root.parent))
        if location.stat().st_dev != root.stat().st_dev:
            raise ValueError("quarantine is not on the project volume")
        journal = location / "journal.jsonl"
        append_record(journal,{"event":"begin","schema":"video-creator.quarantine-journal","version":1,
            "project":str(root),"plan_sha256":expected,"plan":actual,"retained_pins":retained})
        for index, (relative, item) in enumerate(candidates.items()):
            source = safe_path(root, relative)
            if inv.digest(source) != (item["sha256"],item["bytes"]):
                raise ValueError("candidate changed: "+relative)
            destination = location / f"{index:06d}.jpg"
            if os.path.lexists(destination):
                raise ValueError("quarantine target already exists")
            append_record(journal,{"event":"intent","source":relative,"target":destination.name,
                "sha256":item["sha256"],"bytes":item["bytes"]})
            source.rename(destination)
            if inv.digest(destination) != (item["sha256"],item["bytes"]):
                raise ValueError("quarantine pin mismatch")
            append_record(journal,{"event":"moved","source":relative,"target":destination.name})
        after = snapshot_under_lock(root,lock_pin)
        after_pins = {f["path"]:(f["sha256"],f["bytes"]) for f in after["files"]}
        if after["issues"] or after["excluded"] or after_pins != retained:
            raise ValueError("retained project integrity check failed")
        # Independent media/QA replay remains a separate acceptance gate.
        report = dict(schema="video-creator.quarantine-report",version=1,status="quarantined",
            plan_sha256=expected,location=str(location),files=len(candidates),
            quarantined_bytes=actual["projected_bytes"],actual_reclaimed_bytes=0,
            retained_hashes_verified=True,qa_replayed=False,purge_authorized=False)
        append_record(journal,{"event":"verified","report":report})
        return report
    except Exception as exc:
        if location is not None:
            raise ValueError(f"quarantine stopped; preserve {location} for recovery: {exc}") from exc
        raise
    finally:
        # Never remove a different owner's lock.
        try:
            if inv.digest(lock)[0] == lock_pin:
                lock.unlink()
        except (OSError,ValueError):
            pass


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("project")
    p.add_argument("release",type=Path)
    p.add_argument("plan",type=Path)
    p.add_argument("--authorize-plan-sha256",required=True)
    p.add_argument("--confirm-writers-stopped",action="store_true",required=True)
    a=p.parse_args()
    try:
        release,_=inv.document(a.release)
        approved,_=inv.document(a.plan)
        print(json.dumps(quarantine(a.project,release,approved,a.authorize_plan_sha256),indent=2))
        return 0
    except (OSError,ValueError,KeyError,TypeError,AttributeError) as exc:
        print("quarantine refused or stopped: "+str(exc),file=sys.stderr)
        return 1

if __name__=="__main__":
    raise SystemExit(main())

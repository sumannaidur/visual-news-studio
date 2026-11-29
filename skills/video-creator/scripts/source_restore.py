"""Restore one missing ledger-pinned editable source from an explicit trusted copy."""
import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import stat
import sys
import tempfile

sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from cleanup_quarantine import inv, safe_path, snapshot_under_lock

SOURCE_SUFFIXES={".js",".mjs",".css",".html",".svg",".json",".txt",".md",".py"}
MAX_SOURCE=64*1024*1024


def pins_for(ledger,relative):
    pins=[]
    topic=ledger["topic"]
    if topic["path"]==relative:
        pins.append(topic["sha256"])
    eligible=bool(pins)
    for name,stage in ledger["stages"].items():
        for row in stage["outputs"]:
            if row["path"]==relative:
                pins.append(row["sha256"])
                if name in ("research","script","creative-plan","visual-production","sound"):
                    eligible=True
        for path,sha in stage.get("declared_inputs",[]):
            if path==relative:
                pins.append(sha)
        validation=stage.get("validation") or {}
        if validation.get("evidence")==relative:
            raise ValueError("validation evidence is outside source restoration scope")
        if (stage.get("failure") or {}).get("evidence")==relative:
            raise ValueError("failure evidence is outside source restoration scope")
    if not eligible or len(set(pins))!=1 or not re.fullmatch("[0-9a-f]{64}",pins[0]):
        raise ValueError("missing or conflicting eligible ledger source pin")
    return pins[0]


def restore_source(project,relative,copy,authorization):
    root=Path(os.path.abspath(project))
    relative=inv.portable(relative)
    if PurePosixPath(relative).suffix.lower() not in SOURCE_SUFFIXES or relative=="project.json":
        raise ValueError("unsupported editable source path")
    before=inv.inventory(root)
    if before["excluded"] or any(Path(f["path"]).name.endswith(".lock") for f in before["files"]):
        raise ValueError("project contains exclusions or writer locks")
    if any(s=="running" for s in before["stages"].values()):
        raise ValueError("running stage present")
    if any(i.get("path")!=relative or i["reason"]!="referenced file missing or excluded" for i in before["issues"]):
        raise ValueError("unrelated inventory issue")
    ledger,ledger_pin=inv.document(root/"project.json")
    if ledger_pin!=before["ledger_sha256"]:
        raise ValueError("ledger changed during inspection")
    expected=pins_for(ledger,relative)
    if authorization!=expected:
        raise ValueError("exact source hash authorization required")
    dest=safe_path(root,relative)
    if os.path.lexists(dest):
        raise ValueError("destination already exists")
    source=Path(os.path.abspath(copy))
    if source.is_relative_to(root) or source.is_relative_to(inv.PACKAGE):
        raise ValueError("select an explicit recovery copy outside project and package")
    for p in source.parents:
        info=p.lstat()
        if inv.linked(info) or not stat.S_ISDIR(info.st_mode):
            raise ValueError("unsafe recovery copy parent")
    source_sha,size=inv.digest(source)
    if source_sha!=expected or size>MAX_SOURCE:
        raise ValueError("recovery copy hash mismatch or size exceeds limit")
    lock=root/"project.lock"
    payload=json.dumps({"pid":os.getpid(),"operation":"source-restore","path":relative,"sha256":expected}).encode()
    lock_pin=hashlib.sha256(payload).hexdigest()
    fd=os.open(lock,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600)
    temporary=None
    try:
        with os.fdopen(fd,"wb") as f:
            f.write(payload); f.flush(); os.fsync(f.fileno())
        if snapshot_under_lock(root,lock_pin)!=before:
            raise ValueError("project changed while locking")
        dest=safe_path(root,relative)
        if os.path.lexists(dest):
            raise ValueError("destination already exists")
        # Stage independently of recovery copy; exclusive link publication never overwrites.
        with tempfile.NamedTemporaryFile(dir=dest.parent,prefix=".vc-source-restore-",delete=False) as out:
            temporary=Path(out.name)
            with source.open("rb") as inp:
                remaining=size
                while remaining:
                    chunk=inp.read(min(65536,remaining))
                    if not chunk:
                        raise ValueError("recovery copy truncated")
                    out.write(chunk)
                    remaining-=len(chunk)
                if inp.read(1):
                    raise ValueError("recovery copy grew")
            out.flush(); os.fsync(out.fileno())
        if inv.digest(temporary)!=(expected,size) or inv.digest(source)!=(expected,size):
            raise ValueError("recovery bytes changed during copy")
        os.link(temporary,dest)
        temporary.unlink()
        temporary=None
        if inv.digest(dest)!=(expected,size):
            raise ValueError("restored bytes do not match")
        after=snapshot_under_lock(root,lock_pin)
        retained={f["path"]:(f["sha256"],f["bytes"]) for f in before["files"]}
        retained[relative]=(expected,size)
        if after["issues"] or after["excluded"] or after["ledger_sha256"]!=ledger_pin or {f["path"]:(f["sha256"],f["bytes"]) for f in after["files"]}!=retained:
            raise ValueError("post-restore integrity check failed; preserve restored file for review")
        return dict(schema="video-creator.source-restore-report",version=1,project_id=before["project_id"],
                    path=relative,sha256=expected,bytes=size,ledger_sha256=ledger_pin,
                    restored=True,retained_hashes_verified=True,qa_replayed=False,reconstruction_verified=False)
    finally:
        if temporary is not None:
            # Only remove our unpublished temporary file; preserve ambiguous linked state.
            try:
                if temporary.lstat().st_nlink==1:
                    temporary.unlink()
            except OSError:
                pass
        try:
            if inv.digest(lock)[0]==lock_pin:
                lock.unlink()
        except (OSError,ValueError):
            pass


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("project")
    p.add_argument("relative")
    p.add_argument("copy")
    p.add_argument("--authorize-sha256",required=True)
    p.add_argument("--confirm-writers-stopped",action="store_true",required=True)
    a=p.parse_args()
    try:
        print(json.dumps(restore_source(a.project,a.relative,a.copy,a.authorize_sha256),indent=2))
        return 0
    except (OSError,ValueError,KeyError,TypeError,AttributeError) as exc:
        print("source restore refused or stopped: "+str(exc),file=sys.stderr)
        return 1

if __name__=="__main__":
    raise SystemExit(main())

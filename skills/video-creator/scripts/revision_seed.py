"""Seed a fresh revision checkpoint only from an identical recorded configuration."""
import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import sys

sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from revision_compare import compare, clean, read, hashes, inv, pin

MAX_JOURNAL=64*1024*1024
MAX_FRAME=32*1024*1024

def seed(parent,revision,preflight,authorization,out):
    parent=Path(os.path.abspath(parent)); revision=Path(os.path.abspath(revision))
    report=compare(parent,revision,preflight)
    if pin(report)!=authorization:raise ValueError("comparison authorization mismatch")
    # Arbitrary executable topic changes cannot establish pixel isolation from hashes.
    if report["changed_render_properties"] or any(d["status"]!="unchanged" or not d["current_bytes_verified"] for d in report["dependencies"]):
        return dict(status="full-render-required",reason="changed or unresolved visual dependency",copied_frames=0,frame_reuse_authorized=False)
    if any(b!="edit locality not declared" for b in report["blockers"]):
        return dict(status="full-render-required",reason="unresolved comparison blockers",copied_frames=0,frame_reuse_authorized=False)
    old=clean(parent);new=clean(revision)
    if pin(old)!=report["parent_inventory_sha256"] or pin(new)!=report["revision_inventory_sha256"]:
        raise ValueError("project changed")
    provenance,_=read(revision,new,"revision.json")
    rel=inv.portable(provenance["edit_request"]["render_evidence"])
    ev,_=read(parent,old,rel)
    pre,_=read(revision,new,preflight)
    base=PurePosixPath(rel).parent/"frames"
    files={f["path"]:f for f in old["files"]}
    manifest_rel=(base/"manifest.json").as_posix()
    journal_rel=(base/"frames.jsonl").as_posix()
    if manifest_rel not in files or journal_rel not in files:
        return dict(status="full-render-required",reason="parent checkpoints unavailable",copied_frames=0,frame_reuse_authorized=False)
    manifest,_=read(parent,old,manifest_rel)
    if (manifest.get("version")!=1 or manifest.get("configHash")!=ev["checkpoint"]["configHash"]
        or manifest.get("frames")!=ev["frames"] or manifest.get("settings")!=ev["settings"]
        or manifest.get("browser")!=ev["browser"] or hashes(manifest)!=hashes(ev)):
        raise ValueError("parent checkpoint configuration mismatch")
    jf=files[journal_rel]
    if jf["bytes"]>MAX_JOURNAL:raise ValueError("checkpoint journal exceeds bound")
    raw=(parent/journal_rel).read_bytes()
    if hashlib.sha256(raw).hexdigest()!=jf["sha256"] or not raw.endswith(b"\n"):
        raise ValueError("changed or torn checkpoint journal")
    rows={}
    for line in raw.splitlines():
        row=json.loads(line);i=row["i"]
        if type(i) is not int or not 0<=i<ev["frames"] or i in rows:
            raise ValueError("invalid checkpoint journal index")
        rows[i]=row
    candidates=[]
    for i,row in sorted(rows.items()):
        name=f"{i:06d}.jpg";f=files.get((base/name).as_posix())
        if f is None:continue # safely purged/missing frames will be regenerated
        if f["sha256"]!=row["sha256"] or f["bytes"]!=row["bytes"] or f["bytes"]>MAX_FRAME:
            continue
        candidates.append((name,f,row))
    if not candidates:
        return dict(status="full-render-required",reason="no verified parent frames",copied_frames=0,frame_reuse_authorized=False)
    out=inv.portable(out)
    dest=revision/out
    # Existing output parent must be ordinary, fresh frames directory only.
    if not dest.is_dir() or dest.resolve()!=dest or any(inv.linked(p.lstat()) for p in (dest,*dest.parents)):
        raise ValueError("unsafe revision output directory")
    target=dest/"frames"
    if os.path.lexists(target):raise ValueError("revision checkpoint already exists")
    if clean(parent)!=old or clean(revision)!=new:raise ValueError("project changed before seeding")
    target.mkdir()
    try:
        valid=[]
        for name,f,row in candidates:
            data=(parent/f["path"]).read_bytes()
            if len(data)!=f["bytes"] or hashlib.sha256(data).hexdigest()!=f["sha256"] or not data.startswith(b"\xff\xd8") or not data.endswith(b"\xff\xd9"):
                continue
            with (target/name).open("xb") as stream:stream.write(data)
            valid.append(row)
        if clean(parent)!=old:raise ValueError("parent changed during seeding")
        # Preserve old configuration hash, never synthesize or relabel one.
        # The ordinary renderer independently checks this hash against live inputs.
        manifest=dict(manifest,inputs=pre["comparison"]["inputs"])
        with (target/"frames.jsonl").open("x",encoding="utf-8") as f:
            for row in valid:f.write(json.dumps(row)+"\n")
        with (target/"manifest.json").open("x",encoding="utf-8") as f:json.dump(manifest,f,indent=2)
        return dict(schema="video-creator.checkpoint-seed",version=1,status="seeded",copied_frames=len(valid),
            remaining_frames=ev["frames"]-len(valid),config_hash=manifest["configHash"],
            parent_inventory_sha256=pin(old),comparison_sha256=authorization,
            frame_reuse_authorized=False,renderer_verification_required=True)
    except Exception as exc:
        raise ValueError("incomplete seed; preserve fresh checkpoint for inspection: "+str(exc)) from exc

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("parent");p.add_argument("revision");p.add_argument("--preflight",required=True)
    p.add_argument("--out",required=True);p.add_argument("--authorize-comparison-sha256",required=True)
    p.add_argument("--confirm-writers-stopped",action="store_true",required=True)
    a=p.parse_args()
    try:
        print(json.dumps(seed(a.parent,a.revision,a.preflight,a.authorize_comparison_sha256,a.out),indent=2));return 0
    except (OSError,ValueError,KeyError,TypeError,AttributeError,IndexError) as exc:
        print("checkpoint seed refused: "+str(exc),file=sys.stderr);return 1
if __name__=="__main__":raise SystemExit(main())

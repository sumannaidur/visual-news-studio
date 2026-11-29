"""Reference-verified localized checkpoint migration, not a fast edit algorithm."""
import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import sys

sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from shot_isolation import audit,checkpoint,clean,read,pin,inv

MAX_FRAME=32*1024*1024

def migrate(parent,revision,preflight,reference,authorization,out):
    parent=Path(os.path.abspath(parent));revision=Path(os.path.abspath(revision))
    proof=audit(parent,revision,preflight,reference)
    if pin(proof)!=authorization:raise ValueError("isolation authorization mismatch")
    if proof["status"]!="isolation-observed":
        raise ValueError("observed isolation required")
    old=clean(parent);new=clean(revision)
    if pin(old)!=proof["parent_inventory_sha256"] or pin(new)!=proof["revision_inventory_sha256"]:
        raise ValueError("stale isolation proof")
    prov,_=read(revision,new,"revision.json")
    oldrel=prov["edit_request"]["render_evidence"]
    a,_=read(parent,old,oldrel);b,_=read(revision,new,reference)
    if b["settings"].get("captureSeeks")!=3 or b["settings"].get("style")!="paper-explainer":
        raise ValueError("experimental Paper Explainer triple seek required")
    x=checkpoint(parent,old,oldrel,a);y=checkpoint(revision,new,reference,b)
    base=PurePosixPath(oldrel).parent/"frames"
    refbase=PurePosixPath(reference).parent/"frames"
    manifest,_=read(revision,new,(refbase/"manifest.json").as_posix())
    affected={i for r in proof["candidate_ranges"] for i in range(r["start"],r["end"])}
    ids=[i for i in range(b["frames"]) if i not in affected]
    if not ids:raise ValueError("no reusable frames")
    for i in ids:
        if any(x[i].get(k)!=y[i].get(k) for k in ("sha256","bytes","shot","caption","transition")):
            raise ValueError("reference frame mismatch")
    dest=revision/inv.portable(out)
    if not dest.is_dir() or dest.resolve()!=dest or any(inv.linked(p.lstat()) for p in (dest,*dest.parents)):
        raise ValueError("unsafe output directory")
    target=dest/"frames"
    if os.path.lexists(target) or os.path.lexists(dest/"render.lock"):
        raise ValueError("target checkpoint exists or locked")
    if clean(parent)!=old or clean(revision)!=new:raise ValueError("project changed before migration")
    target.mkdir()
    try:
        for i in ids:
            name=f"{i:06d}.jpg"
            row=y[i]
            if not 4<row["bytes"]<=MAX_FRAME:raise ValueError("frame size exceeds bound")
            data=(parent/base/name).read_bytes()
            if len(data)!=row["bytes"] or hashlib.sha256(data).hexdigest()!=row["sha256"] or not data.startswith(b"\xff\xd8") or not data.endswith(b"\xff\xd9"):
                raise ValueError("parent frame changed")
            with (target/name).open("xb") as f:f.write(data)
        if clean(parent)!=old:raise ValueError("parent changed during migration")
        # Publish reference journal entries, not old configuration metadata.
        # Every copied byte has an independently rendered matching reference.
        with (target/"frames.jsonl").open("x",encoding="utf-8") as f:
            for i in ids:f.write(json.dumps(y[i])+"\n")
        with (target/"manifest.json").open("x",encoding="utf-8") as f:json.dump(manifest,f,indent=2)
    except Exception as exc:
        raise ValueError("incomplete migration; preserve fresh checkpoint for inspection: "+str(exc)) from exc
    return dict(schema="video-creator.reference-migration",version=1,status="seeded",
        copied_frames=len(ids),remaining_frames=len(affected),config_hash=manifest["configHash"],
        isolation_sha256=authorization,reference_render_sha256=proof["reference_render_sha256"],
        reference_render_required=True,renderer_verification_required=True,
        render_savings_established=False)

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("parent");p.add_argument("revision");p.add_argument("--preflight",required=True)
    p.add_argument("--reference",required=True);p.add_argument("--out",required=True)
    p.add_argument("--authorize-isolation-sha256",required=True)
    p.add_argument("--confirm-writers-stopped",action="store_true",required=True)
    a=p.parse_args()
    try:
        print(json.dumps(migrate(a.parent,a.revision,a.preflight,a.reference,a.authorize_isolation_sha256,a.out),indent=2));return 0
    except (OSError,ValueError,KeyError,TypeError,AttributeError,IndexError) as exc:
        print("migration refused: "+str(exc),file=sys.stderr);return 1
if __name__=="__main__":raise SystemExit(main())

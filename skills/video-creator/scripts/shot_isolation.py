"""Conservative shot isolation audit using two independently rendered checkpoints.

This audits pixel-byte equality after a full reference render. It does not
authorize cross-configuration checkpoint copying or claim render-time savings.
"""
import argparse
import json
import os
from pathlib import Path, PurePosixPath
import sys

sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from revision_compare import compare, clean, read, hashes, inv, pin
from edit_impact import shot_ranges

MAX_JOURNAL=64*1024*1024


def checkpoint(root,snap,rel,evidence):
    base=PurePosixPath(rel).parent/"frames"
    manifest,_=read(root,snap,(base/"manifest.json").as_posix())
    if (manifest.get("version")!=1 or manifest.get("configHash")!=evidence["checkpoint"]["configHash"]
        or manifest.get("frames")!=evidence["frames"] or manifest.get("settings")!=evidence["settings"]
        or manifest.get("browser")!=evidence["browser"] or hashes(manifest)!=hashes(evidence)):
        raise ValueError("checkpoint configuration mismatch")
    files={f["path"]:f for f in snap["files"]}
    rel=(base/"frames.jsonl").as_posix()
    f=files[rel]
    if f["bytes"]>MAX_JOURNAL:raise ValueError("journal exceeds bound")
    raw=(root/rel).read_bytes()
    import hashlib
    if hashlib.sha256(raw).hexdigest()!=f["sha256"] or not raw.endswith(b"\n"):
        raise ValueError("changed or torn journal")
    rows={}
    for line in raw.splitlines():
        r=json.loads(line);i=r["i"]
        if type(i) is not int or not 0<=i<evidence["frames"] or i in rows:
            raise ValueError("invalid checkpoint index")
        f=files.get((base/f"{i:06d}.jpg").as_posix())
        if f is None or (f["sha256"],f["bytes"])!=(r["sha256"],r["bytes"]):
            raise ValueError("missing or changed checkpoint frame: "+str(i))
        rows[i]=r
    if len(rows)!=evidence["frames"]:raise ValueError("incomplete checkpoint")
    return rows


def audit(parent,revision,preflight,render_evidence):
    parent=Path(os.path.abspath(parent));revision=Path(os.path.abspath(revision))
    report=compare(parent,revision,preflight)
    old=clean(parent);new=clean(revision)
    if pin(old)!=report["parent_inventory_sha256"] or pin(new)!=report["revision_inventory_sha256"]:
        raise ValueError("project changed")
    prov,_=read(revision,new,"revision.json")
    oldrel=prov["edit_request"]["render_evidence"]
    a,_=read(parent,old,oldrel)
    b,bsha=read(revision,new,render_evidence)
    pre,psha=read(revision,new,preflight)
    if (b.get("window") or b.get("failures")!=[] or b.get("checkpoint",{}).get("reused")!=0
        or b["checkpoint"].get("rendered")!=b.get("frames")):
        raise ValueError("fresh complete reference render required")
    comp=pre["comparison"]
    if hashes(b)!=hashes(comp) or any(b.get(k)!=comp.get(k) for k in ("settings","browser","duration","frames","shots")):
        raise ValueError("reference render differs from preflight")
    if b.get("preflight",{}).get("binding")!=pre["binding"].get("sha256") or not pre["binding"].get("sha256"):
        raise ValueError("reference render preflight binding missing")
    shot_ranges(b,[])
    ranges=report["candidate_local_ranges"]
    if report["blockers"] or not ranges:
        return dict(schema="video-creator.shot-isolation-audit",version=1,status="full-render-required",
            blockers=report["blockers"] or ["no candidate local ranges"],frame_reuse_authorized=False,
            render_savings_established=False)
    x=checkpoint(parent,old,oldrel,a);y=checkpoint(revision,new,render_evidence,b)
    affected=set()
    for r in ranges:affected.update(range(r["start"],r["end"]))
    inside=[];outside=[];same=0
    for i in range(b["frames"]):
        # Include state metadata used by existing coverage checks, not just JPEG bytes.
        diff=any(x[i].get(k)!=y[i].get(k) for k in ("sha256","bytes","shot","caption","transition"))
        if diff:
            (inside if i in affected else outside).append(i)
        elif i not in affected:same+=1
    if clean(parent)!=old or clean(revision)!=new:raise ValueError("project changed during audit")
    status="isolation-observed" if inside and not outside and same else "isolation-not-established"
    return dict(schema="video-creator.shot-isolation-audit",version=1,status=status,
        parent_inventory_sha256=pin(old),revision_inventory_sha256=pin(new),
        comparison_sha256=pin(report),reference_render_sha256=bsha,preflight_sha256=psha,
        total_frames=b["frames"],candidate_ranges=ranges,changed_inside=inside,changed_outside=outside,
        matching_outside=same,frame_reuse_authorized=False,render_savings_established=False,
        limitations=["Exact JPEG and journal-state comparison of this observed render pair only.",
            "Independent full reference render required; no savings claimed.",
            "Arbitrary topic JavaScript is not a proven isolated shot contract."])


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("parent");p.add_argument("revision");p.add_argument("--preflight",required=True)
    p.add_argument("--render-evidence",required=True)
    a=p.parse_args()
    try:
        print(json.dumps(audit(a.parent,a.revision,a.preflight,a.render_evidence),indent=2));return 0
    except (OSError,ValueError,KeyError,TypeError,AttributeError,IndexError) as exc:
        print("isolation audit refused: "+str(exc),file=sys.stderr);return 1
if __name__=="__main__":raise SystemExit(main())

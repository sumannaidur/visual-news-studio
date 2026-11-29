"""Compare recorded parent render dependencies with a revision's full preflight."""
import argparse
import json
import os
from pathlib import Path, PurePosixPath
import re
import sys

sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from edit_impact import inv,pin,analyze,shot_ranges,LOCAL

def clean(root):
    snap=inv.inventory(root)
    if snap["issues"] or snap["excluded"] or any(PurePosixPath(f["path"]).name.endswith(".lock") for f in snap["files"]):
        raise ValueError("inventory issues, exclusions or locks")
    return snap

def read(root,snap,path):
    path=inv.portable(path)
    f=next((f for f in snap["files"] if f["path"]==path),None)
    if f is None:raise ValueError("missing evidence: "+path)
    doc,sha=inv.document(root/path)
    if sha!=f["sha256"] or not isinstance(doc,dict):raise ValueError("changed evidence")
    return doc,sha

def hashes(doc):
    inputs=doc.get("inputs")
    if not isinstance(inputs,dict) or not 1<=len(inputs)<=256:
        raise ValueError("missing or unsupported input pins")
    result={}
    for k,v in inputs.items():
        h=v["sha256"]
        if not isinstance(h,str) or not re.fullmatch("[0-9a-f]{64}",h):raise ValueError("invalid input hash")
        result[k]=h
    if not {"renderer","topic","timeline","audio"}<=result.keys():
        raise ValueError("required input pins missing")
    return result

def compare(parent,revision,preflight):
    parent=Path(os.path.abspath(parent)); revision=Path(os.path.abspath(revision))
    if parent==revision or parent.is_relative_to(revision) or revision.is_relative_to(parent):
        raise ValueError("independent revision required")
    old=clean(parent); new=clean(revision)
    provenance,provsha=read(revision,new,"revision.json")
    if (provenance.get("schema")!="video-creator.revision" or provenance.get("version")!=1
        or provenance.get("revision_id")!=new["project_id"] or provenance.get("parent_project_id")!=old["project_id"]
        or provenance.get("parent_inventory_sha256")!=pin(old) or provenance.get("parent_ledger_sha256")!=old["ledger_sha256"]):
        raise ValueError("revision provenance mismatch")
    request=provenance["edit_request"]
    impact=analyze(parent,request)
    if provenance.get("impact_sha256")!=pin(impact) or provenance.get("parent_delivery")!=impact["delivery"]:
        raise ValueError("revision impact mismatch")
    a,_=read(parent,old,impact["render_evidence"]["path"])
    pre,psha=read(revision,new,preflight)
    if (pre.get("schema")!="video-creator.preflight" or pre.get("version")!=1 or pre.get("passed") is not True
        or pre.get("status")!="passed" or pre.get("defects")!=[]
        or not pre.get("checks") or any(c.get("status") not in ("passed","not-applicable") for c in pre["checks"].values())):
        raise ValueError("passing full preflight required")
    b=pre["comparison"]
    ah,bh=hashes(a),hashes(b)
    if (pre["binding"]["topic"]!=bh["topic"] or pre["binding"]["timeline"]!=bh["timeline"]
        or pre["binding"]["plan"]!=bh.get("plan") or pre["binding"]["browser"]!=b["browser"]
        or pre["binding"]["settings"]!=dict(b["settings"],scale=None,quality=None)
        or pre["frames"]["inspected"]!=b["frames"] or pre["frames"]["duration"]!=b["duration"]
        or pre["frames"]["fps"]!=b["settings"]["fps"]):
        raise ValueError("inconsistent preflight comparison metadata")
    shot_ranges(a,[]);shot_ranges(b,[])
    rows=[]; blockers=[]
    # Verify current revision/package paths against actual bytes, never read arbitrary external paths.
    newfiles={f["path"]:f for f in new["files"]}
    for key in sorted(ah.keys()|bh.keys()):
        status="unchanged" if key in ah and key in bh and ah[key]==bh[key] else "changed" if key in ah and key in bh else "unresolved"
        verified=False
        if key in bh:
            path=Path(b["inputs"][key]["path"])
            if path.is_absolute() and path.is_relative_to(revision):
                f=newfiles.get(path.relative_to(revision).as_posix())
                verified=bool(f and f["sha256"]==bh[key])
            elif path.is_absolute() and path.is_relative_to(inv.PACKAGE):
                try:
                    for p in (path,*path.parents):
                        if inv.linked(p.lstat()):raise ValueError("linked package input")
                    verified=inv.digest(path)[0]==bh[key]
                except (OSError,ValueError):pass
        if not verified: blockers.append("unresolved current input: "+key)
        if status!="unchanged" and key!="topic":blockers.append("global or unresolved dependency: "+key)
        rows.append(dict(key=key,parent_sha256=ah.get(key),revision_sha256=bh.get(key),status=status,current_bytes_verified=verified))
    changes=[k for k in ("settings","browser","duration","frames","shots") if a.get(k)!=b.get(k)]
    blockers.extend("changed "+k for k in changes)
    local=(set(request["kinds"])<=LOCAL and bool(request.get("shots")) and request.get("shared_or_timing_change") is False)
    candidate=impact["candidate_local_ranges"] if local and not blockers else []
    if not local:blockers.append("edit locality not declared")
    if clean(parent)!=old or clean(revision)!=new:raise ValueError("project changed during comparison")
    return dict(schema="video-creator.revision-comparison",version=1,parent_project_id=old["project_id"],revision_id=new["project_id"],
        parent_inventory_sha256=pin(old),revision_inventory_sha256=pin(new),provenance_sha256=provsha,preflight_sha256=psha,
        dependencies=rows,changed_render_properties=changes,blockers=blockers,candidate_local_ranges=candidate,
        required_visual_ranges=[dict(start=0,end=b["frames"])],frame_reuse_authorized=False,mutation_authorized=False,
        limitations=["Recorded dependencies only; no execution or proof of topic isolation.",
                     "Matching preflight metadata is not proof of identical pixels or complete transitive dependencies.",
                     "Full render remains required until independent reuse proof."])

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("parent");p.add_argument("revision");p.add_argument("--preflight",required=True)
    a=p.parse_args()
    try:
        print(json.dumps(compare(a.parent,a.revision,a.preflight),indent=2))
        return 0
    except (OSError,ValueError,KeyError,TypeError,AttributeError,IndexError,OverflowError) as exc:
        print("comparison refused: "+str(exc),file=sys.stderr);return 1
if __name__=="__main__":raise SystemExit(main())

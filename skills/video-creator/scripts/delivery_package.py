"""Export a verified delivery directory without altering the completed project."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from revision_compare import clean,read,pin,inv

def export(project,destination,mode,video,render_evidence,preflight,mix_evidence,captions="captions/captions.json"):
    root=Path(os.path.abspath(project));dest=Path(os.path.abspath(destination))
    if mode not in ("minimal","editable"):raise ValueError("unsupported package mode")
    if (dest.is_relative_to(root) or root.is_relative_to(dest) or dest.is_relative_to(inv.PACKAGE)
        or inv.PACKAGE.is_relative_to(dest) or os.path.lexists(dest)):
        raise ValueError("fresh external destination required")
    if not dest.parent.is_dir() or dest.parent.resolve()!=dest.parent or any(inv.linked(p.lstat()) for p in (dest.parent,*dest.parent.parents)):
        raise ValueError("unsafe destination parent")
    snap=clean(root)
    if any(s!="completed" for s in snap["stages"].values()):raise ValueError("completed project required")
    ledger,_=read(root,snap,"project.json")
    stage=ledger["stages"]["review-delivery"]
    qa_path=stage["validation"]["evidence"]
    saved,qa_sha=read(root,snap,qa_path)
    if saved.get("schema")!="video-creator.qa-report" or saved.get("passed") is not True:
        raise ValueError("recorded passing QA required")
    paths=[inv.portable(x) for x in (video,render_evidence,preflight,mix_evidence,captions)]
    if saved["deliverables"]["video"]!=paths[0]:raise ValueError("video differs from recorded delivery")
    result=subprocess.run([sys.executable,"-I",str(Path(__file__).with_name("qa.py")),"replay",str(root),
        *sum(([flag,value] for flag,value in zip(("--video","--render-evidence","--preflight","--mix-evidence","--captions"),paths)),[])],
        capture_output=True,text=True,encoding="utf-8")
    if result.returncode:raise ValueError("live QA replay refused: "+result.stderr[-300:])
    replay=json.loads(result.stdout)
    if (replay.get("inventory_sha256")!=pin(snap) or replay.get("unchanged") is not True
        or replay["report"]["passed"] is not True or clean(root)!=snap):
        raise ValueError("live QA or inventory mismatch")
    files={f["path"]:f for f in snap["files"]}
    d=replay["report"]["deliverables"]
    selected={d["video"],*d["subtitles"],*d["sources"],qa_path,*(o["path"] for o in stage["outputs"])}
    if mode=="editable":
        # Preserve all retained files, including unknowns and checkpoints. No deletion or completeness claim.
        selected=set(files)
    selected=sorted(inv.portable(p) for p in selected)
    if "delivery-manifest.json" in selected:raise ValueError("reserved manifest path")
    rows=[{k:files[p][k] for k in ("path","sha256","bytes")} for p in selected]
    total=sum(r["bytes"] for r in rows)
    if shutil.disk_usage(dest.parent).free<total+64*1024*1024:raise ValueError("insufficient destination space")
    dest.mkdir()
    try:
        for row in rows:
            src=root/row["path"];out=dest/row["path"]
            out.parent.mkdir(parents=True,exist_ok=True)
            with src.open("rb") as a,out.open("xb") as b:shutil.copyfileobj(a,b,1024*1024)
            if inv.digest(out)!=(row["sha256"],row["bytes"]):raise ValueError("copied file hash mismatch")
        if clean(root)!=snap:raise ValueError("source changed during export")
        manifest=dict(schema="video-creator.delivery-package",version=1,mode=mode,project_id=snap["project_id"],
            ledger_sha256=snap["ledger_sha256"],inventory_sha256=pin(snap),qa_sha256=qa_sha,
            files=rows,total_bytes=total,technical_pass=True,source_unchanged=True,
            human_review=replay["report"]["human_review"]["status"],publication_ready=False,
            live_qa_replayed=True,reconstruction_verified=False,
            limitations=["Export is not publication authorization.",
                "Editable mode preserves retained files, not external dependencies or guaranteed relocation.",
                "Minimal mode is not a replayable project."])
        with (dest/"delivery-manifest.json").open("x",encoding="utf-8") as f:json.dump(manifest,f,indent=2)
        return manifest
    except Exception as exc:
        raise ValueError("incomplete export; preserve destination for inspection: "+str(exc)) from exc

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("project");p.add_argument("destination");p.add_argument("--mode",choices=["minimal","editable"],required=True)
    for key in ("video","render-evidence","preflight","mix-evidence"):p.add_argument("--"+key,required=True)
    p.add_argument("--captions",default="captions/captions.json")
    p.add_argument("--confirm-writers-stopped",action="store_true",required=True)
    a=p.parse_args()
    try:
        print(json.dumps(export(a.project,a.destination,a.mode,a.video,a.render_evidence,a.preflight,a.mix_evidence,a.captions),indent=2))
        return 0
    except (OSError,ValueError,KeyError,TypeError,AttributeError) as exc:
        print("delivery export refused: "+str(exc),file=sys.stderr);return 1
if __name__=="__main__":raise SystemExit(main())

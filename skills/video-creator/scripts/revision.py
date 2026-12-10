"""Create an independent revision from a pinned parent and edit proposal."""
import argparse
import json
import os
from pathlib import Path, PurePosixPath
import shutil
import stat
import sys

sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
import edit_impact as impact
import project as ledger
from edit_impact import inv, pin

# Initial scope intentionally excludes creative-plan and media delivery reuse.
REUSABLE=("research","script","narration")


def create_revision(parent,request,proposal,authorization,destination):
    parent=Path(os.path.abspath(parent))
    destination=Path(os.path.abspath(destination))
    if not destination.is_dir() or destination.resolve()!=destination:
        raise ValueError("destination must be an existing ordinary directory")
    for p in (destination,*destination.parents):
        if inv.linked(p.lstat()):
            raise ValueError("linked destination ancestor")
    if destination.is_relative_to(parent) or destination.is_relative_to(inv.PACKAGE):
        raise ValueError("destination inside parent or package")
    if pin(proposal)!=authorization or impact.analyze(parent,request)!=proposal:
        raise ValueError("edit proposal or authorization mismatch")
    snap=inv.inventory(parent)
    if pin(snap)!=proposal["parent_inventory_sha256"]:
        raise ValueError("parent changed")
    data,sha=inv.document(parent/"project.json")
    if sha!=snap["ledger_sha256"]:
        raise ValueError("parent ledger changed")
    files={f["path"]:f for f in snap["files"]}
    reuse=[s for s in REUSABLE if s in proposal["upstream_reuse_candidates"]]
    # Recheck reusable research before creating any child, not after copying
    # an obsolete or incomplete evidence set. Never bypass completion checks.
    if "research" in reuse and data.get("scene_contract")=="subject-neutral-v1":
        try:
            ledger.verify_research_outputs(parent,data["stages"]["research"]["outputs"])
        except ledger.LedgerError as exc:
            raise ValueError("parent research cannot be reused; revalidate research first: "+str(exc)) from exc
    copies={}
    def select(rel,expected):
        rel=inv.portable(rel)
        if rel in ("project.json","revision.json","revision-config.json") or PurePosixPath(rel).name.endswith(".lock"):
            raise ValueError("reserved revision path")
        f=files[rel]
        if expected is None or f["sha256"]!=expected:
            raise ValueError("unverified reuse input: "+rel)
        copies[rel]=f
    topic=data["topic"]
    select(topic["path"],topic["sha256"])
    if topic["path"]!="inputs/topic.txt":
        raise ValueError("unsupported parent topic path")
    for stage in reuse:
        s=data["stages"][stage]
        if s["inputs_fingerprint"]!=ledger.expected_fingerprint(data,stage,s.get("declared_inputs")):
            raise ValueError("parent stage fingerprint mismatch: "+stage)
        if not s["outputs"] or not s.get("validation") or s["validation"].get("passed") is not True:
            raise ValueError("stage lacks verified evidence: "+stage)
        for o in s["outputs"]:select(o["path"],o["sha256"])
        for rel,input_sha in s.get("declared_inputs",[]):select(rel,input_sha)
        v=s["validation"]
        select(v["evidence"],v["evidence_sha256"])
        if not ledger.evidence_passed(parent/v["evidence"]):
            raise ValueError("stage evidence does not pass: "+stage)
        # Include known auxiliary narration dependencies discovered by inventory.
        for f in snap["files"]:
            if any(r["stage"]==stage and r["source"] not in ("ledger.output","ledger.input","ledger.validation","ledger.failure") for r in f["references"]):
                select(f["path"],f["sha256"])
    # Do not import a completed downstream output via an upstream input declaration.
    for f in copies.values():
        if any(r["stage"] not in reuse and r["source"] in ("ledger.output","ledger.validation") for r in f["references"]):
            raise ValueError("upstream reuse overlaps downstream output: "+f["path"])
    if inv.inventory(parent)!=snap:
        raise ValueError("parent changed before creation")
    flags = ["--production"] if data.get("production_policy") in ("preview-review-v1", "preview-review-v2", "preview-review-v3") else []
    if data.get("scene_contract") is not None:
        if data["scene_contract"] != "subject-neutral-v1" or data.get("production_policy") != "preview-review-v3":
            raise ValueError("unsupported parent scene contract")
        flags.append("--subject-neutral")
        # Keep the parent's pinned review policy: RC.21 independent-v1, RC.20 frame-audit-v1, RC.19 none.
        if data.get("review_policy") == "independent-v1":
            flags += ["--review-policy", "independent-v1"]
        elif data.get("review_grounding") in (None, "frame-audit-v1"):
            flags += ["--review-grounding", data.get("review_grounding") or "none"]
        else:
            raise ValueError("unsupported parent review grounding")
    # Historical revisions keep their old contract through this internal path.
    strict=data.get("initialization_policy") is not None
    if strict:
        ledger.verify_initialization(parent,data)
        flags+=["--config",str(parent/data["config"]["file"])]
    created=ledger.main(["init","--root",str(destination),"--topic-file",str(parent/topic["path"])]+flags,
        inherited_legacy=not strict)["created"]
    child=Path(created["project"])
    try:
        if child.is_relative_to(parent) or child==parent:
            raise ValueError("unsafe revision location")
        if inv.digest(child/topic["path"])[0]!=topic["sha256"]:
            raise ValueError("topic bytes changed during initialization")
        # A revision reuses the parent's declared policies, including absence of
        # a newer pin. Do not silently upgrade the validation of reused artifacts.
        if data.get("scene_contract") == "subject-neutral-v1":
            manifest = child / "project.json"
            current = ledger.load(manifest)
            for key in ("scene_direction_policy", "pose_case_policy", "claim_review_policy", "style_review_policy", "review_evidence_policy", "inspection_method_policy", "plan_review_budget_policy", "preview_admission_policy", "visual_grounding_policy", "state_artwork_policy", "plan_implementation_policy", "prototype_policy", "authoring_workflow_policy", "native_evidence_policy", "isolated_development_policy", "release_hardening_policy"):
                if key in data:
                    current[key] = data[key]
                else:
                    current.pop(key, None)
            ledger.atomic_write(manifest, current)
        for rel,f in sorted(copies.items()):
            if rel==topic["path"]:continue
            src=parent/rel; dst=child/rel
            if inv.digest(src)!=(f["sha256"],f["bytes"]):
                raise ValueError("parent input changed: "+rel)
            dst.parent.mkdir(parents=True,exist_ok=True)
            if strict and rel==data["config"]["file"] and dst.is_file() and inv.digest(dst)==(f["sha256"],f["bytes"]):
                continue
            with src.open("rb") as a,dst.open("xb") as b:
                shutil.copyfileobj(a,b,65536)
            if inv.digest(dst)!=(f["sha256"],f["bytes"]):
                raise ValueError("copied input mismatch: "+rel)
        if not strict:
            cfg=child/"revision-config.json"
            cfg.write_text(json.dumps({"effective":data["config"]["effective"],"source":data["config"].get("source",{})},ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
            ledger.main(["reconfigure",str(child),"--config",str(cfg)])
        reused=[]
        for stage in reuse:
            s=data["stages"][stage]
            args=["start",str(child),stage]
            for rel,_ in s.get("declared_inputs",[]):args+=["--input",str(child/rel)]
            ledger.main(args)
            current=ledger.load(child/"project.json")
            if current["stages"][stage]["inputs_fingerprint"]!=s["inputs_fingerprint"]:
                raise ValueError("revision stage fingerprint mismatch: "+stage)
            args=["complete",str(child),stage,"--evidence",str(child/s["validation"]["evidence"])]
            for o in s["outputs"]:args+=["--output",str(child/o["path"])]
            ledger.main(args, completion_authority=stage)
            reused.append(stage)
        if inv.inventory(parent)!=snap:
            raise ValueError("parent changed during revision creation")
        report=dict(schema="video-creator.revision",version=1,revision_id=created["id"],
            parent_project_id=data["id"],parent_ledger_sha256=sha,
            parent_inventory_sha256=pin(snap),parent_delivery=proposal["delivery"],
            edit_request=request,impact_sha256=authorization,reused_stages=reused,
            copied_files=[{k:f[k] for k in ("path","sha256","bytes")} for f in copies.values()],
            frame_reuse_authorized=False,parent_unchanged=True)
        ledger.atomic_write(child/"revision.json",report)
        final=inv.inventory(child)
        if final["issues"] or final["excluded"] or any(final["stages"][s]!="completed" for s in reused):
            raise ValueError("revision integrity verification failed")
        return dict(report,project=str(child),next_stage=ledger.main(["next",str(child)]))
    except Exception as exc:
        raise ValueError("revision incomplete; preserve "+str(child)+": "+str(exc)) from exc


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("parent")
    p.add_argument("request",type=Path)
    p.add_argument("proposal",type=Path)
    p.add_argument("--destination",required=True)
    p.add_argument("--authorize-impact-sha256",required=True)
    p.add_argument("--confirm-writers-stopped",action="store_true",required=True)
    a=p.parse_args()
    try:
        request,_=inv.document(a.request)
        proposal,_=inv.document(a.proposal)
        print(json.dumps(create_revision(a.parent,request,proposal,a.authorize_impact_sha256,a.destination),indent=2))
        return 0
    except (OSError,ValueError,KeyError,TypeError,AttributeError,IndexError,ledger.LedgerError) as exc:
        print("revision refused or incomplete: "+str(exc),file=sys.stderr)
        return 1

if __name__=="__main__":
    raise SystemExit(main())

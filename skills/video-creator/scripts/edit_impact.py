"""Read-only conservative edit impact proposal; never authorizes frame reuse."""
import argparse
import math
import json
from pathlib import Path, PurePosixPath
import re
import sys

sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
import artifact_inventory as inv
from cleanup_plan import pin

KINDS={"facts":"research","script":"script","voice":"narration","duration":"script",
       "artwork":"visual-production","camera":"visual-production","action":"visual-production",
       "plan":"creative-plan","captions":"visual-production","sound":"sound",
       "orientation":"creative-plan","style":"creative-plan","engine":"visual-production",
       "metadata":"review-delivery"}
LOCAL={"artwork","camera","action"}
def finite(v):
    return type(v) in (int,float) and math.isfinite(v)

def shot_ranges(render,selected):
    fps=render["settings"]["fps"]
    count=render["frames"]
    duration=render["duration"]
    if type(fps) is not int or not 1<=fps<=60 or type(count) is not int or not 1<=count<=1000000 or not finite(duration) or duration<=0 or abs(count-duration*fps)>1:
        raise ValueError("invalid render timing")
    shots=render["shots"]
    if not isinstance(shots,list) or not 1<=len(shots)<=10000:
        raise ValueError("invalid shot list")
    ids=set(); end=0; spans=[]
    for s in shots:
        sid=s["id"]; a,b=s["start"],s["end"]
        if not isinstance(sid,str) or not sid or sid in ids or not finite(a) or not finite(b) or abs(a-end)>1e-6 or b<=a:
            raise ValueError("invalid shot boundaries")
        ids.add(sid);end=b
        if sid in selected:spans.append((a,b,"shot:"+sid))
    if abs(end-duration)>1e-6 or not set(selected)<=ids:
        raise ValueError("unknown shot or incomplete coverage")
    for i,s in enumerate(shots):
        tr=s.get("transition")
        if tr is None:continue
        if i+1==len(shots):raise ValueError("terminal transition")
        a,b=tr["from"],tr["to"]
        if not finite(a) or not finite(b) or not s["start"]<=a<b<=shots[i+1]["end"]:
            raise ValueError("invalid transition bounds")
        if s["id"] in selected or shots[i+1]["id"] in selected:
            spans.append((a,b,"transition:"+s["id"]+"->"+shots[i+1]["id"]))
    # Deliberately include boundary frames; no exact isolation is inferred.
    ranges=[dict(start=max(0,math.floor(a*fps)),end=min(count,math.ceil(b*fps)+1),reason=r) for a,b,r in spans]
    merged=[]
    for r in sorted(ranges,key=lambda x:x["start"]):
        if merged and r["start"]<=merged[-1]["end"]:
            merged[-1]["end"]=max(merged[-1]["end"],r["end"])
            merged[-1]["reasons"].append(r["reason"])
        else:merged.append(dict(start=r["start"],end=r["end"],reasons=[r["reason"]]))
    return merged

def analyze(project,request):
    root=Path(project).absolute()
    snap=inv.inventory(root)
    if snap["issues"] or snap["excluded"] or any(PurePosixPath(f["path"]).name.endswith(".lock") for f in snap["files"]):
        raise ValueError("parent inventory issues, exclusions or writer locks")
    if any(s!="completed" for s in snap["stages"].values()):
        raise ValueError("parent project not completed")
    if request.get("schema")!="video-creator.edit-request" or type(request.get("version")) is not int or request["version"]!=1:
        raise ValueError("unsupported edit request")
    if request.get("parent_inventory_sha256")!=pin(snap):
        raise ValueError("parent inventory pin mismatch")
    kinds=request["kinds"];selected=request.get("shots",[])
    if not isinstance(kinds,list) or not kinds or len(kinds)>20 or any(not isinstance(k,str) for k in kinds):
        raise ValueError("invalid edit kinds")
    if not isinstance(selected,list) or len(selected)>1000 or any(not isinstance(s,str) or not s for s in selected) or len(set(selected))!=len(selected):
        raise ValueError("invalid shot selection")
    files={f["path"]:f for f in snap["files"]}
    def owned(rel,stage,source):
        f=files[inv.portable(rel)]
        if not any(r["stage"]==stage and r["source"]==source and r["sha256"]==f["sha256"] for r in f["references"]):
            raise ValueError("unbound parent artifact: "+rel)
        return f
    def read(f):
        doc,sha=inv.document(root/f["path"])
        if sha!=f["sha256"] or not isinstance(doc,dict):raise ValueError("changed evidence")
        return doc
    qa=owned(request["qa"],"review-delivery","ledger.validation")
    q=read(qa)
    tech=q["technical"]
    if (q.get("schema")!="video-creator.qa-report" or q.get("version")!=1 or q.get("project")!=snap["project_id"]
        or q.get("passed") is not True or tech.get("status")!="passed" or tech.get("blocking")!=[]
        or not tech.get("checks") or any(c.get("status")!="passed" for c in tech["checks"].values())):
        raise ValueError("parent QA pass not established")
    delivery=owned(q["deliverables"]["video"],"sound","ledger.output")
    ev=owned(request["render_evidence"],"visual-production","ledger.output")
    if ev["path"] not in q["deliverables"]["supporting"]:
        raise ValueError("render evidence not bound to QA")
    render=read(ev)
    if render.get("window") or render.get("failures")!=[] or not render.get("checkpoint",{}).get("configHash"):
        raise ValueError("full render evidence required")
    shot_ranges(render,[]) # validate even for global edits
    unknown=sorted(set(kinds)-KINDS.keys())
    earliest=min((inv.STAGES.index(KINDS.get(k,"research")) for k in kinds))
    stages=list(inv.STAGES[earliest:])
    reasons=[]
    if unknown:reasons.append("unknown edit kind; conservative full-stage fallback")
    candidate=[]
    if set(kinds)<=LOCAL and selected:
        candidate=shot_ranges(render,selected)
        if request.get("shared_or_timing_change") is not False:
            reasons.append("shared or timing impact unknown or declared")
        else:
            reasons.append("locality declared but not independently proven")
    elif selected:
        shot_ranges(render,selected)
        reasons.append("shot selection cannot narrow this edit kind")
    if "visual-production" in stages:
        scope="full-visual-regeneration"
        required=[dict(start=0,end=render["frames"])]
    else:
        scope="downstream-only"
        required=[]
    if inv.inventory(root)!=snap:raise ValueError("parent changed during analysis")
    return dict(schema="video-creator.edit-impact",version=1,parent_project_id=snap["project_id"],
        parent_inventory_sha256=pin(snap),parent_ledger_sha256=snap["ledger_sha256"],
        delivery={k:delivery[k] for k in ("path","sha256","bytes")},
        qa={k:qa[k] for k in ("path","sha256")},render_evidence={k:ev[k] for k in ("path","sha256")},
        render_config_hash=render["checkpoint"]["configHash"],request_sha256=pin(request),
        kinds=kinds,unknown_kinds=unknown,affected_stages=stages,upstream_reuse_candidates=list(inv.STAGES[:earliest]),
        fps=render["settings"]["fps"],total_frames=render["frames"],candidate_local_ranges=candidate,
        required_visual_ranges=required,scope=scope,reasons=reasons,
        frame_reuse_authorized=False,mutation_authorized=False,
        limitations=["Caller intent is not proof of source isolation.",
                     "No new revision input bytes compared; candidate ranges are advisory.",
                     "Existing ledger and full preflight/QA remain authoritative."])

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("project")
    p.add_argument("request",type=Path)
    a=p.parse_args()
    try:
        req,_=inv.document(a.request)
        print(json.dumps(analyze(a.project,req),indent=2))
        return 0
    except (OSError,ValueError,KeyError,TypeError,AttributeError,IndexError,OverflowError) as exc:
        print("edit impact refused: "+str(exc),file=sys.stderr)
        return 1
if __name__=="__main__":
    raise SystemExit(main())

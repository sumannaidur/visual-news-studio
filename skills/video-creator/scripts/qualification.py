"""Read-only cross-host qualification report. No generation or approval."""
import argparse
import json
import math
import re
from pathlib import Path
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from project import STAGES, load, reconcile, sha, digest, LedgerError
from production_telemetry import collect, usage_summary


def content_integrity(root, data):
    """Summarize actual hash-bound stage evidence, not reviewer truth."""
    out = {}
    for name in ("research", "narration", "sound"):
        stage = data["stages"][name]
        v = stage.get("validation") or {}
        path, expected = v.get("evidence"), v.get("evidence_sha256")
        # Existing ledger variants may use evidence_path; do not guess file names.
        path = path or v.get("evidence_path")
        row = {"state": stage["state"], "evidence_verified": False}
        if stage["state"] == "completed" and isinstance(path,str) and isinstance(expected,str):
            f = (root/path).resolve()
            if f.is_relative_to(root) and f.is_file() and sha(f)==expected:
                ev=json.loads(f.read_text(encoding="utf-8"))
                row.update(evidence_verified=True,passed=ev.get("passed"))
                if name=="research":
                    row["claims"]=len(ev.get("claims",[]))
                elif name=="narration":
                    row.update(integrity=ev.get("integrity"), timing_status=ev.get("timing_status"),
                               measured_seconds=ev.get("measured_seconds"), segments=len(ev.get("segments",[])))
                else:
                    row.update(checks=ev.get("checks"), speech_over_bed_lu=ev.get("speech_over_bed_lu"))
        out[name]=row
    return {"stages":out,"listening_verified":None,"semantic_accuracy_verified":None,
            "scope":"retained stage evidence; no new listening or factual review"}


def report(root):
    root = Path(root).resolve()
    data = load(root / "project.json")
    # Reconcile a private in-memory copy; never rewrite the actual ledger.
    for name in STAGES:
        for row in data["stages"][name]["outputs"]:
            if not (root / row["path"]).resolve().is_relative_to(root):
                raise LedgerError("output outside project: " + row["path"])
    reconcile(data, root)
    def pinned(row):
        path = (root / row["path"]).resolve()
        if not path.is_relative_to(root) or not path.is_file() or sha(path) != row["sha256"]:
            raise LedgerError("missing or changed identity input: " + row["path"])
        return path
    pinned(data["topic"])
    provenance = json.loads(pinned(data["skill_provenance"]).read_text(encoding="utf-8"))
    if digest(provenance["files"]) != provenance["files_sha256"]:
        raise LedgerError("skill provenance inventory mismatch")
    effective = dict(data["config"]["effective"])
    # Destination is host-specific, not a creative setting.
    effective.pop("output_dir", None)
    policies = {k: v for k, v in data.items() if k.endswith("_policy") or k in
                ("scene_contract", "review_grounding")}
    stages = {}
    for name in STAGES:
        stage = data["stages"][name]
        stages[name] = {
            "state": stage["state"], "attempts": stage["attempts"],
            "started": stage["started"], "finished": stage["finished"],
            "invalidated": stage.get("invalidated"),
            "outputs": {r["path"]: r["sha256"] for r in stage["outputs"]},
        }
    return {
        "schema": "video-creator.qualification-report", "version": 1,
        "project": data["id"], "topic_sha256": data["topic"]["sha256"],
        "skill_files_sha256": provenance["files_sha256"],
        "origin_commit": provenance.get("origin_commit"),
        "effective": effective, "policies": policies,
        "canonical_complete": bool(data.get("production_policy") and data.get("scene_contract") == "subject-neutral-v1"
                                   and all(s["state"] == "completed" for s in stages.values())),
        "stages": stages, "approvals": data["approvals"],
        "scope": "ledger and artifact integrity only; not independent creative, media or runtime qualification",
        "host_tokens": None, "host_active_seconds": None,
        "telemetry": collect(root, data),
        "content_integrity": content_integrity(root,data),
    }


def compare(roots):
    reports = [report(r) for r in roots]
    baseline = reports[0]
    fields = ("topic_sha256", "skill_files_sha256", "effective", "policies")
    comparisons = []
    for other in reports[1:]:
        differences = [k for k in fields if baseline[k] != other[k]]
        stages = {}
        for name in STAGES:
            a, b = baseline["stages"][name], other["stages"][name]
            stages[name] = {
                "both_completed": a["state"] == b["state"] == "completed",
                "same_registered_output_hashes": a["outputs"] == b["outputs"] if a["outputs"] and b["outputs"] else None,
                "attempts": [a["attempts"], b["attempts"]],
            }
        comparisons.append({"project": other["project"], "input_differences": differences,
                            "same_request_and_policy": not differences, "stages": stages})
    return {"schema": "video-creator.qualification-comparison", "version": 1,
            "baseline": baseline["project"], "all_canonical_complete": all(r["canonical_complete"] for r in reports),
            "comparisons": comparisons, "reports": reports,
            "scope": "Matching topic/config/policy is necessary, not sufficient: freeze research, creative inputs and runtime separately. Output hashes include host-specific evidence; unequal hashes do not prove unequal artistic quality. No token/time or quality equality claimed."}


HOSTS = ("claude", "codex", "antigravity")
BENCHMARK_SCHEMA = "video-creator.tp2-benchmark"


def benchmark_contract(doc):
    """Owner-selected fixed request, not an execution or acceptance assertion."""
    if doc.get("schema")!=BENCHMARK_SCHEMA or doc.get("version")!=1:
        raise LedgerError("invalid TP2 benchmark contract")
    for k in ("topic_sha256","skill_files_sha256","research_inputs_sha256"):
        if not isinstance(doc.get(k),str) or not re.fullmatch(r"[a-f0-9]{64}",doc[k]):
            raise LedgerError("missing benchmark identity: "+k)
    cfg=doc.get("effective")
    if not isinstance(cfg,dict) or cfg.get("duration_seconds")!=60 or cfg.get("orientation") not in ("vertical","horizontal","square") or type(cfg.get("fps")) is not int or cfg["fps"] not in (24,25,30,60) or cfg.get("locale") not in ("en-IN","kn-IN","hi-IN","ta-IN","te-IN") or "output_dir" in cfg:
        raise LedgerError("benchmark needs explicit 60-second effective settings, locale, orientation and fps")
    if not isinstance(doc.get("policies"),dict) or not doc["policies"]:
        raise LedgerError("benchmark policies required")
    return dict(schema=BENCHMARK_SCHEMA,version=1,hosts=list(HOSTS),topic_sha256=doc["topic_sha256"],
                skill_files_sha256=doc["skill_files_sha256"],research_inputs_sha256=doc["research_inputs_sha256"],
                effective=cfg,policies=doc["policies"],
                targets=dict(duration_seconds=60,quality_min=8,quality_spread_max=.5,output_tokens_below=150000,external_paid_tools=False),
                scope="controlled autonomous run contract; actual duration, native dimensions, quality and resource evidence require qualification")


def benchmark_runs(contract, entries, allow_partial=False):
    from replay_inputs import verify
    from render_benchmark import media
    contract=benchmark_contract(contract)
    if not isinstance(entries,list) or not all(isinstance(r,dict) for r in entries):
        raise LedgerError("invalid benchmark entries")
    hosts=[r.get("host") for r in entries]
    if len(set(hosts))!=len(hosts) or not set(hosts)<=set(HOSTS) or len(hosts)<(2 if allow_partial else 3):
        raise LedgerError("distinct supported hosts required; default requires all three")
    roots=[Path(r["project"]).resolve() for r in entries]
    if len(set(roots))!=len(entries) or any(a.is_relative_to(b) for a in roots for b in roots if a!=b):
        raise LedgerError("independent nonnested project roots required")
    out=[]
    for entry,root in zip(entries,roots):
        before=sha(root/"project.json")
        r=report(root)
        frozen=json.loads(Path(entry["research_manifest"]).read_text(encoding="utf-8-sig"))
        research=verify(root,frozen)
        if research["roles_present"]!=["research"]:
            raise LedgerError("autonomous benchmark uses a research-only frozen inventory")
        differences=[k for k in ("topic_sha256","skill_files_sha256","effective","policies") if r[k]!=contract[k]]
        if research["input_sha256"]!=contract["research_inputs_sha256"]:differences.append("research_inputs_sha256")
        # Verify declared research files were registered as completed research outputs.
        pins=r["stages"]["research"]["outputs"]
        bound=all(pins.get(f["path"])==f["sha256"] for f in frozen["files"])
        if not bound:differences.append("research_output_binding")
        measured=None
        if r["canonical_complete"]:
            ledger=load(root/"project.json")
            v=ledger["stages"]["review-delivery"]["validation"]
            qa=(root/v["evidence"]).resolve()
            if not qa.is_relative_to(root) or sha(qa)!=v["evidence_sha256"]:
                raise LedgerError("stale canonical QA")
            q=json.loads(qa.read_text(encoding="utf-8"))
            if q.get("schema")!="video-creator.qa-report" or q.get("project")!=r["project"] or q.get("passed") is not True:
                raise LedgerError("canonical QA not passed")
            name=q["deliverables"]["video"]
            f=(root/name).resolve()
            pins={k:v for s in r["stages"].values() for k,v in s["outputs"].items()}
            if not f.is_relative_to(root) or pins.get(name)!=sha(f):
                raise LedgerError("unbound canonical benchmark video")
            measured=media(f)
            if measured["container_sha256"]!=pins[name]:
                raise LedgerError("canonical benchmark video changed")
            # Decode verifies actual dimensions; native scale requires separate retained render evidence.
            measured["video"].pop("frame_sha256",None)
        if verify(root,frozen)!=research or sha(root/"project.json")!=before:
            raise LedgerError("benchmark inputs changed during inspection")
        out.append(dict(host=entry["host"],project=r["project"],input_differences=differences,
                        canonical_complete=r["canonical_complete"],media=measured,report=r,
                        host_tokens=None,host_active_seconds=None,quality=None))
    if len({r["project"] for r in out})!=len(out):
        raise LedgerError("independent project IDs required")
    return dict(schema="video-creator.tp2-autonomous-comparison",version=1,contract_sha256=digest(contract),runs=out,
                missing_hosts=sorted(set(HOSTS)-set(hosts)), all_inputs_match=all(not x["input_differences"] for x in out),
                all_canonical_complete=all(x["canonical_complete"] for x in out),
                qualified=False,limitation="Read-only evidence inventory. Host labels are supplied, not attested; quality, native rendering, cost, token and time acceptance remain unqualified.")


CRITERIA=("recognizability","environment","physical-correctness","scientific-correctness","cinematography","composition",
          "lighting","materials","animation","storytelling","continuity","sound-and-narration")


def gate(value):
    return "missing" if value is None else "passed" if value is True else "failed"


def performance_summary(telemetry):
    renders=[r for r in telemetry["retained_renders"] if r["complete"]]
    def total(key):
        values=[r.get(key) for r in renders]
        return sum(values) if values and all(type(x) in (int,float) and math.isfinite(x) and x>=0 for x in values) else None
    wall,frames=total("wall_seconds"),total("frames")
    return dict(retained_render_count=len(renders),retained_render_seconds=wall,
                retained_output_frames=frames,frames_per_wall_second=frames/wall if wall and frames is not None else None,
                rendered_frames=total("rendered"),reused_frames=total("reused"),
                clean_rendered_frames=total("clean_rendered"),clean_reused_frames=total("clean_reused"),
                stage_attempts=sum(s["attempts"] for s in telemetry["stages"].values()),
                recorded_failed_attempts=sum(s["failures"] for s in telemetry["stages"].values()),
                minimum_observed_free_memory_bytes=min((r["resources"]["minObservedMemoryBytes"] for r in renders if isinstance(r.get("resources"),dict) and type(r["resources"].get("minObservedMemoryBytes")) is int),default=None),
                peak_renderer_rss_bytes=max((r["resources"]["peakRendererRssBytes"] for r in renders if isinstance(r.get("resources"),dict) and type(r["resources"].get("peakRendererRssBytes")) is int),default=None),
                capture_seconds=sum(r["performance"]["captureSeconds"] for r in renders) if renders and all(isinstance(r.get("performance"),dict) and type(r["performance"].get("captureSeconds")) in (int,float) for r in renders) else None,
                peak_process_memory_bytes=None,
                scope="retained complete renders only; excludes lost history; free system memory is not process RSS")


def quality_record(record, video_sha):
    """Recompute the shared rubric from actual retained record, not its claimed score."""
    if record.get("schema")!="video-creator.independent-review-record" or record.get("version")!=1:
        raise LedgerError("invalid independent review record")
    ratings=[record["criteria"][k]["rating"] for k in CRITERIA]
    if any(type(x) is not int or not 1<=x<=5 for x in ratings):
        raise LedgerError("invalid independent rubric ratings")
    final=record.get("finalReview") or {}
    watched=record.get("watched") or {}
    complete=all(x.get("visual")=="continuous-playback" and x.get("audio")=="listened" and
                 (x.get("inspection") or {}).get("visual")=="continuous-video" and
                 (x.get("inspection") or {}).get("audio")=="audio-playback" and
                 len((x.get("inspection") or {}).get("scope","").strip())>=12 for x in (watched,final))
    score=2*sum(ratings)/len(ratings)
    material=any(x["severity"] in ("major","blocker") for x in record["defects"])
    semantic=record.get("semanticCoverage") or {}
    eligible=(record.get("evaluationPolicy")=="clean-first-v1" and record.get("status")=="accepted" and
              record.get("verdict")=="accept" and (record.get("reviewer") or {}).get("kind") in ("owner","independent-session","external")
              and complete and final.get("videoSha256")==video_sha and not material and min(ratings)>=3 and
              semantic.get("complete") is True and type(semantic.get("total")) is int and semantic["total"]>0 and
              semantic.get("reviewed")==semantic["total"])
    return dict(score=score,ratings=dict(zip(CRITERIA,ratings)),complete_declared_inspection=complete,
                eligible=eligible,material_defects=material,reviewer=record.get("reviewer"),
                scope="declared independent review; no automated perception or identity attestation")


def host_evidence(root,entry,video_sha,project):
    """Optional external host export, explicitly declared rather than authenticated."""
    spec=entry.get("host_evidence")
    if spec is None:return None
    f=Path(spec["path"]).resolve()
    if sha(f)!=spec["sha256"]:raise LedgerError("host evidence hash mismatch")
    d=json.loads(f.read_text(encoding="utf-8-sig"))
    if d.get("schema")!="video-creator.host-measurement" or d.get("version")!=1 or d.get("host")!=entry["host"] or d.get("project")!=project or d.get("video_sha256")!=video_sha:
        raise LedgerError("host evidence identity mismatch")
    for k in ("output_tokens","active_seconds","external_paid_cost"):
        v=d.get(k)
        if v is not None and (type(v) not in (int,float) or not math.isfinite(v) or v<0 or (k=="output_tokens" and type(v) is not int)):
            raise LedgerError("invalid host measurement "+k)
    if not isinstance(d.get("measurement_scope"),str) or len(d["measurement_scope"].strip())<20:
        raise LedgerError("host measurement scope required")
    if sha(f)!=spec["sha256"]:raise LedgerError("host evidence changed")
    usage=None
    if "usage_events" in d:
        usage=usage_summary(d["usage_events"])
        if d.get("output_tokens")!=usage["output_tokens"]:
            raise LedgerError("host output tokens disagree with deduplicated event deltas")
    complete=d.get("usage_complete") is True
    if complete and (not usage or usage["output_tokens"] is None or usage["output_tokens"]<=0):
        raise LedgerError("complete usage requires measured positive output token deltas")
    return {k:d.get(k) for k in ("output_tokens","active_seconds","external_paid_cost","measurement_scope")} | {"sha256":spec["sha256"],"usage":usage,"usage_complete":complete,"provenance":"declared external host export; not authenticated"}


def acceptance_summary(rows,replay_equal):
    scores=[r["quality"]["score"] for r in rows if r.get("quality") and r["quality"]["eligible"]]
    spread=max(scores)-min(scores) if len(scores)==3 else None
    checks={"quality_spread":gate(None if spread is None else spread<=.5),"frozen_decoded_parity":gate(replay_equal)}
    for row in rows:
        checks.update({row["host"]+":"+k:v for k,v in row["checks"].items()})
    return dict(checks=checks,quality_spread=spread,
                status="failed" if "failed" in checks.values() else "incomplete" if "missing" in checks.values() else "evidence-targets-met",
                qualified=False,publication_authorized=False,
                limitation="Evidence targets only; owner must confirm actual independent execution, runtime equivalence, source accuracy, native-language listening and performance comparison. No automatic release or approval.")


def final_assessment(contract,entries,replay_manifest=None,replay_entries=None,allow_partial=False):
    from production import delivery
    from publish import inspect_package
    from render_benchmark import frozen_compare
    from fractions import Fraction
    base=benchmark_runs(contract,entries,allow_partial=allow_partial)
    rows=[]
    for entry,r in zip(entries,base["runs"]):
        root=Path(entry["project"]).resolve()
        before=sha(root/"project.json")
        q=r["report"]; media=r["media"]
        perf=performance_summary(q["telemetry"])
        checks=dict(inputs=gate(not r["input_differences"]),canonical=gate(r["canonical_complete"]))
        quality=host=None
        if media:
            ledger=load(root/"project.json")
            expected=media["container_sha256"]
            props=media["video_properties"]
            dims={"vertical":(1080,1920),"horizontal":(1920,1080),"square":(1080,1080)}[contract["effective"]["orientation"]]
            duration=media["video_timing"]["duration_ts"]
            seconds=float(Fraction(duration)) if duration is not None else None
            checks["dimensions"]=gate((props["width"],props["height"])==dims)
            checks["duration"]=gate(None if seconds is None else 54<=seconds<=66)
            checks["fps"]=gate(None if not seconds else abs(media["video"]["frames"]/seconds-contract["effective"]["fps"])<.05)
            native=[]
            for row in q["telemetry"]["retained_renders"]:
                if not row["complete"] or row["scale"]!=1:continue
                ev=json.loads((root/row["path"]).read_text(encoding="utf-8"))
                if sha(root/row["path"])!=row["sha256"]:raise LedgerError("render evidence changed")
                settings=ev["settings"]
                native.append((settings.get("width"),settings.get("height"))==dims and settings.get("fps")==contract["effective"]["fps"] and tuple(ev.get("output",[]))==dims)
            checks["native_render"]=gate(any(native) if native else None)
            review="visual/independent-review.json"
            pin=q["stages"]["review-delivery"]["outputs"].get(review)
            if pin:
                f=root/review
                if sha(f)!=pin:raise LedgerError("independent review changed")
                rec=json.loads(f.read_text(encoding="utf-8"))
                quality=quality_record(rec,expected)
                if q["policies"].get("review_integrity_policy")=="sealed-first-pass-v1":
                    from qa import artistic_review
                    qa_doc=json.loads((root/ledger["stages"]["review-delivery"]["validation"]["evidence"]).read_text(encoding="utf-8"))
                    video_path=qa_doc["deliverables"]["video"]
                    native_rows=[row for row in q["telemetry"]["retained_renders"] if row["complete"] and row["scale"]==1]
                    verified=any(artistic_review(root,row["path"],video_path).get("status")=="accepted" for row in native_rows)
                    quality["eligible"]=quality["eligible"] and verified
            checks["quality"]=gate(None if quality is None else quality["eligible"] and quality["score"]>=8)
            host=host_evidence(root,entry,expected,r["project"])
            checks["tokens"]=gate(None if not host or not host["usage_complete"] or host["output_tokens"] is None else host["output_tokens"]<150000)
            checks["paid_cost"]=gate(None if not host or host["external_paid_cost"] is None else host["external_paid_cost"]==0)
            checks["active_time"]=gate(None if not host or host["active_seconds"] is None else host["active_seconds"]>0)
            checks["retained_render_time"]=gate(None if perf["retained_render_seconds"] is None else perf["retained_render_seconds"]>0)
            package=entry.get("publication")
            if package:
                inspection=inspect_package(root,package["manifest"],package["sha256"])
                admission=delivery(root,manifest=package["manifest"])
                checks["publication"]=gate(inspection["passed"] and admission["package"]["sha256"]==package["sha256"] and admission["video_sha256"]==expected)
            else:checks["publication"]="missing"
        else:
            checks.update({k:"missing" for k in ("dimensions","duration","fps","native_render","quality","tokens","paid_cost","active_time","retained_render_time","publication")})
        if sha(root/"project.json")!=before:raise LedgerError("project changed during final assessment")
        rows.append(dict(host=entry["host"],project=r["project"],checks=checks,performance=perf,quality=quality,host_measurements=host,media=media))
    replay=None
    if bool(replay_manifest)!=bool(replay_entries):raise LedgerError("provide both replay files or neither")
    if replay_manifest:
        replay=frozen_compare(json.loads(Path(replay_manifest).read_text(encoding="utf-8-sig")),json.loads(Path(replay_entries).read_text(encoding="utf-8-sig")))
    summary=acceptance_summary(rows,None if replay is None else replay["all_decoded_av_equal"])
    if base["missing_hosts"]:
        summary["checks"]["host_coverage"]="missing"
        if summary["status"]!="failed":summary["status"]="incomplete"
    return dict(schema="video-creator.tp2-final-assessment",version=1,contract_sha256=base["contract_sha256"],runs=rows,missing_hosts=base["missing_hosts"],
                replay=None if replay is None else {k:replay[k] for k in ("input_sha256","all_decoded_av_equal","replay_execution_verified")},
                **summary)


# P10 is a one-film assessment, distinct from the three-host benchmark.
# Do not automatically approve a film, change the ledger or dispatch reviewers.
FILM_POLICIES={
    "initialization_policy":"checked-config-v1",
    "production_policy":"preview-review-v3",
    "scene_contract":"subject-neutral-v1",
    "visual_grounding_policy":"reference-grounding-v1",
    "state_artwork_policy":"state-artwork-v1",
    "plan_implementation_policy":"planned-artwork-v1",
    "prototype_policy":"window-first-v1",
    "review_policy":"independent-v1",
    "review_evidence_policy":"clean-first-v1",
    "review_integrity_policy":"sealed-first-pass-v1",
    "inspection_method_policy":"explicit-v1",
    "preview_admission_policy":"review-before-capture-v1",
}


def film_policy_check(policies):
    return {k:gate(policies.get(k)==v if k in policies else None) for k,v in FILM_POLICIES.items()}


def film_media_checks(media,effective,native,shorts=False):
    from fractions import Fraction
    dims={"vertical":(1080,1920),"horizontal":(1920,1080),"square":(1080,1080)}.get(effective.get("orientation"))
    fps=effective.get("fps")
    props=media["video_properties"]
    duration=media["video_timing"]["duration_ts"]
    seconds=float(Fraction(duration)) if duration is not None else None
    settings=native.get("settings") or {}
    return dict(dimensions=gate(dims is not None and (props["width"],props["height"])==dims),
                native_render=gate(dims is not None and native.get("failures")==[] and bool(native.get("media"))
                    and "window" not in native and "batch" not in native and settings.get("scale")==1
                    and (settings.get("width"),settings.get("height"))==dims and tuple(native.get("output",[]))==dims
                    and settings.get("fps")==fps),
                fps=gate(None if not seconds or not fps else abs(media["video"]["frames"]/seconds-fps)<.05),
                duration=gate(None if seconds is None else seconds>0),
                **({"shorts_format":gate(dims==(1080,1920) and seconds is not None and 0<seconds<=180+1/(fps or 30))}
                    if shorts else {}))


def film_status(checks):
    return "failed" if "failed" in checks.values() else "incomplete" if "missing" in checks.values() else "evidence-targets-met"


def assess_film(project,manifest=None,shorts=False,expected_commit=None):
    from production import delivery,package_identity,read_current,local,pins,verified
    from qa import artistic_review
    from render_benchmark import media as decode_media
    root=Path(project).resolve()
    before=sha(root/"project.json")
    ledger=read_current(root)
    package_identity(root,ledger)
    q=report(root)
    checks=film_policy_check(q["policies"])
    checks["canonical"]=gate(True if q["canonical_complete"] else None)
    if expected_commit is not None:
        if not re.fullmatch(r"[0-9a-f]{40}",expected_commit):
            raise LedgerError("expected commit must be a full lowercase SHA")
        checks["expected_commit"]=gate(None if not q["origin_commit"] else q["origin_commit"]==expected_commit)
    media=quality=admission=None
    missing=("dimensions","native_render","fps","duration","prototype","quality","publication")
    checks.update({k:"missing" for k in missing})
    if shorts:
        checks.update(shorts_format="missing",shorts_review_context="missing",shorts_upload_details="missing")
    if q["canonical_complete"] and manifest:
        admission=delivery(root,manifest=manifest)
        registered=pins(ledger)
        validation=ledger["stages"]["review-delivery"]["validation"]
        qa_doc=json.loads(verified(root,validation["evidence"],admission["qa_sha256"]).read_text(encoding="utf-8"))
        name=qa_doc["technical"]["checks"]["artifact:render-evidence"]["detail"]
        native=json.loads(verified(root,name,registered[name]).read_text(encoding="utf-8"))
        video=verified(root,admission["canonical_video"],admission["video_sha256"])
        media=decode_media(video)
        if media["container_sha256"]!=admission["video_sha256"]:
            raise LedgerError("decoded video differs from canonical delivery pin")
        checks.update(film_media_checks(media,q["effective"],native,shorts))
        prototype=native.get("prototypeReview") or {}
        if prototype:
            if prototype.get("policy")=="window-first-v1" and prototype.get("status")=="declared-prototype-proceed":
                for k in ("record","evidence","video"):
                    row=prototype[k]
                    verified(root,row["path"],row["sha256"])
                if ledger.get("prototype_inspection_policy") == "decoded-representative-v1":
                    inspection=prototype.get("inspection") or {}
                    if inspection.get("policy") != "decoded-representative-v1" or not inspection.get("samples"):
                        raise LedgerError("missing decoded prototype inspection evidence")
                    for row in inspection["samples"]:
                        verified(root,row["file"],row["sha256"])
                checks["prototype"]="passed"
            else:checks["prototype"]="failed"
        review="visual/independent-review.json"
        pin=q["stages"]["review-delivery"]["outputs"].get(review)
        if pin:
            rec=json.loads(verified(root,review,pin).read_text(encoding="utf-8"))
            quality=quality_record(rec,admission["video_sha256"])
            current=artistic_review(root,name,admission["canonical_video"])
            checks["quality"]=gate(quality["eligible"] and quality["score"]>=8 and current.get("status")=="accepted")
        pack=json.loads(verified(root,manifest,admission["package"]["sha256"]).read_text(encoding="utf-8"))
        checks["publication"]="passed"
        if shorts:
            row=pack["platforms"].get("youtube_shorts")
            checks["shorts_upload_details"]=gate(bool(row and row.get("upload_details") and row.get("cover") and row.get("video")))
            rp=native.get("reviewPacket") or {}
            if rp.get("packetPath") and rp.get("packetSha256"):
                packet=json.loads(verified(root,rp["packetPath"],rp["packetSha256"]).read_text(encoding="utf-8"))
                checks["shorts_review_context"]=gate(packet.get("shortFormReview") is True)
        # Read-only checks at end: reject changes during the assessment.
        verified(root,manifest,admission["package"]["sha256"])
        verified(root,admission["canonical_video"],admission["video_sha256"])
    if sha(root/"project.json")!=before:
        raise LedgerError("project changed during film assessment")
    return dict(schema="video-creator.single-film-assessment",version=1,project=q["project"],
                origin_commit=q["origin_commit"],skill_files_sha256=q["skill_files_sha256"],
                status=film_status(checks),checks=checks,quality=quality,media=media,
                delivery=admission,performance=performance_summary(q["telemetry"]),
                host_tokens=None,host_active_seconds=None,external_paid_cost=None,
                cleanup_execution_verified=None,owner_acceptance_verified=False,
                qualified=False,publication_authorized=False,
                limitation="Current single-film evidence only. Owner must watch and listen, confirm actual appearance, source accuracy, resource usage and authorized cleanup. No automatic approval or cross-host qualification.")


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    sub = ap.add_subparsers(dest="command", required=True)
    sub.add_parser("report").add_argument("project")
    f=sub.add_parser("film");f.add_argument("project");f.add_argument("--manifest");f.add_argument("--shorts",action="store_true");f.add_argument("--expected-commit")
    sub.add_parser("compare").add_argument("projects", nargs="+")
    sub.add_parser("contract").add_argument("document")
    b=sub.add_parser("benchmark");b.add_argument("contract");b.add_argument("entries");b.add_argument("--allow-partial",action="store_true")
    a=sub.add_parser("assess");a.add_argument("contract");a.add_argument("entries");a.add_argument("--replay-manifest");a.add_argument("--replay-entries");a.add_argument("--allow-partial",action="store_true")
    args = ap.parse_args()
    try:
        if args.command == "compare" and len(args.projects) < 2:
            ap.error("compare requires at least two projects")
        if args.command=="film":
            result=assess_film(args.project,args.manifest,args.shorts,args.expected_commit)
        elif args.command=="contract":
            result=benchmark_contract(json.loads(Path(args.document).read_text(encoding="utf-8-sig")))
        elif args.command=="assess":
            result=final_assessment(json.loads(Path(args.contract).read_text(encoding="utf-8-sig")),json.loads(Path(args.entries).read_text(encoding="utf-8-sig")),args.replay_manifest,args.replay_entries,allow_partial=args.allow_partial)
        elif args.command=="benchmark":
            result=benchmark_runs(json.loads(Path(args.contract).read_text(encoding="utf-8-sig")),json.loads(Path(args.entries).read_text(encoding="utf-8-sig")),allow_partial=args.allow_partial)
        else:
            result = report(args.project) if args.command == "report" else compare(args.projects)
        print(json.dumps(result, ensure_ascii=True, indent=2))
    except (LedgerError, OSError, ValueError, KeyError, TypeError) as exc:
        print(str(exc), file=sys.stderr)
        return 1
    return 1 if args.command in ("assess","film") and result["status"]!="evidence-targets-met" else 0


if __name__ == "__main__":
    sys.exit(main())

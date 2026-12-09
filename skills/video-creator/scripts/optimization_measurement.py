"""O10: read-only same-host, cross-release production comparison.

Compare real independently pinned runs, including incomplete historical
baselines. No generation, provider billing access or publication approval.
"""
import argparse
import json
import math
from pathlib import Path
import re
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import artifact_inventory as inv
from project import load, LedgerError, sha
from qualification import (report, performance_summary, quality_record, CRITERIA,
                           HOSTS, film_media_checks, film_policy_check)
from replay_inputs import verify, locate
from production_telemetry import interval

PIN = re.compile(r"[a-f0-9]{64}")
CONDITIONS = ("host", "model", "effort", "machine", "runtime", "review_method", "request_protocol")
STAGES = inv.STAGES


def pinned_document(spec):
    if not isinstance(spec, dict) or set(spec) != {"path", "sha256"} or not PIN.fullmatch(spec["sha256"]):
        raise ValueError("external document requires path and actual SHA-256")
    f = Path(spec["path"]).resolve()
    doc, digest = inv.document(f)
    if digest != spec["sha256"] or not isinstance(doc, dict):
        raise ValueError("external evidence hash mismatch")
    return doc


def finite(v):
    return v is None or type(v) in (int, float) and math.isfinite(v) and v >= 0


def nonblank(v):
    return isinstance(v, str) and 0 < len(v.strip()) <= 1000


def meters(doc, project, video_sha):
    """An explicit declaration of actual host-export deltas, not a tokenizer."""
    if (doc.get("schema") != "video-creator.optimization-usage" or doc.get("version") != 1
            or doc.get("project") != project or doc.get("video_sha256") != video_sha):
        raise ValueError("optimization usage identity mismatch")
    if type(doc.get("complete")) is not bool or not nonblank(doc.get("source")) or not nonblank(doc.get("scope")):
        raise ValueError("usage needs actual source, scope and completeness declaration")
    rows = doc.get("events")
    if not isinstance(rows, list) or not rows or len(rows) > 100000:
        raise ValueError("usage requires 1..100000 actual delta rows")
    unique = {}
    fields = ("input_tokens", "output_tokens", "cache_read_tokens", "cache_write_tokens",
              "active_seconds", "allowance_units")
    unit = doc.get("allowance_unit")
    meter = doc.get("meter")
    if unit is not None and (not nonblank(unit) or not nonblank(meter)):
        raise ValueError("allowance requires actual meter and unit")
    for row in rows:
        if not isinstance(row, dict) or not all(nonblank(row.get(k)) for k in ("session", "id")):
            raise ValueError("usage event needs stable session and event identity")
        if row.get("role") not in ("producer", "critic", "reviewer", "other") or row.get("stage") not in (*STAGES, "invocation", "other"):
            raise ValueError("usage event needs explicit role and stage")
        for k in fields:
            v = row.get(k)
            if not finite(v) or (k.endswith("_tokens") and v is not None and type(v) is not int):
                raise ValueError("invalid measured usage delta: "+k)
        if row.get("allowance_units") is not None and unit is None:
            raise ValueError("allowance value without its measured unit")
        key = (row["session"], row["id"])
        normalized = dict(role=row["role"], stage=row["stage"], **{k:row.get(k) for k in fields})
        if key in unique and unique[key] != normalized:
            raise ValueError("conflicting duplicate host event")
        unique[key] = normalized
    data = list(unique.values())
    def sums(rows):
        return {k:sum(r[k] for r in rows) if rows and all(r[k] is not None for r in rows) else None for k in fields}
    return dict(complete=doc["complete"], source=doc["source"], scope=doc["scope"],
                meter=meter, allowance_unit=unit, events=len(data), duplicate_events=len(rows)-len(data),
                totals=sums(data),
                by_stage={k:sums([r for r in data if r["stage"]==k]) for k in sorted({r["stage"] for r in data})},
                by_role={k:sums([r for r in data if r["role"]==k]) for k in sorted({r["role"] for r in data})},
                limitation="Declared host-export deltas; not authenticated. Cache counters are separate; active intervals may overlap. Never convert tokens into allowance units.")


def current_film(root, q, entry):
    """Recheck bytes/identity of the pinned-release film report, not run old code
    against the current package or manufacture a new independent observation."""
    spec = entry.get("film_report")
    if not q["canonical_complete"] or spec is None:
        return None
    film = pinned_document(spec)
    if (film.get("schema") != "video-creator.single-film-assessment" or film.get("version") != 1
            or any(film.get(k) != q[k] for k in ("project","origin_commit","skill_files_sha256"))):
        raise ValueError("film report identity mismatch")
    admission = film.get("delivery")
    if not admission:
        return None
    ledger = load(root/"project.json")
    registered = {p:h for s in q["stages"].values() for p,h in s["outputs"].items()}
    validation = ledger["stages"]["review-delivery"]["validation"]
    def checked(name, expected):
        path = locate(root, name)
        if sha(path) != expected:
            raise ValueError("changed film evidence: "+name)
        return path
    qa_path = checked(validation["evidence"], validation["evidence_sha256"])
    qa = json.loads(qa_path.read_text(encoding="utf-8"))
    name = qa["deliverables"]["video"]
    video_sha = registered[name]
    video_path = checked(name, video_sha)
    if (qa.get("schema")!="video-creator.qa-report" or qa.get("project")!=q["project"]
            or qa.get("passed") is not True or admission.get("canonical_video")!=name
            or admission.get("video_sha256")!=video_sha or admission.get("qa_sha256")!=validation["evidence_sha256"]):
        raise ValueError("film report does not match current canonical QA")
    media = film.get("media")
    if not isinstance(media, dict) or media.get("container_sha256") != video_sha:
        raise ValueError("film report lacks current decoded video identity")
    # An explicit benchmark may spend local CPU to independently decode
    # delivered media. Never run this expensive comparison per normal stage.
    from render_benchmark import media as decode_media
    actual = decode_media(video_path)
    for k in ("container_sha256","video_properties","audio_properties","video_timing","audio_timing","pcm_s32le_sha256"):
        if actual[k] != media.get(k):
            raise ValueError("current decoded film differs from report: "+k)
    for k in ("frames","pixels_sha256","timing_sha256"):
        if actual["video"][k] != media["video"].get(k):
            raise ValueError("current decoded film differs from report: "+k)
    native_name = qa["technical"]["checks"]["artifact:render-evidence"]["detail"]
    native = json.loads(checked(native_name, registered[native_name]).read_text(encoding="utf-8"))
    checks = film_media_checks(actual,q["effective"],native,entry.get("shorts",False))
    quality = None
    review_name = "visual/independent-review.json"
    if review_name in q["stages"]["review-delivery"]["outputs"]:
        record = json.loads(checked(review_name,registered[review_name]).read_text(encoding="utf-8"))
        quality = quality_record(record,video_sha)
        if film.get("quality") != quality:
            raise ValueError("film report quality differs from current record")
        # Current independent review validator is read-only and does not
        # require installing the old package over the candidate.
        from qa import artistic_review
        checks["quality"] = "passed" if quality["eligible"] and quality["score"] >= 8 and artistic_review(root,native_name,name).get("status")=="accepted" else "failed"
    else:
        checks["quality"]="missing"
    package = admission.get("package")
    if package:
        manifest = checked(package["path"],package["sha256"])
        doc = json.loads(manifest.read_text(encoding="utf-8"))
        if (doc.get("schema")!="video-creator.publication-package" or doc.get("version")!=1
                or doc.get("project")!=q["project"] or doc.get("canonical_sha256")!=video_sha
                or doc.get("canonical_qa_sha256")!=validation["evidence_sha256"] or doc.get("derivative_checks")!="passed"):
            raise ValueError("stale publication package")
        for row in doc["files"]:
            if Path(row["file"]).name != row["file"]:
                raise ValueError("unsafe publication filename")
            path = checked((manifest.parent.relative_to(root)/row["file"]).as_posix(),row["sha256"])
            if path.stat().st_size != row["bytes"]:
                raise ValueError("publication size changed")
    prototype=native.get("prototypeReview") or {}
    checks["prototype"]="missing"
    if prototype:
        checks["prototype"]="failed"
        if prototype.get("policy")=="window-first-v1" and prototype.get("status")=="declared-prototype-proceed":
            for key in ("record","evidence","video"):
                row=prototype[key]
                checked(row["path"],row["sha256"])
            checks["prototype"]="passed"
    report_checks = film.get("checks",{})
    required = set(film_policy_check(q["policies"])) | {"canonical","dimensions","native_render","fps","duration","prototype","quality","publication"}
    if entry.get("shorts",False):
        required |= {"shorts_format","shorts_review_context","shorts_upload_details"}
    eligible = (film.get("status")=="evidence-targets-met" and package is not None and required <= report_checks.keys()
                and all(v=="passed" for v in report_checks.values()) and all(v=="passed" for v in checks.values())
                and all(v=="passed" for v in film_policy_check(q["policies"]).values()))
    checked(name,video_sha)
    return dict(video=name,video_sha256=video_sha,film_report_sha256=spec["sha256"],
                status=film.get("status"),eligible=eligible,quality=quality,
                dimensions=media["video_properties"],duration=media["video_timing"]["duration_ts"],
                frames=media["video"]["frames"],report_checks=report_checks,rechecked=checks,
                limitation="Pinned-release film report, fresh decoded media and current hashes/records, not a new playback or authentication of reviewer identity.")


def collect_run(entry, frozen):
    root = Path(entry["project"]).resolve()
    before = sha(root/"project.json")
    q = report(root)
    if not isinstance(entry.get("conditions"),dict) or set(entry["conditions"])!=set(CONDITIONS) or not all(nonblank(v) for v in entry["conditions"].values()) or entry["conditions"]["host"] not in HOSTS:
        raise ValueError("explicit comparable run conditions required")
    if type(entry.get("shorts",False)) is not bool:
        raise ValueError("shorts must be boolean")
    research = verify(root,frozen) if frozen else None
    if research and (research["roles_present"]!=["research"] or
                     any(q["stages"]["research"]["outputs"].get(f["path"])!=f["sha256"] for f in frozen["files"])):
        raise ValueError("frozen research must match registered research outputs")
    film = current_film(root,q,entry)
    host = meters(pinned_document(entry["usage"]),q["project"],film["video_sha256"] if film else None) if entry.get("usage") else None
    snapshot = inv.inventory(root)
    dup = inv.duplicate_report(snapshot,limit=1)
    # Historical count is retained evidence only; no inference from names.
    reviews = []
    for f in snapshot["files"]:
        if re.fullmatch(r"visual/review-records/[a-f0-9]{64}\.json",f["path"]) and f["path"].split("/")[-1][:-5]==f["sha256"]:
            record, pin = inv.document(root/f["path"])
            if pin!=f["sha256"]:
                raise ValueError("review snapshot changed during measurement")
            if isinstance(record,dict) and record.get("schema")=="video-creator.independent-review-record" and record.get("version")==1:
                reviews.append(f)
    events = q["telemetry"]["attempts"]
    stamps = [r.get("started") for r in events if r.get("started")]
    ends = [r.get("finished") for r in events if r.get("finished")]
    elapsed = interval(min(stamps),max(ends)) if stamps and ends and all(r.get("finished") for r in events) else None
    if snapshot["ledger_sha256"]!=before or sha(root/"project.json")!=before or research and verify(root,frozen)!=research:
        raise ValueError("project or research changed during measurement")
    return dict(project=q["project"],origin_commit=q["origin_commit"],skill_files_sha256=q["skill_files_sha256"],
                topic_sha256=q["topic_sha256"],effective=q["effective"],policies=q["policies"],
                conditions=entry["conditions"],shorts=entry.get("shorts",False),research=research,
                canonical_complete=q["canonical_complete"],film=film,usage=host,ledger_elapsed_seconds=elapsed,
                stages=q["telemetry"]["stages"],performance=performance_summary(q["telemetry"]),
                retained_review_snapshots=len(reviews),storage=dict(logical_bytes=snapshot["total_bytes"],
                  duplicate_logical_bytes=dup["duplicate_logical_bytes"],issues=len(snapshot["issues"]),excluded=len(snapshot["excluded"])),
                limitation="Retained ledger, render, review and inventory only. Idle time may be included; overwritten history and unlogged model operations are unknown.")


def delta(a,b):
    if a is None or b is None:
        return dict(baseline=a,candidate=b,change=None,percent_change=None)
    return dict(baseline=a,candidate=b,change=b-a,percent_change=100*(b-a)/a if a else None)


def compare_runs(a,b):
    mismatch=[k for k in ("topic_sha256","effective","policies","conditions","shorts") if a[k]!=b[k]]
    if not a["research"] or not b["research"] or a["research"]["input_sha256"]!=b["research"]["input_sha256"]:
        mismatch.append("frozen_research")
    if not a["origin_commit"] or not b["origin_commit"] or a["origin_commit"]==b["origin_commit"] or a["skill_files_sha256"]==b["skill_files_sha256"]:
        mismatch.append("distinct_pinned_releases")
    comparable=not mismatch
    af,bf=a["film"],b["film"]
    complete=bool(af and bf and af["eligible"] and bf["eligible"])
    rating_delta=None
    if complete:
        rating_delta={k:bf["quality"]["ratings"][k]-af["quality"]["ratings"][k] for k in CRITERIA}
    quality_status=("unmatched" if not comparable else "incomplete" if not complete else
                    "rating-regression-observed" if any(v<0 for v in rating_delta.values()) else
                    "ratings-maintained-or-improved")
    au,bu=a["usage"],b["usage"]
    usage_match=bool(comparable and complete and au and bu and au["complete"] and bu["complete"]
                     and au["source"]==bu["source"] and au["scope"]==bu["scope"])
    usage_delta={}
    if usage_match:
        for k in au["totals"]:
            if k=="allowance_units" and (not au["allowance_unit"] or au["allowance_unit"]!=bu["allowance_unit"] or au["meter"]!=bu["meter"]):
                continue
            usage_delta[k]=delta(au["totals"][k],bu["totals"][k])
    measured_usage=any(v["baseline"] is not None and v["candidate"] is not None for v in usage_delta.values())
    return dict(schema="video-creator.optimization-comparison",version=1,matched_conditions=comparable,
                mismatches=mismatch,both_films_eligible=complete,quality_status=quality_status,
                rating_changes=rating_delta,score_change=delta(af["quality"]["score"],bf["quality"]["score"]) if complete else None,
                full_usage_comparable=usage_match and measured_usage,usage_changes=usage_delta,
                measured_usage_metrics=[k for k,v in usage_delta.items() if v["baseline"] is not None and v["candidate"] is not None],
                retained_metrics={k:delta(a["performance"][k],b["performance"][k]) for k in
                    ("stage_attempts","recorded_failed_attempts","retained_render_seconds","rendered_frames","reused_frames","capture_seconds")},
                ledger_elapsed=delta(a["ledger_elapsed_seconds"],b["ledger_elapsed_seconds"]),
                retained_reviews=delta(a["retained_review_snapshots"],b["retained_review_snapshots"]),
                retained_storage=delta(a["storage"]["logical_bytes"],b["storage"]["logical_bytes"]) if not any(r["storage"]["issues"] or r["storage"]["excluded"] for r in (a,b)) else None,
                baseline=a,candidate=b,qualified=False,publication_authorized=False,
                limitation="One declared matched pair is not causal proof or an owner artistic verdict. Retained metrics are descriptive, not total workload. Storage excludes inventory exclusions and is sensitive to cleanup timing. No fixed saving target; investigate any quality regression before adoption. Unknown or unmatched usage cannot establish savings.")


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("comparison",help="JSON with baseline, candidate and optional pinned common research manifest")
    args=ap.parse_args()
    try:
        doc,_=inv.document(Path(args.comparison).resolve())
        if doc.get("schema")!="video-creator.optimization-pair" or doc.get("version")!=1:
            raise ValueError("expected optimization-pair v1")
        a,b=doc["baseline"],doc["candidate"]
        x,y=Path(a["project"]).resolve(),Path(b["project"]).resolve()
        if x.is_relative_to(y) or y.is_relative_to(x):
            raise ValueError("distinct nonnested project roots required")
        frozen=pinned_document(doc["research"]) if doc.get("research") else None
        old,new=collect_run(a,frozen),collect_run(b,frozen)
        if old["project"]==new["project"]:
            raise ValueError("independent project IDs required")
        print(json.dumps(compare_runs(old,new),ensure_ascii=True,indent=2,allow_nan=False))
        return 0
    except (OSError,ValueError,KeyError,TypeError,AttributeError,LedgerError) as exc:
        print("optimization comparison refused: "+str(exc),file=sys.stderr)
        return 1


if __name__=="__main__":
    raise SystemExit(main())

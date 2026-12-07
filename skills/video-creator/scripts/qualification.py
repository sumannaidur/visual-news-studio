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
from production_telemetry import collect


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


def benchmark_runs(contract, entries):
    from replay_inputs import verify
    from render_benchmark import media
    contract=benchmark_contract(contract)
    if not isinstance(entries,list) or len(entries)!=3 or {r.get("host") for r in entries}!=set(HOSTS):
        raise LedgerError("exactly one entry per Claude, Codex and Antigravity required")
    roots=[Path(r["project"]).resolve() for r in entries]
    if len(set(roots))!=3 or any(a.is_relative_to(b) for a in roots for b in roots if a!=b):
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
    if len({r["project"] for r in out})!=3:
        raise LedgerError("independent project IDs required")
    return dict(schema="video-creator.tp2-autonomous-comparison",version=1,contract_sha256=digest(contract),runs=out,
                all_inputs_match=all(not x["input_differences"] for x in out),
                all_canonical_complete=all(x["canonical_complete"] for x in out),
                qualified=False,limitation="Read-only evidence inventory. Host labels are supplied, not attested; quality, native rendering, cost, token and time acceptance remain unqualified.")


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    sub = ap.add_subparsers(dest="command", required=True)
    sub.add_parser("report").add_argument("project")
    sub.add_parser("compare").add_argument("projects", nargs="+")
    sub.add_parser("contract").add_argument("document")
    b=sub.add_parser("benchmark");b.add_argument("contract");b.add_argument("entries")
    args = ap.parse_args()
    try:
        if args.command == "compare" and len(args.projects) < 2:
            ap.error("compare requires at least two projects")
        if args.command=="contract":
            result=benchmark_contract(json.loads(Path(args.document).read_text(encoding="utf-8-sig")))
        elif args.command=="benchmark":
            result=benchmark_runs(json.loads(Path(args.contract).read_text(encoding="utf-8-sig")),json.loads(Path(args.entries).read_text(encoding="utf-8-sig")))
        else:
            result = report(args.project) if args.command == "report" else compare(args.projects)
        print(json.dumps(result, ensure_ascii=True, indent=2))
    except (LedgerError, OSError, ValueError, KeyError, TypeError) as exc:
        print(str(exc), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())

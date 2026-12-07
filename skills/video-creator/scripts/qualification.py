"""Read-only cross-host qualification report. No generation or approval."""
import argparse
import json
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


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    sub = ap.add_subparsers(dest="command", required=True)
    sub.add_parser("report").add_argument("project")
    sub.add_parser("compare").add_argument("projects", nargs="+")
    args = ap.parse_args()
    try:
        if args.command == "compare" and len(args.projects) < 2:
            ap.error("compare requires at least two projects")
        result = report(args.project) if args.command == "report" else compare(args.projects)
        print(json.dumps(result, ensure_ascii=True, indent=2))
    except (LedgerError, OSError, ValueError, KeyError, TypeError) as exc:
        print(str(exc), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())

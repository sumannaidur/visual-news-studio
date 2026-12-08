"""Common production navigation, delivery admission and exact missing-artifact recovery.
Uses existing project/QA contracts. Does not generate creative content or approve publication.
"""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import time
import sys
import tempfile

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from project import (Project, STAGES, LedgerError, load, reconcile, next_stage,
                     sha, skill_provenance, PACKAGE, main as ledger_main)
from path_budget import assess
from production_telemetry import import_usage, number


def local(root, name):
    if not isinstance(name, str) or not name or Path(name).is_absolute():
        raise LedgerError("expected a project-relative artifact path")
    path = (root / name).resolve()
    if not path.is_relative_to(root) or path.relative_to(root).as_posix() != name:
        raise LedgerError("noncanonical artifact path: " + name)
    return path


def pins(data):
    result = {}
    for stage in data["stages"].values():
        if stage["state"] != "completed":
            continue
        rows = [(o["path"], o["sha256"]) for o in stage["outputs"]]
        v = stage.get("validation") or {}
        rows.append((v["evidence"], v["evidence_sha256"]))
        for name, digest in rows:
            if name in result and result[name] != digest:
                raise LedgerError("conflicting artifact pins: " + name)
            result[name] = digest
    return result


def verified(root, name, expected):
    f = local(root, name)
    if not f.is_file() or sha(f) != expected:
        raise LedgerError("missing or changed artifact: " + name)
    return f


def read_current(root):
    data = load(root / "project.json")
    for name in pins(data):
        local(root, name)
    reconcile(data, root)
    return data


def package_identity(root, data):
    pin = data["skill_provenance"]
    saved = json.loads(verified(root, pin["path"], pin["sha256"]).read_text(encoding="utf-8"))
    actual = skill_provenance(PACKAGE)
    if saved["files_sha256"] != actual["files_sha256"] or saved["files"] != actual["files"]:
        raise LedgerError("installed skill differs from project-pinned package; use pinned release or explicit revision")
    verified(root, data["topic"]["path"], data["topic"]["sha256"])


def navigation(root):
    data = read_current(root)
    package_identity(root, data)
    nxt = next_stage(data, root)
    stage = nxt["stage"]
    state = ("delivery-check-required" if stage is None else
             "blocked" if not nxt["resumable"] else
             "inspect-worker-before-resume" if nxt["state"] == "running" else
             "ready-to-enter")
    return dict(schema="video-creator.production-navigation", version=1,
                project=data["id"], state=state, next=nxt,
                stage_attempts={k: v["attempts"] for k,v in data["stages"].items()},
                path_budget=assess(root),
                limitation="navigation does not establish worker liveness or creative acceptance")


STAGE_GUIDES = {
    "research": ("research.md", "narrative.md"),
    "script": ("narrative.md", "research.md"),
    "narration": ("narration.md", "captions.md"),
    "creative-plan": ("creative-direction.md", "scene-first.md"),
    "visual-production": ("visual-production.md", "rendering.md"),
    "sound": ("sound-design.md",),
    "review-delivery": ("quality-review.md", "audience-publishing.md"),
}


def handoff(root):
    """Compact reconciled stage context; paths are an index, not a substitute for inspection."""
    data = read_current(root)
    package_identity(root, data)
    nxt = next_stage(data, root)
    name = nxt["stage"]
    upstream = []
    for stage in nxt.get("reuse", []):
        row = data["stages"][stage]
        validation = row.get("validation") or {}
        upstream.append(dict(stage=stage, outputs=[o["path"] for o in row["outputs"]],
                             evidence=validation.get("evidence")))
    return dict(schema="video-creator.stage-handoff", version=1, project=data["id"], next=nxt,
                effective=data["config"]["effective"], topic=data["topic"]["path"],
                guides=["references/"+x for x in STAGE_GUIDES.get(name, ())],
                upstream=upstream, current_attempt=data["stages"][name]["attempts"] if name else None,
                limitation="Index of verified upstream artifacts and current stage only; inspect relevant original evidence and running workers; no creative approval or automatic repair.")


def enter(root):
    nav = navigation(root)
    if not nav["path_budget"]["passed"]:
        raise LedgerError("Windows portable path budget exceeded; use a shorter real workspace")
    if nav["state"] != "ready-to-enter" or nav["next"]["state"] != "pending":
        raise LedgerError("enter only starts the earliest pending stage; inspect recovery or explicit restart for other states")
    # Existing ledger validates dependencies and owns the write lock.
    return ledger_main(["ensure", str(root), nav["next"]["stage"]])


def delivery(root, manifest=None, no_package_reason=None):
    data = read_current(root)
    package_identity(root, data)
    if not data.get("production_policy") or data.get("scene_contract") != "subject-neutral-v1":
        raise LedgerError("subject-neutral canonical production required")
    if any(s["state"] != "completed" for s in data["stages"].values()):
        raise LedgerError("all seven canonical stages must be completed")
    registered = pins(data)
    v = data["stages"]["review-delivery"]["validation"]
    qa = verified(root, v["evidence"], v["evidence_sha256"])
    report = json.loads(qa.read_text(encoding="utf-8"))
    technical = report.get("technical") or {}
    checks = technical.get("checks") or {}
    required = {"stage:"+n for n in STAGES if n != "review-delivery"} | {
        "final-video", "visual-preflight", "render-media-checks", "production-preview-review",
        "captions", "audio-mix", "narration-sync", "narration-timeline",
        "artifact:video", "artifact:render-evidence", "artifact:preflight", "artifact:mix-evidence"}
    if (report.get("schema") != "video-creator.qa-report" or report.get("version") != 1
        or report.get("project") != data["id"] or report.get("config_sha256") != data["config"]["sha256"]
        or report.get("passed") is not True or technical.get("status") != "passed"
        or technical.get("blocking") != [] or not required <= checks.keys()
        or any(c.get("status") != "passed" for c in checks.values())):
        raise LedgerError("current canonical QA with mandatory passing checks required")
    video = report["deliverables"]["video"]
    if video not in registered:
        raise LedgerError("canonical video is not registered")
    verified(root, video, registered[video])
    for name in report["deliverables"].get("subtitles", []):
        if name not in registered:
            raise LedgerError("subtitle not registered: " + name)
        verified(root, name, registered[name])
    if bool(manifest) == bool(no_package_reason):
        raise LedgerError("provide exactly one package manifest or explicit no-package reason")
    package = None
    if manifest:
        m = local(root, manifest)
        doc = json.loads(m.read_text(encoding="utf-8"))
        if (doc.get("schema") != "video-creator.publication-package" or doc.get("version") != 1
            or doc.get("project") != data["id"] or doc.get("canonical_video") != video
            or doc.get("canonical_sha256") != registered[video]
            or doc.get("canonical_qa_sha256") != v["evidence_sha256"]
            or doc.get("derivative_checks") != "passed" or doc.get("uploaded") is not False):
            raise LedgerError("publication package does not match canonical delivery")
        seen = set()
        for row in doc["files"]:
            name = row["file"]
            if not isinstance(name, str) or Path(name).name != name or name in seen:
                raise LedgerError("invalid publication inventory")
            seen.add(name)
            f = verified(root, (m.parent.relative_to(root) / name).as_posix(), row["sha256"])
            if f.stat().st_size != row["bytes"]:
                raise LedgerError("publication artifact size differs: " + name)
        if not doc["platforms"] or doc["shared_video"] not in seen:
            raise LedgerError("publication inventory incomplete")
        for row in doc["platforms"].values():
            for name in [row["video"], row["copy"], row["cover"], *row["subtitles"]]:
                if name not in seen:
                    raise LedgerError("publication artifact not inventoried: " + name)
        package = dict(path=manifest, sha256=sha(m), platforms=sorted(doc["platforms"]))
    elif len(no_package_reason.strip()) < 12:
        raise LedgerError("record the explicit owner decision declining packaging")
    return dict(schema="video-creator.delivery-admission", version=1, project=data["id"],
                canonical_video=video, video_sha256=registered[video], qa_sha256=v["evidence_sha256"],
                package=package, package_declined_reason=no_package_reason,
                status="canonical-candidate", artistic_review=report.get("artistic_review"),
                human_review=data["approvals"]["human_review"]["status"],
                publication_authorized=False,
                limitation="integrity admission only; does not replay media QA, prove host invocation, verify owner statements or grant approval")


def recover(root, name, source):
    # Must be offline: ledger lock is not a lock on external renderers or arbitrary shell commands.
    with Project(root) as p:
        package_identity(root, p.data)
        expected = pins(p.data).get(name)
        if not expected:
            raise LedgerError("artifact must have a retained completed-stage pin; no recovery of invalidated pins")
        dest = local(root, name)
        if dest.exists() or dest.is_symlink():
            raise LedgerError("recovery never overwrites an existing artifact")
        source = Path(source).resolve()
        if not source.is_file() or sha(source) != expected:
            raise LedgerError("recovery source does not match original pin")
        if not dest.parent.is_dir():
            raise LedgerError("original artifact parent must exist")
        fd, tmp = tempfile.mkstemp(prefix=".recover-", dir=dest.parent)
        try:
            with os.fdopen(fd, "wb") as out, source.open("rb") as inp:
                shutil.copyfileobj(inp, out, 1024 * 1024)
                out.flush()
                os.fsync(out.fileno())
            if sha(tmp) != expected:
                raise LedgerError("recovery copy hash differs")
            # Atomic no-overwrite publication on filesystems supporting hard links.
            os.link(tmp, dest)
        finally:
            Path(tmp).unlink(missing_ok=True)
        return dict(schema="video-creator.artifact-recovery", version=1, path=name,
                    sha256=expected, restored=True, ledger_changed=False,
                    limitation="exact byte restoration only; run normal reconciliation before delivery; no approval restored or granted")


# Allowlisted arguments only; no arbitrary executable or shell evaluation.
VISUAL_VALUES = {"topic", "timeline", "plan", "style", "locale", "font", "width", "height", "fps",
                 "quality", "crf", "scale", "captions", "action-checks", "chrome",
                 "options", "encode-threads", "min-free-memory-mib", "min-free-disk-mib"}
VISUAL_FLAGS = {"no-captions", "paired-clean"}


def visual_commands(root, config, out, previous=None):
    """Construct one current preview run with the identical preflight/render arguments."""
    if not isinstance(config, dict) or set(config) - VISUAL_VALUES - VISUAL_FLAGS:
        raise LedgerError("unknown or prohibited preview option")
    for key in ("topic", "timeline", "plan", "style", "scale", "fps", "width", "height"):
        if key not in config:
            raise LedgerError("preview configuration missing " + key)
    if type(config["scale"]) not in (int, float) or not 0 < config["scale"] < 1:
        raise LedgerError("preview scale must be below 1")
    for key in ("topic", "timeline", "plan", "captions", "action-checks"):
        if key in config and not local(root, config[key]).is_file():
            raise LedgerError("missing preview input " + key)
    target = local(root, out)
    if previous:
        source = local(root, previous)
        if not source.is_dir() or source == target or source.is_relative_to(target) or target.is_relative_to(source):
            raise LedgerError("previous preview must be a distinct existing directory")
        if config["style"] != "adaptive-hybrid":
            raise LedgerError("revision reuse is only experimental Adaptive Hybrid")
    shared = ["--project", str(root)]
    for key, value in sorted(config.items()):
        if key in VISUAL_FLAGS:
            if type(value) is not bool:
                raise LedgerError("preview flag must be boolean")
            if value and key != "paired-clean":
                shared.append("--" + key)
            continue
        if key == "options":
            value = json.dumps(value, separators=(",", ":"))
        if type(value) not in (str, int, float) or isinstance(value, str) and (not value or value.startswith("--")):
            raise LedgerError("invalid preview argument " + key)
        shared.extend(["--" + key, str(value)])
    pre = ["node", str(PACKAGE / "scripts/preflight.mjs"), *shared, "--out", str(target / "preflight")]
    render = ["node", str(PACKAGE / "scripts/render.mjs"), *shared, "--out", str(target),
              "--preflight", str(target / "preflight/preflight.json")]
    if config.get("paired-clean"):
        render.append("--paired-clean")
    if previous:
        render.extend(["--reuse-from", previous, "--reuse-revision"])
    return pre, render


def preview(root, config_path, out, previous=None):
    data = read_current(root)
    package_identity(root, data)
    stage = next_stage(data, root)
    if stage.get("stage") != "visual-production" or stage.get("state") != "running":
        raise LedgerError("preview requires current running visual-production stage; inspect active workers first")
    cfg = json.loads(local(root, config_path).read_text(encoding="utf-8"))
    pre, render = visual_commands(root, cfg, out, previous)
    target = local(root, out)
    target.mkdir(parents=True, exist_ok=True)
    # No stage completion, review generation or approval is automated here.
    timings = []
    for label, argv in (("preflight", pre), ("render", render)):
        started = time.monotonic()
        result = subprocess.run(argv, cwd=root, capture_output=True, text=True, encoding="utf-8", errors="replace")
        timings.append(dict(operation=label, exit_code=result.returncode, wall_seconds=round(time.monotonic()-started, 3)))
        for stream, content in (("stdout", result.stdout), ("stderr", result.stderr)):
            (target / (label+"-"+stream+".log")).write_text(content, encoding="utf-8")
        if result.returncode:
            raise LedgerError(label+" failed (exit "+str(result.returncode)+"); see "+out+"/"+label+"-stderr.log: "+result.stderr[-1200:])
    evidence = local(root, out+"/video-evidence.json")
    ev = json.loads(evidence.read_text(encoding="utf-8"))
    video = local(root, out+"/video.mp4")
    if ev.get("failures") != [] or ev.get("window") is not None or ev.get("batch") is not None or ev.get("media", {}).get("sha256") != sha(video):
        raise LedgerError("preview output is incomplete or changed")
    return dict(schema="video-creator.preview-operation",version=1,video=out+"/video.mp4",
                evidence=out+"/video-evidence.json",evidence_sha256=sha(evidence),timings=timings,
                next="Inspect actual preview, build current independent packet and repair as needed. Stage remains running.")


def usage(root, inventory, host, scope, complete, video=None, cost=None):
    data = read_current(root)
    package_identity(root, data)
    rows = json.loads(local(root, inventory).read_text(encoding="utf-8"))
    # Explicit exports may live outside the project. No search of unrelated
    # conversations or transcript directories; never copy transcript text.
    report = import_usage(host, rows, scope, complete)
    if video is None:
        return report
    if cost is not None and number(cost) is None:
        raise LedgerError("invalid declared external cost")
    registered = pins(data)
    if data["stages"]["sound"]["state"] != "completed" or video not in {x["path"] for x in data["stages"]["sound"]["outputs"]} or video not in registered:
        raise LedgerError("host measurement must bind completed sound output")
    verified(root, video, registered[video])
    if report["output_tokens"] != report["measured_subset"]["output_tokens"]:
        raise LedgerError("missing response identities prevent a host measurement; retain the diagnostic usage report instead")
    return dict(schema="video-creator.host-measurement",version=1,host=host,project=data["id"],video_sha256=registered[video],
                output_tokens=report["output_tokens"],active_seconds=None,external_paid_cost=cost,
                measurement_scope=scope,usage_complete=report["usage_complete"],usage_events=report["usage_events"],
                transcript_sources=report["sources"],limitation=report["limitation"])


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    sub = ap.add_subparsers(dest="command", required=True)
    for name in ("next", "handoff", "enter", "delivery", "recover", "preview", "usage"):
        parser = sub.add_parser(name)
        parser.add_argument("project")
        if name == "delivery":
            parser.add_argument("--manifest")
            parser.add_argument("--no-package-reason")
        if name == "preview":
            parser.add_argument("--config", required=True)
            parser.add_argument("--out", required=True)
            parser.add_argument("--previous")
        if name == "usage":
            parser.add_argument("--inventory", required=True)
            parser.add_argument("--host", choices=("claude", "antigravity"), required=True)
            parser.add_argument("--scope", required=True)
            parser.add_argument("--declare-complete", action="store_true")
            parser.add_argument("--video")
            parser.add_argument("--external-paid-cost", type=float)
        if name == "recover":
            parser.add_argument("--artifact", required=True)
            parser.add_argument("--source", required=True)
            parser.add_argument("--offline", action="store_true", required=True)
    a = ap.parse_args()
    root = Path(a.project).resolve()
    try:
        if a.command == "next":
            result = navigation(root)
        elif a.command == "handoff":
            result = handoff(root)
        elif a.command == "enter":
            result = enter(root)
        elif a.command == "delivery":
            result = delivery(root, a.manifest, a.no_package_reason)
        elif a.command == "preview":
            result = preview(root, a.config, a.out, a.previous)
        elif a.command == "usage":
            result = usage(root, a.inventory, a.host, a.scope, a.declare_complete, a.video, a.external_paid_cost)
        else:
            result = recover(root, a.artifact, a.source)
        print(json.dumps(result, ensure_ascii=True, indent=2))
    except (LedgerError, OSError, ValueError, KeyError, TypeError, AttributeError) as exc:
        print("[production] " + str(exc), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())

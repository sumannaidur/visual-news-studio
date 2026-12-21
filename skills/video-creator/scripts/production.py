"""Common production navigation, delivery admission and exact missing-artifact recovery.
Uses existing project/QA contracts. Does not generate creative content or approve publication.
"""
import argparse
from collections import Counter
import json
import os
from pathlib import Path
import shutil
import sys
import tempfile

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from project import (Project, STAGES, LedgerError, load, reconcile, next_stage,
                     sha, skill_provenance, PACKAGE, main as ledger_main)
from path_budget import assess


PROJECT_STORAGE_TARGET_BYTES = 50_000_000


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
    "research": ("research.md", "narrative.md", "audience-publishing.md"),
    "script": ("narrative.md", "research.md", "audience-publishing.md"),
    "narration": ("narration.md", "captions.md"),
    "creative-plan": ("creative-direction.md", "scene-first.md"),
    "visual-production": ("visual-production.md", "rendering.md", "audience-publishing.md"),
    "sound": ("sound-design.md",),
    "review-delivery": ("quality-review.md", "audience-publishing.md"),
}


def delivery_status(root, data):
    pending = [name for name in STAGES if data["stages"][name]["state"] != "completed"]
    status = dict(state="blocked" if pending else "admission-required", remaining=pending)
    if pending:
        # Only inspect names at likely output locations. Never read or delete stray media.
        found = []
        for folder in (root, root / "publication"):
            if folder.is_symlink() or not folder.is_dir():
                continue
            for path in folder.iterdir():
                if path.suffix.lower() == ".mp4" and path.is_file():
                    found.append(path.relative_to(root).as_posix())
                    if len(found) == 4:
                        break
            if len(found) == 4:
                break
        if found:
            status.update(unverified_media=found, warning="Standalone files do not clear delivery. Preserve them and resume the first incomplete stage.")
    return status


def narration_reuse(root, data):
    row = data["stages"]["narration"]
    if row["state"] != "completed":
        return None
    v = row["validation"]
    report = json.loads(verified(root, v["evidence"], v["evidence_sha256"]).read_text(encoding="utf-8"))
    segments = report.get("segments")
    if isinstance(segments, list) and segments and all(isinstance(s, dict) and type(s.get("reused")) is bool for s in segments):
        return dict(segments=len(segments), reused=sum(s["reused"] for s in segments))
    return None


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
    extras = dict(delivery=delivery_status(root, data))
    if name == "creative-plan":
        extras["action"] = "Use plan.py with the verified narration timeline. Prove the hardest action and setting before full capture. Stop on a blocker instead of building a separate renderer."
    if data["config"]["effective"].get("economy"):
        extras["economy"] = dict(retries={k:row["attempts"]-1 for k,row in data["stages"].items() if row["attempts"]>1},
                                 plan_requests=sum(e.get("event")=="plan-review-request" for e in data["history"]),
                                 narration=narration_reuse(root, data), host_tokens=None, scope="Latest narration pass and stage retries. Billing unknown.")
    return dict(**extras, schema="video-creator.stage-handoff", version=1, project=data["id"], next=nxt,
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
    status = delivery_status(root, data)
    if status["remaining"]:
        raise LedgerError("all seven canonical stages must be completed. Resume at " + status["remaining"][0])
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
        from publish import check_master_size
        for platform, row in doc["platforms"].items():
            if row["video"] != doc["shared_video"]:
                raise LedgerError("platform video differs from checked master")
            try:
                check_master_size(m.parent / row["video"], [platform])
            except ValueError as exc:
                raise LedgerError(str(exc)) from exc
            for name in [row["video"], row["copy"], row["cover"], *row["subtitles"],
                         *([row["thumbnail"]] if row.get("thumbnail") else []),
                         *([row["upload_details"]] if row.get("upload_details") else []),
                         *([row["notes"]] if row.get("notes") else [])]:
                if name not in seen:
                    raise LedgerError("publication artifact not inventoried: " + name)
        if doc.get("posting_plan") and doc["posting_plan"] not in seen:
            raise LedgerError("posting plan not inventoried")
        package = dict(path=manifest, sha256=sha(m), platforms=sorted(doc["platforms"]),
                       posting_plan=(m.parent.relative_to(root)/doc["posting_plan"]).as_posix() if doc.get("posting_plan") else None,
                       posting_advice=doc.get("posting_advice"),
                       cover_status={k: {"status": row.get("cover_status", "made" if row.get("thumbnail") else "not-made"),
                                         "reason": row.get("cover_reason")} for k,row in doc["platforms"].items()})
    elif len(no_package_reason.strip()) < 12:
        raise LedgerError("record the explicit owner decision declining packaging")
    return dict(schema="video-creator.delivery-admission", version=1, project=data["id"],
                canonical_video=video, video_sha256=registered[video], qa_sha256=v["evidence_sha256"],
                package=package, package_declined_reason=no_package_reason,
                status="canonical-candidate", artistic_review=report.get("artistic_review"),
                human_review=data["approvals"]["human_review"]["status"],
                publication_authorized=False,
                limitation="integrity admission only; does not replay media QA, prove host invocation, verify owner statements or grant approval")


def checkpoint_release(root, admission, snapshot):
    """Discover only QA-supported, ledger-owned, full-range frame groups; no mutation."""
    from cleanup_plan import pin, inv
    data=load(root/"project.json")
    qa_path=data["stages"]["review-delivery"]["validation"]["evidence"]
    report=json.loads(verified(root,qa_path,admission["qa_sha256"]).read_text(encoding="utf-8"))
    files={f["path"]:f for f in snapshot["files"]}
    groups=[]
    for name in sorted(set(report["deliverables"].get("supporting",[]))):
        row=files.get(name)
        if not row or not name.endswith("/video-evidence.json") or not any(
            r["stage"]=="visual-production" and r["source"] in ("ledger.output","ledger.validation") for r in row["references"]):
            continue
        ev,_=inv.document(root/name)
        directory=(Path(name).parent/"frames").as_posix()
        manifest=files.get(directory+"/manifest.json");journal=files.get(directory+"/frames.jsonl")
        if not manifest or not journal or ev.get("window") is not None or ev.get("failures")!=[]:
            continue
        config=(ev.get("checkpoint") or {}).get("configHash")
        if not config or not any(f.startswith(directory+"/") and f.endswith(".jpg") for f in files):
            continue
        groups.append(dict(directory=directory,config_hash=config,manifest_sha256=manifest["sha256"],
            journal_sha256=journal["sha256"],render_evidence=dict(path=name,sha256=row["sha256"])))
    return dict(schema="video-creator.checkpoint-release",version=1,project_id=snapshot["project_id"],
        ledger_sha256=snapshot["ledger_sha256"],inventory_sha256=pin(snapshot),
        reviewer="owner-delegated generated-frame retention (caller assertions)",
        review_released=True,external_references_checked=True,writers_stopped=True,regeneration_inputs_retained=True,
        delivery=dict(path=admission["canonical_video"],sha256=admission["video_sha256"]),
        qa=dict(path=qa_path,sha256=admission["qa_sha256"]),checkpoints=groups)


def storage_report(root, snapshot=None, *, incomplete_reason=None):
    """Summarize logical project bytes without treating a size target as release authority."""
    from artifact_inventory import inventory

    result = dict(schema="video-creator.project-storage", version=1,
                  target_bytes=PROJECT_STORAGE_TARGET_BYTES, status="unknown",
                  logical_bytes=None, observed_bytes=None, referenced_bytes_floor=None,
                  over_target_bytes=None, top_groups=[],
                  scope="Logical file bytes inside the project only; excludes sibling quarantine and other external data.")
    try:
        if snapshot is None:
            snapshot = inventory(root)
        groups = Counter()
        referenced = 0
        writer_lock = False
        for item in snapshot["files"]:
            parts = item["path"].split("/")
            group = parts[0] if len(parts) > 1 else "(project root)"
            groups[group] += item["bytes"]
            if item["references"]:
                referenced += item["bytes"]
            writer_lock |= parts[-1].endswith(".lock")
        observed = snapshot["total_bytes"]
        result.update(observed_bytes=observed, referenced_bytes_floor=referenced,
                      top_groups=[dict(path=group, logical_bytes=size) for group, size in
                                  sorted(groups.items(), key=lambda row: (-row[1], row[0]))[:8]],
                      excluded_entries=len(snapshot["excluded"]), inventory_issues=len(snapshot["issues"]))
        if incomplete_reason:
            result["reason"] = incomplete_reason
        elif writer_lock or "running" in snapshot["stages"].values():
            result["reason"] = "Writer lock or a running stage prevents a stable storage measurement."
        elif snapshot["excluded"] or snapshot["issues"]:
            result["reason"] = "Inventory has exclusions or unresolved references; total project bytes are not certified."
        else:
            excess = max(0, observed - PROJECT_STORAGE_TARGET_BYTES)
            result.update(logical_bytes=observed, over_target_bytes=excess,
                          status="over-limit-preserved" if excess else "within-target")
            if excess:
                result["reason"] = ("The retained project exceeds 50 MB. The size target does not authorize deleting "
                                    "media, source, evidence or unclassified files.")
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as exc:
        result["reason"] = "Storage inventory unavailable: " + str(exc)
        if incomplete_reason:
            result["reason"] = incomplete_reason + " " + result["reason"]
    return result


def finish(root, manifest=None, no_package_reason=None, authorized=False, offline=False, dependencies_released=False):
    admission=delivery(root,manifest,no_package_reason)
    result=dict(delivery=admission,cleanup=dict(status="retained",actual_removed_logical_bytes=0))
    if manifest:
        m=local(root,manifest);doc=json.loads(m.read_text(encoding="utf-8"))
        result["uploads"]={k:{field:(m.parent.relative_to(root)/row[field]).as_posix()
            for field in ("video","copy","notes","upload_details","thumbnail","cover") if row.get(field)}
            for k,row in doc["platforms"].items()}
    if not authorized or not offline or not dependencies_released or (admission.get("artistic_review") or {}).get("status") not in ("accepted", "not-required"):
        if not authorized:
            result["cleanup"]["reason"] = "no standing owner authorization supplied for generated frame deletion"
        elif not offline or not dependencies_released:
            result["cleanup"]["reason"] = "writer inactivity and review/dependency release must be confirmed"
        else:
            result["cleanup"]["reason"] = "artistic review candidate retained for repair"
        result["storage"] = storage_report(root)
        return result
    from cleanup_plan import plan, pin, inv
    from cleanup_quarantine import quarantine
    from cleanup_purge import propose, purge
    location = None
    quarantine_started = False
    try:
        snapshot = inv.inventory(root)
        result["storage_before_cleanup"] = storage_report(root, snapshot)
        if snapshot["issues"] or snapshot["excluded"]:
            raise ValueError("inventory issues or exclusions; preserve all files")
        release = checkpoint_release(root, admission, snapshot)
        proposal = plan(root, release)
        if proposal["blockers"]:
            raise ValueError("checkpoint plan blocked: " + str(proposal["blockers"][:3]))
        storage_before = result["storage_before_cleanup"]
        storage_before["eligible_checkpoint_bytes"] = proposal["projected_bytes"]
        storage_before["retained_floor_under_plan_bytes"] = snapshot["total_bytes"] - proposal["projected_bytes"]
        if not proposal["candidates"]:
            result["cleanup"]["reason"] = "no eligible journal-pinned frames"
            result["storage"] = storage_report(root, snapshot)
            return result
        digest = pin(proposal)
        quarantine_started = True
        q = quarantine(root, release, proposal, digest)
        location = q["location"]
        # Internal exact integrity pins, not a claim of separately obtained owner digest approval.
        # This route requires explicit delegated authorization and actual offline/release assertions.
        pp = propose(root, location, digest)
        removed = purge(root, location, digest, pin(pp))
        result["cleanup"] = {**removed, "authorization_scope": "owner-delegated generated-frame cleanup",
                             "journal_directory": location}
        result["storage"] = storage_report(root)
    except (OSError, ValueError, KeyError, TypeError, AttributeError, IndexError) as exc:
        result["cleanup"] = dict(status="blocked-or-interrupted", reason=str(exc), journal_directory=location,
                                 limitation="preserve project and any quarantine; do not retry blindly")
        reason = ("Cleanup may have moved frames to sibling quarantine; no project-budget pass is claimed."
                  if quarantine_started else None)
        result["storage"] = storage_report(root, incomplete_reason=reason)
    result["delivery"] = delivery(root, manifest, no_package_reason)
    return result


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


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    sub = ap.add_subparsers(dest="command", required=True)
    for name in ("next", "handoff", "enter", "delivery", "finish", "recover", "storage"):
        parser = sub.add_parser(name)
        parser.add_argument("project")
        if name in ("delivery","finish"):
            parser.add_argument("--manifest")
            parser.add_argument("--no-package-reason")
        if name=="finish":
            parser.add_argument("--owner-authorized-generated-frame-cleanup",action="store_true")
            parser.add_argument("--confirm-writers-stopped",action="store_true")
            parser.add_argument("--confirm-dependencies-released",action="store_true")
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
        elif a.command == "finish":
            result=finish(Path(os.path.abspath(a.project)),a.manifest,a.no_package_reason,
                a.owner_authorized_generated_frame_cleanup,a.confirm_writers_stopped,a.confirm_dependencies_released)
        elif a.command == "storage":
            result = storage_report(Path(os.path.abspath(a.project)))
        else:
            result = recover(root, a.artifact, a.source)
        print(json.dumps(result, ensure_ascii=True, indent=2))
    except (LedgerError, OSError, ValueError, KeyError, TypeError, AttributeError) as exc:
        print("[production] " + str(exc), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())

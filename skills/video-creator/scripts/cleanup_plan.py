"""Read-only cleanup proposals for explicitly released renderer checkpoint frames."""
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import artifact_inventory as inv


def pin(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=True).encode()).hexdigest()


def plan(project, release, mode="minimal"):
    if mode not in ("minimal", "checkpoints", "all"):
        raise ValueError("unsupported retention mode")
    snapshot = inv.inventory(project)
    root = Path(project).resolve()
    files = {f["path"]: f for f in snapshot["files"]}
    blockers = list(snapshot["issues"]) + list(snapshot["excluded"])
    if any(s != "completed" for s in snapshot["stages"].values()):
        blockers.append({"reason": "project not technically completed"})
    if any(PurePosixPath(p).name.endswith(".lock") for p in files):
        blockers.append({"reason": "writer lock present"})
    if release.get("schema") != "video-creator.checkpoint-release" or type(release.get("version")) is not int or release["version"] != 1:
        raise ValueError("unsupported release declaration")
    if release.get("project_id") != snapshot["project_id"] or release.get("ledger_sha256") != snapshot["ledger_sha256"] or release.get("inventory_sha256") != pin(snapshot):
        raise ValueError("release declaration is stale or belongs to another project")
    for k in ("review_released", "external_references_checked", "writers_stopped", "regeneration_inputs_retained"):
        if release.get(k) is not True:
            blockers.append({"reason": "missing caller assertion: "+k})
    if not isinstance(release.get("reviewer"), str) or not release["reviewer"].strip():
        blockers.append({"reason": "missing reviewer identity"})
    ledger, ledger_pin = inv.document(root/"project.json")
    if ledger_pin != snapshot["ledger_sha256"]:
        raise ValueError("ledger changed")
    def match(path, sha):
        path = inv.portable(path)
        f = files.get(path)
        if f is None or f["sha256"] != sha:
            raise ValueError("missing or changed pin: "+path)
        return f
    def read(item):
        doc, digest = inv.document(root/item["path"])
        if digest != item["sha256"] or not isinstance(doc, dict):
            raise ValueError("changed or invalid document")
        return doc
    delivery = release["delivery"]
    final = match(delivery["path"], delivery["sha256"])
    if not any(r["stage"] in ("sound","review-delivery","visual-production") and r["source"]=="ledger.output" for r in final["references"]):
        blockers.append({"reason": "delivery is not a ledger output"})
    qa = release["qa"]
    qa_file = match(qa["path"], qa["sha256"])
    validation = ledger["stages"]["review-delivery"].get("validation") or {}
    if validation.get("evidence") != qa_file["path"] or validation.get("evidence_sha256") != qa_file["sha256"]:
        blockers.append({"reason": "QA is not pinned review-delivery evidence"})
    qa_doc = read(qa_file)
    technical = qa_doc.get("technical", {})
    checks = technical.get("checks", {})
    if (qa_doc.get("schema") != "video-creator.qa-report" or qa_doc.get("version") != 1 or
        qa_doc.get("project") != snapshot["project_id"] or qa_doc.get("passed") is not True or
        technical.get("status") != "passed" or technical.get("blocking") != [] or
        not checks or any(c.get("status") != "passed" for c in checks.values()) or
        qa_doc.get("deliverables", {}).get("video") != final["path"]):
        blockers.append({"reason": "QA technical pass or delivery binding not established"})
    protected = {final["path"], qa_file["path"]}
    for k in ("subtitles","sources","supporting"):
        for p in qa_doc.get("deliverables", {}).get(k, []):
            protected.add(inv.portable(p))
    retained = release.get("retain", [])
    if not isinstance(retained, list):
        raise ValueError("retain must be a list")
    protected.update(inv.portable(p) for p in retained)
    candidates, seen = [], set()
    groups = release.get("checkpoints", [])
    if not isinstance(groups, list) or len(groups) > 100:
        raise ValueError("invalid checkpoint groups")
    for group in groups:
        directory = inv.portable(group["directory"])
        if PurePosixPath(directory).name != "frames":
            raise ValueError("only renderer frame checkpoints supported")
        manifest = match(directory+"/manifest.json", group["manifest_sha256"])
        journal = match(directory+"/frames.jsonl", group["journal_sha256"])
        doc = read(manifest)
        if doc.get("version") != 1 or doc.get("configHash") != group["config_hash"]:
            raise ValueError("checkpoint configuration mismatch")
        count = doc.get("frames")
        if type(count) is not int or not 1 <= count <= inv.MAX_ENTRIES:
            raise ValueError("unsupported checkpoint frame count")
        if journal["bytes"] > inv.MAX_JSON:
            raise ValueError("checkpoint journal exceeds bound")
        raw = (root/journal["path"]).read_bytes()
        if hashlib.sha256(raw).hexdigest() != journal["sha256"]:
            raise ValueError("journal changed during planning")
        entries = {}
        for line in raw.splitlines():
            row = json.loads(line)
            i = row["i"]
            if type(i) is not int or not 0 <= i < count or i in entries:
                raise ValueError("ambiguous checkpoint journal")
            entries[i] = row
        if len(entries) != count:
            blockers.append({"reason": "checkpoint incomplete", "path": directory})
            continue
        ev = match(group["render_evidence"]["path"], group["render_evidence"]["sha256"])
        if (PurePosixPath(ev["path"]).parent != PurePosixPath(directory).parent or
            not any(r["stage"] == "visual-production" and r["source"] in ("ledger.output","ledger.validation") for r in ev["references"]) or
            ev["path"] not in protected):
            blockers.append({"reason": "render evidence ownership or QA binding unestablished", "path": directory})
            continue
        render = read(ev)
        if render.get("window") or render.get("failures") != [] or render.get("frames") != count or render.get("checkpoint", {}).get("configHash") != doc["configHash"]:
            blockers.append({"reason": "full render evidence mismatch", "path": directory})
            continue
        for i,row in sorted(entries.items()):
            path = directory+"/"+f"{i:06d}.jpg"
            item = match(path,row["sha256"])
            if item["bytes"] != row["bytes"]:
                raise ValueError("checkpoint size mismatch")
            if path in seen:
                raise ValueError("duplicate checkpoint candidate")
            seen.add(path)
            if item["references"] or path in protected or any(path.startswith(p+"/") for p in retained):
                continue
            candidates.append({k:item[k] for k in ("path","bytes","sha256")}|{"reason":"journal-pinned frame; caller release asserted"})
    selected = sorted(candidates,key=lambda f:f["path"]) if not blockers and mode=="minimal" else []
    selected_paths = {c["path"] for c in selected}
    return dict(schema="video-creator.cleanup-plan",version=1,project_id=snapshot["project_id"],
                ledger_sha256=snapshot["ledger_sha256"],inventory_sha256=pin(snapshot),release_sha256=pin(release),
                mode=mode,delivery=delivery,qa=qa,candidates=selected,blockers=blockers,
                projected_bytes=sum(f["bytes"] for f in selected),actual_reclaimed_bytes=0,
                protected=[{"path":f["path"],"reason":"not selected under retention contract"} for f in snapshot["files"] if f["path"] not in selected_paths],
                cleanup_authorized=False,limitations=["Proposal only; no mutation.",
                "Caller assertions of review, regeneration, writer inactivity and external references are not independently verified.",
                "Execution must revalidate all dependencies and exact pins."])


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("project")
    p.add_argument("release",type=Path)
    p.add_argument("--mode",choices=["minimal","checkpoints","all"],default="minimal")
    a=p.parse_args()
    try:
        release,_=inv.document(a.release)
        print(json.dumps(plan(a.project,release,a.mode),ensure_ascii=True,indent=2))
        return 0
    except (ValueError,OSError,KeyError,TypeError,AttributeError) as exc:
        print("cleanup plan refused: "+str(exc),file=sys.stderr)
        return 1


if __name__=="__main__":
    raise SystemExit(main())

"""Build or restore a bounded publication + edit-input bundle. Never clean the source."""
import argparse
import json
import os
from pathlib import Path, PurePosixPath
import shutil
import stat
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from production import PROJECT_STORAGE_TARGET_BYTES, delivery, LedgerError, PACKAGE
from reconstruction_audit import audit
from revision_compare import clean, read, pin, inv

SCHEMA = "video-creator.compact-delivery"
MANIFEST = "compact-manifest.json"
UPSTREAM = {"research", "script", "narration"}
EDIT_DIRS = ("inputs/", "research/", "script/", "plan/", "captions/", "visual/cast/", "audio/score/")
MAX_MANIFEST = 2 * 1024 * 1024


def ordinary(path):
    p = Path(os.path.abspath(path))
    if p.resolve() != p or any(inv.linked(x.lstat()) for x in (p, *p.parents)):
        raise ValueError("linked path or ancestor is not allowed")
    return p


def fresh_destination(source, destination):
    dest = Path(os.path.abspath(destination))
    ordinary(dest.parent)
    if (not dest.parent.is_dir() or os.path.lexists(dest) or dest.is_relative_to(source)
            or source.is_relative_to(dest) or dest.is_relative_to(PACKAGE)
            or PACKAGE.is_relative_to(dest)):
        raise ValueError("destination must be fresh and outside the source and installed skill")
    return dest


def layout(bundle):
    """Measure and pin an ordinary portable tree without requiring a live project ledger."""
    rows = {}
    folded = set()
    count = 0
    size = 0
    stack = [bundle]
    while stack:
        for p in stack.pop().iterdir():
            count += 1
            if count > inv.MAX_ENTRIES:
                raise ValueError("compact inventory entry bound exceeded")
            rel = inv.portable(p.relative_to(bundle).as_posix())
            if rel.casefold() in folded:
                raise ValueError("case-insensitive path collision")
            folded.add(rel.casefold())
            st = p.lstat()
            if inv.linked(st):
                raise ValueError("link or reparse point in compact folder")
            if stat.S_ISDIR(st.st_mode):
                stack.append(p)
            elif stat.S_ISREG(st.st_mode) and st.st_nlink == 1:
                size += st.st_size
                if size > PROJECT_STORAGE_TARGET_BYTES:
                    raise ValueError("finished folder exceeds 50,000,000 bytes including its manifest")
                rows[rel] = inv.digest(p)
            else:
                raise ValueError("special or hardlinked file in compact folder")
    return rows


def verify(bundle, expected_manifest=None):
    root = ordinary(bundle)
    files = layout(root)
    if MANIFEST not in files or files[MANIFEST][1] > MAX_MANIFEST:
        raise ValueError("missing or oversized compact manifest")
    doc, own = inv.document(root / MANIFEST)
    if (own != files[MANIFEST][0] or (expected_manifest is not None and own != expected_manifest)
            or doc.get("schema") != SCHEMA or doc.get("version") != 1):
        raise ValueError("invalid compact manifest")
    if doc.get("source_cleanup_authorized") is not False or doc.get("rebuild_verified") is not False:
        raise ValueError("a compact copy cannot certify rebuild or authorize source cleanup")
    expected, kinds = {}, {}
    for row in doc["files"]:
        path = inv.portable(row["path"])
        kind = row["kind"]
        if (kind not in {"publication", "edit", "evidence"} or not path.startswith(kind + "/")
                or path in expected or type(row["bytes"]) is not int or row["bytes"] < 0):
            raise ValueError("invalid compact inventory row")
        expected[path] = (row["sha256"], row["bytes"])
        kinds[path] = kind
    if expected != {k: v for k, v in files.items() if k != MANIFEST}:
        raise ValueError("compact contents differ from manifest")
    video = inv.portable(doc["video"])
    mp4s = [p for p in expected if PurePosixPath(p).suffix.lower() == ".mp4"]
    if (mp4s != [video] or kinds[video] != "publication"
            or not any(k == "edit" for k in kinds.values())):
        raise ValueError("expected one publication MP4 and editable inputs")
    total = sum(n for _, n in files.values())
    if total > PROJECT_STORAGE_TARGET_BYTES:
        raise ValueError("finished folder exceeds 50,000,000 bytes including its manifest")
    return dict(status="compact-candidate", logical_bytes=total,
                target_bytes=PROJECT_STORAGE_TARGET_BYTES, manifest_sha256=own,
                video=video, rebuild_verified=False, source_cleanup_authorized=False)


def copy_exact(src, dst, sha, size):
    dst.parent.mkdir(parents=True, exist_ok=True)
    with src.open("rb") as a, dst.open("xb") as b:
        shutil.copyfileobj(a, b, 1024 * 1024)
    if inv.digest(dst) != (sha, size):
        raise ValueError("copy differs from source pin: " + dst.name)


def create(project, destination, publication, render, mix, mappings=None, extra=()):
    root = ordinary(project)
    dest = fresh_destination(root, destination)
    # Freeze source before admission and compare again after the final copy.
    snapshot = clean(root)
    admission = delivery(root, publication)
    if (admission.get("artistic_review") or {}).get("status") not in {"accepted", "not-required"}:
        raise ValueError("canonical artistic review has not been released")
    verified = audit(root, render, mappings, mix_evidence=mix, extended=True)
    if (verified["extended_inputs_match"] is not True or verified["inventory_sha256"] != pin(snapshot)
            or verified["ledger_sha256"] != snapshot["ledger_sha256"]):
        blockers = verified.get("blockers", []) + verified.get("extended_blockers", [])
        raise ValueError("recorded edit dependencies are unverified: " + str(blockers[:3]))
    ledger, _ = read(root, snapshot, "project.json")
    pub, pubsha = read(root, snapshot, publication)
    if pubsha != admission["package"]["sha256"]:
        raise ValueError("publication changed")
    video = pub["shared_video"]
    if {row["video"] for row in pub["platforms"].values()} != {video}:
        raise ValueError("compact publication requires all targets to share one video")
    pub_dir = PurePosixPath(publication).parent
    files = {row["path"]: row for row in snapshot["files"]}
    selected = {}

    def select(source, dest, kind):
        source, dest = inv.portable(source), inv.portable(dest)
        item = files[source]
        if dest in selected and selected[dest]["source"] != source:
            raise ValueError("ambiguous destination: " + dest)
        selected[dest] = dict(source=source, path=dest, kind=kind,
                              sha256=item["sha256"], bytes=item["bytes"])

    for name in [PurePosixPath(publication).name, *(row["file"] for row in pub["files"])]:
        select((pub_dir / name).as_posix(), "publication/" + name, "publication")

    edit = {row["path"] for row in verified["renderer_inputs"] if row["scope"] == "project"}
    for row in verified["extended_dependencies"]:
        if row["key"] != "mix-evidence":
            edit.add(row["path"])
    edit.update(extra)
    for rel, item in files.items():
        if rel.startswith(EDIT_DIRS) or rel in {"publication-input.json", "visual/topic.src.js", "visual/topic.manifest.json"}:
            edit.add(rel)
        if any(ref["stage"] in UPSTREAM and ref["source"] != "ledger.failure" for ref in item["references"]):
            edit.add(rel)
    edit.update((ledger["topic"]["path"], ledger["config"]["file"], ledger["skill_provenance"]["path"]))
    for rel in sorted(edit):
        rel = inv.portable(rel)
        suffix = PurePosixPath(rel).suffix.lower()
        if rel == "project.json" or rel.startswith("publication/") or suffix == ".mp4":
            raise ValueError("edit input requires an internal video or a non-editable artifact: " + rel)
        select(rel, "edit/" + rel, "edit")

    for rel in ("project.json", ledger["stages"]["review-delivery"]["validation"]["evidence"], render, mix):
        select(rel, "evidence/" + rel, "evidence")

    mp4s = [p for p in selected if PurePosixPath(p).suffix.lower() == ".mp4"]
    if mp4s != ["publication/" + video]:
        raise ValueError("one MP4 only; publish-ready master must be the only video copied")
    rows = sorted(selected.values(), key=lambda row: row["path"])
    doc = dict(schema=SCHEMA, version=1, project_id=ledger["id"],
               source_inventory_sha256=pin(snapshot), source_ledger_sha256=snapshot["ledger_sha256"],
               source_publication_sha256=pubsha, video="publication/" + video,
               rebuild_verified=False, source_cleanup_authorized=False,
               limitations=["Verified copy, not a runnable completed project. Restore sources into a new work area to rebuild.",
                            "Additional authored inputs must be selected if not captured by verified dependencies. A successful copy is not evidence that a full rebuild can run.",
                            "No media changed. No file in the source was removed."],
               files=[{k: v for k, v in row.items() if k != "source"} for row in rows])
    manifest = (json.dumps(doc, ensure_ascii=True, sort_keys=True, indent=2) + "\n").encode("utf-8")
    total = sum(row["bytes"] for row in rows) + len(manifest)
    if len(manifest) > MAX_MANIFEST or total > PROJECT_STORAGE_TARGET_BYTES:
        groups = {kind: sum(r["bytes"] for r in rows if r["kind"] == kind)
                  for kind in ("publication", "edit", "evidence")}
        detail = ", ".join(f"{k} {v:,}" for k, v in groups.items())
        raise ValueError(f"compact candidate needs {total:,} bytes; limit 50,000,000. Source preserved. "
                         f"Bytes: {detail}, manifest {len(manifest):,}.")
    if shutil.disk_usage(dest.parent).free < total:
        raise ValueError("insufficient destination space")

    dest.mkdir()
    try:
        for row in rows:
            copy_exact(root / row["source"], dest / row["path"], row["sha256"], row["bytes"])
        if clean(root) != snapshot:
            raise ValueError("source changed during copy")
        with (dest / MANIFEST).open("xb") as f:
            f.write(manifest)
        return verify(dest)
    except (OSError, ValueError, KeyError, TypeError) as exc:
        raise ValueError("incomplete destination kept for inspection; source not changed: " + str(exc)) from exc


def restore(bundle, destination, expected_manifest=None):
    root = ordinary(bundle)
    dest = fresh_destination(root, destination)
    before = verify(root, expected_manifest)
    doc, sha = inv.document(root / MANIFEST)
    if sha != before["manifest_sha256"]:
        raise ValueError("compact manifest changed")
    dest.mkdir()
    output = []
    for row in doc["files"]:
        if row["kind"] == "edit":
            path = inv.portable(row["path"]).split("/", 1)[1]
            copy_exact(root / row["path"], dest / path, row["sha256"], row["bytes"])
            output.append(path)
    if verify(root, expected_manifest) != before:
        raise ValueError("compact bundle changed during restore")
    return dict(status="edit-inputs-restored", files=output,
                limitation="No original project ledger or approvals were imported. Rebuild and verify a new revision.")


def main():
    p = argparse.ArgumentParser(description=__doc__)
    sub = p.add_subparsers(dest="cmd", required=True)
    make = sub.add_parser("create")
    make.add_argument("project")
    make.add_argument("destination")
    for key in ("publication", "render", "mix"):
        make.add_argument("--" + key, required=True)
    make.add_argument("--mappings", type=Path)
    make.add_argument("--extra-edit-input", action="append", default=[])
    make.add_argument("--confirm-writers-stopped", action="store_true", required=True)
    check = sub.add_parser("verify")
    check.add_argument("bundle")
    check.add_argument("--manifest-sha256")
    unpack = sub.add_parser("restore")
    unpack.add_argument("bundle")
    unpack.add_argument("destination")
    unpack.add_argument("--manifest-sha256")
    a = p.parse_args()
    try:
        if a.cmd == "create":
            mappings = inv.document(a.mappings)[0] if a.mappings else None
            result = create(a.project, a.destination, a.publication, a.render, a.mix, mappings, a.extra_edit_input)
        elif a.cmd == "verify":
            result = verify(a.bundle, a.manifest_sha256)
        else:
            result = restore(a.bundle, a.destination, a.manifest_sha256)
        print(json.dumps(result, ensure_ascii=True, indent=2))
        return 0
    except (OSError, ValueError, LedgerError, KeyError, TypeError, AttributeError) as exc:
        print("compact delivery refused: " + str(exc), file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())

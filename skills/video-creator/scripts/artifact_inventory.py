"""Read-only project inventory. No cleanup authorization is produced."""
import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import stat
import sys

PACKAGE = Path(__file__).resolve().parents[1]
STAGES = ("research", "script", "narration", "creative-plan", "visual-production", "sound", "review-delivery")
STATES = {"pending", "running", "completed", "failed", "blocked", "invalidated"}
MAX_ENTRIES = 50000
MAX_JSON = 16 * 1024 * 1024


def portable(path):
    if not isinstance(path, str) or not path or "\\" in path or ":" in path:
        raise ValueError("unsafe relative path")
    parts = path.split("/")
    for part in parts:
        if (not part or part in (".", "..") or part.endswith((" ", ".")) or
            re.search(r'[<>|?*"\x00-\x1f]', part) or
            re.fullmatch(r"(?i:CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³])", part.split(".")[0])):
            raise ValueError("unsafe relative path")
    return path


def linked(info):
    return stat.S_ISLNK(info.st_mode) or bool(getattr(info, "st_file_attributes", 0) & 0x400)


def spec_relative(root, base, value):
    """Resolve mixer spec-relative references within the project, without following links.
    Unlike ledger paths, mixer references may legitimately use parent components.
    """
    if not isinstance(value, str) or not value or "\\" in value or ":" in value:
        raise ValueError("unsafe mixer reference")
    parts = [] if base == PurePosixPath(".") else portable(base.as_posix()).split("/")
    components = value.split("/")
    for index, part in enumerate(components):
        if part == "..":
            if not parts:
                raise ValueError("mixer reference escapes project")
            parts.pop()
        else:
            portable(part)
            parts.append(part)
        # Check intermediate directories before accepting a later parent traversal.
        if index < len(components)-1 and parts:
            info = (root.joinpath(*parts)).lstat()
            if linked(info) or not stat.S_ISDIR(info.st_mode):
                raise ValueError("unsafe mixer reference directory")
    return portable("/".join(parts))


def digest(path):
    before = path.lstat()
    if linked(before) or not stat.S_ISREG(before.st_mode) or before.st_nlink != 1:
        raise ValueError("not an unambiguous regular file")
    h = hashlib.sha256()
    with path.open("rb") as f:
        opened = os.fstat(f.fileno())
        if (opened.st_dev, opened.st_ino) != (before.st_dev, before.st_ino):
            raise ValueError("file replaced while opening")
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    after = path.lstat()
    def identity(s):
        return (s.st_dev, s.st_ino, s.st_size, s.st_mtime_ns, s.st_nlink)
    if linked(after) or identity(before) != identity(after):
        raise ValueError("file changed while hashing")
    return h.hexdigest(), before.st_size


def document(path):
    expected, size = digest(path)
    if size > MAX_JSON:
        raise ValueError("JSON exceeds inventory bound")
    raw = path.read_bytes()
    if hashlib.sha256(raw).hexdigest() != expected:
        raise ValueError("JSON changed while reading")
    return json.loads(raw), expected


def inventory(project):
    root = Path(os.path.abspath(project))
    for p in (root, *root.parents):
        if linked(p.lstat()):
            raise ValueError("linked project root or ancestor")
    if root.resolve() != root or root.is_relative_to(PACKAGE) or PACKAGE.is_relative_to(root):
        raise ValueError("unsafe project root")
    if any((root / name).exists() for name in (".git",)):
        raise ValueError("repository root refused")
    ledger, ledger_hash = document(root / "project.json")
    if (not isinstance(ledger, dict) or ledger.get("schema") != "video-creator.project" or
        type(ledger.get("version")) is not int or ledger["version"] != 1 or
        not isinstance(ledger.get("id"), str) or not ledger["id"] or
        set(ledger.get("stages", {})) != set(STAGES)):
        raise ValueError("unsupported project ledger")
    refs, issues, files, excluded = {}, [], {}, []
    def protect(path, cls, source, pin=None, stage=None):
        try:
            path = portable(path)
        except ValueError:
            issues.append(dict(reason="unsafe or external reference", source=source, path=path))
            return
        refs.setdefault(path, []).append(dict(classification=cls, source=source, sha256=pin, stage=stage))

    protect("project.json", "evidence", "ledger", ledger_hash)
    protect(ledger["topic"]["path"], "original-input", "ledger.topic", ledger["topic"]["sha256"])
    if ledger.get("initialization_policy")=="checked-config-v1":
        for key in ("config","capabilities"):
            row=ledger[key]
            protect(row["file"] if key=="config" else row["path"],"verification-dependency","ledger."+key,row["sha256"])
    for stage in STAGES:
        s = ledger["stages"][stage]
        if s["state"] not in STATES:
            raise ValueError("invalid stage state")
        for o in s["outputs"]:
            protect(o["path"], "verification-dependency", "ledger.output", o["sha256"], stage)
        for path, pin in s.get("declared_inputs", []):
            protect(path, "verification-dependency", "ledger.input", pin, stage)
        v = s.get("validation") or {}
        if v.get("evidence"):
            protect(v["evidence"], "evidence", "ledger.validation", v.get("evidence_sha256"), stage)
        f = s.get("failure") or {}
        if f.get("evidence"):
            protect(f["evidence"], "evidence", "ledger.failure", stage=stage)
    # Traverse only ordinary directories within the selected project. No mutation or reconciliation.
    count = 0
    stack = [root]
    while stack:
        directory = stack.pop()
        if linked(directory.lstat()):
            raise ValueError("directory changed to link")
        with os.scandir(directory) as entries:
            for entry in entries:
                count += 1
                if count > MAX_ENTRIES:
                    raise ValueError("inventory entry bound exceeded")
                path = Path(entry.path)
                rel = path.relative_to(root).as_posix()
                # Windows DirEntry.stat() reports zero for st_nlink, st_ino and st_dev.
                # Use a fresh non-following path stat before the hardlink check.
                info = path.lstat()
                try:
                    portable(rel)
                except ValueError:
                    excluded.append(dict(path=rel, reason="nonportable path"))
                    continue
                if linked(info):
                    excluded.append(dict(path=rel, reason="link or reparse point"))
                elif stat.S_ISDIR(info.st_mode):
                    if path.name == ".git":
                        excluded.append(dict(path=rel, reason="nested repository"))
                    else:
                        stack.append(path)
                elif stat.S_ISREG(info.st_mode) and info.st_nlink == 1:
                    sha, size = digest(path)
                    files[rel] = dict(path=rel, bytes=size, sha256=sha)
                else:
                    excluded.append(dict(path=rel, reason="special or hardlinked file"))
    # Case-insensitive collisions are ambiguous on portable projects.
    folded = {}
    for rel in sorted(files):
        key = rel.casefold()
        if key in folded:
            issues.append(dict(reason="case collision", path=rel, other=folded[key]))
        folded[key] = rel

    def load_ref(rel):
        if rel not in files:
            return None
        try:
            data, pin = document(root / rel)
            if pin != files[rel]["sha256"] or not isinstance(data, dict):
                raise ValueError("changed or invalid evidence")
            return data
        except (ValueError, OSError) as exc:
            issues.append(dict(reason="unreadable evidence", path=rel, detail=str(exc)))
            return None

    # Discover the existing QA dependencies from ledger-owned records, not from extensions alone.
    for rel in sorted(list(refs)):
        stages = {r["stage"] for r in refs[rel]}
        if not rel.endswith(".json"):
            continue
        if "narration" in stages and rel.endswith(".timeline.json"):
            data = load_ref(rel)
            if data is not None:
                audio = data.get("audio") or {}
                protect(audio.get("path"), "verification-dependency", rel+":audio", audio.get("sha256"), "narration")
        if "narration" in stages and any(r["source"] == "ledger.validation" for r in refs[rel]):
            data = load_ref(rel)
            if data is not None:
                for seg in data.get("segments") or []:
                    name = portable(seg["file"])
                    for suffix in (".raw-duration.json", ".timeline.json"):
                        protect("narration/segments/"+name+suffix, "verification-dependency", rel+":segment", stage="narration")
        if "sound" in stages and rel.endswith(".evidence.json"):
            data = load_ref(rel)
            if data is None:
                continue
            if not isinstance(data.get("output"), dict) or not isinstance(data.get("video"), dict):
                issues.append(dict(reason="unsupported sound evidence", path=rel))
                continue
            output = portable(data["output"]["path"])
            base = PurePosixPath(rel).parent
            for _ in PurePosixPath(output).parent.parts:
                base = base.parent
            def joined(value):
                return spec_relative(root, base, value)
            mixed = joined(output)
            protect(mixed, "verification-dependency", rel+":mixed", data["output"].get("sha256"), "sound")
            bed = str(PurePosixPath(mixed).with_suffix(".bed.wav"))
            if bed in files:
                protect(bed, "verification-dependency", rel+":bed", stage="sound")
            try:
                protect(joined(data["video"]["input"]), "verification-dependency", rel+":pre-mux", stage="sound")
            except (ValueError, OSError) as exc:
                issues.append(dict(reason="unsafe or unresolved mixer input", path=rel, detail=str(exc)))
    for rel, references in sorted(refs.items()):
        item = files.get(rel)
        if item is None:
            issues.append(dict(reason="referenced file missing or excluded", path=rel))
        else:
            for ref in references:
                if ref["sha256"] is not None and ref["sha256"] != item["sha256"]:
                    issues.append(dict(reason="reference hash mismatch", path=rel, source=ref["source"]))
    for rel, item in sorted(files.items()):
        references = refs.get(rel, [])
        item.update(classes=sorted({r["classification"] for r in references} or {"unknown"}),
                    references=references, ownership_basis="ledger or known dependency" if references else "unestablished",
                    retention="preserve", reason="protected reference" if references else "ownership or dependencies unverified")
    if digest(root / "project.json")[0] != ledger_hash:
        raise ValueError("ledger changed during inventory")
    return dict(schema="video-creator.artifact-inventory", version=1, project_id=ledger["id"],
                ledger_sha256=ledger_hash, stages={s:ledger["stages"][s]["state"] for s in STAGES},
                files=[files[k] for k in sorted(files)], excluded=sorted(excluded,key=lambda x:x["path"]),
                issues=issues, total_bytes=sum(f["bytes"] for f in files.values()),
                cleanup_authorized=False, limitations=["Read-only snapshot; no global writer coordination.",
                "Unknown files are preserved; producer manifests, caption/render dependency expansion and external references are not fully resolved.",
                "No file is declared removable."])


def duplicate_report(snapshot, limit=100):
    """Exact byte duplicates, not a deletion or dependency-equivalence proposal."""
    if type(limit) is not int or not 1 <= limit <= 1000:
        raise ValueError("duplicate report limit must be 1..1000")
    groups = {}
    for item in snapshot["files"]:
        if item["bytes"] > 0:
            groups.setdefault((item["sha256"], item["bytes"]), []).append(item)
    rows = []
    for (digest, size), items in groups.items():
        if len(items) < 2:
            continue
        rows.append(dict(sha256=digest, bytes_per_file=size, copies=len(items),
                         duplicate_logical_bytes=(len(items)-1)*size,
                         paths=[dict(path=f["path"], referenced=bool(f["references"])) for f in items]))
    rows.sort(key=lambda r: (-r["duplicate_logical_bytes"], r["sha256"]))
    return dict(schema="video-creator.duplicate-inventory", version=1,
                project_id=snapshot["project_id"], ledger_sha256=snapshot["ledger_sha256"],
                duplicate_groups=len(rows), duplicate_logical_bytes=sum(r["duplicate_logical_bytes"] for r in rows),
                groups=rows[:limit], omitted_groups=max(0, len(rows)-limit),
                inventory_issues=len(snapshot["issues"]), excluded_paths=len(snapshot["excluded"]),
                actual_reclaimed_bytes=0, cleanup_authorized=False,
                limitation="Identical bytes only; paths, licenses, dependency roles and retention may differ. No file is safe to remove on this basis.")


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("project")
    p.add_argument("--duplicates", action="store_true", help="report exact duplicate bytes without deletion")
    a = p.parse_args()
    try:
        snapshot = inventory(a.project)
        print(json.dumps(duplicate_report(snapshot) if a.duplicates else snapshot, ensure_ascii=True, indent=2))
        return 0
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as exc:
        print("inventory refused: "+str(exc), file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())

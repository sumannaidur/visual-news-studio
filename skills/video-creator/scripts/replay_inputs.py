"""Hash-pinned portable input inventory; no execution, copying or approval."""
import argparse
import json
from pathlib import Path, PurePosixPath
import re
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from project import sha, digest, LedgerError

ROLES = {"research", "script", "narration", "plan", "artwork", "assets", "runtime", "fonts", "settings"}
SCHEMA = "video-creator.replay-inputs"


def locate(root, name):
    if not isinstance(name, str) or not name or "\\" in name or ":" in name:
        raise LedgerError("expected portable project-relative path")
    p = PurePosixPath(name)
    if p.is_absolute() or ".." in p.parts or p.as_posix() != name or name == ".":
        raise LedgerError("noncanonical replay path: " + name)
    f = root / name
    if f.resolve() != f or not f.is_file():
        raise LedgerError("missing or noncanonical replay input: " + name)
    return f


def build(root, selection):
    root = Path(root).resolve()
    if not isinstance(selection, list) or not selection or len(selection)>4096:
        raise LedgerError("select 1–4096 explicit replay inputs")
    rows = []
    seen = set()
    for row in selection:
        name, role = row["path"], row["role"]
        if role not in ROLES or name in seen:
            raise LedgerError("invalid role or duplicate replay path")
        f = locate(root, name)
        seen.add(name)
        rows.append(dict(path=name, role=role, bytes=f.stat().st_size, sha256=sha(f)))
    rows.sort(key=lambda r:r["path"])
    return dict(schema=SCHEMA, version=1, files=rows, input_sha256=digest(rows),
                roles_present=sorted({r["role"] for r in rows}),
                limitation="explicit selected bytes only; does not establish completeness, actual runtime use or deterministic playback")


def verify(root, manifest):
    if manifest.get("schema") != SCHEMA or manifest.get("version") != 1:
        raise LedgerError("unsupported replay input manifest")
    actual = build(root, manifest["files"])
    if actual["files"] != manifest["files"] or actual["input_sha256"] != manifest["input_sha256"]:
        raise LedgerError("replay inputs differ from frozen inventory")
    return dict(schema="video-creator.replay-verification", version=1, verified=True,
                input_sha256=actual["input_sha256"], files=len(actual["files"]),
                roles_present=actual["roles_present"], limitation=actual["limitation"])


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("command", choices=("freeze", "verify"))
    ap.add_argument("root")
    ap.add_argument("document", help="selection JSON for freeze; frozen manifest JSON for verify")
    a = ap.parse_args()
    try:
        doc = json.loads(Path(a.document).read_text(encoding="utf-8-sig"))
        result = build(a.root, doc) if a.command == "freeze" else verify(a.root, doc)
        print(json.dumps(result, ensure_ascii=True, indent=2))
    except (LedgerError, OSError, ValueError, KeyError, TypeError, AttributeError) as exc:
        print("[replay-inputs] " + str(exc), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())

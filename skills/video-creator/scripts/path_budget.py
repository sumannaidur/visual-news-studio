"""Conservative Windows portable path budget (no filesystem changes)."""
import argparse
import json
import os
from pathlib import Path
import sys

LIMIT = 240
# Allow project-relative source names of up to 64 UTF-16 units in the
# content-addressed snapshot tree. Actual longer names are checked by renderer.
SNAPSHOT_SUFFIX = "/visual/preview/source-snapshots/" + "a" * 64 + "/project/" + "a" * 64


def units(s):
    return len(str(s).encode("utf-16-le")) // 2


def assess(folder, windows=None):
    windows = os.name == "nt" if windows is None else windows
    folder = Path(folder).resolve()
    projected = units(str(folder)) + units(SNAPSHOT_SUFFIX)
    return dict(schema="video-creator.path-budget", version=1,
                root=str(folder), windows=windows, limit=LIMIT,
                root_units=units(folder), projected_snapshot_units=projected,
                remaining_units=LIMIT-projected,
                passed=not windows or projected <= LIMIT,
                limitation="conservative portable budget; actual renderer paths checked separately; not OS long-path capability detection")


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("folder")
    ap.add_argument("--windows", action="store_true", help="simulate Windows budget on any host")
    a = ap.parse_args()
    report = assess(a.folder, True if a.windows else None)
    print(json.dumps(report, ensure_ascii=True, indent=2))
    return 0 if report["passed"] else 1


if __name__ == "__main__":
    sys.exit(main())

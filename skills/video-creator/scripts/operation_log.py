"""Local operation attempts, separate from stage admission and host credit accounting."""
from contextlib import contextmanager
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import sys
import time


def record(root, label, argv, started, elapsed, outcome, error_type=None, error_fingerprint=None, error_message=None):
    # A compact append-only observation; no source text, paths, tokens or claims in the log.
    try:
        root = Path(root).resolve()
        if not (root / "project.json").is_file():
            return
        folder = root / "telemetry"
        if folder.is_symlink():
            raise OSError("linked telemetry directory")
        folder.mkdir(exist_ok=True)
        path = folder / "operations.jsonl"
        if path.is_symlink():
            raise OSError("linked telemetry file")
        fingerprint = hashlib.sha256(json.dumps(list(map(str, argv)), ensure_ascii=True).encode("utf-8")).hexdigest()
        row = dict(at=started, label=label, fingerprint=fingerprint,
                   elapsed_seconds=round(elapsed, 6), outcome=outcome)
        if error_type:
            row.update(error_type=error_type, error_fingerprint=error_fingerprint)
            if error_message:
                row["error_message"] = error_message[:1200]
        payload = (json.dumps(row, ensure_ascii=True, separators=(",", ":")) + "\n").encode("utf-8")
        fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_APPEND | getattr(os, "O_BINARY", 0), 0o600)
        try:
            os.write(fd, payload)
        finally:
            os.close(fd)
    except (OSError, TypeError, ValueError) as exc:
        print("[operation-log] telemetry unavailable: " + str(exc), file=sys.stderr)


@contextmanager
def operation(root, label, argv):
    started = datetime.now(timezone.utc).isoformat()
    tick = time.monotonic()
    outcome = "success"
    error_type = error_fingerprint = error_message = None
    try:
        yield
    except BaseException as e:
        outcome = "failed"
        error_type = type(e).__name__
        error_message = str(e).replace(str(Path(root).resolve()), "<project>")[:1200]
        error_fingerprint = hashlib.sha256(str(e).encode("utf-8", errors="replace")).hexdigest()
        raise
    finally:
        record(root, label, argv, started, time.monotonic() - tick, outcome, error_type, error_fingerprint, error_message)


def cli_root(argv):
    if len(argv) < 2 or argv[1].startswith("-") or argv[0] == "init":
        return None
    return Path(argv[1])


def collect_operations(root):
    root = Path(root).resolve()
    path = root / "telemetry/operations.jsonl"
    if not path.is_file() or not path.resolve().is_relative_to(root):
        return {"recorded": False, "attempts": None, "failures": None, "repeated": None}
    labels, fingerprints, causes = {}, {}, {}
    count = failures = malformed = 0
    with path.open(encoding="utf-8") as f:
        for line in f:
            try:
                row = json.loads(line)
                label, key, outcome = row["label"], row["fingerprint"], row["outcome"]
                if not isinstance(label, str) or not isinstance(key, str) or outcome not in ("success", "failed"):
                    raise ValueError("invalid row")
            except (ValueError, KeyError, TypeError):
                malformed += 1
                continue
            count += 1
            failures += outcome == "failed"
            labels.setdefault(label, {"attempts": 0, "failures": 0})
            labels[label]["attempts"] += 1
            labels[label]["failures"] += outcome == "failed"
            fingerprints[(label, key)] = fingerprints.get((label, key), 0) + 1
            cause = row.get('error_fingerprint')
            if outcome == 'failed' and isinstance(cause, str):
                causes[(label, cause)] = causes.get((label, cause), 0) + 1
    return {"recorded": True, "attempts": count, "failures": failures, "malformed": malformed,
            "repeated": sum(n - 1 for n in fingerprints.values()), "by_operation": labels,
            "repeated_failure_causes": [{"label": label, "fingerprint": cause, "count": n} for (label, cause), n in causes.items() if n > 1],
            "scope": "Instrumented local commands only; controller and child operations are separate observations, not host tokens, credits or a complete shell history."}

"""Read-only measured ledger intervals and retained render evidence."""
from datetime import datetime
import json
from pathlib import Path
import math


def interval(start, end):
    try:
        n = (datetime.fromisoformat(end) - datetime.fromisoformat(start)).total_seconds()
        return n if n >= 0 else None
    except (TypeError, ValueError):
        return None


def number(v):
    return v if type(v) in (int, float) and math.isfinite(v) and v >= 0 else None


def collect(root, data):
    root = Path(root).resolve()
    stages = {}
    open_attempts = {}
    events = []
    for row in data.get("history", []):
        name, kind = row.get("stage"), row.get("event")
        if name not in data["stages"]:
            continue
        if kind == "start":
            previous = open_attempts.pop(name, None)
            if previous:
                events.append(dict(stage=name, attempt=previous.get("attempt"),
                                   started=previous.get("at"), finished=None,
                                   outcome="superseded", elapsed_seconds=None))
            open_attempts[name] = row
        elif kind in ("complete", "fail", "block"):
            start = open_attempts.pop(name, None)
            if start:
                events.append(dict(stage=name, attempt=start.get("attempt"),
                                   started=start.get("at"), finished=row.get("at"),
                                   outcome=kind, elapsed_seconds=interval(start.get("at"), row.get("at"))))
    for name, start in open_attempts.items():
        events.append(dict(stage=name, attempt=start.get("attempt"), started=start.get("at"),
                           finished=None, outcome="open", elapsed_seconds=None))
    for name, stage in data["stages"].items():
        rows = [r for r in events if r["stage"] == name]
        stages[name] = dict(state=stage["state"], attempts=stage["attempts"],
                            recorded_attempts=len(rows), failures=sum(r["outcome"]=="fail" for r in rows),
                            elapsed_seconds=sum(r["elapsed_seconds"] for r in rows if r["elapsed_seconds"] is not None)
                            if any(r["elapsed_seconds"] is not None for r in rows) else None)
    # Only pinned retained native render evidence, not inferred historical previews.
    from project import sha
    renders = []
    seen = set()
    for stage in data["stages"].values():
        if stage["state"] != "completed":
            continue
        for row in stage["outputs"]:
            name = row["path"]
            if not name.endswith("-evidence.json") or name in seen:
                continue
            seen.add(name)
            path = (root / name).resolve()
            if not path.is_relative_to(root) or not path.is_file() or sha(path) != row["sha256"]:
                continue
            try:
                ev = json.loads(path.read_text(encoding="utf-8"))
                if not isinstance(ev, dict) or not isinstance(ev.get("checkpoint"), dict) or not isinstance(ev.get("settings"), dict):
                    continue
                cp, clean = ev["checkpoint"], ev.get("cleanCapture") or {}
                renders.append(dict(path=name, sha256=row["sha256"], scale=ev["settings"].get("scale"),
                                    wall_seconds=number(ev.get("renderWallSeconds")),
                                    frames=number(ev.get("frames")), rendered=number(cp.get("rendered")),
                                    reused=number(cp.get("reused")), clean_rendered=number(clean.get("rendered")),
                                    clean_reused=number(clean.get("reused")),
                                    resources=ev.get("resources"), performance=ev.get("performance"),
                                    complete=ev.get("failures")==[] and bool(ev.get("media")) and not ev.get("window") and not ev.get("batch")))
            except (OSError, ValueError, TypeError, AttributeError):
                continue
    from operation_log import collect_operations
    return dict(schema="video-creator.production-telemetry", version=1, stages=stages,
                local_operations=collect_operations(root),
                attempts=events, retained_renders=renders, host_tokens=None, host_active_seconds=None,
                limitation="Ledger elapsed intervals include idle and interruption time. Only current pinned render evidence is counted; historical retries, host tokens, active time and costs require host telemetry.")


def usage_summary(events):
    """Deduplicate exact repeated host export events; reject conflicting identities.
    An event is an externally measured delta, not a cumulative session counter.
    Unknown token counts remain unknown; the caller declares completeness separately.
    """
    if not isinstance(events, list) or not events or len(events) > 100000:
        raise ValueError("expected 1–100000 measured usage events")
    unique = {}
    roles = ("producer", "critic", "reviewer", "other")
    for row in events:
        if not isinstance(row, dict) or not isinstance(row.get("session"), str) or not row["session"].strip() or not isinstance(row.get("id"), str) or not row["id"].strip() or row.get("role") not in roles:
            raise ValueError("usage event needs session, id and role")
        count = row.get("output_tokens")
        if count is not None and (type(count) is not int or count < 0):
            raise ValueError("invalid usage token delta")
        active = row.get("active_seconds")
        if active is not None and number(active) is None:
            raise ValueError("invalid usage active interval")
        key = (row["session"], row["id"])
        value = (row["role"], count, active)
        if key in unique and unique[key] != value:
            raise ValueError("conflicting duplicate usage event")
        unique[key] = value
    def total(rows, index):
        values = [r[index] for r in rows]
        return sum(values) if values and all(v is not None for v in values) else None
    rows = list(unique.values())
    return dict(events=len(rows), duplicate_events=len(events)-len(rows),
                output_tokens=total(rows, 1), summed_active_seconds=total(rows, 2),
                by_role={role: dict(events=len(group), output_tokens=total(group, 1),
                                    summed_active_seconds=total(group, 2))
                         for role in roles if (group := [r for r in rows if r[0] == role])},
                limitation="Externally supplied per-event deltas; not authenticated. Summed active intervals may overlap across sessions and are not wall time.")

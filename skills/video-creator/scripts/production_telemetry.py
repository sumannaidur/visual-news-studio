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
    return dict(schema="video-creator.production-telemetry", version=1, stages=stages,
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


def transcript_usage(path, host, session, role):
    """Read explicitly selected JSONL export. Preserve measured deltas only.
    Claude streaming snapshots share message/request IDs; retain the largest
    monotonic output count, rejecting incompatible identity/model records.
    Antigravity planner rows use exported step identity. No estimated usage.
    """
    import hashlib
    if host not in ("claude", "antigravity") or role not in ("producer", "critic", "reviewer", "other") or not isinstance(session, str) or not session.strip():
        raise ValueError("unsupported transcript host, role or session")
    path = Path(path)
    if not path.is_file() or path.stat().st_size > 256 * 1024 * 1024:
        raise ValueError("transcript missing or exceeds 256 MiB")
    records, models, missing = {}, {}, 0
    digest = hashlib.sha256()
    lines = 0
    with path.open("rb") as inp:
        for raw in inp:
            digest.update(raw)
            lines += 1
            if lines > 200000 or len(raw) > 32 * 1024 * 1024:
                raise ValueError("transcript exceeds bounded reader limits")
            if not raw.strip():
                continue
            row = json.loads(raw)
            if not isinstance(row, dict):
                raise ValueError("transcript row is not an object")
            if host == "claude":
                if row.get("type") != "assistant":
                    continue
                message = row.get("message") or {}
                mid, req = message.get("id"), row.get("requestId")
                usage = message.get("usage") or {}
                model = message.get("model")
                if not isinstance(mid, str) or not mid or not isinstance(req, str) or not req:
                    missing += 1
                    continue
                event_id = json.dumps([mid, req], separators=(",", ":"))
                tokens = usage.get("output_tokens")
            else:
                if row.get("type") != "PLANNER_RESPONSE":
                    continue
                step = row.get("step_index")
                if type(step) is not int or step < 0:
                    missing += 1
                    continue
                event_id = str(step)
                tokens = row.get("output_tokens")
                model = row.get("model")
            if tokens is not None and (type(tokens) is not int or tokens < 0):
                raise ValueError("invalid exported token count")
            if event_id in records:
                if models[event_id] != model:
                    raise ValueError("conflicting transcript model identity")
                prev = records[event_id]
                if host == "antigravity" and prev != tokens:
                    raise ValueError("conflicting planner response step")
                if host == "claude" and prev is not None and tokens is not None and tokens < prev:
                    raise ValueError("nonmonotonic Claude usage snapshots")
                if tokens is not None:
                    records[event_id] = tokens
            else:
                records[event_id], models[event_id] = tokens, model
    events = [dict(session=session, id=event_id, role=role, output_tokens=count, active_seconds=None)
              for event_id, count in records.items()]
    return dict(events=events, missing_identity_rows=missing, lines=lines, sha256=digest.hexdigest(),
                unknown_counts=sum(x["output_tokens"] is None for x in events))


def import_usage(host, entries, cutoff_scope, declared_complete=False):
    """Combine non-overlapping, explicitly selected session exports.
    Never infer complete host accounting from successful file parsing.
    """
    if not isinstance(entries, list) or not 1 <= len(entries) <= 128 or not isinstance(cutoff_scope, str) or len(cutoff_scope.strip()) < 20:
        raise ValueError("usage needs 1–128 transcript entries and explicit cutoff scope")
    sessions, hashes, events, sources = set(), set(), [], []
    for row in entries:
        session, role = row["session"], row["role"]
        if session in sessions:
            raise ValueError("one export per session; do not include mirrored prefixes or overlapping snapshots")
        sessions.add(session)
        parsed = transcript_usage(row["path"], host, session, role)
        if parsed["sha256"] in hashes:
            raise ValueError("duplicate transcript export bytes")
        hashes.add(parsed["sha256"])
        events.extend(parsed["events"])
        if len(events) > 100000:
            raise ValueError("usage exceeds 100000 measured events")
        sources.append(dict(session=session, role=role, **{k:v for k,v in parsed.items() if k != "events"}))
    summary = usage_summary(events)
    roles = set(summary["by_role"])
    complete = (declared_complete is True and summary["output_tokens"] is not None
                and summary["output_tokens"] > 0 and {"producer", "critic", "reviewer"} <= roles
                and all(s["missing_identity_rows"] == 0 and s["unknown_counts"] == 0 for s in sources))
    # Null aggregate if any recognized response lacks identity; the measured
    # subset is still shown for diagnostics, never supplied as complete usage.
    output_tokens = summary["output_tokens"] if not any(s["missing_identity_rows"] for s in sources) else None
    return dict(schema="video-creator.transcript-usage", version=1, host=host,
                measurement_scope=cutoff_scope, usage_complete=complete,
                output_tokens=output_tokens, measured_subset=summary, sources=sources,
                usage_events=events, limitation="Explicit selected exports only; session inventory, cutoff and completeness are declared, not authenticated. No input-token, quota, cost or active-time inference.")

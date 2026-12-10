"""Script-driven narration stage: script artifact → validated, timed, combined narration with a duration report.

  python scripts/narration/stage.py validate <project> [--script script/script.json]
  python scripts/narration/stage.py claim-context <project> [--script script/script.json]
  python scripts/narration/stage.py run <project> --runtime <provider>=<runtime.json> [--script script/script.json]
                                       [--tolerance 0.10] [--max-attempts 3] [--gap-ms 200] [--accept-deviation "<reason>"]

Reads locale, narration provider/voice and duration_seconds from the project's resolved configuration (project.json),
uses the packaged provider interface (narrate.py) and records everything in the project ledger (project.py).
It never changes voice speed to hit a duration: off-target narration fails the stage with revision hints so the agent can
revise the script. Unchanged segments are reused. Exit codes: 0 completed, 1 failed/refused, 2 usage.
"""
import argparse
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import unicodedata

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
SCRIPTS = HERE.parent
PACKAGE = SCRIPTS.parent
sys.path.insert(0, str(HERE)); sys.path.insert(0, str(SCRIPTS))
import runtimes as launchers  # noqa: E402  (runtime-file discovery, P026.3)
from narrate import NarrationError, registry, route  # noqa: E402
from timeline import MITHI_EDGE_REVISION, validate as validate_timeline  # noqa: E402
from project import pid_alive  # noqa: E402
from estimate import authored_pauses, estimate  # noqa: E402

SCHEMA, VERSION = "video-creator.script", 1
ROLES = {"hook", "context", "mechanism", "contrast", "example", "transition", "resolution"}


class StageError(Exception):
    def __init__(self, code, message):
        super().__init__(f"[{code}] {message}"); self.code = code


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def py(*args):
    return subprocess.run([sys.executable, "-I", *map(str, args)], capture_output=True, text=True, encoding="utf-8")


def ledger(project, *args):
    if args[:2] == ("complete", "narration"):
        from project import main as ledger_main, LedgerError
        from operation_log import operation
        argv = [args[0], str(project), *map(str, args[1:])]
        with operation(project, "ledger:complete:narration", argv):
            try:
                return ledger_main(argv, completion_authority="narration")
            except LedgerError as error:
                raise StageError("ledger-refused", str(error)) from None
    done = py(SCRIPTS / "project.py", *args[:1], project, *args[1:])
    if done.returncode:
        raise StageError("ledger-refused", done.stderr.strip())
    return json.loads(done.stdout)


def load_project(project):
    data = json.loads((project / "project.json").read_text(encoding="utf-8"))
    cfg = data["config"]["effective"]
    return data, cfg


def claims_from_research(project, data, *, include_context=False):
    if data.get("claim_review_policy") in ("context-v1", "context-v2"):
        research = data["stages"]["research"]
        if research["state"] != "completed":
            raise StageError("research-not-verified", "complete research before script validation")
        try:
            outputs = {o["path"]: o["sha256"] for o in research["outputs"]}
            for rel, expected in outputs.items():
                path = (project / rel).resolve()
                if not path.is_relative_to(project.resolve()) or not path.is_file() or sha(path) != expected:
                    raise ValueError("stale research output: " + rel)
            if "research/claims.json" not in outputs:
                raise ValueError("canonical claims ledger missing")
            doc = json.loads((project / "research/claims.json").read_text(encoding="utf-8-sig"))
            claims = {c["id"]: c for c in doc["claims"] if c["status"] in ("verified", "uncertain", "owner-supplied")}
            if include_context:
                v = research.get("validation") or {}
                ev = (project / v["evidence"]).resolve()
                if not ev.is_relative_to(project.resolve()) or not ev.is_file() or sha(ev) != v.get("evidence_sha256"):
                    raise ValueError("stale research validation evidence")
                return claims
            return set(claims)
        except (OSError, ValueError, KeyError, TypeError) as error:
            raise StageError("research-not-verified", str(error)) from None
    if include_context:
        raise StageError("research-context-unavailable", "structured research context requires a context-v1 or context-v2 project")
    ids = set()
    for out in data["stages"]["research"]["outputs"]:
        try:
            doc = json.loads((project / out["path"]).read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        for claim in doc.get("claims", []) if isinstance(doc, dict) else []:
            if isinstance(claim, dict) and claim.get("id"):
                ids.add(claim["id"])
    return ids


def claim_context(project, data, script_path):
    """Read-only editorial view: each cited claim appears once, with its exact retained definition."""
    script_path = script_path.resolve()
    if not script_path.is_relative_to(project.resolve()) or not script_path.is_file():
        raise StageError("invalid-script", "script must be a project-local file")
    try:
        raw = script_path.read_bytes()
        script = json.loads(raw.decode("utf-8-sig"))
        if not isinstance(script, dict) or script.get("schema") != SCHEMA or script.get("version") != VERSION:
            raise ValueError("unsupported script schema")
        if not isinstance(script.get("segments"), list) or not script["segments"]:
            raise ValueError("script segments required")
        if script.get("locale") != data["config"]["effective"].get("locale"):
            raise ValueError("script locale differs from project")
    except (OSError, ValueError, KeyError, TypeError) as error:
        raise StageError("invalid-script", str(error)) from None
    claims = claims_from_research(project, data, include_context=True)
    segments, selected, seen = [], {}, set()
    for seg in script["segments"]:
        if (not isinstance(seg, dict) or not isinstance(seg.get("id"), str)
                or not seg["id"] or seg["id"] in seen
                or not isinstance(seg.get("text"), str) or not seg["text"].strip()):
            raise StageError("invalid-script", "segment id and text required; ids must be unique")
        seen.add(seg["id"])
        refs = seg.get("claims", [])
        if not isinstance(refs, list) or any(not isinstance(c, str) for c in refs):
            raise StageError("invalid-script", "claims must be a list of IDs")
        for cid in refs:
            if cid not in claims:
                raise StageError("unknown-claim", f"{seg['id']}: unknown or contradicted claim {cid}")
            if cid not in selected:
                c = claims[cid]
                selected[cid] = {k: c[k] for k in ("text", "status", "context", "event") if k in c}
                selected[cid]["sources"] = [
                    {k: source[k] for k in ("title", "url", "excerpt", "snapshot", "published", "accessed") if k in source}
                    for source in c["sources"]]
        segments.append(dict(id=seg["id"], text=seg["text"], claims=refs))
    return dict(scope="editorial comparison only; not factual entailment or approval",
                script=script_path.relative_to(project.resolve()).as_posix(),
                script_sha256=hashlib.sha256(raw).hexdigest(),
                research_sha256=sha(project / "research/claims.json"),
                locale=script.get("locale"), segments=segments, claims=selected)


def speaker_routes(script, default):
    """Resolve explicit project-local speaker identities; legacy scripts use one route."""
    if "speakers" not in script:
        if any(isinstance(seg, dict) and "speaker" in seg for seg in script["segments"]):
            raise StageError("invalid-dialogue", "speaker declarations required")
        return {}
    if len(script["segments"]) < 2:
        raise StageError("invalid-dialogue", "dialogue needs at least two segments")
    speakers = script["speakers"]
    if not isinstance(speakers, dict) or not 1 <= len(speakers) <= 16:
        raise StageError("invalid-dialogue", "speakers must contain 1..16 identities")
    routes, used = {}, set()
    for sid, spec in speakers.items():
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]{0,31}", sid) or not isinstance(spec, dict) or set(spec) != {"provider", "voice"}:
            raise StageError("invalid-dialogue", "speaker requires a stable id, provider and voice")
        provider, voice = spec["provider"], spec["voice"]
        if not isinstance(provider, str) or not isinstance(voice, str) or provider == "auto" or voice == "auto":
            raise StageError("invalid-dialogue", "speaker routes must be explicit")
        try:
            route(provider, default["locale"], voice)
        except NarrationError as error:
            raise StageError(error.code, str(error).split("] ", 1)[-1]) from None
        if (provider, voice) in used:
            raise StageError("invalid-dialogue", "distinct speakers require distinct supported voice routes")
        used.add((provider, voice))
        routes[sid] = dict(provider=provider, voice=voice, locale=default["locale"])
    for seg in script["segments"]:
        if not isinstance(seg, dict) or not isinstance(seg.get("speaker"), str) or seg["speaker"] not in routes:
            raise StageError("invalid-dialogue", "every dialogue segment needs a declared speaker")
    return routes


def speaker_turns(script, routes, combined):
    """Sample-exact speaking windows derived from the combined audio, not text estimates."""
    if not routes:
        return []
    segments = combined.get("segments", [])
    if [m["id"] for m in segments] != [seg["id"] for seg in script["segments"]]:
        raise StageError("invalid-dialogue", "combined segment order differs from script")
    turns, previous = [], 0
    for seg, m in zip(script["segments"], segments):
        start, count = m.get("offset_samples"), m.get("sample_count")
        if type(start) is not int or type(count) is not int or start < previous or count <= 0:
            raise StageError("invalid-dialogue", "speaker turns must be ordered, non-overlapping sample intervals")
        end = start + count
        total = combined.get("audio", {}).get("sample_count")
        if total is not None and (type(total) is not int or end > total):
            raise StageError("invalid-dialogue", "speaker turn exceeds combined audio")
        turns.append(dict(segment=seg["id"],speaker=seg["speaker"],**routes[seg["speaker"]],start=start,end=end))
        previous = end
    return turns


def validate_script(project, data, cfg, script_path):
    """Structural, locale, claim-reference and provider-limit validation. Returns (script, entry, locale_route)."""
    try:
        script = json.loads(script_path.read_text(encoding="utf-8-sig"))
    except (OSError, ValueError) as error:
        raise StageError("invalid-script", f"cannot read script JSON: {error}") from None
    if not isinstance(script, dict) or script.get("schema") != SCHEMA or script.get("version") != VERSION:
        raise StageError("invalid-script", f"expected schema {SCHEMA} v{VERSION}")
    locale, provider, voice = cfg.get("locale"), (cfg.get("narration") or {}).get("provider"), (cfg.get("narration") or {}).get("voice")
    if not locale:
        raise StageError("locale-unset", "the project configuration has no locale")
    if script.get("locale") != locale:
        raise StageError("locale-mismatch", f"script locale {script.get('locale')!r} differs from the project locale {locale!r}")
    if provider in (None, "auto") or voice in (None, "auto"):
        raise StageError("decision-required", "choose an explicit narration provider and voice (doctor/resolve --check lists them) and reconfigure the project")
    try:
        entry, loc = route(provider, locale, voice)
    except NarrationError as error:
        raise StageError(error.code, str(error).split("] ", 1)[-1]) from None
    segments = script.get("segments")
    if not isinstance(segments, list) or not segments:
        raise StageError("invalid-script", "segments must be a non-empty list")
    known_claims = claims_from_research(project, data)
    default = dict(provider=provider, voice=voice, locale=locale)
    speakers = speaker_routes(script, default)
    seen = set()
    for i, seg in enumerate(segments):
        if not isinstance(seg, dict):
            raise StageError("invalid-script", f"segment {i} must be an object")
        where = f"segment {i} ({seg.get('id')})"
        selected = speakers[seg["speaker"]] if speakers else default
        selected_entry, _ = route(selected["provider"], locale, selected["voice"])
        limit = (selected_entry.get("segment_limits") or {}).get("max_chars")
        if not isinstance(seg.get("id"), str) or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]{0,31}", seg["id"]) or seg["id"] in seen:
            raise StageError("invalid-script", f"{where}: id must be unique, 1-32 letters/digits/'-'/'_'")
        seen.add(seg["id"])
        if seg.get("role") not in ROLES:
            raise StageError("invalid-script", f"{where}: role must be one of {sorted(ROLES)}")
        text = seg.get("text")
        if not isinstance(text, str) or not " ".join(text.split()):
            raise StageError("invalid-script", f"{where}: text is empty")
        if limit and len(" ".join(text.split())) > limit:
            raise StageError("segment-too-long", f"{where}: {len(text)} characters exceeds the {selected['provider']} limit of {limit} ({selected_entry['segment_limits'].get('reason')}); split it")
        refs = seg.get("claims", [])
        if not isinstance(refs, list) or any(not isinstance(c, str) for c in refs):
            raise StageError("invalid-script", f"{where}: claims must be a list of IDs")
        unknown = [c for c in refs if c not in known_claims]
        if unknown:
            raise StageError("unknown-claim", f"{where}: unknown or contradicted research claims: {unknown}")
    try:
        authored_pauses(segments)
    except ValueError as error:
        raise StageError("invalid-script", str(error)) from None
    return script, entry, dict(provider=provider, voice=voice, locale=locale)


class RunnerLock:
    """One narration runner per project; records the active synthesis subprocess so a resume can confirm it has ended."""

    def __init__(self, project):
        self.file = project / "narration" / ".runner.lock"

    def __enter__(self):
        self.file.parent.mkdir(parents=True, exist_ok=True)
        if self.file.exists():
            info = json.loads(self.file.read_text(encoding="utf-8") or "{}")
            active = [p for p in (info.get("pid"), info.get("child")) if pid_alive(p)]
            if active:
                raise StageError("synthesis-active", f"a previous narration run is still active (process {active}); not resuming")
            self.file.unlink()
        self.info = {"pid": os.getpid(), "since": now()}
        self._write()
        return self

    def child(self, pid):
        self.info["child"] = pid; self._write()

    def _write(self):
        self.file.write_text(json.dumps(self.info), encoding="utf-8")

    def __exit__(self, *exc):
        self.file.unlink(missing_ok=True)


def pronunciation_risks(script):
    """Advisory text scan only; never normalize, expand or change spoken text."""
    findings = []
    for seg in script["segments"]:
        for m in re.finditer(r"\S+", seg["text"]):
            token = m.group()
            kinds = []
            if re.search(r"(?<![A-Za-z])[A-Z]{2,}(?![A-Za-z])", token):
                kinds.append("uppercase-acronym")
            if any(ch.isdecimal() for ch in token):
                kinds.append("numeric-expression")
            if re.search(r"[\u2010-\u2015/\-]", token):
                kinds.append("compound-or-separator")
            if re.search(r"[%°₹$€£]", token):
                kinds.append("unit-or-symbol")
            if not any(ch.isalnum() for ch in token):
                kinds.append("standalone-symbol")
            if kinds:
                findings.append(dict(segment=seg["id"], token=token, offset=m.start(), risks=kinds))
    return dict(scope="text-only advisory; verify actual model pronunciation and timing; no automatic substitution",
                total=len(findings), findings=findings[:80], omitted=max(0,len(findings)-80))


def speech_preflight(script, routes, default, strict_spoken=False):
    """Conservative pre-synthesis diagnostics; never infer a number's spoken meaning."""
    findings = []
    for seg in script["segments"]:
        selected = routes[seg["speaker"]] if routes else default
        if selected["provider"] != "mithi":
            continue
        for m in re.finditer(r"\S+", seg["text"]):
            token = m.group()
            # The native mapper requires a lexical core for every whitespace token.
            # A mark alone is not a spoken word either.
            if strict_spoken and selected["locale"] == "en-IN" and any(ch.isdecimal() for ch in token):
                findings.append(dict(segment=seg["id"], token=token, offset=m.start(), reason="explicit-spoken-numeric-expression-required"))
            if not any(unicodedata.category(ch)[0] in "LN" for ch in token):
                findings.append(dict(segment=seg["id"], token=token, offset=m.start(),
                                     reason="standalone-nonlexical-token"))
    return dict(scope="Mithi lexical admission and explicit spoken numbers for new en-IN projects; compound tokens remain advisory. Never infer a numeric reading; not pronunciation or timing verification",
                passed=not findings, total=len(findings), findings=findings[:80],
                omitted=max(0, len(findings)-80))


def duration_preflight(script, speakers, default, pauses, target, project=None):
    """Measured per-voice estimates only; unknown rates remain unknown."""
    estimates, unknown = [], []
    cached = {}
    if project is not None:
        for seg, selected, text, name in segment_jobs(script, speakers, default):
            try:
                item = json.loads((project / "narration" / "segments" / f"{name}.timeline.json").read_text(encoding="utf-8"))
                if not segment_issues(item, text, selected, f"narration/segments/{name}.wav", project):
                    cached[seg["id"]] = item["audio"]["sample_count"] / item["audio"]["sample_rate"]
            except (OSError, ValueError, KeyError, TypeError, StageError):
                pass
    for seg in script["segments"]:
        selected = speakers[seg["speaker"]] if speakers else default
        voice = selected["provider"] + "/" + selected["voice"]
        if seg["id"] in cached:
            estimates.append({"id": seg["id"], "voice": voice, "seconds": cached[seg["id"]],
                              "confidence": "measured-exact-cache", "heldout_error": 0})
            continue
        try:
            row = estimate([dict(seg, pause_after_ms=0)], voice, 0, locale=selected["locale"])
            estimates.append({"id": seg["id"], "voice": voice, "seconds": row["estimated_seconds"],
                              "confidence": row["rate"]["confidence"], "heldout_error": row["rate"]["heldout_segment_error"]})
        except (LookupError, ValueError):
            unknown.append({"id": seg["id"], "voice": voice})
    total = round(sum(x["seconds"] for x in estimates) + sum(pauses) / 1000, 2) if not unknown else None
    return {"segments": estimates, "unmeasured": unknown, "estimated_seconds": total,
            "outside_default_tolerance": abs(total / target - 1) > .10 if total is not None and target else None,
            "target_seconds": target, "deviation": round(total / target - 1, 3) if total is not None and target else None,
            "scope": "Advisory estimate before synthesis; actual measured duration decides. Author spoken numbers, symbols and punctuation explicitly; never guess expansions."}


def mapping_failure_detail(project, name):
    """Expose the retained provider's actual rejection rather than a list of all null words."""
    path = project / "narration" / "segments" / f"{name}.mapping.json"
    try:
        if path.stat().st_size > 4 * 1024 * 1024:
            return ""
        doc = json.loads(path.read_text(encoding="utf-8"))
        if doc.get("result") == "rejected" and isinstance(doc.get("reason"), str):
            return f"; provider rejection: {doc['reason'][:600]}"
    except (OSError, ValueError, TypeError, AttributeError):
        pass
    return ""


def segment_issues(item, text, selected, expected_audio, project):
    """Validate actual candidate identity and complete measured word/phrase mapping."""
    validate_timeline(item, project)
    if item["audio"]["path"] != expected_audio or item["locale"] != selected["locale"] or item["text"]["speech"] != text:
        raise ValueError("segment identity differs from current request")
    if item.get("timing", {}).get("provider") != selected["provider"]:
        raise ValueError("segment provider differs from current request")
    expected = [(m.group(),m.start(),m.end()) for m in re.finditer(r"\S+", text)]
    words = [r for r in item["records"] if r["kind"] == "word"]
    actual = [(r["label"],r["text_ref"]["start"],r["text_ref"]["end"]) for r in words]
    if actual != expected or any(r["text_ref"]["field"] != "speech" for r in words):
        raise ValueError("segment word coverage differs from current text")
    phrases = [r for r in item["records"] if r["kind"] == "phrase"]
    if not phrases:
        raise ValueError("segment has no phrase timing")
    # A timed word must also be covered by a timed phrase. Do not infer timing
    # for a rejected provider mapping, including a partially mapped phrase.
    missing = [r["label"] for r in words + phrases if r["source"] not in ("native_model","forced_alignment","manual")]
    for w in words:
        if w["source"] is not None and not any(p["source"] is not None and p["start"] <= w["start"] and w["end"] <= p["end"] for p in phrases):
            missing.append(w["label"])
    return missing


def segment_ok(project, name, text, selected):
    """A previously produced segment is reused only if its timeline validates against its WAV (hash, timebase)."""
    tl = project / "narration" / "segments" / f"{name}.timeline.json"
    wav = project / "narration" / "segments" / f"{name}.wav"
    if not tl.exists() and not wav.exists():
        return None
    try:
        item = json.loads(tl.read_text(encoding="utf-8"))
        issues = segment_issues(item, text, selected, wav.relative_to(project).as_posix(), project)
        # An unmapped but valid provider candidate is retained for diagnosis;
        # repeating the same deterministic text is not a pronunciation repair.
        if issues:
            raise StageError("segment-unmapped", f"{name}: unmapped word/phrase timing: {issues[:8]}{mapping_failure_detail(project, name)}; revise the affected script segment")
        return item
    except StageError:
        raise
    except Exception:
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        for f in (project / "narration" / "segments").glob(f"{name}.*"):  # preserve, never delete
            f.rename(f.with_name(f"{f.name}.corrupt-{stamp}"))
        return None


def segment_jobs(script, speakers, default):
    """Retain the existing exact per-segment cache identity and script order."""
    jobs = []
    for seg in script["segments"]:
        selected = speakers[seg["speaker"]] if speakers else default
        text = " ".join(seg["text"].split())
        cache_inputs = [text, selected["locale"], selected["provider"], selected["voice"]]
        if selected["provider"] == "mithi":
            cache_inputs.append(MITHI_EDGE_REVISION)
        key = hashlib.sha256(json.dumps(cache_inputs, ensure_ascii=False).encode()).hexdigest()[:10]
        jobs.append((seg, selected, text, f"{seg['id']}-{key}"))
    return jobs


def pending_group(project, jobs, index, single=False):
    """Batch only contiguous missing Mithi segments of the exact same route."""
    first = jobs[index]
    group = [first]
    if single or first[1]["provider"] != "mithi":
        return group
    for job in jobs[index+1:index+8]:
        _, selected, text, name = job
        if selected != first[1]:
            break
        try:
            if segment_ok(project, name, text, selected) is not None:
                break
        except StageError:
            # Do not synthesize an already rejected candidate, or skip over it.
            break
        group.append(job)
    return group


def synthesize_group(project, group, runtimes, lock):
    """One existing native provider process; never retry silently on partial failure."""
    selected = group[0][1]
    segs_dir = project / "narration" / "segments"
    rows = []
    for _, _, text, name in group:
        text_file = segs_dir / f"{name}.txt"
        text_file.write_text(text + "\n", encoding="utf-8")
        rows.append(dict(id=name, text_file=text_file.relative_to(project).as_posix()))
    cmd = [sys.executable, "-I", str(HERE / "narrate.py"), "batch" if len(rows)>1 else "synth",
           "--project", str(project), "--provider", selected["provider"], "--locale", selected["locale"],
           "--voice", selected["voice"], "--runtime", runtimes[selected["provider"]], "--out-dir", "narration/segments"]
    if len(rows)>1:
        # Retain a small uniquely named request for interrupted-run diagnosis.
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", suffix=".json",
                                         prefix="batch-request-", dir=segs_dir, delete=False) as request:
            json.dump(rows, request, ensure_ascii=False)
        cmd += ["--batch-file", request.name]
    else:
        cmd += ["--text-file", rows[0]["text_file"], "--id", rows[0]["id"]]
    proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding="utf-8")
    lock.child(proc.pid)
    out, err = proc.communicate()
    if proc.returncode:
        details = [f"{seg['id']}{detail}" for seg, _, _, name in group
                   if (detail := mapping_failure_detail(project, name))]
        reason = (err.strip() or out.strip())[-600:]
        if details:
            reason += "; " + "; ".join(details)[:1200]
        raise StageError("synthesis-failed", f"segments {[job[0]['id'] for job in group]}: {reason}; retain valid prefix and repair only the affected segment")
    return len(rows)


def run(a):
    project = Path(a.project).resolve()
    data, cfg = load_project(project)
    script_rel = a.script
    script_path = project / script_rel
    sstage = data["stages"]["script"]
    if sstage["state"] != "completed" or not any(o["path"] == Path(script_rel).as_posix() and o["sha256"] == sha(script_path) for o in sstage["outputs"] if script_path.exists()):
        raise StageError("script-not-verified", f"{script_rel} must be a verified output of the completed script stage")
    script, entry, r = validate_script(project, data, cfg, script_path)
    speakers = speaker_routes(script, r)
    try:
        pauses = authored_pauses(script["segments"], a.gap_ms)
    except ValueError as error:
        raise StageError("invalid-script", str(error)) from None
    preflight = speech_preflight(script, speakers, r, data.get("authoring_workflow_policy") == "first-pass-v3")
    if not preflight["passed"]:
        raise StageError("speech-preflight", f"author locale-appropriate spoken wording or attach punctuation before synthesis: {preflight['findings'][:8]}")
    providers = sorted({speakers[seg["speaker"]]["provider"] for seg in script["segments"]} if speakers else {r["provider"]})
    runtimes = launchers.discover(providers, dict(x.split("=", 1) for x in a.runtime))
    for provider in providers:
        if provider not in runtimes:
            raise StageError("missing-runtime", f"no runtime file for {provider}: create {launchers.runtime_dir() / (provider + '.json')} or pass --runtime {provider}=<runtime.json>")
    nstage = data["stages"]["narration"]
    with RunnerLock(project) as lock:
        if nstage["state"] != "running":
            ledger(project, "start", "narration")
        segs_dir = project / "narration" / "segments"; segs_dir.mkdir(parents=True, exist_ok=True)
        report = dict(run_at=now(), provider=r["provider"], voice=r["voice"], locale=r["locale"], segments=[], pronunciation_risks=pronunciation_risks(script))
        if speakers:
            report["speakers"] = speakers
        jobs = segment_jobs(script, speakers, r)
        synthesized = set()
        report["synthesis_processes"] = 0
        report["batch_sizes"] = []
        for index, (seg, selected, text, name) in enumerate(jobs):
            try:
                item = segment_ok(project, name, text, selected)
                reused = item is not None and name not in synthesized
                if item is None:
                    if name in synthesized:
                        raise StageError("segment-invalid", f"{seg['id']}: previously returned batch output is missing or invalid; inspect retained evidence before recovery")
                    group = pending_group(project, jobs, index, a.single_segments)
                    size = synthesize_group(project, group, runtimes, lock)
                    report["synthesis_processes"] += 1
                    report["batch_sizes"].append(size)
                    synthesized.update(job[3] for job in group)
                    # Validate the new artifact, not a provider's success assertion.
                    item = json.loads((segs_dir / f"{name}.timeline.json").read_text(encoding="utf-8"))
            except (StageError, OSError, ValueError, KeyError, TypeError) as error:
                ledger(project, "fail", "narration", "--reason", str(error))
                if isinstance(error, StageError):
                    raise
                raise StageError("segment-invalid", f"{seg['id']}: {error}") from None
            try:
                missing = segment_issues(item, text, selected, f"narration/segments/{name}.wav", project)
            except (ValueError, KeyError, TypeError, OSError) as error:
                ledger(project, "fail", "narration", "--reason", f"invalid segment {seg['id']}: {error}")
                raise StageError("segment-invalid", f"{seg['id']}: {error}") from None
            if missing:
                reason = f"{seg['id']}: unmapped word/phrase timing {missing[:8]}{mapping_failure_detail(project, name)}; inspect narration/segments/{name}.mapping.json when present and revise only this segment"
                ledger(project, "fail", "narration", "--reason", reason)
                raise StageError("segment-unmapped", reason)
            rate = item["audio"]["sample_rate"]
            words = [x for x in item["records"] if x["kind"] == "word"]
            report["segments"].append(dict(id=seg["id"], role=seg["role"], file=name, reused=reused, chars=len(text),
                                           seconds=round(item["audio"]["sample_count"] / rate, 3), words=len(words),
                                           words_mapped=sum(1 for w in words if w["source"]), sha256=item["audio"]["sha256"], timeline_sha256=sha(segs_dir / f"{name}.timeline.json"), run_id=item["run_id"]))
            if speakers:
                report["segments"][-1].update(speaker=seg["speaker"], **selected)
        # Pause-only edits reuse the exact same verified speech segments.
        # Preserve the legacy cache key when no authored pause overrides exist.
        report["added_pauses_ms"] = pauses
        gap_identity = pauses if any("pause_after_ms" in seg for seg in script["segments"]) else a.gap_ms
        combo = hashlib.sha256(json.dumps([[s["file"], s["sha256"], s["timeline_sha256"]] for s in report["segments"]] + [gap_identity]).encode()).hexdigest()[:10]
        out_wav, out_tl = f"narration/narration-{combo}.wav", f"narration/narration-{combo}.timeline.json"
        try:
            combined = json.loads((project / out_tl).read_text(encoding="utf-8")); validate_timeline(combined, project); report["combined_reused"] = True
        except Exception:
            done = py(HERE / "narrate.py", "combine", "--project", project, "--id", f"narration-{combo}", "--gap-ms", ",".join(map(str, pauses[:-1])) or "0", "--tail-ms", pauses[-1], "--out-wav", out_wav,
                      "--out-timeline", out_tl, *[f"{s['id']}=narration/segments/{s['file']}.timeline.json" for s in report["segments"]])
            if done.returncode:
                ledger(project, "fail", "narration", "--reason", f"combining failed: {done.stderr.strip()[-300:]}")
                raise StageError("combine-failed", done.stderr.strip()[-300:])
            combined = json.loads((project / out_tl).read_text(encoding="utf-8")); validate_timeline(combined, project); report["combined_reused"] = False
        rate = combined["audio"]["sample_rate"]
        if [m["gap_after_samples"] for m in combined["segments"]] != [p * rate // 1000 for p in pauses] or any(p * rate % 1000 for p in pauses):
            raise StageError("combine-failed", "combined timeline does not preserve authored pause samples")
        if speakers:
            report["speaker_turns"] = speaker_turns(script, speakers, combined)
            report["speaker_turn_sample_rate"] = combined["audio"]["sample_rate"]
        # Duration against the configured target; revision hints, never speed changes.
        measured = combined["audio"]["sample_count"] / combined["audio"]["sample_rate"]
        target = cfg.get("duration_seconds")
        deviation = (measured - target) / target if target else 0.0
        nominal_within = abs(deviation) <= a.tolerance
        # One output-frame (at most 50 ms) of boundary tolerance, only for new
        # projects. No speech speed change or rounding of the actual audio clock.
        frame_slack = min(0.05,1/max(1,cfg.get("fps",30))) if data.get("release_hardening_policy")=="rc3026-v1" else 0
        within = nominal_within or bool(target and abs(measured-target)<=target*a.tolerance+frame_slack+1e-9)
        hist_file = project / "narration" / "duration-history.json"
        history = json.loads(hist_file.read_text(encoding="utf-8")) if hist_file.exists() else []
        attempt = len([h for h in history if not h["within"]]) + (0 if within else 1)
        hints = []
        if not within:
            excess = measured - target
            ranked = sorted(report["segments"], key=lambda s: s["seconds"], reverse=excess > 0)
            budget = abs(excess)
            for s in ranked:
                if budget <= 0:
                    break
                hints.append(dict(id=s["id"], role=s["role"], seconds=s["seconds"], suggestion="shorten" if excess > 0 else "expand or add a segment"))
                budget -= s["seconds"] * (0.3 if excess > 0 else 0.5)
        history.append(dict(at=now(), measured_seconds=round(measured, 3), target_seconds=target, deviation=round(deviation, 4), within=within,
                            script_sha256=sha(script_path), combined=out_wav))
        hist_file.write_text(json.dumps(history, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        accepted = bool(a.accept_deviation) and not within
        integrity = all(s["words"] == s["words_mapped"] for s in report["segments"]) and combined["validation"] == "unreviewed" \
            and combined["audio"]["sha256"] == sha(project / out_wav)
        evidence = dict(stage="narration", passed=integrity and (within or accepted), integrity=integrity, timing_status=combined["validation"],
                        measured_seconds=round(measured, 3), target_seconds=target, tolerance=a.tolerance, deviation=round(deviation, 4), within_tolerance=within,
                        nominal_within_tolerance=nominal_within, duration_boundary_slack_seconds=frame_slack,
                        accepted_deviation=a.accept_deviation if accepted else None, attempt=attempt, max_attempts=a.max_attempts,
                        revision_hints=hints, combined=dict(wav=out_wav, timeline=out_tl, sha256=combined["audio"]["sha256"], run_id=combined["run_id"]), **report)
        ev_path = project / "narration" / "narration-evidence.json"
        ev_path.write_text(json.dumps(evidence, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        if evidence["passed"]:
            ledger(project, "complete", "narration", "--output", project / out_wav, "--output", project / out_tl, "--evidence", ev_path)
            return evidence, 0
        if not integrity:
            reason = "narration integrity check failed (unmapped words or hash mismatch)"
        elif attempt >= a.max_attempts:
            reason = f"unresolved-duration-deviation: {measured:.1f}s vs {target}s target after {attempt} attempts; revise the script, change the target, or accept explicitly"
        else:
            reason = f"duration-off-target: {measured:.1f}s vs {target}s (±{a.tolerance:.0%}); revise segments {[h['id'] for h in hints]} and re-complete the script stage"
        ledger(project, "fail", "narration", "--reason", reason, "--evidence", ev_path)
        return evidence | {"failure": reason}, 1


def main(argv):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("command", choices=["validate", "run", "claim-context"])
    ap.add_argument("project")
    ap.add_argument("--script", default="script/script.json")
    ap.add_argument("--runtime", action="append", default=[])
    ap.add_argument("--tolerance", type=float, default=0.10)
    ap.add_argument("--max-attempts", type=int, default=3)
    ap.add_argument("--gap-ms", type=int, default=200)
    ap.add_argument("--accept-deviation")
    ap.add_argument("--single-segments", action="store_true", help="diagnostic: disable Mithi batch reuse of the loaded model")
    a = ap.parse_args(argv)
    project = Path(a.project).resolve()
    if project.is_relative_to(PACKAGE):
        raise StageError("invalid-project", "projects must live outside the Skill package")
    if a.command == "claim-context":
        data, _ = load_project(project)
        return claim_context(project, data, project / a.script), 0
    if a.command == "validate":
        data, cfg = load_project(project)
        script, entry, r = validate_script(project, data, cfg, project / a.script)
        speakers = speaker_routes(script, r)
        preflight = speech_preflight(script, speakers, r, data.get("authoring_workflow_policy") == "first-pass-v3")
        try:
            pauses = authored_pauses(script["segments"], a.gap_ms)
        except ValueError as error:
            raise StageError("invalid-script", str(error)) from None
        return dict(valid=preflight["passed"], segments=len(script["segments"]), speakers=speakers, added_pauses_ms=pauses, pronunciation_risks=pronunciation_risks(script), speech_preflight=preflight, duration_preflight=duration_preflight(script, speakers, r, pauses, cfg.get("duration_seconds"), project), **r), (0 if preflight["passed"] else 1)
    return run(a)


if __name__ == "__main__":
    try:
        from operation_log import operation, cli_root
        from contextlib import nullcontext
        argv = sys.argv[1:]
        root = cli_root(argv)
        with operation(root, "narration:" + argv[0], argv) if root else nullcontext():
            result, code = main(argv)
            print(json.dumps(result, ensure_ascii=True, indent=2))
            if code:
                sys.exit(code)
        sys.exit(0)
    except StageError as error:
        print(str(error), file=sys.stderr)
        sys.exit(1)

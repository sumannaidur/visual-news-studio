"""Creative-plan contract, validator and speech cue resolver (standard library only).

  python scripts/plan.py validate <project> [--plan plan/creative-plan.json]          check and resolve without touching the ledger
  python scripts/plan.py resolve  <project> [--plan plan/creative-plan.json] [--out plan/resolved-plan.json] [--review-note plan/creative-decisions.md]

The plan records the agent's creative decisions (story roles, concepts, motifs, shots, assets, camera, transitions,
speech-anchored cues, guardrails). This tool never makes creative choices: it validates references and turns speech
anchors into sample-exact times from the verified narration timeline, whatever provider produced it. `resolve` runs the
ledger's creative-plan stage for legacy projects. Subject-neutral projects first resolve a draft, without completing the ledger;\nfinal resolution requires the existing review note bound to the exact saved plan, resolved plan and narration.\nThis verifies review provenance, not semantic or artistic judgment. Exit codes: 0 ok, 1 invalid, 2 usage.
"""
import argparse
import hashlib
import json
import math
import re
from pathlib import Path
import subprocess
import sys
import unicodedata

sys.dont_write_bytecode = True
SCRIPTS = Path(__file__).resolve().parent
PACKAGE = SCRIPTS.parent
sys.path.insert(0, str(SCRIPTS / "narration"))
from timeline import validate as validate_timeline  # noqa: E402
sys.path.insert(0, str(SCRIPTS))
from project import Project, LedgerError, reconcile, input_problem, verify_research_outputs  # noqa: E402

SCHEMA, VERSION = "video-creator.creative-plan", 1
ROLES = {"hook", "context", "mechanism", "contrast", "example", "transition", "resolution"}
ASSET_KINDS = {"original", "procedural", "licensed", "public-domain", "user-supplied"}
MIN_SHOT_SECONDS = 0.3
CUE_ID = re.compile(r"^[a-z0-9][a-z0-9._-]*$")  # legacy addressable cue ids
NATIVE_ID = re.compile(r"[a-z][a-z0-9-]{0,63}")  # shared shot and measured beat contracts


class PlanError(Exception):
    def __init__(self, code, message):
        super().__init__(f"[{code}] {message}"); self.code = code


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def norm(text):
    """Compare spoken words without surrounding punctuation (Unicode-aware, any script); never alter inner characters."""
    text = " ".join(str(text).split())
    while text and unicodedata.category(text[0]).startswith("P"):
        text = text[1:]
    while text and unicodedata.category(text[-1]).startswith("P"):
        text = text[:-1]
    return text


class Resolver:
    """Resolves anchors against a validated timeline (word/phrase records with integer sample bounds and provenance)."""

    def __init__(self, timeline):
        self.t = timeline
        self.rate = timeline["audio"]["sample_rate"]
        self.count = timeline["audio"]["sample_count"]
        self.words = [r for r in timeline["records"] if r["kind"] == "word"]
        self.phrases = [r for r in timeline["records"] if r["kind"] == "phrase"]
        self.segments = {s["id"]: s for s in timeline.get("segments", [])}

    def _scope(self, records, anchor, where):
        seg = anchor.get("segment")
        if seg is None:
            return records
        if seg not in self.segments:
            raise PlanError("unknown-segment", f"{where}: segment {seg!r} is not in the narration")
        return [r for r in records if r.get("segment") == seg]

    def _pick(self, matches, anchor, where, what):
        occurrence = anchor.get("occurrence")
        if occurrence is not None:
            if not isinstance(occurrence, int) or not 1 <= occurrence <= len(matches):
                raise PlanError("missing-reference", f"{where}: {what} occurrence {occurrence} not found ({len(matches)} matches)")
            return matches[occurrence - 1]
        if not matches:
            raise PlanError("missing-reference", f"{where}: {what} not found in the narration")
        if len(matches) > 1:
            raise PlanError("ambiguous-reference", f"{where}: {what} occurs {len(matches)} times; add segment or occurrence")
        return matches[0]

    def anchor(self, anchor, where, shot_starts=None):
        if not isinstance(anchor, dict):
            raise PlanError("invalid-anchor", f"{where}: anchor must be an object")
        edge = anchor.get("edge", "start")
        if edge not in ("start", "end"):
            raise PlanError("invalid-anchor", f"{where}: edge must be start or end")
        offset = anchor.get("offset_ms", 0)
        if not isinstance(offset, (int, float)) or isinstance(offset, bool) or not math.isfinite(offset):
            raise PlanError("invalid-anchor", f"{where}: offset_ms must be a number")
        if "word" in anchor:
            scope = self._scope(self.words, anchor, where)
            target = norm(anchor["word"])
            record = self._pick([r for r in scope if norm(r["label"]) == target], anchor, where, f"word {anchor['word']!r}")
            kind = "word"
        elif "phrase" in anchor or "phrase_index" in anchor:
            scope = self._scope(self.phrases, anchor, where)
            if "phrase_index" in anchor:
                i = anchor["phrase_index"]
                if not isinstance(i, int) or not 0 <= i < len(scope):
                    raise PlanError("missing-reference", f"{where}: phrase_index {i} out of range ({len(scope)} phrases)")
                record = scope[i]
            else:
                target = " ".join(str(anchor["phrase"]).split())
                record = self._pick([r for r in scope if " ".join(r["label"].split()) == target], anchor, where, "phrase")
            kind = "phrase"
        elif "segment" in anchor:
            seg = self.segments.get(anchor["segment"]) or (_ for _ in ()).throw(PlanError("unknown-segment", f"{where}: segment {anchor['segment']!r} is not in the narration"))
            start, end = seg["offset_samples"], seg["offset_samples"] + seg["sample_count"]
            record = dict(start=start, end=end, source="segment_boundary", label=anchor["segment"], kind="segment")
            kind = "segment"
        elif "shot" in anchor:
            if shot_starts is None or anchor["shot"] not in shot_starts:
                raise PlanError("unknown-shot", f"{where}: shot-relative anchor needs an earlier-resolved shot {anchor['shot']!r}")
            base = shot_starts[anchor["shot"]]
            record = dict(start=base, end=base, source="shot_relative", label=anchor["shot"], kind="shot")
            kind = "shot"
        elif anchor == {} or set(anchor) <= {"offset_ms", "edge", "at"} and anchor.get("at") in ("narration-start", "narration-end"):
            point = 0 if anchor.get("at", "narration-start") == "narration-start" else self.count
            record = dict(start=point, end=point, source="narration_bounds", label=anchor.get("at", "narration-start"), kind="bounds")
            kind = "bounds"
        else:
            raise PlanError("invalid-anchor", f"{where}: anchor needs word, phrase, phrase_index, segment, shot or at")
        if record.get("start") is None or record.get("source") is None:
            raise PlanError("unmapped-reference", f"{where}: {kind} {record.get('label')!r} has no measured timing; a time is never invented")
        sample = (record["start"] if edge == "start" else record["end"]) + round(offset * self.rate / 1000)
        if not 0 <= sample <= self.count:
            raise PlanError("out-of-range", f"{where}: resolves to sample {sample}, outside the narration (0-{self.count})")
        return dict(sample=sample, seconds=round(sample / self.rate, 4), kind=kind, label=record.get("label"), segment=record.get("segment"),
                    timing_source=record["source"], edge=edge, offset_ms=offset)


DIRECTION_FIELDS = ("action", "environment", "composition", "viewpoint", "lighting",
                    "performance", "sound", "continuity", "technique")


def validate_direction(shot, assets, required):
    """Editorial intent only; never imply that a renderer implements these directions."""
    sid = shot["id"]
    if "direction" not in shot and not required:
        return
    direction = shot.get("direction")
    if not isinstance(direction, dict):
        raise PlanError("invalid-direction", f"shot {sid}: direction must be an object")
    for key in DIRECTION_FIELDS:
        value = direction.get(key)
        if isinstance(value, str) and value.strip():
            continue
        # Action, composition, continuity and technique are essential even for abstract shots.
        if key not in ("action", "composition", "continuity", "technique") and isinstance(value, dict) and set(value) == {"omit"} and isinstance(value["omit"], str) and value["omit"].strip():
            continue
        raise PlanError("invalid-direction", f"shot {sid}: direction.{key} needs a specific intent or permitted omission")
    refs = direction.get("assets")
    if not isinstance(refs, list) or any(not isinstance(a, str) or a not in assets for a in refs):
        raise PlanError("invalid-direction", f"shot {sid}: direction.assets must list declared asset IDs (or be empty)")
    if len(set(refs)) != len(refs):
        raise PlanError("invalid-direction", f"shot {sid}: duplicate direction asset")


def validate_planned_artwork(plan):
    """Use existing object/asset IDs; no new producer checklist or proof of pixels."""
    for shot in plan["shots"]:
        sid=shot["id"]
        objects=shot.get("objects")
        if not isinstance(objects,list) or not 1<=len(objects)<=32 or any(
            not isinstance(o,dict) or not isinstance(o.get("id"),str) or not NATIVE_ID.fullmatch(o["id"])
            for o in objects):
            raise PlanError("plan-artwork",f"{sid}: plan 1–32 meaningful named artwork objects")
        if len({o["id"] for o in objects})!=len(objects):
            raise PlanError("plan-artwork",f"{sid}: duplicate planned object ID")
        assets=shot["direction"]["assets"]
        mapped=[o["asset"] for o in objects if o.get("asset") is not None]
        if any(not isinstance(a,str) for a in mapped) or set(mapped)!=set(assets):
            raise PlanError("plan-artwork",f"{sid}: direction.assets must equal the assets mapped to planned objects")
        if not assets:
            raise PlanError("plan-artwork",f"{sid}: identify at least one material artwork asset (including authored diagrams or text artwork)")


def validate_style_review(plan, styles, required=False):
    """Check declared per-shot alternatives, not the truth of artistic judgment."""
    review = plan.get("style_review")
    if review is None and not required:
        return
    if not isinstance(review, dict) or review.get("mode") not in ("auto", "explicit"):
        raise PlanError("style-review", "style_review mode must be auto or explicit")
    def note(v):
        return isinstance(v, str) and bool(v.strip()) and len(v) <= 1500
    if not note(review.get("reason")):
        raise PlanError("style-review", "record why the single or mixed route serves the story")
    if review["mode"] == "explicit" and not note(review.get("constraint")):
        raise PlanError("style-review", "identify the actual user or saved style constraint")
    native = set(styles) - {"adaptive-hybrid", "3d-explainer"}
    selected = []
    for shot in plan.get("shots", []):
        chosen = shot.get("style") if plan.get("style") == "adaptive-hybrid" else plan.get("style")
        options = shot.get("style_options")
        if chosen not in native or not isinstance(options, list) or not options or len(options) > len(native):
            raise PlanError("style-review", "each shot needs supported native style options")
        seen = set()
        for opt in options:
            if not isinstance(opt, dict) or opt.get("style") not in native or opt["style"] in seen or not note(opt.get("reason")):
                raise PlanError("style-review", "unique native options with scene-specific reasons required")
            seen.add(opt["style"])
        if chosen not in seen or (review["mode"] == "auto" and len(seen) < 2):
            raise PlanError("style-review", "compare at least two native options per auto shot including the selected style")
        if not note(shot.get("style_reason")):
            raise PlanError("style-review", "each shot needs a selection reason, even in a single-style plan")
        selected.append(chosen)
    if plan.get("style") == "adaptive-hybrid" and len(set(selected)) < 2:
        raise PlanError("style-review", "hybrid needs at least two distinct native backends")
    if not selected:
        raise PlanError("style-review", "shot review is empty")


def validate_plan(plan, timeline, styles):
    """Return the resolved plan or raise PlanError. Checks structure, references, coverage, ordering and bounds."""
    if plan.get("schema") != SCHEMA or plan.get("version") != VERSION:
        raise PlanError("invalid-plan", f"expected schema {SCHEMA} v{VERSION}")
    style = plan.get("style")
    if style not in styles:
        raise PlanError("unknown-style", f"style {style!r} is not a registered style")
    if not isinstance(plan.get("style_reason"), str) or not plan["style_reason"].strip():
        raise PlanError("invalid-plan", "style_reason must record why this style serves the topic")
    for key in plan.get("extensions", {}):
        if key not in styles:
            raise PlanError("unknown-style", f"extension {key!r} is not a registered style")
    r = Resolver(timeline)
    for i, s in enumerate(plan.get("story", [])):
        if s.get("segment") not in r.segments or s.get("role") not in ROLES:
            raise PlanError("invalid-plan", f"story[{i}]: needs a narration segment and a role in {sorted(ROLES)}")
    if not isinstance(plan.get("guardrails"), list):
        raise PlanError("invalid-plan", "guardrails must be a list (it may be empty only if you decided none apply)")
    assets = {}
    for a in plan.get("assets", []):
        if not a.get("id") or a["id"] in assets or a.get("kind") not in ASSET_KINDS or not a.get("description"):
            raise PlanError("invalid-asset", f"asset {a.get('id')!r}: needs a unique id, a description and kind in {sorted(ASSET_KINDS)}")
        if a["kind"] in ("licensed", "public-domain", "user-supplied") and not (a.get("source") and a.get("license")):
            raise PlanError("asset-provenance", f"asset {a['id']!r}: {a['kind']} assets need source and license")
        assets[a["id"]] = a
    motifs = {m["id"]: m for m in plan.get("motifs", []) if m.get("id") and m.get("stands_for")}
    if len(motifs) != len(plan.get("motifs", [])):
        raise PlanError("invalid-plan", "every motif needs a unique id and what it stands_for")
    shots = plan.get("shots")
    if not isinstance(shots, list) or not shots:
        raise PlanError("invalid-plan", "shots must be a non-empty list (the count is yours)")
    cinematic = plan.get("cinematic", False)
    if not isinstance(cinematic, bool):
        raise PlanError("invalid-direction", "cinematic must be a boolean")
    resolved, starts, seen, cue_ids = [], {}, set(), set()
    for i, shot in enumerate(shots):
        sid = shot.get("id")
        if not sid or sid in seen or not shot.get("purpose"):
            raise PlanError("invalid-plan", f"shot {i}: needs a unique id and a purpose")
        seen.add(sid)
        if style == "adaptive-hybrid":
            if shot.get("style") not in styles or shot.get("style") == "adaptive-hybrid":
                raise PlanError("unknown-style", f"hybrid shot {sid}: native style required")
            if not isinstance(shot.get("style_reason"), str) or not shot["style_reason"].strip():
                raise PlanError("invalid-plan", f"hybrid shot {sid}: style_reason required")
        validate_direction(shot, assets, cinematic)
        if i and "start" not in shot:
            raise PlanError("invalid-plan", f"shot {sid}: shots after the first need a start anchor")
        start = r.anchor(shot["start"], f"shot {sid} start") if i else dict(sample=0, seconds=0.0, kind="bounds", label="narration-start", timing_source="narration_bounds")
        if i and start["sample"] <= resolved[-1]["start"]["sample"]:
            raise PlanError("cue-order", f"shot {sid} starts at or before the previous shot")
        starts[sid] = start["sample"]
        resolved.append(dict(shot, start=start))
    if style == "adaptive-hybrid":
        for a, b in zip(resolved, resolved[1:]):
            if a["style"] != b["style"] and a.get("transition") is not None:
                raise PlanError("invalid-plan", "cross-backend boundaries require a clean cut; omit transition")
    for i, shot in enumerate(resolved):
        end = resolved[i + 1]["start"]["sample"] if i + 1 < len(resolved) else r.count
        shot["end"] = dict(sample=end, seconds=round(end / r.rate, 4))
        if (end - shot["start"]["sample"]) / r.rate < MIN_SHOT_SECONDS:
            raise PlanError("shot-too-short", f"shot {shot['id']} is shorter than {MIN_SHOT_SECONDS} s")
        objects = {o["id"]: o for o in shot.get("objects", []) if o.get("id")}
        for o in objects.values():
            if o.get("asset") and o["asset"] not in assets:
                raise PlanError("missing-reference", f"shot {shot['id']} object {o['id']}: unknown asset {o['asset']!r}")
            if o.get("motif") and o["motif"] not in motifs:
                raise PlanError("missing-reference", f"shot {shot['id']} object {o['id']}: unknown motif {o['motif']!r}")
        for key in ("cues", "camera"):
            out = []
            for j, item in enumerate(shot.get(key, [])):
                where = f"shot {shot['id']} {key}[{j}]"
                if key == "cues" and (item.get("object") not in objects or not item.get("action")):
                    raise PlanError("missing-reference", f"{where}: cue needs an object of this shot and an action")
                if key == "cues" and "id" in item:
                    if not isinstance(item["id"], str) or not CUE_ID.match(item["id"]) or item["id"] in cue_ids:
                        raise PlanError("invalid-plan", f"{where}: cue id must be unique and match {CUE_ID.pattern}")
                    cue_ids.add(item["id"])
                at = r.anchor(item.get("at"), where, starts)
                if not shot["start"]["sample"] <= at["sample"] <= end:
                    raise PlanError("cue-outside-shot", f"{where}: resolves to {at['seconds']} s, outside its shot ({shot['start']['seconds']}-{round(end / r.rate, 4)} s)")
                out.append(dict(item, at=at))
            times = [x["at"]["sample"] for x in out]
            if times != sorted(times):
                raise PlanError("cue-order", f"shot {shot['id']} {key} must be in time order")
            shot[key] = out
        if shot.get("transition") is not None and (i + 1 == len(resolved) or not shot["transition"].get("type") or not shot["transition"].get("reason")):
            raise PlanError("invalid-plan", f"shot {shot['id']}: a transition needs a following shot, a type and a reason")
    return dict(plan, shots=resolved, resolution=dict(
        timeline_sha256=None, audio_sha256=timeline["audio"]["sha256"], sample_rate=r.rate, sample_count=r.count,
        timing_status=timeline["validation"], record_sources=sorted({x["source"] for x in r.words + r.phrases if x["source"]}),
        run_id=timeline.get("run_id")))


def pre_review_checks(plan, timeline):
    """Reject mechanically ambiguous drafts before spending a critic reservation.
    This is not a semantic, artistic or renderer feasibility judgment.
    Applies to bounded-review projects; older pinned plans retain their contract.
    """
    resolver = Resolver(timeline)
    def anchor_check(anchor, where):
        if not isinstance(anchor, dict):
            raise PlanError("invalid-anchor", f"{where}: anchor must be an object")
        selectors = [k for k in ("word", "phrase", "phrase_index", "shot", "at") if k in anchor]
        if len(selectors) > 1 or ("segment" in anchor and any(k in selectors for k in ("shot", "at"))):
            raise PlanError("ambiguous-anchor", f"{where}: choose one timing selector; segment may scope a word or phrase")
        for key in ("occurrence", "phrase_index"):
            if key in anchor and type(anchor[key]) is not int:
                raise PlanError("invalid-anchor", f"{where}: {key} must be an integer")
        if "occurrence" in anchor and not any(k in selectors for k in ("word", "phrase")):
            raise PlanError("invalid-anchor", f"{where}: occurrence applies only to word or phrase matches")
    for i, shot in enumerate(plan.get("shots", [])):
        sid = shot.get("id")
        native = shot.get("style") if plan.get("style") == "adaptive-hybrid" else plan.get("style")
        if native == "3d-explainer":
            raise PlanError("unsupported-production-style", f"shot {sid}: legacy 3d-explainer is diagnostic-only")
        ids = [obj.get("id") for obj in shot.get("objects", [])]
        if len(ids) != len(set(ids)):
            raise PlanError("duplicate-object", f"shot {sid}: object IDs must be unique within the shot")
        if "start" in shot:
            anchor_check(shot["start"], f"shot {sid} start")
            if i == 0 and resolver.anchor(shot["start"], f"shot {sid} start")["sample"] != 0:
                raise PlanError("first-shot-start", f"shot {sid}: first shot must begin at narration start")
        for key in ("cues", "camera"):
            for j, item in enumerate(shot.get(key, [])):
                anchor_check(item.get("at"), f"shot {sid} {key}[{j}]")


def pre_review_cut_checks(resolved):
    """Reject explicitly declared reveal cues crossing a native-style cut.
    Camera keys and non-reveal actions retain their timing freedom.
    """
    if resolved.get("style") != "adaptive-hybrid":
        return
    shots = resolved["shots"]
    for shot, following in zip(shots, shots[1:]):
        if shot.get("style") == following.get("style"):
            continue
        boundary = shot["end"]["seconds"]
        for cue in shot.get("cues", []):
            if cue.get("action") == "reveal" and cue["at"]["seconds"] + 0.6 >= boundary:
                raise PlanError("cue-near-style-cut", f"shot {shot['id']} cue {cue.get('id', cue.get('object'))}: reveal visibility check crosses the native-style cut; revise the actual cue or shot boundary")


def aggregate_plan_findings(plan, timeline, styles):
    """Independent canonical checks on one draft before reserving a reviewer."""
    errors = []
    def attempt(path, fn):
        try:
            fn()
        except (PlanError, ValueError, KeyError, TypeError, AttributeError) as e:
            errors.append({"path": path, "message": str(e)})
    def issue(path, message):
        errors.append({"path": path, "message": message})
    if not isinstance(plan, dict):
        return [{"path": "$", "message": "plan must be an object"}]
    if plan.get("style") not in styles or plan.get("style") == "3d-explainer":
        issue("$.style", "select a supported production style")
    if plan.get("cinematic") is not True:
        issue("$.cinematic", "production requires cinematic:true")
    assets = {}
    for i, a in enumerate(plan.get("assets") or []):
        if not isinstance(a, dict) or not isinstance(a.get("id"), str) or not a.get("id") or a["id"] in assets or a.get("kind") not in ASSET_KINDS or not a.get("description"):
            issue(f"$.assets[{i}]", "unique id, description and kind in " + ", ".join(sorted(ASSET_KINDS)))
            continue
        assets[a["id"]] = a
        if a["kind"] in ("licensed", "public-domain", "user-supplied") and not (a.get("source") and a.get("license")):
            issue(f"$.assets[{i}]", "source and license required")
    shots = plan.get("shots")
    if not isinstance(shots, list) or not shots:
        issue("$.shots", "nonempty shot list required")
        return errors
    r = Resolver(timeline)
    starts, seen, cue_ids = {}, set(), set()
    for i, shot in enumerate(shots):
        w = f"$.shots[{i}]"
        if not isinstance(shot, dict):
            issue(w, "shot must be an object")
            continue
        sid = shot.get("id")
        if not isinstance(sid, str) or not NATIVE_ID.fullmatch(sid) or sid in seen:
            issue(w + ".id", "unique lowercase native ID required")
            continue
        seen.add(sid)
        chosen = shot.get("style") if plan.get("style") == "adaptive-hybrid" else plan.get("style")
        attempt(w + ".style_options", lambda: validate_style_review(dict(plan, style=chosen, shots=[shot]), styles, required=True))
        attempt(w + ".direction", lambda: validate_direction(shot, assets, True))
        attempt(w + ".objects", lambda: validate_planned_artwork({"shots": [shot]}))
        v = shot.get("visual_intent") or {}
        mode = v.get("mode") if isinstance(v, dict) else None
        if mode not in ("action", "comparison", "evidence", "continuity"):
            issue(w + ".visual_intent.mode", "action, comparison, evidence or continuity")
        else:
            fields = ["subject", "reason"] + (["before", "change", "after"] if mode == "action" else ["hold_reason"])
            for key in fields:
                if not isinstance(v.get(key), str) or not 12 <= len(v[key].strip()) <= 2000:
                    issue(w + ".visual_intent." + key, "specific authored intent, 12–2000 characters")
            if mode == "action" and all(isinstance(v.get(k), str) for k in ("before", "change", "after")) and len({v[k].strip() for k in ("before", "change", "after")}) != 3:
                issue(w + ".visual_intent", "distinct before/change/after required")
        try:
            start = r.anchor(shot.get("start", {} if i == 0 else None), w + ".start")["sample"]
            if i == 0 and start != 0:
                issue(w + ".start", "first shot must begin at narration start")
            if starts and start <= list(starts.values())[-1]:
                issue(w + ".start", "shot starts must increase")
            starts[sid] = start
        except (PlanError, ValueError, KeyError, TypeError) as e:
            issue(w + ".start", str(e))
        objs = {o.get("id") for o in shot.get("objects", []) if isinstance(o, dict) and isinstance(o.get("id"), str)}
        for key in ("cues", "camera"):
            last = -1
            for j, item in enumerate(shot.get(key) or []):
                q = f"{w}.{key}[{j}]"
                if not isinstance(item, dict):
                    issue(q, "must be an object")
                    continue
                if key == "cues":
                    if item.get("object") not in objs or not item.get("action"):
                        issue(q, "cue needs a planned object ID and action")
                    cid = item.get("id")
                    if cid is not None:
                        if not isinstance(cid, str) or not NATIVE_ID.fullmatch(cid) or cid in cue_ids:
                            issue(q + ".id", "unique native cue ID required")
                        else:
                            cue_ids.add(cid)
                try:
                    at = r.anchor(item.get("at"), q, starts)["sample"]
                    if at < last or at < starts.get(sid, 0):
                        issue(q + ".at", "anchor must be ordered and inside shot")
                    last = at
                except (PlanError, ValueError, KeyError, TypeError) as e:
                    issue(q + ".at", str(e))
    return errors


def load_inputs(project, plan_rel):
    pj = json.loads((project / "project.json").read_text(encoding="utf-8"))
    try:
        plan = json.loads((project / plan_rel).read_text(encoding="utf-8-sig"))
    except (OSError, ValueError) as error:
        raise PlanError("invalid-plan", f"cannot read plan: {error}") from None
    if (pj.get("production_policy") == "preview-review-v1" or
            pj.get("scene_direction_policy") == "shot-direction-v1") and plan.get("cinematic") is not True:
        raise PlanError("invalid-direction", "production creative plans require cinematic: true and shot directions")
    ref = plan.get("narration") or {}
    nar = pj["stages"]["narration"]
    tl_out = next((o for o in nar["outputs"] if o["path"] == ref.get("timeline")), None)
    if nar["state"] != "completed" or not tl_out:
        raise PlanError("narration-not-verified", "plan.narration.timeline must be a verified output of the completed narration stage")
    tl_path = project / tl_out["path"]
    if sha(tl_path) != tl_out["sha256"]:
        raise PlanError("stale-narration", "the narration timeline changed since the narration stage completed")
    if ref.get("sha256") != tl_out["sha256"]:
        raise PlanError("stale-narration", "the plan was written against a different narration; review it against the current narration")
    timeline = json.loads(tl_path.read_text(encoding="utf-8"))
    validate_timeline(timeline, project)
    styles = [k for k in json.loads((SCRIPTS / "styles" / "registry.json").read_text(encoding="utf-8")) if not k.startswith("_")]
    if pj.get("authoring_workflow_policy") in ("first-pass-v2", "first-pass-v3"):
        findings = aggregate_plan_findings(plan, timeline, styles)
        if findings:
            raise PlanError("draft-findings", json.dumps(findings, ensure_ascii=True))
    validate_style_review(plan, styles, required=pj.get("style_review_policy") == "audience-v1")
    if pj.get("scene_contract") == "subject-neutral-v1":
        def native_id(value, where):
            if not isinstance(value, str) or not NATIVE_ID.fullmatch(value):
                raise PlanError("native-id", f"{where}: use 1-64 lowercase ASCII letters, digits or hyphens, starting with a letter; got {value!r}")
        for shot in plan.get("shots", []):
            sid = shot.get("id")
            native_id(sid, "shot id")
            for obj in shot.get("objects", []):
                native_id(obj.get("id"), f"shot {sid} object id")
            for cue in shot.get("cues", []):
                if "id" in cue:
                    native_id(cue["id"], f"shot {sid} cue id")
            v = shot.get("visual_intent") or {}
            mode = v.get("mode")
            fields = ["subject", "reason"] + (["before", "change", "after"] if mode == "action" else ["hold_reason"])
            if mode not in ("action", "comparison", "evidence", "continuity") or any(not isinstance(v.get(k), str) or not 12 <= len(v[k].strip()) <= 2000 for k in fields):
                raise PlanError("visual-intent", "shot needs actual subject, intent and action states or static justification: " + str(shot.get("id")))
    resolved = validate_plan(plan, timeline, styles)
    if pj.get("plan_implementation_policy") is not None:
        if pj["plan_implementation_policy"]!="planned-artwork-v1":
            raise PlanError("plan-artwork","unsupported implementation policy")
        validate_planned_artwork(resolved)
    if pj.get("visual_grounding_policy") is not None:
        research=pj["stages"]["research"]
        if research["state"]!="completed":
            raise PlanError("visual-grounding","complete verified research before resolving the plan")
        try:
            relative=(project/plan_rel).resolve().relative_to(project).as_posix()
            verify_research_outputs(project,research["outputs"],plan=relative)
        except (LedgerError,ValueError) as error:
            raise PlanError("visual-grounding",str(error)) from None
    if pj.get("plan_review_budget_policy") in ("bounded-v1", "bounded-v2"):
        pre_review_checks(plan, timeline)
    if pj.get("plan_review_budget_policy") == "bounded-v2":
        pre_review_cut_checks(resolved)
    resolved["resolution"]["timeline_sha256"] = tl_out["sha256"]
    resolved["resolution"]["timeline"] = tl_out["path"]
    return pj, resolved


def ledger(project, *args):
    if args[:2] == ("complete", "creative-plan"):
        from project import main as ledger_main
        from operation_log import operation
        argv = [args[0], str(project), *map(str, args[1:])]
        with operation(project, "ledger:complete:creative-plan", argv):
            try:
                return ledger_main(argv, completion_authority="creative-plan")
            except LedgerError as error:
                raise PlanError("ledger-refused", str(error)) from None
    done = subprocess.run([sys.executable, "-I", str(SCRIPTS / "project.py"), args[0], str(project), *map(str, args[1:])],
                          capture_output=True, text=True, encoding="utf-8")
    if done.returncode:
        raise PlanError("ledger-refused", done.stderr.strip())
    return json.loads(done.stdout)


def review_paths(project, plan_rel, out_rel, timeline_rel):
    """Keep draft writes and review inputs inside their intended workspace."""
    paths = [(project / rel).resolve() for rel in (plan_rel, out_rel, timeline_rel)]
    if any(not path.is_relative_to(project) for path in paths):
        raise PlanError("invalid-plan-path", "plan, resolved plan and timeline must stay inside the project")
    plan_path, out_path, timeline_path = paths
    note_path = (project / "plan/creative-decisions.md").resolve()
    if not note_path.is_relative_to(project) or len(set([*paths, note_path, project / "project.json"])) != 5:
        raise PlanError("invalid-plan-path", "plan, resolved plan, timeline, ledger and review note must be distinct project paths")
    if not out_path.is_relative_to((project / "plan").resolve()):
        raise PlanError("invalid-plan-path", "subject-neutral resolved plan must stay in plan/")
    if out_path == (project / "plan/plan-evidence.json").resolve():
        raise PlanError("invalid-plan-path", "resolved plan must not overwrite stage evidence")
    return plan_path, out_path, timeline_path, note_path


def draft_review_inputs(resolved, timeline):
    """Expose actual phrase intervals and overlapping shots for the agent's review.
    This is an index, not an assertion that a phrase is visually explained.
    """
    return [
        dict(segment=r.get("segment"), phrase=r["label"], start_sample=r["start"], end_sample=r["end"],
             shots=[s["id"] for s in resolved["shots"] if r["start"] < s["end"]["sample"] and r["end"] > s["start"]["sample"]]
             if r["start"] is not None and r["end"] is not None else [])
        for r in timeline["records"] if r["kind"] == "phrase"
    ]


def plan_review_requests(pj):
    """V2 retains project-wide reservations; legacy V1 retains cycle scope."""
    events = []
    for event in pj["history"]:
        if event.get("stage") != "creative-plan":
            continue
        if event.get("event") == "complete" and pj.get("plan_review_budget_policy") != "bounded-v2":
            events = []
        elif event.get("event") == "plan-review-request":
            events.append(event)
    return events


def plan_review_budget(pj):
    requests = plan_review_requests(pj)
    limit = requests[0]["max_requests"] if requests else 4
    return dict(requests=len(requests), max_requests=limit, remaining=max(0, limit-len(requests)),
                scope="registered plan challenges, not observed host invocations or actual review quality")


def reserve_plan_review(project, a, hashes, paths, encoded):
    """Reserve a review slot atomically before dispatch; not a host agent launcher."""
    plan_path, out, timeline_path = paths
    with Project(project) as p:
        reconcile(p.data, project)
        if p.data["stages"]["creative-plan"]["state"] != "running":
            raise PlanError("review-stage", "register creative-plan using project.py ensure before requesting a critic")
        problem = input_problem(p.data, "creative-plan", project)
        if problem:
            raise PlanError("review-stage", problem)
        if sha(plan_path) != hashes["creative_plan_sha256"] or sha(timeline_path) != hashes["timeline_sha256"]:
            raise PlanError("stale-review-draft", "source plan or timeline changed before reserving review")
        current = out.is_file() and out.read_bytes() == encoded
        if not current and not a.prepare:
            raise PlanError("stale-review-draft", "resolve the actual current draft before reserving review")
        prior = plan_review_requests(p.data)
        limit = prior[0]["max_requests"] if prior else 1 + (a.max_repairs if a.max_repairs is not None else 3)
        if a.max_repairs is not None and limit != 1+a.max_repairs:
            raise PlanError("review-budget", "the registered review budget cannot change during this planning cycle")
        matching = next((event for event in reversed(prior) if event["hashes"] == hashes), None) if p.data.get("plan_review_budget_policy") == "bounded-v2" else (prior[-1] if prior and prior[-1]["hashes"] == hashes else None)
        if matching:
            if not current:
                out.parent.mkdir(parents=True, exist_ok=True)
                out.write_bytes(encoded)
            return dict(dispatch=False, request=matching["request"], **hashes, **plan_review_budget(p.data),
                        next_action="Use the already reserved challenge and its actual response, or resume that same reviewer work if interrupted. Do not launch another independent review for these identical bytes."), 0
        if len(prior) >= limit:
            raise PlanError("review-budget", "planning challenge budget exhausted; retain the best valid draft, record unresolved findings and stop honestly rather than dispatch another critic or declare ready")
        if not current:
            out.parent.mkdir(parents=True, exist_ok=True)
            out.write_bytes(encoded)
        number = len(prior)+1
        p.save(dict(event="plan-review-request", stage="creative-plan", request=number, max_requests=limit, hashes=hashes))
        return dict(dispatch=True, request=number, **plan_review_budget(p.data), **hashes,
                    mode="initial-whole-draft" if number == 1 else "same-reviewer-regression",
                    deterministic_validation="passed; not creative approval",
                    paths=[x.relative_to(project).as_posix() for x in paths],
                    next_action=("Use one distinct critic context. Inspect the entire saved story and source/phrase windows; consolidate material findings with exact fields, smallest repair and a closure condition. Separate optional polish."
                                 if number == 1 else
                                 "Resume the same critic context when supported. Inspect changed fields, previous unresolved findings and adjacent/dependent states, then verify whole-story coherence against the actual current draft and exact hashes. Check for new material regressions; do not restart unrelated critique. If context cannot resume, transfer the compact prior findings and actual current artifacts to one replacement context; disclose that limitation."),
                    limitation="reservation does not launch or observe the host reviewer; retain actual response and only declare ready after inspection"), 0


def reviewed_subject_neutral(project, a, pj):
    """Resolve first, then pin the existing reviewed note on explicit completion.
    No new creative schema, scores or automatic semantic approval.
    """
    _, resolved = load_inputs(project, a.plan)
    timeline_rel = resolved["resolution"]["timeline"]
    plan_path, out, timeline_path, note = review_paths(project, a.plan, a.out, timeline_rel)
    encoded = (json.dumps(resolved, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    # Hash bytes exactly as written, independent of host newline conventions.
    hashes = dict(creative_plan_sha256=sha(plan_path), resolved_plan_sha256=hashlib.sha256(encoded).hexdigest(),
                  timeline_sha256=sha(timeline_path))
    evidence = dict(passed=True, shots=len(resolved["shots"]), cues=sum(len(s.get("cues", [])) for s in resolved["shots"]),
                    camera_keys=sum(len(s.get("camera", [])) for s in resolved["shots"]), **resolved["resolution"])
    if a.command == "review-request":
        result, code = reserve_plan_review(project, a, hashes, (plan_path, out, timeline_path), encoded)
        if a.prepare:
            timeline = json.loads(timeline_path.read_text(encoding="utf-8"))
            result["phrase_review_count"] = sum(r["kind"] == "phrase" for r in timeline["records"])
            if result["dispatch"] and result["request"] == 1:
                result["phrase_review_index"] = draft_review_inputs(resolved, timeline)
            if result["dispatch"]:
                from audience import project_timing
                result["editorial_index"] = project_timing(project, timeline, resolved)
                result["review_note_template"] = "\n".join(["# Creative decisions", *[f"{k}: {v}" for k,v in hashes.items()], "", "Retain actual independent review findings here; replace this instruction only with real observations.", "", "Final challenge: <actual verdict> | "+hashes["resolved_plan_sha256"]])
                result["review_note_rule"] = "Use template hashes unchanged; write ready only after the independent reviewer actually returns ready for this exact draft. No automatic approval."
                result["editorial_challenge"] = [
                    "Quality first: imagine the film with captions and labels removed. Does the actual proposed scene explain the mechanism, event or consequence through recognizable subjects, relevant surroundings, physical relationships and a visible change/result? Reject placeholder icons, repeated panels or Boolean highlighting in place of a promised scene. Purposeful diagrams, evidence and typography remain valid when they explain the proposition better than reconstruction.",
                    "Choose the strongest treatment for each narrative sequence, using a coherent native style or justified hybrid. Spend creative effort on the hero composition, functional detail, staging, materials, light and motion; never choose a simpler treatment merely to satisfy validators. Reuse original geometry rather than reduce detail. Use the previous accepted channel video as a visual-quality floor when available, not a fixed style or a numerical score.",
                    "Inspect the actual script text and planned images, not the role names. Does the opening provide concrete value before a long setup? Explain any late first useful reveal using the real story and duration.",
                    "For each quantity match its population, denominator, unit, period, forecast/actual status and exact source excerpt to spoken wording and visible labels; a project-wide cost is not the cost of one component.",
                    "Do not give ready merely because timing and hashes match; consolidate specific factual or pacing repairs in this same independent challenge."
                ]
        return result, code
    if not a.review_note:
        if pj["stages"]["creative-plan"]["state"] == "completed":
            # An approved or legacy completed plan is not silently reopened.
            # Explicit correction must first reopen the rejected plan in the ledger.
            raise PlanError("review-reopen-required", "creative-plan is already completed; preserve its artifacts and explicitly reopen an unapproved/rejected plan before drafting")
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_bytes(encoded)
        timeline = json.loads(timeline_path.read_text(encoding="utf-8"))
        return dict(valid=True, draft=True, completed=False, shots=evidence["shots"], cues=evidence["cues"],
                    camera_keys=evidence["camera_keys"], sample_rate=evidence["sample_rate"],
                    **hashes, **(dict(phrase_review_count=sum(r["kind"] == "phrase" for r in timeline["records"]),
                                    phrase_review_source="Use ordinary resolve for full phrase-to-shot index; inspect actual saved narration and resolved plan.")
                                  if a.compact else dict(phrase_review_index=draft_review_inputs(resolved, timeline))),
                    review_budget=plan_review_budget(pj),
                    next_action="For bounded planning, reserve the exact draft with plan.py review-request before critic dispatch. Reuse the initial independent reviewer for repairs, consolidate findings, and respect the registered budget. Record Final challenge: ready | <resolved_plan_sha256> only after the current draft passes, then use --review-note plan/creative-decisions.md. Technical resolution alone is not creative approval."), 0
    supplied = (project / a.review_note).resolve()
    if supplied != note or not note.is_file() or note.stat().st_size > 1024 * 1024:
        raise PlanError("review-note-required", "use the existing plan/creative-decisions.md review note (at most 1 MiB)")
    if not out.is_file() or out.read_bytes() != encoded:
        raise PlanError("stale-review-draft", "resolve the current draft again before reviewing; saved resolved-plan bytes do not match")
    try:
        review = note.read_text(encoding="utf-8-sig")
    except (OSError, UnicodeError) as error:
        raise PlanError("review-note-required", f"cannot read review note: {error}") from None
    if not all(value in review for value in hashes.values()):
        raise PlanError("stale-review-note", "creative-decisions.md must cite the exact current creative-plan, resolved-plan and narration timeline hashes printed by draft resolution")
    verdicts = [line.strip() for line in review.splitlines() if line.strip().startswith("Final challenge:")]
    expected_verdict = "Final challenge: ready | " + hashes["resolved_plan_sha256"]
    if verdicts != [expected_verdict]:
        raise PlanError("final-challenge-required", "review the final repaired draft independently; the existing review note needs exactly one ready final challenge verdict for the current resolved plan hash. Revise/unreviewed or stale verdicts cannot complete.")
    requests = plan_review_requests(pj)
    policy = pj.get("plan_review_budget_policy")
    reserved = any(e["hashes"] == hashes for e in requests) if policy == "bounded-v2" else bool(requests and requests[-1]["hashes"] == hashes)
    if policy in ("bounded-v1", "bounded-v2") and not reserved:
        raise PlanError("review-request-required", "reserve and actually challenge the exact current draft within the review budget before completing")
    if pj["stages"]["creative-plan"]["state"] != "running":
        ledger(project, "start", "creative-plan")
    if requests:
        evidence["review_budget"] = plan_review_budget(pj)
    evidence.update(review_note=dict(path=note.relative_to(project).as_posix(), sha256=sha(note)),
                    review_scope="review note provenance and declared final challenge verdict only; semantic/editorial readiness is the agent's judgment, human approval is separate",
                    final_challenge=dict(status="ready", resolved_plan_sha256=hashes["resolved_plan_sha256"]),
                    creative_plan_sha256=hashes["creative_plan_sha256"], resolved_plan_sha256=hashes["resolved_plan_sha256"])
    evidence_path = project / "plan/plan-evidence.json"
    evidence_path.write_text(json.dumps(evidence, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    ledger(project, "complete", "creative-plan", "--output", plan_path, "--output", out, "--output", note, "--evidence", evidence_path)
    return evidence | {"completed": True}, 0


def main(argv):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("command", choices=["validate", "resolve", "review-request"])
    ap.add_argument("project")
    ap.add_argument("--plan", default="plan/creative-plan.json")
    ap.add_argument("--out", default="plan/resolved-plan.json")
    ap.add_argument("--compact", action="store_true", help="draft resolution: summarize phrase coverage without echoing narration; use ordinary resolve for the full index")
    ap.add_argument("--prepare", action="store_true", help="resolve current draft and reserve its review in one operation")
    ap.add_argument("--review-note", help="finalize a subject-neutral draft using its reviewed creative-decisions.md")
    ap.add_argument("--max-repairs", type=int, choices=range(0, 21), help="only for the first review-request, and only when owner explicitly specifies a different budget")
    a = ap.parse_args(argv)
    if a.prepare and a.command != "review-request":
        raise PlanError("invalid-review-mode", "--prepare is only for review-request")
    if a.compact and (a.command != "resolve" or a.review_note):
        raise PlanError("invalid-review-mode", "--compact is only for draft resolution")
    if a.max_repairs is not None and a.command != "review-request":
        raise PlanError("review-budget", "--max-repairs is only for review-request")
    if a.command == "review-request" and a.review_note:
        raise PlanError("invalid-review-mode", "review-request reserves a slot, not approval")
    project = Path(a.project).resolve()
    if project.is_relative_to(PACKAGE):
        raise PlanError("invalid-project", "projects must live outside the Skill package")
    if a.command == "validate":
        _, resolved = load_inputs(project, a.plan)
        return dict(valid=True, shots=len(resolved["shots"]), cues=sum(len(s.get("cues", [])) for s in resolved["shots"])), 0
    pj = json.loads((project / "project.json").read_text(encoding="utf-8"))
    if pj.get("scene_contract") == "subject-neutral-v1":
        return reviewed_subject_neutral(project, a, pj)
    if a.review_note or a.command == "review-request":
        raise PlanError("invalid-review-mode", "review requests and --review-note are for subject-neutral production")
    if pj["stages"]["creative-plan"]["state"] != "running":
        ledger(project, "start", "creative-plan")
    evidence_path = project / "plan" / "plan-evidence.json"
    evidence_path.parent.mkdir(parents=True, exist_ok=True)
    try:
        _, resolved = load_inputs(project, a.plan)
    except PlanError as error:
        evidence_path.write_text(json.dumps(dict(passed=False, code=error.code, error=str(error)), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        ledger(project, "fail", "creative-plan", "--reason", str(error), "--evidence", evidence_path)
        raise
    out = project / a.out
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(resolved, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    evidence = dict(passed=True, shots=len(resolved["shots"]), cues=sum(len(s.get("cues", [])) for s in resolved["shots"]),
                    camera_keys=sum(len(s.get("camera", [])) for s in resolved["shots"]), **resolved["resolution"])
    evidence_path.write_text(json.dumps(evidence, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    ledger(project, "complete", "creative-plan", "--output", project / a.plan, "--output", out, "--evidence", evidence_path)
    return evidence, 0


if __name__ == "__main__":
    try:
        from operation_log import operation, cli_root
        from contextlib import nullcontext
        argv = sys.argv[1:]
        root = cli_root(argv)
        with operation(root, "plan:" + argv[0], argv) if root else nullcontext():
            result, code = main(argv)
            print(json.dumps(result, ensure_ascii=True, indent=2))
            if code:
                sys.exit(code)
        sys.exit(0)
    except (PlanError, LedgerError) as error:
        print(str(error), file=sys.stderr)
        sys.exit(1)

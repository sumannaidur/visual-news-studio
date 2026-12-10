"""First-pass authoring controller. All creative content remains project-authored.

Contract prints draft shapes and real upstream identifiers, not valid evidence.
Prepare fills only explicit, mechanically derivable pins and timing boundaries.
Check is diagnostic; canonical stage owners still decide admission.
"""
import argparse
import json
import math
import re
from pathlib import Path
import sys

sys.dont_write_bytecode = True
SCRIPTS = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPTS))
from project import LedgerError, atomic_write, main as ledger, sha
from production import (read_current, package_identity, local, run_operation,
                        operation_project, operation_output)
from operation_log import operation
from plan import ASSET_KINDS, NATIVE_ID, Resolver, validate_direction, validate_planned_artwork, validate_style_review

DIRECTIONS = ("action", "environment", "composition", "viewpoint", "lighting",
              "performance", "sound", "continuity", "technique")
ROLES = ["hook", "context", "mechanism", "contrast", "example", "transition", "resolution"]
HOLD_TYPES = ["establishing", "evidence-read", "data-compare", "continuity", "explanation"]
VERBS = ["walk", "carry", "relocate", "transfer", "conversation", "reach", "seat-transition", "state"]
DEFAULTS = {"research": "research/claims.json", "script": "script/script.json",
            "creative-plan": "plan/creative-plan.json", "visual-production": "plan/beats.json"}
ROUTES = {
    "research": "authoring.py complete-research PROJECT",
    "script": "authoring.py complete-script PROJECT (after actual editorial inspection)",
    "narration": "narration/stage.py run PROJECT",
    "creative-plan": "plan.py review-request PROJECT --prepare; actual independent challenge; plan.py resolve PROJECT --review-note plan/creative-decisions.md",
    "visual-production": "authoring.py assemble / prototype; existing pose, full-source prototype, preflight, preview and review routes",
    "sound": "existing sound design, actual mix and ledger completion",
    "review-delivery": "qa.py report --complete; production.py package / delivery",
}


def read(root, rel):
    return json.loads(local(root, rel).read_text(encoding="utf-8-sig"))


def registered(root, data, stage, suffix):
    row = data["stages"][stage]
    matches = [x for x in row["outputs"] if x["path"].endswith(suffix)]
    if row["state"] != "completed" or len(matches) != 1:
        raise LedgerError("need exactly one verified " + stage + " output ending " + suffix)
    pin = matches[0]
    if sha(local(root, pin["path"])) != pin["sha256"]:
        raise LedgerError("upstream output changed: " + pin["path"])
    return pin


def current_timeline(root, data):
    pin = registered(root, data, "narration", ".timeline.json")
    return {"timeline": pin["path"], "sha256": pin["sha256"]}, read(root, pin["path"])


def current_plan(root, data):
    pin = registered(root, data, "creative-plan", "resolved-plan.json")
    return pin["path"], read(root, pin["path"])


def contract(root, data, stage):
    cfg = data["config"]["effective"]
    result = {"stage": stage, "completion": ROUTES.get(stage),
              "scope": "Draft structures only; null means author a real value. Never use placeholders or draft diagnostics as evidence."}
    if stage == "research":
        result.update(draft={"schema": "video-creator.claims", "version": 1, "claims": [],
                             "visual_grounding": {"mode": None, "subject": None, "limits": None}},
                      claim={"id": None, "text": None, "status": None,
                             "sources": [], "context": {"kind": None, "support": None,
                             "qualifications": None, "quantities": [], "relationships": []}},
                      source={"url": None, "title": None, "accessed": None, "excerpt": None,
                              "snapshot": {"kind": "text", "path": None}},
                      quantity={k: None for k in ("metric", "population", "period", "unit", "denominator", "value", "source_value", "source_index")},
                      relationship={"kind": None, "quantities": [0, 1], "interpretation": None},
                      calculated_relationship={"kind": "difference", "quantities": [0, 1], "interpretation": None, "result": None, "unit": None, "precision": 0},
                      context_rules=["Kind direct or derived; derived requires derivation. All text fields nonempty.", "Quantity fields are strings except zero-based integer source_index. Exact source_value occurs in selected excerpt. Direct value equals source_value.", "Two or more quantities need relationships covering every index; exactly two distinct zero-based integer indices per relationship. Independent/contrast do not declare result/unit/precision.", "Every numeric token in claim text must be covered by quantity value, population, period, unit, denominator or reviewed computed result."],
                      enums={"status": ["verified", "uncertain", "owner-supplied", "contradicted"],
                             "grounding": ["reconstruction", "illustrative", "evidence-led", "abstract"],
                             "relationship": ["independent", "contrast", "trend", "difference", "ratio", "percent-change"]},
                      source_constraints=json.loads(run_operation(root, "research source contract", ["node", SCRIPTS / "lib/claim-contract.mjs", "--source-contract"])),
                      source_rule="Open the exact article, not a section/category page. For new projects prefix retained actual source text with Source URL: <exact article URL>. Copy supporting passages verbatim from the observed page; never write a summary into the snapshot to satisfy excerpt validation. If exact material cannot be acquired, select another accessible source or omit/qualify the claim. The header is an identity declaration, not proof of online authenticity.")
    elif stage == "script":
        claims = read(root, registered(root, data, "research", "research/claims.json")["path"])
        result.update(draft={"schema": "video-creator.script", "version": 1, "locale": cfg["locale"],
                             "target_seconds": cfg["duration_seconds"], "segments": []},
                      segment={"id": None, "role": None, "text": None, "claims": []},
                      roles=ROLES, claim_ids=[c["id"] for c in claims["claims"] if c["status"] != "contradicted"],
                      narration=cfg["narration"], required_note="script/story-role-map.md",
                          optional_editorial={"hook_segment": None, "early_value_segment": None, "payoff_segment": None},
                          editorial_rule="Optional script.editorial maps these to actual segment IDs; first useful reveal is not necessarily final answer. Use existing story-role map; no new file or timing quota.")
    elif stage in ("creative-plan", "visual-production"):
        ref, timeline = current_timeline(root, data)
        result["clock"] = {"narration": ref, "audio": {k: timeline["audio"][k] for k in ("sample_rate", "sample_count")},
                           "segments": [{"id": s["id"], "start_sample": s["offset_samples"],
                                         "end_sample": s["offset_samples"] + s["sample_count"]} for s in timeline["segments"]],
                           "phrases": [{"index": i, "segment": p["segment"], "label": p["label"], "start_sample": p["start"], "end_sample": p["end"]}
                                       for i, p in enumerate(r for r in timeline["records"] if r["kind"] == "phrase")]}
        if stage == "creative-plan":
            result.update(draft={"schema": "video-creator.creative-plan", "version": 1, "cinematic": True,
                                 "narration": ref, "style": None, "style_reason": None,
                                 "style_review": {"mode": None, "reason": None}, "story": [], "guardrails": [],
                                 "assets": [], "motifs": [], "shots": []},
                          shot={"id": None, "purpose": None, "style_options": [], "style_reason": None,
                                "direction": {**{k: None for k in DIRECTIONS}, "assets": [],
                                              "grounding": {"mode": None, "references": [], "limits": None}},
                                "visual_intent": {"mode": None, "subject": None, "reason": None},
                                "objects": [], "cues": [], "camera": []},
                          asset={"id": None, "kind": None, "description": None},
                          asset_kinds=sorted(ASSET_KINDS),
                          style_option={"style": None, "reason": None},
                          style_review_modes=["auto", "explicit (requires constraint)"],
                          story_item={"segment": None, "role": None}, roles=ROLES,
                          motif={"id": None, "stands_for": None},
                          object={"id": None, "asset": None},
                          visual_intent_modes={"action": ["subject", "reason", "before", "change", "after"],
                                               "comparison": ["subject", "reason", "hold_reason"],
                                               "evidence": ["subject", "reason", "hold_reason"],
                                               "continuity": ["subject", "reason", "hold_reason"]},
                          anchor_examples=[{"at": "narration-start"}, {"at": "narration-end"},
                                           {"segment": timeline["segments"][0]["id"], "edge": "start"},
                                           {"phrase_index": 0, "edge": "start"},
                                           {"word": "ACTUAL_WORD", "segment": "ACTUAL_SEGMENT_ID", "occurrence": 1},
                                           {"shot": "ACTUAL_SHOT_ID", "offset_ms": 0}],
                          cue={"id": None, "object": None, "action": None, "at": None},
                          camera_key={"at": None}, transition={"type": None, "reason": None},
                          native_id="lowercase ASCII letter followed by up to 63 lowercase letters/digits/hyphens",
                          rules=["Auto style requires at least two unique native options per shot including chosen style; explicit needs actual constraint.",
                                 "First shot starts at narration start; later shots require start anchor. All cue/camera times ordered and inside shot.",
                                 "direction.assets equals mapped planned object assets; grounding.references are research visual-reference IDs, not claim IDs.",
                                 "Action intent requires distinct before/change/after; static modes need meaningful hold reason. Omit direction only via {omit: reason} where permitted."],
                          native_styles=[k for k in read_registry() if k != "3d-explainer"])
        else:
            plan_rel, plan = current_plan(root, data)
            result.update(draft={"schema": "video-creator.beats", "version": 1, "cast": {}, "beats": [], "assemblies": []},
                          hold={"id": None, "shot": None, "span": {"shot_bounds": True}, "kind": "hold", "claims": [],
                                "hold": {"type": None, "subjects": [], "reason": None}},
                          action={"id": None, "shot": None, "span": {}, "kind": "action", "claims": [],
                                  "actions": [{"id": None, "verb": None, "subjects": []}]},
                          cast={"kind": None, "module": None, "export": None, "sheet": None, "inspection": None},
                          state_effect={"entity": None, "properties": {}},
                          state_pose_effect={"entity": None, "pose": [None, None, None, None]},
                          initial_world={"version": 1, "entities": [{"id": "ACTUAL_CAST_ID", "asset": "ACTUAL_PLAN_ASSET_ID", "pose": [50, 52, 0, 1], "properties": {"expanded": {"kind": "boolean", "value": False}}}]},
                          world_binding="Tech-core SVG: define piece=ctx.P(id,symbol,50,52,width,layer); ctx.motion.worldEntity(piece,{asset,units:[100,100],properties:{expanded:false}}) derives the initial pose. ctx.motion.bindPiece(piece,world,options) reuses the same ID and units. P() returns a scene descriptor, not SVG/DOM; use ctx.art/symbols() and register every piece in scene.objects. No root/update callbacks. Units describe scene plane, not factory viewBox. Use vcSceneAssets.<export>(ctx), not a duplicate factory. Draw within symbol viewBox; state properties must actually drive drawing.",
                          camera_authoring="Tech-core: ctx.motion.cameraKey(t,{xPercent:0,yPercent:-10,zoom:1.04,curve:'inOut'}) returns a native key. Raw camera key offsets are stage fractions, NOT pixels/percent. Frame the hero subject in its environment before moving the camera.",
                          visual_craft="Use ctx.art.group(originalSvg,{x,y,scale,rotate,opacity}) to combine authored subject-specific contours, contact details and environment layers in one factory-local coordinate system. Reuse that original artwork across actual views. The existing isolated inspection must show a representative complete composition, not a placeholder; explain observed physical/causal progression, not only highlight changes.",
                          isolated_inspection={"path":"visual/isolated-inspection.json","schema":"video-creator.isolated-inspection","version":1,"status":"declared-inspected","receiptSha256":None,"videoSha256":None,"evidenceSha256":None,"shot":None,"method":"agent-sampled-frames","subjects":[{"id":None,"visible":True,"observation":None}],"progression":None,"openingValue":None,"defects":[]},
                          inspection_rule="Inspect actual retained frame samples or playback. Record exact receipt/video/evidence hashes, all planned visible subjects, observed progression and opening value. Empty defects only after actual inspection. New projects require this same-context review before full production.",
                          cast_contract={"person": "factory(ctx) returns kind, actor/rig and cases with poses",
                                         "object": "factory(ctx) returns kind, draw(state) -> original SVG and explicit state cases",
                                         "environment": "same state case contract; use meaningful composition/state samples, not human pose cases"},
                          native_entry="Assign globalThis.<nativeTopic> to object {shots:[{id,scene}], symbols(ctx) optional, build(ctx) returns {scenes}}; never a dispatcher function.",
                          prototype_rule="Use authoring.py prototype PROJECT --shot ID --source visual/prototypes/ID/topic.src.js --beats visual/prototypes/ID/beats.json. It prepares assembly, pins, captions, aligned window and fresh output. Optional --manifest supplies explicit dependencies. --probe-only executes actual build without media; it never admits full production.",
                          native_spatial_evidence={"capture": "authoring.py native-evidence PROJECT --shot ID --topic visual/scenes/assembled.js", "cast": {"nativeEvidence": {"shot": None, "video": {"path": None, "sha256": None}, "evidence": {"path": None, "sha256": None}, "inspection": {"path": None, "sha256": None}}}, "inspection": {"status": "declared-inspected", "videoSha256": None, "subject": None, "method": None, "observation": None, "defects": []}, "rule": "Standalone cinematic-world non-person cast only. Actual planned object id must match cast id; inspect original scene. No manual evidence or generic SVG substitute."},
                          assembly={"schema": "video-creator.scene-source", "version": 1, "assets": [],
                                    "topic": {"path": None}},
                          assembly_asset={"path": None, "export": None, "dependsOn": []},
                          hold_types=HOLD_TYPES, verbs=VERBS, resolved_plan=plan_rel,
                          shots=[{"id": s["id"], "start_sample": s["start"]["sample"], "end_sample": s["end"]["sample"],
                                  "style": s.get("style", plan["style"]), "objects": s.get("objects", [])} for s in plan["shots"]],
                          instruction="Use the selected native API before authoring. For isolated proof, author one actual shot, its cast and beats; compile and render before expanding the film.")
    if stage == "narration":
        result.update(commands=["narration/stage.py validate PROJECT", "narration/stage.py run PROJECT"],
                      inputs=["script/script.json"], instruction="Use the canonical stage runner, not narration.py or provider-specific guesses. Inspect duration_preflight and speech_preflight before synthesis.")
    return result


def read_registry():
    return {k: v for k, v in json.loads((SCRIPTS / "styles/registry.json").read_text(encoding="utf-8")).items()
            if not k.startswith("_")}


def pin(root, row, key, prefix):
    name = row.get(key)
    if not isinstance(name, str) or not name.startswith(prefix):
        raise LedgerError("expected an explicit source path under " + prefix)
    path = local(root, name)
    value = sha(path)
    if row.get("sha256") not in (None, "", value):
        raise LedgerError("stale authored pin: " + name + "; inspect the changed source before explicitly removing its old pin")
    row["sha256"] = value


def prepare_document(root, data, stage, doc):
    if not isinstance(doc, dict):
        raise LedgerError("draft must be a JSON object")
    if stage == "research":
        for c in doc.get("claims", []):
            ctx = c.get("context")
            if isinstance(ctx,dict) and isinstance(ctx.get("quantities"),list) and len(ctx["quantities"])<=1 and ctx.get("relationships") is None:
                # No pair of quantities exists. The canonical verifier also treats
                # absent relationships as empty; do not invent relationships.
                ctx["relationships"]=[]
            for s in c.get("sources", []):
                snap = s.get("snapshot")
                if not isinstance(snap, dict):
                    raise LedgerError("author the retained source path before preparing pins")
                pin(root, snap, "path", "research/snapshots/")
    elif stage == "creative-plan":
        ref, _ = current_timeline(root, data)
        existing = doc.get("narration") or {}
        if not isinstance(existing, dict) or any(existing.get(k) not in (None, "", v) for k, v in ref.items()):
            raise LedgerError("draft refers to another narration; inspect/re-author against the current timeline")
        doc["narration"] = ref
    elif stage == "visual-production":
        _, plan = current_plan(root, data)
        shots = {s["id"]: s for s in plan["shots"]}
        for c in doc.get("cast", {}).values():
            pin(root, c, "module", "visual/cast/")
            if isinstance(c.get("nativeEvidence"), dict):
                for row in (c["nativeEvidence"].get(k) for k in ("video", "evidence", "inspection")):
                    if isinstance(row, dict) and row.get("path"):
                        pin(root, row, "path", "visual/native-evidence/")
        for b in doc.get("beats", []):
            if b.get("span") == {"shot_bounds": True}:
                s = shots.get(b.get("shot"))
                if not s:
                    raise LedgerError("unknown shot in shot_bounds span")
                b["span"] = {"start_sample": s["start"]["sample"], "end_sample": s["end"]["sample"]}
    return doc


def shape_errors(stage, doc):
    """Collect independent missing fields before invoking the deeper existing validators."""
    errors = []
    def add(where, message):
        errors.append({"path": where, "message": message})
    def req(obj, keys, where):
        if not isinstance(obj, dict):
            add(where, "must be an object")
            return False
        for k in keys:
            if k not in obj or obj[k] is None or obj[k] == "":
                add(where + "." + k, "required authored field")
        return True
    def rows(obj, key, where, nonempty=True):
        value = obj.get(key) if isinstance(obj, dict) else None
        if not isinstance(value, list) or (nonempty and not value):
            add(where + "." + key, "must be " + ("a non-empty" if nonempty else "an") + " array")
            return []
        return value
    if not req(doc, ("schema", "version"), "$"):
        return errors
    if stage == "research":
        req(doc.get("visual_grounding"), ("mode", "subject", "limits"), "$.visual_grounding")
        for i, c in enumerate(rows(doc, "claims", "$")):
            w = "$.claims[" + str(i) + "]"
            if not req(c, ("id", "text", "status", "sources"), w):
                continue
            for j, s in enumerate(rows(c, "sources", w, c.get("status") == "verified")):
                u = w + ".sources[" + str(j) + "]"
                if req(s, ("url", "title", "accessed", "excerpt", "snapshot"), u):
                    req(s.get("snapshot"), ("kind", "path", "sha256"), u + ".snapshot")
            if c.get("status") == "verified":
                ctx = c.get("context")
                if req(ctx, ("kind", "support", "qualifications", "quantities", "relationships"), w + ".context"):
                    for j, q in enumerate(rows(ctx, "quantities", w + ".context", False)):
                        req(q, ("metric", "population", "period", "unit", "denominator", "value", "source_value", "source_index"), w + ".context.quantities[" + str(j) + "]")
                    for j, rel in enumerate(rows(ctx, "relationships", w + ".context", False)):
                        req(rel, ("kind", "quantities", "interpretation"), w + ".context.relationships[" + str(j) + "]")
    elif stage == "script":
        req(doc, ("locale",), "$")
        for i, s in enumerate(rows(doc, "segments", "$")):
            req(s, ("id", "role", "text"), "$.segments[" + str(i) + "]")
    elif stage == "creative-plan":
        req(doc, ("narration", "style", "style_reason", "style_review", "guardrails", "cinematic"), "$")
        req(doc.get("narration"), ("timeline", "sha256"), "$.narration")
        req(doc.get("style_review"), ("mode", "reason"), "$.style_review")
        for i, s in enumerate(rows(doc, "shots", "$")):
            w = "$.shots[" + str(i) + "]"
            if not req(s, ("id", "purpose", "style_options", "style_reason", "objects", "direction", "visual_intent"), w):
                continue
            if i:
                req(s, ("start",), w)
            for j, option in enumerate(rows(s, "style_options", w)):
                req(option, ("style", "reason"), w + ".style_options[" + str(j) + "]")
            for j, obj in enumerate(rows(s, "objects", w)):
                req(obj, ("id",), w + ".objects[" + str(j) + "]")
            d = s.get("direction")
            if req(d, DIRECTIONS + ("assets", "grounding"), w + ".direction"):
                req(d.get("grounding"), ("mode", "references", "limits"), w + ".direction.grounding")
            v = s.get("visual_intent")
            if req(v, ("mode", "subject", "reason"), w + ".visual_intent"):
                req(v, ("before", "change", "after") if v.get("mode") == "action" else ("hold_reason",), w + ".visual_intent")
        for i, a in enumerate(rows(doc, "assets", "$")):
            req(a, ("id", "kind", "description"), "$.assets[" + str(i) + "]")
    elif stage == "visual-production":
        cast = doc.get("cast")
        if not isinstance(cast, dict):
            add("$.cast", "must be an object")
        else:
            for k, c in cast.items():
                req(c, ("kind", "module", "export", "sha256"), "$.cast." + k)
        for i, b in enumerate(rows(doc, "beats", "$")):
            w = "$.beats[" + str(i) + "]"
            if not req(b, ("id", "shot", "span", "kind", "claims"), w):
                continue
            span = b.get("span")
            if isinstance(span, dict) and "phrase_index" not in span:
                req(span, ("start_sample", "end_sample"), w + ".span")
            if b.get("kind") == "hold":
                h = b.get("hold")
                if req(h, ("type", "subjects"), w + ".hold"):
                    if h.get("type") not in HOLD_TYPES:
                        add(w + ".hold.type", "use one of " + ", ".join(HOLD_TYPES))
                    rows(h, "subjects", w + ".hold")
            elif b.get("kind") == "action":
                for j, a in enumerate(rows(b, "actions", w)):
                    u = w + ".actions[" + str(j) + "]"
                    if req(a, ("id", "verb", "subjects"), u):
                        rows(a, "subjects", u)
                        if a.get("verb") == "state":
                            rows(a, "effects", u)
            else:
                add(w + ".kind", "use action or hold")
    return errors


def scope_findings(script, claims):
    """Narrow English project-cost/component attribution guard.
    Not natural-language entailment; broader relationships require source review.
    Only flag a currency-scaled component phrase linked to a whole-project cost.
    """
    if script.get("locale") != "en-IN":
        return []
    by_id = {c["id"]:c for c in claims.get("claims", [])}
    out = []
    component = re.compile(r"(?:\b(?:crore|lakh|million|billion|trillion)\s+(?:rupees?|dollars?|pounds?|euros?)\b|(?:₹|Rs\.?|INR|\$|£|€)\s*\d[\d,.]*\s*(?:crore|lakh|million|billion|trillion)\b)\s*(?:[-–—]\s*)?(?:[\w-]+\s+){0,4}(?:bridge|tunnel|station|terminal|dam|plant|runway|interchange)\b", re.I)
    whole = re.compile(r"\b(?:project|programme|program|expansion|scheme|corridor|package|investment|overall|total)\b", re.I)
    for i, seg in enumerate(script.get("segments", [])):
        linked = [by_id[c] for c in seg.get("claims", []) if c in by_id]
        project_costs = [(c,q) for c in linked for q in c.get("context",{}).get("quantities",[])
                         if "cost" in str(q.get("metric","")).lower() and str(q.get("denominator","")).strip().lower() in ("project","whole project","entire project")]
        for c,q in project_costs:
            # Avoid inferring a component from a source that never describes a larger whole.
            if not any(re.search(r"\b(?:including|includes|comprises|consists of)\b", str(src.get("excerpt","")), re.I) for src in c.get("sources",[])):
                continue
            for sentence in re.split(r"(?<=[.!?])\s+",seg.get("text","")):
                if component.search(sentence) and not whole.search(sentence):
                    out.append({"path":f"$.segments[{i}].text","message":f"{c['id']} declares a whole-project cost ({q.get('value')} {q.get('unit')}; {q.get('population')}). The currency phrase appears to modify a component. Attribute the amount explicitly to the whole project and name the component as included, rather than implying a separate component cost."})
                    break
    # A geographical share cannot be restated as a share of people.
    # Narrow English check for the archived defect, not general entailment.
    area = re.compile(r"\b(?:land area|surface area|geographic(?:al)? area|territory|landmass)\b", re.I)
    people = re.compile(r"\b(?:people|population|residents|inhabitants|citizens|breath(?:e|es|ing)|live|living)\b", re.I)
    percent = re.compile(r"(?:%|\bpercent\b|\bper cent\b)", re.I)
    for i, seg in enumerate(script.get("segments", [])):
        linked = [by_id[c] for c in seg.get("claims", []) if c in by_id]
        for c in linked:
            quantities = c.get("context",{}).get("quantities",[])
            if any(people.search(str(q.get("denominator",""))) and not area.search(str(q.get("denominator",""))) for q in quantities):
                continue
            for q in quantities:
                if q.get("unit") not in ("%","percent","per cent") or not area.search(str(q.get("denominator",""))):
                    continue
                for sentence in re.split(r"(?<=[.!?])\s+",seg.get("text","")):
                    if percent.search(sentence) and people.search(sentence) and not area.search(sentence):
                        out.append({"path":f"$.segments[{i}].text","message":f"{c['id']} is an area share ({q['value']}% of {q['denominator']}), not a population-exposure estimate. State the geographical denominator explicitly; do not infer how many people breathe it."})
                        break
    return out


def extra_findings(root, data, stage, doc, *, shot=None, full_evidence=False):
    """Independent early diagnostics; never write evidence or replace canonical validation."""
    out = []
    def add(path, message):
        out.append({"path": path, "message": str(message)})
    def attempt(path, fn):
        try:
            fn()
        except (ValueError, KeyError, TypeError, AttributeError, LedgerError, OSError) as e:
            add(path, e)
        except Exception as e:
            from plan import PlanError
            if isinstance(e, PlanError):
                add(path, e)
            else:
                raise
    if stage == "script" and data.get("isolated_development_policy") == "isolated-first-v2":
        claims = read(root, registered(root, data, "research", "research/claims.json")["path"])
        out.extend(scope_findings(doc, claims))
    if stage == "creative-plan":
        from plan import aggregate_plan_findings
        _, timeline = current_timeline(root, data)
        return aggregate_plan_findings(doc, timeline, list(read_registry()))
    if stage == "visual-production":
        spatial = bool(full_evidence and data.get("native_evidence_policy") == "capture-v1" and current_plan(root, data)[1].get("style") == "cinematic-world")
        for key, cast in (doc.get("cast") or {}).items():
            path = "$.cast." + key
            if not isinstance(cast, dict):
                continue
            module, export = cast.get("module"), cast.get("export")
            if isinstance(module, str) and isinstance(export, str):
                def check_source():
                    content = local(root, module).read_text(encoding="utf-8-sig")
                    if content.count("export function " + export + "(") != 1:
                        raise ValueError("expected exactly one named factory export; do not use whole-shot dispatcher as a cast factory")
                    if any(mark in content for mark in ("â‚", "â€", "\ufffd")):
                        raise ValueError("possible UTF-8 corruption in original artwork; inspect and correct source, not output")
                attempt(path + ".module", check_source)
            if spatial and cast.get("kind") != "person":
                evidence = cast.get("nativeEvidence") or {}
                for field in ("video", "evidence", "inspection"):
                    row = evidence.get(field) or {}
                    if not isinstance(row.get("path"), str) or not row["path"].startswith("visual/native-evidence/") or not isinstance(row.get("sha256"), str):
                        add(path + ".nativeEvidence." + field, "capture and inspect actual native scene, then pin artifact")
                    else:
                        attempt(path + ".nativeEvidence." + field, lambda row=row: local(root, row["path"]).read_bytes())
            elif full_evidence:
                for field in ("sheet", "inspection"):
                    rel = cast.get(field)
                    if not isinstance(rel, str) or not rel.startswith("visual/pose-sheets/"):
                        add(path + "." + field, "required current cast state/pose evidence; use isolated prototype first")
                    else:
                        attempt(path + "." + field, lambda rel=rel: local(root, rel).read_bytes())
        for i, b in enumerate(doc.get("beats") or []):
            if not isinstance(b, dict):
                continue
            for j, a in enumerate(b.get("actions") or []):
                if not isinstance(a, dict) or a.get("verb") != "state":
                    continue
                for k, e in enumerate(a.get("effects") or []):
                    if not isinstance(e, dict) or not ("pose" in e or isinstance(e.get("properties"), dict) and e["properties"]):
                        add(f"$.beats[{i}].actions[{j}].effects[{k}]", "state effect needs entity and actual target pose or nonempty properties; property/from/to descriptors are not executable")
    return out


def canonical_check(root, stage, rel, shot=None):
    if stage == "research":
        if rel != DEFAULTS[stage]:
            raise LedgerError("canonical research uses research/claims.json")
        cmd = ["node", SCRIPTS / "lib/claim-contract.mjs", root]
    elif stage == "script":
        cmd = [sys.executable, "-I", SCRIPTS / "narration/stage.py", "validate", root, "--script", rel]
    elif stage == "creative-plan":
        cmd = [sys.executable, "-I", SCRIPTS / "plan.py", "validate", root, "--plan", rel]
    else:
        cmd = ["node", SCRIPTS / "authoring-check.mjs", root, rel]
        if shot:
            cmd.append(shot)
    return json.loads(run_operation(root, "authoring check " + stage, cmd))


def ensure_draft(data, stage):
    if data["stages"][stage]["state"] == "completed":
        raise LedgerError("completed stage is pinned; use the existing explicit revision route before changing it")


def complete(root, data, stage):
    ensure_draft(data, stage)
    rel = DEFAULTS[stage]
    doc = read(root, rel)
    if stage == "research":
        # Prepare missing deterministic pins once in the completion route.
        # Never overwrite a stale pin or alter dates, excerpts, source identity or facts.
        doc = prepare_document(root, data, stage, doc)
        if doc != read(root, rel):
            atomic_write(local(root, rel), doc)
    errors = shape_errors(stage, doc)
    if not errors:
        errors += extra_findings(root, data, stage, doc)
    if errors:
        raise LedgerError(json.dumps(errors, ensure_ascii=False))
    report = canonical_check(root, stage, rel)
    if stage == "research":
        note = local(root, "research/sources.md")
        if not note.is_file() or not note.read_text(encoding="utf-8-sig").strip():
            raise LedgerError("write the actual source review note research/sources.md")
        outputs = [x["path"] for x in report["pins"]] + ["research/sources.md"]
        evidence = []
    else:
        note = local(root, "script/story-role-map.md")
        if not note.is_file() or not note.read_text(encoding="utf-8-sig").strip():
            raise LedgerError("write and inspect the actual script/story-role-map.md before completion")
        context = json.loads(run_operation(root, "script claim context",
                             [sys.executable, "-I", SCRIPTS / "narration/stage.py", "claim-context", root, "--script", rel]))
        if context["script_sha256"] != sha(local(root, rel)):
            raise LedgerError("script changed during validation")
        from audience import timing_report
        ev = local(root, "script/script-evidence.json")
        atomic_write(ev, {"passed": True, "validation": report, "claim_context": context,
                          "editorial_index": timing_report(doc),
                          "scope": "Technical script validation and retained source context; not editorial approval."})
        outputs = [rel, "script/story-role-map.md"]
        evidence = ["--evidence", str(ev)]
    ledger(["ensure", str(root), stage])
    args = ["complete", str(root), stage]
    for name in dict.fromkeys(outputs):
        args += ["--output", str(local(root, name))]
    return ledger(args + evidence, completion_authority=stage)


def assemble(root, data, a):
    ensure_draft(data, "visual-production")
    if data.get("isolated_development_policy") in ("isolated-first-v1", "isolated-first-v2") and not a.beats.startswith("visual/prototypes/"):
        if not local(root, "visual/isolated-prototype.json").is_file():
            raise LedgerError("capture an actual isolated native prototype before full assembly")
        if data.get("isolated_development_policy") == "isolated-first-v2" and not local(root, "visual/isolated-inspection.json").is_file():
            raise LedgerError("inspect the actual isolated clip and write visual/isolated-inspection.json before full assembly; use contract visual-production")
    manifest = read(root, a.manifest)
    for entry in manifest["assets"]:
        pin(root, entry, "path", "visual/cast/")
    pin(root, manifest["topic"], "path", "visual/")
    atomic_write(local(root, a.manifest), manifest)
    beats = prepare_document(root, data, "visual-production", read(root, a.beats))
    topic = local(root, a.topic)
    topic.parent.mkdir(parents=True, exist_ok=True)
    run_operation(root, "assemble native source", ["node", SCRIPTS / "assemble-topic.mjs", root, a.manifest, a.topic, "--reuse-identical"])
    run_operation(root, "native entry " + a.style, ["node", SCRIPTS / "native-api.mjs", a.style, "--entry", "--check", topic])
    entries = beats.setdefault("assemblies", [])
    row = {"topic": a.topic, "manifest": a.manifest}
    old = [x for x in entries if x.get("topic") == a.topic]
    if old and old != [row]:
        raise LedgerError("conflicting assembly entry; explicitly revise the authored draft")
    if not old:
        entries.append(row)
    atomic_write(local(root, a.beats), beats)
    findings = shape_errors("visual-production", beats) + extra_findings(root, data, "visual-production", beats)
    if findings:
        raise LedgerError(json.dumps(findings, ensure_ascii=True))
    return {"topic": a.topic, "sha256": sha(topic), "assembly": row,
            "status": "assembled-not-rendered", "next": "Inspect an actual isolated scene; no artwork or artistic verdict was generated."}


def aligned_window(shot, fps, rate):
    start = math.ceil(shot["start"]["sample"] * fps / rate - 1e-9)
    end = min(math.floor(shot["end"]["sample"] * fps / rate + 1e-9), start + 12 * fps)
    if end <= start:
        raise LedgerError("selected shot has no complete frame window")
    return f"{start/fps:.9f}:{end/fps:.9f}"


def prepare_caption_artifact(root, cfg, rel):
    if cfg["captions"]["enabled"] and cfg["captions"]["burn_in"]:
        if not local(root, rel).is_file():
            if rel != "captions/captions.json":
                raise LedgerError("custom caption path must be authored explicitly")
            run_operation(root, "build current captions", [sys.executable, "-I", SCRIPTS / "captions.py", "build", root])
        else:
            run_operation(root, "check current captions", [sys.executable, "-I", SCRIPTS / "captions.py", "check", root, "--captions", rel])
        return ["--captions", rel]
    return ["--no-captions"]


def prototype(root, data, a):
    ledger(["ensure", str(root), "visual-production"])
    operation_project(root, "visual-production")
    plan_rel, plan = current_plan(root, data)
    shot = next((s for s in plan["shots"] if s["id"] == a.shot), None)
    if not shot:
        raise LedgerError("unknown resolved shot")
    style = shot.get("style", plan["style"])
    cfg = data["config"]["effective"]
    ref, timeline = current_timeline(root, data)
    from qa import HEIGHT
    w, h = HEIGHT[cfg["orientation"]](cfg["resolution"])
    if not 0 < a.scale < 1 or any(x * a.scale % 2 for x in (w, h)):
        raise LedgerError("prototype scale must produce even whole pixels below native resolution")
    attempt = __import__("uuid").uuid4().hex[:8]
    base = "visual/prototypes/" + a.shot + "/" + attempt
    a.topic = a.topic or base + "/assembled.js"
    a.out = a.out or base + "/capture"
    if not all(x.startswith("visual/prototypes/") for x in (a.topic, a.beats, a.out)):
        raise LedgerError("isolated source, beats and output belong under visual/prototypes/")
    a.window = a.window or aligned_window(shot, cfg["fps"], timeline["audio"]["sample_rate"])
    if a.source or a.manifest:
        original = read(root, a.beats)
        # Assembly entries are derived from this exact isolated attempt, not creative edits.
        original["assemblies"] = []
        a.beats = base + "/beats.json"
        local(root, a.beats).parent.mkdir(parents=True, exist_ok=True)
        atomic_write(local(root, a.beats), original)
        if not a.manifest:
            if not a.source.startswith("visual/prototypes/"):
                raise LedgerError("isolated source must live below visual/prototypes/")
            a.manifest = Path(a.topic).with_name("assembly.json").as_posix()
            doc = read(root, a.beats)
            unique = {}
            for c in doc["cast"].values():
                entry = {"path": c["module"], "export": c["export"], "dependsOn": c.get("dependsOn", [])}
                if c["export"] in unique and unique[c["export"]] != entry:
                    raise LedgerError("conflicting cast factory; author explicit manifest")
                unique[c["export"]] = entry
            path = local(root, a.manifest)
            path.parent.mkdir(parents=True, exist_ok=True)
            if not path.exists():
                atomic_write(path, {"schema": "video-creator.scene-source", "version": 1, "assets": list(unique.values()), "topic": {"path": a.source}})
            elif read(root, a.manifest).get("topic", {}).get("path") != a.source:
                raise LedgerError("existing isolated manifest has another source; choose fresh topic path")
        a.style = style
        assemble(root, data, a)
    if not all(x.startswith("visual/prototypes/") for x in (a.topic, a.beats, a.out)):
        raise LedgerError("isolated topic, beats and output belong under visual/prototypes/")
    topic = local(root, a.topic)
    out = operation_output(root, a.out, ("visual",))
    if (out / "video.mp4").exists() or (out / "video-evidence.json").exists():
        raise LedgerError("existing diagnostic; inspect it or choose a fresh output after source repair")
    doc = prepare_document(root, data, "visual-production", read(root, a.beats))
    findings = shape_errors("visual-production", doc) + extra_findings(root, data, "visual-production", doc, shot=a.shot)
    if findings:
        raise LedgerError(json.dumps(findings, ensure_ascii=True))
    atomic_write(local(root, a.beats), doc)
    canonical_check(root, "visual-production", a.beats, a.shot)
    # Assembly already checked the exact entry in this attempt; avoid the duplicate lint.
    if not (a.source or a.manifest):
        run_operation(root, "native entry " + style, ["node", SCRIPTS / "native-api.mjs", style, "--entry", "--check", topic])
    cmd = ["node", SCRIPTS / "render.mjs", "--project", root, "--topic", a.topic,
           "--timeline", ref["timeline"], "--plan", plan_rel, "--style", style,
           "--isolated-shot", a.shot, "--prototype-beats", a.beats, "--window", a.window,
           "--out", a.out, "--width", str(w), "--height", str(h), "--fps", str(cfg["fps"]),
           "--scale", str(a.scale), "--locale", cfg["locale"]]
    cmd += prepare_caption_artifact(root, cfg, a.captions)
    if a.probe_only:
        cmd += ["--validate-only"]
    if a.options:
        options = read(root, a.options)
        if not isinstance(options, dict):
            raise LedgerError("native options must be an object")
        cmd += ["--options", json.dumps(options, ensure_ascii=True, separators=(",", ":"))]
    for flag in ("font", "chrome", "min_free_memory_mib", "min_free_disk_mib"):
        value = getattr(a, flag)
        if value is not None:
            cmd += ["--" + flag.replace("_", "-"), str(value)]
    # Avoid another browser run on identical deterministic failure, even
    # when the controller generated a different attempt directory.
    import hashlib
    fingerprint = hashlib.sha256(json.dumps({"source":sha(topic), "beats":{k:v for k,v in doc.items() if k!="assemblies"}, "plan":sha(local(root,plan_rel)),
        "window":a.window,"scale":a.scale,"probe":a.probe_only,"options":a.options and sha(local(root,a.options)),
        "font":a.font,"chrome":a.chrome,"captions":sha(local(root,a.captions)) if cfg["captions"]["enabled"] and local(root,a.captions).is_file() else None}, sort_keys=True,ensure_ascii=True).encode()).hexdigest()
    journal = local(root,"telemetry/isolated-failure.json")
    previous = json.loads(journal.read_text(encoding="utf-8")) if journal.is_file() else {}
    runtime_key=sha(SCRIPTS / "render.mjs")
    same_runtime=previous.get("runtime_key")==runtime_key
    if same_runtime and (previous.get("skill_bug") or previous.get("fingerprint")==fingerprint):
        raise LedgerError("Previous isolated failure still applies. "+previous.get("diagnostic","")+"; repair the owning source or report the skill bug. Do not repeatedly render unchanged inputs.")
    try:
        run_operation(root, "isolated actual scene build" if a.probe_only else "isolated actual scene capture", cmd)
    except LedgerError as error:
        message=str(error)
        if "[skill-runtime]" in message or "[native-authoring]" in message or "[prototype-artwork-bounds]" in message:
            journal.parent.mkdir(parents=True,exist_ok=True)
            atomic_write(journal,{"fingerprint":fingerprint,"runtime_key":runtime_key,"skill_bug":"[skill-runtime]" in message,"diagnostic":message[:3000]})
        raise
    if journal.is_file():
        journal.unlink()
    if a.probe_only:
        return {"status": "build-probed-not-captured", "validation": (out / "validation.json").relative_to(root).as_posix(), "next": "Capture and inspect actual isolated scene before full assembly."}
    video = out / "video.mp4"
    evidence = out / "video-evidence.json"
    ev = json.loads(evidence.read_text(encoding="utf-8"))
    if ev.get("failures") != [] or ev.get("media", {}).get("sha256") != sha(video):
        raise LedgerError("isolated render lacks successful matching encoded media evidence")
    receipt = local(root, "visual/isolated-prototype.json")
    return {"status": "captured-not-reviewed", "video": video.relative_to(root).as_posix(),
            "evidence": evidence.relative_to(root).as_posix(), "shot": a.shot,
            "video_sha256": sha(video), "evidence_sha256": sha(evidence), "receipt_sha256": sha(receipt) if receipt.is_file() else None, "decoded_samples": ev.get("decodedSamples"),
            "planned_subjects": next((x["objects"] for x in ev.get("plannedArtwork", []) if x["shot"] == a.shot), []),
            "next": "Inspect the actual entry/change/result and correct defects before expanding original artwork; full-film gates remain mandatory."}


def native_evidence(root, data, a):
    operation_project(root, "visual-production")
    plan_rel, plan = current_plan(root, data)
    if plan["style"] != "cinematic-world":
        raise LedgerError("native spatial evidence route currently supports standalone Cinematic World")
    shot = next((s for s in plan["shots"] if s["id"] == a.shot), None)
    if not shot:
        raise LedgerError("unknown resolved shot")
    cfg = data["config"]["effective"]
    ref, timeline = current_timeline(root, data)
    from qa import HEIGHT
    w, h = HEIGHT[cfg["orientation"]](cfg["resolution"])
    a.out = a.out or "visual/native-evidence/" + a.shot + "/" + __import__("uuid").uuid4().hex[:8]
    if not a.out.startswith("visual/native-evidence/"):
        raise LedgerError("native evidence output must live below visual/native-evidence/")
    out = operation_output(root, a.out, ("visual",))
    if (out / "video.mp4").exists():
        raise LedgerError("retain previous capture; choose a fresh output")
    window = a.window or aligned_window(shot, cfg["fps"], timeline["audio"]["sample_rate"])
    cmd = ["node", SCRIPTS / "render.mjs", "--project", root, "--topic", a.topic,
           "--timeline", ref["timeline"], "--plan", plan_rel, "--style", "cinematic-world",
           "--native-evidence-shot", a.shot, "--window", window, "--out", a.out,
           "--width", str(w), "--height", str(h), "--fps", str(cfg["fps"]), "--scale", ".5", "--locale", cfg["locale"]]
    cmd += prepare_caption_artifact(root, cfg, a.captions)
    if a.options:
        cmd += ["--options", json.dumps(read(root, a.options), ensure_ascii=True)]
    run_operation(root, "native spatial scene capture", cmd)
    video, evidence = out / "video.mp4", out / "video-evidence.json"
    ev = json.loads(evidence.read_text(encoding="utf-8"))
    if ev.get("failures") != [] or ev.get("media", {}).get("sha256") != sha(video):
        raise LedgerError("native spatial capture has no matching successful media")
    return {"status": "captured-not-reviewed", "shot": a.shot, "subjects": ev["nativeSubjectCapture"]["subjects"],
            "video": {"path": video.relative_to(root).as_posix(), "sha256": sha(video)},
            "evidence": {"path": evidence.relative_to(root).as_posix(), "sha256": sha(evidence)},
            "next": "Inspect actual subject in the clip and record separate subject-specific inspection. Do not invent a pass or generate SVG substitute."}


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__)
    sub = ap.add_subparsers(dest="command", required=True)
    for cmd in ("contract", "prepare", "check"):
        q = sub.add_parser(cmd)
        q.add_argument("project")
        q.add_argument("stage", choices=tuple(ROUTES) if cmd == "contract" else tuple(DEFAULTS))
        if cmd != "contract":
            q.add_argument("--file")
        if cmd == "check":
            q.add_argument("--shot")
    for cmd in ("complete-research", "complete-script"):
        sub.add_parser(cmd).add_argument("project")
    q = sub.add_parser("assemble")
    q.add_argument("project")
    for k in ("manifest", "topic", "beats", "style"):
        q.add_argument("--" + k, required=True)
    q = sub.add_parser("prototype")
    q.add_argument("project")
    for k in ("beats", "shot"):
        q.add_argument("--" + k, required=True)
    for k in ("topic", "source", "manifest", "window", "out"):
        q.add_argument("--" + k)
    q.add_argument("--probe-only", action="store_true")
    q.add_argument("--scale", type=float, default=.5)
    q.add_argument("--captions", default="captions/captions.json")
    for k in ("options", "font", "chrome", "min-free-memory-mib", "min-free-disk-mib"):
        q.add_argument("--" + k)
    q = sub.add_parser("native-evidence")
    q.add_argument("project")
    for k in ("topic", "shot"):
        q.add_argument("--" + k, required=True)
    for k in ("window", "out", "options"):
        q.add_argument("--" + k)
    q.add_argument("--captions", default="captions/captions.json")
    q = sub.add_parser("review-plan")
    q.add_argument("project")
    a = ap.parse_args(argv)
    root = Path(a.project).resolve()
    try:
        with operation(root, "authoring:" + a.command, sys.argv[1:] if argv is None else argv):
            data = read_current(root)
            package_identity(root, data)
            if a.command == "contract":
                result = contract(root, data, a.stage)
            elif a.command in ("prepare", "check"):
                rel = a.file or DEFAULTS[a.stage]
                doc = read(root, rel)
                if a.command == "prepare":
                    ensure_draft(data, a.stage)
                    updated = prepare_document(root, data, a.stage, doc)
                    atomic_write(local(root, rel), updated)
                    result = {"file": rel, "status": "mechanical-fields-prepared", "findings": shape_errors(a.stage, updated)}
                else:
                    findings = shape_errors(a.stage, doc)
                    if not findings:
                        findings += extra_findings(root, data, a.stage, doc, shot=a.shot, full_evidence=a.stage == "visual-production" and not a.shot)
                    if findings:
                        raise LedgerError(json.dumps(findings, ensure_ascii=False))
                    result = canonical_check(root, a.stage, rel, a.shot)
            elif a.command.startswith("complete-"):
                result = complete(root, data, a.command.removeprefix("complete-"))
            elif a.command == "assemble":
                result = assemble(root, data, a)
            elif a.command == "native-evidence":
                result = native_evidence(root, data, a)
            elif a.command == "review-plan":
                ledger(["ensure", str(root), "creative-plan"])
                doc = prepare_document(root, data, "creative-plan", read(root, DEFAULTS["creative-plan"]))
                atomic_write(local(root, DEFAULTS["creative-plan"]), doc)
                result = json.loads(run_operation(root, "reserve actual plan review", [sys.executable, "-I", SCRIPTS / "plan.py", "review-request", root, "--prepare"]))
                result["required_note"] = "plan/creative-decisions.md: cite exact three printed hashes and exactly one Final challenge: ready | <resolved_plan_sha256> only after actual independent ready verdict; retain real response."
            else:
                result = prototype(root, data, a)
            print(json.dumps(result, ensure_ascii=True, indent=2))
        return 0
    except (LedgerError, OSError, ValueError, KeyError, TypeError, AttributeError) as e:
        print("[authoring] " + str(e), file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())

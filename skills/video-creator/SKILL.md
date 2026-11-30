---
name: video-creator
description: Create a sourced, narrated, topic-specific animated explainer video (nine visual styles, framed or full-bleed) from a topic, documents or research, using only free local tools. Use when the user asks to make, plan, resume, validate or revise an explainer video. Not for editing existing footage, slideshows from fixed templates, or paid/cloud video services.
license: Apache-2.0 (see LICENSE). Third-party tools, models, voices and fonts keep their own terms (see THIRD_PARTY_NOTICES.md).
compatibility: Requires shell access, Node 22+, Python 3, FFmpeg/FFprobe and local Chromium. Narration uses locally configured Kokoro ONNX (hi-IN) or Mithi on WSL 2 (hi-IN, kn-IN, ta-IN, te-IN, en-IN). Windows 11 evidence includes Claude Code release validation (P019) and development keyframe workflows run natively in Claude Code (P024.2–P024.4) and Codex (P024.5–P024.10).
metadata:
  version: 3.0.0-rc.2-svg.7
  status: V3 evaluation candidate; nine styles and five locale routes; original-artwork single-style speech-led workflow; additional local voice candidates require runtime verification; full V3 acceptance unverified
  contract: skill-contract v0.1
---

# Video Creator

Create a complete original narrated animated video from a topic. Act as its researcher, illustrator, animator and director. A plain topic is sufficient.

## Non-negotiable policy

- Author every topic-specific visual subject, environment, object, character, contour and pose in the current project. Use general-purpose mathematical, SVG, rig, projection, motion, chart and native rendering primitives, not prewritten subjects. Reuse your own current-project art across shots for continuity. No fixed figures/devices, bundled example art, stock visuals, cross-project artwork, tracing or external artwork imports. For native 3D author geometry instead of pretending SVG is 3D.
- Use free existing local tools only. No Blender, new models, paid services or unapproved downloads. Respect the chosen style, locale and voice; never substitute silently.
- [Practical SVG construction](references/svg-construction-method.md) is the sole detailed craftsmanship method. Read it before creative planning, then consult relevant sections as you draw and repair the actual scene. Read only the selected style guide and locale guide, plus the technical reference needed for the current stage. Historical experiments, fixtures and legacy sections are not production instructions. See [reference index](references/reference-index.md).
- Keep source and evidence outside the installed skill. Do not modify the skill, delete originals, bypass technical checks, invent reviews or publish automatically.

## Start or resume

1. Run `python scripts/doctor.py --runtime <provider>=<runtime.json> --locale <locale> --style <style|omit for auto> --json <capabilities.json>`. See [capabilities](references/capabilities.md). Report actual missing/unsupported prerequisites; stop before the affected stage if not ready.
2. Run `python scripts/preferences.py resolve [key=value ...] --check --runtime <provider>=<runtime.json> --json <config.json>`. See [preferences](references/preferences.md). Explicit request > saved preferences > defaults. On first use ask once for missing essential choices (no default language); save with init only as intended. For auto style/provider/voice, select a supported available option and record why. Choose style and presentation from the story's actual visual needs, not a keyword-to-style lookup or saved aesthetic alone; honor explicit choices and the preference contract. See [content-to-scene execution](references/creative-direction.md#content-to-scene-execution). Presentation may be framed, full-bleed or auto.
3. Initialize `python scripts/project.py init --root <projects folder> --topic "..." --config <config.json> --capabilities <capabilities.json> --production`. Record actual invocation, skill version, effective choices and overrides in `qa/invocation.json`. For an existing project use `project.py next` and verify current artifacts; do not repeat valid stages. See [projects](references/projects.md) for ledger commands. Before heavy work use [resource planning](references/resources.md), measure local headroom and keep output settings distinct from execution budget.

## One production run

Use the seven existing ledger stages. Start each stage, create its actual artifacts, validate and complete it with evidence (or fail/block with reason). Stage-specific tools that manage the ledger do so according to their reference. Work autonomously within the authorized correction and resource budget; no separate diagnostic project or routine user checkpoint.

| Stage | What to do | Read / use |
|---|---|---|
| 1. research | Verify the event, reporting date, original evidence, current status, central claims and visual structure. Read actual source passages; preserve uncertainty and direct references. Use authorized research access only. | [Research](references/research.md) |
| 2. script | Design an immediate hook, discovery/change, evidence and payoff alongside the visual argument. Write natural native speech; use one narrator or actual motivated dialogue as content demands. Choose installed voice routes. | [Narrative](references/narrative.md) |
| 3. narration | Synthesize actual speech, measure duration and revise if needed. Resolve timeline, speaker windows and captions using measured audio. Do not infer native listening/alignment approval from timings. | [Narration](references/narration.md), selected locale, `scripts/narration/stage.py`, [captions](references/captions.md) |
| 4. creative-plan | Choose actual scene layout, visual identity, subject geometry, action, composition, shot boundaries, camera, cues, sound and continuity. Author `cinematic:true` plan; validate and resolve. Review content-to-scene mappings, quantitative/qualitative invariants, coverage and feasibility before detailed art. | [SVG construction](references/svg-construction-method.md), selected style, [creative plan contract](references/creative-direction.md), `scripts/plan.py` |
| 5. visual-production | Build original art and action using the method and native style API. Implement and verify each essential action/relationship, inspecting hardest actual scene first, then every shot; repair source rather than approving decorative proxies. Run full visual preflight, whole-sequence preview and truthful structured review before scale-1 render. | [Visual production](references/visual-production.md), [rendering commands](references/rendering.md), [character contact review](references/character-performance-review.md) when relevant |
| 6. sound | Use actual dialogue, appropriate ambience and action-linked Foley. Mix and verify balance/sync with existing tools. | [Sound design](references/sound-design.md) |
| 7. review-delivery | Run unified QA, verify hashes, clean decode, captions, sync and final settings; provide video, editable source and review evidence. Human review stays pending. | [Quality review](references/quality-review.md), `scripts/qa.py report --complete` |

At any stage where earlier verified content changes, follow ledger invalidation and revalidate its dependents. Use [contextual learning](references/learning.md) only when applicable to a concrete construction or correction decision; general technique lessons are advisory, never imported artwork. Record pinned evidence when used; no obligatory registry search or lesson creation for every stage.

## Draw, inspect, repair

**All nine styles:** apply the [content-to-scene execution contract](references/creative-direction.md#content-to-scene-execution). Map essential claims and story beats to observable before/change/result (or precise comparison/evidence), source functions/geometry, narration anchors and rendered checks. Do not substitute label appearance, icon pulsing, generic card animation or decorative camera movement for the promised event. Construct numeric visuals from the stated values and consistent units/projection; mark schematic/illustrative visuals on screen and preserve truthful topology, direction and status. Check actual geometry and motion against the plan and claim ledger before passing the existing preview gate. Do not approve a scene because it renders or a cue appears. No additional ledger stages or routine checkpoints.

Use the actual project's view and local coordinate system. Build coherent silhouettes, functional parts and support geometry before finishing materials. For people author individual anatomy and action-specific contours; solve reachable joints and verify actual hand/object and foot/seat contact. Animate through shared state and resolved narration cues. Plan the environment, camera, light and sound as a coherent scene, not a succession of labeled nouns. Optional [scene geometry](references/executable-scene.md) helps with placement and timing but draws no subject.

**Physical-world scenes:** execute the [living scene procedure](references/svg-construction-method.md#h-execute-a-living-physical-scene) inside the actual production. Observe the real location, functional subject and operation first. Author a common projected world, individual contours, reachable anatomy, shared causal machine state and speaker/listener performances. No variable-length limb shortcuts, independently oscillating dependent parts, circle hands at key contacts, empty dialogue timing, or nominal shot changes that do not implement the intended detail view. Confirm native APIs: Paper build(ctx) has no ctx.narration; serialize actual verified speaker turns and sample rate from narration evidence into the current topic source. Inspect the hardest real action and the actual result, repair material defects before the full render, and retain the existing evidence. No prebuilt artwork, new dependencies or additional user checkpoints.

In the existing plan/keyframe reviews, inspect rendered whole frames at delivery aspect and phone size, plus contact/face/detail crops and essential motion where relevant. Compare against actual intended appearance and causal action; correct the underlying shape, scale, joint, surface, projection, layer or timing, not merely decoration. Do not expand known bad artwork. Use the native visual preflight across all frame times and actual whole-sequence lower-scale playback; keep `visual/preview-review.json` and its matching pins. Never invent continuous playback or declare uninspected motion passed. Full render requires matching preflight and preview review. Technical validity is not artistic quality.

## Review and stop rules

Default review mode is autonomous unless saved or requested otherwise. Guided stops after research, script, narration, creative plan, keyframes and preview. Checkpoint stops after script and preview. All modes retain technical and human review gates; never approve publication on the user's behalf. Stop with the real stage, reason, evidence path, best verified candidate and recovery step if a required capability/voice/style is unavailable, a central claim cannot be verified or accepted as uncertain, rights are unclear, resources are insufficient, required inspection is unavailable, a material defect remains after the budgeted correction, or the review mode requires approval. No fabricated facts, sources, licenses, timing, observations or success.

## Scope

One native style per speech-led video. Nine native backends and five locale routes exist; support and artistic quality are not equivalent. The [reference index](references/reference-index.md) lists their paths and limitations. Mixed-style timelines, fully narration-free production, automatic translated subtitles, dedicated persistent brand profiles and general localized frame reuse are not established. Report unsupported requirements explicitly. Keep historical reconstruction APIs available for existing projects only.

---
name: video-creator
description: Create a sourced, narrated, topic-specific animated explainer video (nine visual styles, framed or full-bleed) from a topic, documents or research, using only free local tools. Use when the user asks to make, plan, resume, validate or revise an explainer video. Not for editing existing footage, slideshows from fixed templates, or paid/cloud video services.
license: Apache-2.0 (see LICENSE). Third-party tools, models, voices and fonts keep their own terms (see THIRD_PARTY_NOTICES.md).
compatibility: Requires shell access, Node 22+, Python 3, FFmpeg/FFprobe and local Chromium. Narration uses locally configured Kokoro ONNX (hi-IN) or Mithi on WSL 2 (hi-IN, kn-IN, ta-IN, te-IN, en-IN). Windows 11 evidence includes Claude Code release validation (P019) and development keyframe workflows run natively in Claude Code (P024.2–P024.4) and Codex (P024.5–P024.10).
metadata:
  version: 3.0.0-rc.2-svg.3
  status: V3 evaluation candidate; nine styles and five locale routes; scene-first single-style speech-led workflow; additional local voice candidates require runtime verification; full V3 acceptance unverified
  contract: skill-contract v0.1
---

# Video Creator

Create a complete original animated video from a topic using free local tools. Act as the director AND illustrator. Read [original SVG craftsmanship](references/original-svg-craftsmanship.md) and [scene-first direction](references/scene-first.md) before production. At creative planning and visual production apply [practical SVG construction](references/svg-construction-method.md) to the actual scene, including contours, projection, anatomy, contact and repair. Do not use stock-figure helpers or copy test fixture visuals. **Author all topic-specific objects, environments, characters, contours, poses and visual assets yourself inside this project's source.** No bundled or previously authored object/character/scene templates, stock visual assets, external artwork imports, or cross-project asset lookup/checkout for ordinary new productions. General-purpose SVG primitives, projection, geometry, rigs, motion, texture, camera and rendering tools are allowed: they supply techniques, not finished subjects. Reuse the agent's newly authored components within the same project for continuity; learn general techniques from past work without copying its visual assets. Historical experimental protocols and test fixtures are not production assets or instructions. No Blender, new models, paid services or unapproved downloads. Keep the selected style's own visual grammar and disclose unsupported capabilities. Do not substitute language, voice or style silently.
A plain topic is enough. Honor style-qualified requests and saved preferences; ask once only for missing essential first-use choices. Slash invocation is host-specific. In existing qa/invocation.json record request, route evidence, skill version, effective config and overrides. Keep the project outside the skill. Before script lock choose the actual visual world, causal story, cast and scene sound. Use the existing script speakers map for meaningful dialogue with distinct installed voices; use actual sample timing for performance and captions. A separate provider per speaker is not required. If a required voice is unavailable, report it rather than fake it.

Normal production follows the seven stages below in one autonomous run. Keep the existing cinematic plan, preflight, source rights, resource checks and actual preview gates. Inspect actual production scene frames and essential motion/contact before expansion; no compulsory separate character studies, benchmark fixtures or owner approvals of intermediate diagnostic tests in autonomous mode. Correct material defects within existing budget. A technical pass is not artistic approval. Keep existing guided/checkpoint modes if explicitly chosen; otherwise deliver the best verified final review candidate and stop for human approval, never publish automatically. If playback cannot be inspected, preserve the checkpoint and state the limitation rather than invent a pass.

## Before starting

1. Run the read-only preflight: `python scripts/doctor.py --runtime <provider>=<runtime.json> --locale <locale> --style <style|omit for auto> --json <project>/qa/capabilities.json`. See [capabilities](references/capabilities.md). Report what it finds as available, installed, planned or missing. **If it reports NOT READY, or a stage's packaged tool is missing, stop before that stage** and give the reported code, the missing item and the remedy. Never substitute another language, voice, provider or style.
2. Resolve preferences: `python scripts/preferences.py resolve [key=value ...] --check --runtime <provider>=<runtime.json> --json <project>/qa/config.json`. See [preferences](references/preferences.md). The request overrides saved preferences, which override defaults; request values are never saved. On first use, ask once and save with `init`. There is no default language. `presentation=full-bleed` selects the full-bleed presentation for every style (`framed` forces the original framed layout; the default `auto` lets the topic decide). `auto` style, provider or voice means **you** choose among the available options the check lists, and record why. An unsupported choice is reported, never substituted.
3. Create the project outside this Skill directory: `python scripts/project.py init --root <projects folder> --topic "..." --config <resolve.json> --capabilities <doctor.json> --production`. See [projects](references/projects.md). For each stage, call `start`, do the work, then `complete` it with its artifacts and passing evidence; use `fail` or `block` with a reason otherwise. Use `next` to resume: verified stages are reused, never repeated. Keep every artifact, and never write into the Skill package.

## Resource-aware execution (V3 development)

Use [resource planning](references/resources.md) before heavy work. Keep artistic intent, final output settings and execution budget separate. Measure current host and actual runtime headroom; record assumptions, use bounded representative trials for unknown demand, execute heavy stages sequentially and retain compatible checkpoints. Stop on insufficient resources rather than silently changing final quality or bypassing a gate. A budget estimate is not production acceptance.

## Stages

Load each reference only when you reach its stage. For V3 productions, consult [contextual learning](references/learning.md) before stage decisions: retrieve applicable supported lessons, pin selected evidence, record applied or declined decisions, and capture reusable findings after meaningful validation or feedback. Treat knowledge as advisory, never as a replacement for current evidence or quality gates.

| # | Stage | You (agent) | Tools | Reference |
|---|---|---|---|---|
| 1 | Research | Gather factual and visual reference evidence; identify real structure, proportions, setting and action; build a claim ledger | none required | [research](references/research.md) |
| 2 | Script | Develop complete scenes and spoken story together; assign distinct speaker routes for dialogue where useful | duration measurement (after stage 3) | [narrative](references/narrative.md) |
| 3 | Narration | Choose available provider/voice per speaker; revise speech when measured length is off target | `scripts/narration/stage.py` synthesizes and joins clips, resolves model-predicted timing, measures audio duration and updates the ledger. Human acoustic alignment review is separate. | [narration](references/narration.md), locale file |
| 4 | Creative plan | Design the visual world, art direction and visual argument before detailed artwork; choose purposeful shots, viewpoints and actions. Use the cinematic shot contract; record cues and claim guardrails. Apply the creative-plan review gate before detailed artwork; a valid resolved plan is not a creative pass. | `scripts/plan.py` (validate, resolve); `render.mjs --plan` | [creative direction](references/creative-direction.md) |
| 5 | Visual production | Construct original subject-specific SVG (native geometry for 3D), following the craftsmanship method; inspect and correct actual scene geometry and action at the keyframe gate, then whole-sequence preview review before full-scale rendering. | shot engine, visual preflight, checkpointed renderer, frame validation | [visual production](references/visual-production.md), style file |
| 6 | Sound | Direct dialogue, background conversation, environmental ambience and synchronized Foley; measure, mix and review | procedural assets, audio profiler, mix preflight, mixer, sync check | [sound design](references/sound-design.md) |
| 7 | Review and delivery | Run all gates, assemble the review packet, report honestly | `scripts/qa.py` (unified QA report, delivery report, human review checklist), `scripts/captions.py` (SRT/VTT) | [quality review](references/quality-review.md) |

Iterate between stages when evidence requires it: duration off target, an unverifiable claim, an unclear visual. Record why each iteration happened. Ledger stage names: `research`, `script`, `narration`, `creative-plan`, `visual-production`, `sound`, `review-delivery`. Technical completion is not approval: human review and publication are separate gates recorded with `project.py approve`.

## Review modes

- **guided**: stop for user approval after research, script, narration, creative plan, keyframes and the preview.
- **checkpoint**: stop after the script and after the preview.
- **autonomous** (default for unset preferences): run through to the final render only when all required agent reviews and technical checks pass within the approved budget, then stop for human review. Saved and explicit review modes still override this default.

Every mode keeps the human gates in [quality review](references/quality-review.md) open. Autonomous mode never skips automated checks and never publishes.

## V3 candidate boundaries

The supported production path is a single implemented style with verified local narration. Mixed-style timelines, fully narration-free production, automatic translated subtitles, dedicated persistent brand profiles and general reference-free localized frame reuse are not established production capabilities. Report an unsupported request explicitly; do not simulate support by silently choosing one style, generating fake speech or changing language. Use contextual knowledge only for general techniques; do not retrieve old artwork for a new production. Use the delivery/retention tools with explicit authorization; never delete original assets or automatically publish. See [quality review](references/quality-review.md).

## Stop conditions

Stop and report (stage, reason, evidence path, how to recover) when:

- A required capability or packaged tool is missing.
- A claim cannot be sourced and the user hasn't accepted it as uncertain.
- The requested locale or voice is unavailable. Never switch language or voice silently.
- An asset's rights are unknown.
- A validation check fails after your one budgeted correction.
- The user's review mode requires approval.

Never fabricate sources, quotations, statistics, licenses or evaluation results.

## Original source policy

Cross-project artwork reuse, registry checkout and bundled examples are disabled by this branch's production policy. The underlying registry and source-integrity tools remain for existing projects and backward compatibility, not for supplying ready-made artwork to new productions. Use project-local reusable source authored for the current topic; retain exact source and evidence. Capture general craftsmanship lessons, not prefabricated objects. If a reference or older instruction conflicts, this policy and original-svg-craftsmanship.md take precedence.

## Style-specific original construction

All nine style references now begin with an original-construction procedure and branch artwork policy. At creative planning and construction, read the selected style's procedure and use its actual native capabilities. Do not treat the shared SVG method as a requirement to use Paper aesthetics everywhere. Legacy Blender instructions and imported documentary media are inactive for new productions on this branch; use agent-authored native artwork, and disclose any unsupported authentic-media or 3D character requirement. Generic geometric, chart, rig and rendering primitives remain permitted; no fixed subject assets or prior-project artwork.

## Extensibility

The workflow is independent of language and style.

- **Styles:** each style has a reference file in `references/styles/` (design DNA, illustration, motion, quality criteria) and a rendering backend in `scripts/styles/<name>/`. See [rendering](references/rendering.md). [Paper Explainer](references/styles/paper-explainer.md), [Tech Explainer](references/styles/tech-explainer.md), [Whiteboard](references/styles/whiteboard.md), [Flat Science](references/styles/flat-science.md), [Data Storytelling](references/styles/data-storytelling.md), [Kinetic Typography](references/styles/kinetic-typography.md), [X-Ray Explainer](references/styles/x-ray-explainer.md), [Documentary](references/styles/documentary.md) and [3D Explainer](references/styles/3d-explainer.md) are implemented. Production evidence so far: Paper Explainer (P013); Tech Explainer (one technically passed development Full HD production, E42); the other seven have only development keyframes or short preview windows. No production has passed human review; any other style name fails with `unsupported-style`.
- **Locales:** each locale has a file in `references/locales/` covering narration, pronunciation, alignment, typography and captions. All five target locales have technically validated routes: [hi-IN](references/locales/hi-IN.md) (Kokoro, or Mithi as an alternative), [te-IN](references/locales/te-IN.md), [kn-IN](references/locales/kn-IN.md), [ta-IN](references/locales/ta-IN.md) and [en-IN](references/locales/en-IN.md) (Mithi). None of them has been human-reviewed for quality.

Add a style or locale with new files, never by editing this workflow, and never fall back silently to another one.

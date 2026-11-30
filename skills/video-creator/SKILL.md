---
name: video-creator
description: Create a sourced, narrated, topic-specific animated explainer video (nine visual styles, framed or full-bleed) from a topic, documents or research, using only free local tools. Use when the user asks to make, plan, resume, validate or revise an explainer video. Not for editing existing footage, slideshows from fixed templates, or paid/cloud video services.
license: Apache-2.0 (see LICENSE). Third-party tools, models, voices and fonts keep their own terms (see THIRD_PARTY_NOTICES.md).
compatibility: Requires shell access, Node 22+, Python 3, FFmpeg/FFprobe and local Chromium. Narration uses locally configured Kokoro ONNX (hi-IN) or Mithi on WSL 2 (hi-IN, kn-IN, ta-IN, te-IN, en-IN). Windows 11 evidence includes Claude Code release validation (P019) and development keyframe workflows run natively in Claude Code (P024.2–P024.4) and Codex (P024.5–P024.10).
metadata:
  version: 3.0.0-rc.2-vns.12
  status: V3 evaluation candidate; nine styles and five locale routes; single-style narrated workflow; full V3 acceptance and Antigravity execution unverified
  contract: skill-contract v0.1
---

# Video Creator

You direct a local pipeline that turns a topic into a narrated, animated explainer. **You make every editorial and creative decision.** Direct an original film, not a sequence of decorated narration slides. For each production, develop the subject's visual world and artistic identity before detailed artwork; construct meaningful surroundings, functional objects, composition, performance and sound using the existing local renderer. Follow [creative direction](references/creative-direction.md) and [visual production](references/visual-production.md). For this Visual News Studio evaluation, Blender is excluded by the owner: do not invoke, install, use for diagnostics, or use for pre-rendered assets. Existing upstream optional Blender utilities are retained for compatibility only and are out of scope; their presence or discovery in a read-only capability report is not authorization. Use original procedural artwork in the existing supported local renderer; no OpenVINO, new models or external asset downloads by default. Explicitly authorized user media must pass the existing rights gates. For any visible character action, apply the [character performance gate](references/character-performance-review.md) automatically: design anatomically coherent poses and actual rendered contacts, inspect motion, correct the underlying defect within budget and retain evidence. Do not wait for the user to point out misplaced hands or feet; a numerical IK pass alone is insufficient. Deterministic tools synthesize, time, render, mix and measure. Humans own the quality gates. Never present a video as publish-ready.

## Topic-only requests and invocation evidence (V3 development)

A plain topic is a sufficient creative brief. A style-qualified request such as `/paper-explainer How do mountains form?` expresses the style and topic; slash-command registration is host-specific, not a feature promised by this package. Do not ask the owner to supply a storyboard, artwork techniques, camera directions, sound cues or a longer prompt to compensate for weak creative execution. Resolve missing essential preferences through the existing first-use flow; otherwise use saved preferences and defaults.

For a new production, retain a brief local `qa/invocation.json` record after configuration and project initialization: the actual topic request (or a redacted record if sensitive), observed invocation route (native skill activation, explicit SKILL.md load/direct workflow, or unknown), the skill path and version/commit when known, explicit request overrides, effective style/locale/duration/orientation/resolution/fps/presentation/review mode, and the resolved configuration artifact path. Record the activation evidence or its absence; do not infer native activation from successful script execution. Never represent a direct workflow run as a native invocation test. Keep this evidence outside the package and do not commit private prompts.

Before creative planning and before visual preflight, compare the effective settings and planned delivery frame with the original request and resolved configuration. A conflicting explicit override is a blocker: correct the project configuration or artwork through the existing workflow, not by silently substituting a different aspect ratio, locale or style. Review the selected style reference and creative direction at planning, and its construction guidance at visual production. Record the references actually used and any unmet creative obligations in the existing creative-decisions/review notes. A technical pass is not proof that these instructions were followed.

Autonomous means that you supply the creative decisions without additional owner direction; it does not waive the existing keyframe and whole-sequence preview reviews or scoped execution boundaries. If the host cannot inspect the necessary rendered evidence, or a required review is incomplete, preserve the checkpoint and report the missing review. A bounded preview may diagnose a specific issue but is not a whole-sequence review. Do not advance merely because geometry checks pass.

## Quality-first execution contract (Visual News Studio evaluation)

The [final capability charter](references/capability-charter.md) defines the owner's eight end-state requirements; none is certified merely by code changes. Follow [complete scene construction](references/scene-construction.md) at creative planning and visual production. Prioritize coherent visual worlds and explanatory action over isolated artwork tests. For an explicitly requested P002.1 native-transfer diagnostic follow its bounded procedure and stop for owner review.

Use [composition and atmosphere](references/composition-atmosphere.md) when directing the visual world and reviewing representative frames. An explicit P002.2 diagnostic uses its paired native static studies and stops for owner review; it does not authorize production stage completion.

Use [explanatory continuity](references/explanatory-continuity.md) when developing the narrative and visual argument: preserve evolving world state, show the mechanism and its consequence, and choose cuts that reveal information. For an explicit P002.3 test, follow its bounded native narrated preview protocol and stop before full-scale rendering or final mixing.

Apply [human performance and execution correction](references/human-performance-execution.md) at narrative and visual development. Consider meaningful human presence, honor explicit character requests, apply existing performance gates. For an explicit P002.3.1 revision follow its native preview protocol and stop for owner review.

For explicit P002.4A tests use [reusable character artwork candidate](references/reusable-character-artwork.md). It is a diagnostic, not approved production artwork. Apply existing character performance and source review gates for reuse.

Read [creative acceptance](references/creative-acceptance.md) immediately after resolving preferences, before writing the script. This is a required decision procedure, not optional inspiration. It adds no dependencies and does not replace the existing stage ledger, source checks, production preflight or human approvals.

- Before synthesis, choose a topic-specific visual premise by contrasting two genuinely different explanatory approaches. Make the spoken and visual beats fit the selected approach; do not lock narration around artwork you cannot construct.
- For any depicted physical subject, including a stationary or partially occluded character, read [procedural craftsmanship — subject construction gate](references/procedural-craftsmanship.md#p001-subject-construction-gate) before detailed artwork. Make the subject structurally recognizable at its actual shot scale, inspect a rendered subject study, and resolve missing visible anatomy, functional parts, perspective or support before expanding. A static-pose exception waives motion analysis only, never appearance review. Deliberate symbols in an explicitly schematic explanation remain valid.
- For a focal physical subject whose pose or support depends on depth, follow the P001.1 structure-first procedure in procedural-craftsmanship.md. Author shared world anchors, inspect a rendered untextured structure before finished art, and derive the finished contours and contact surfaces from those same anchors. Paper provides art.structureStudy on top of worldCamera; do not substitute a front-view planar rig for an oblique pose. Missing or failed structure evidence blocks subject acceptance.
- For focal physical characters in Paper Explainer, use [P001.2 organic contour construction](references/paper-character-artwork.md) after establishing pose/support geometry. The generic limb contour and stock figure are useful blocking tools, not proof of finished character art. For an explicit P001.2 artwork-feasibility test, follow that bounded independent experiment and stop for owner review; never pass a copied benchmark as agent-generated art.
- For an explicit P001.3 modular-artwork test, follow [modular character experiment](references/modular-character-experiment.md). Reuse identity artwork only where the view and pose allow; author pose-specific contours and occlusions where needed. Do not treat rigid cutout rotation, recoloring, contact metadata or a supplied specimen as proof of independent artwork quality or animation readiness.
- If the owner requests a subject-study-only test, use the P001 diagnostic procedure in that reference and stop for owner review; do not render a whole film, complete production stages on diagnostic evidence, or publish.
- Before multiplying shots, build the most difficult essential explanatory beat as a rough time-based prototype in the actual style backend and delivery framing. Inspect its rendered start, change and result; inspect motion when the idea depends on it. Do not accept a plan, cue registration, attractive still or fixture as proof.
- Before authoring remaining shots, compare observed prototype evidence with the creative acceptance checklist. Correct the highest-impact failure within the approved budget, or stop. Do not replicate a failed construction.
- At keyframe and whole-preview gates, apply the same checklist to actual evidence. Aesthetic polish cannot compensate for missing visual causality, unreadable staging, false geometry or generic slideshow behavior. Record precise observations and defects in existing review notes; generic pass language is insufficient. A host unable to inspect motion must stop at an unapproved diagnostic candidate.
- Review the final mixed playback before describing the candidate as creatively reviewed. A technical pass remains independent of artistic acceptance. Do not claim professional quality until a human has accepted the actual film.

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
| 1 | Research | Gather evidence, build a claim ledger, flag uncertainty | none required | [research](references/research.md) |
| 2 | Script | Develop spoken and visual narratives together; write native, conversational narration with a hook, progression and payoff | duration measurement (after stage 3) | [narrative](references/narrative.md) |
| 3 | Narration | Choose the provider and voice; revise the script when the measured length is off target | `scripts/narration/stage.py` synthesizes and joins clips, resolves model-predicted timing, measures audio duration and updates the ledger. Human acoustic alignment review is separate. | [narration](references/narration.md), locale file |
| 4 | Creative plan | Design the visual world, art direction and visual argument before detailed artwork; choose purposeful shots, viewpoints and actions. Use the cinematic shot contract; record cues and claim guardrails. Apply the creative-plan review gate before detailed artwork; a valid resolved plan is not a creative pass. | `scripts/plan.py` (validate, resolve); `render.mjs --plan` | [creative direction](references/creative-direction.md) |
| 5 | Visual production | Build topic-specific artwork and motion. Apply the keyframe review gate, then the whole-sequence preview and structured review gate before full-scale rendering. | shot engine, visual preflight, checkpointed renderer, frame validation | [visual production](references/visual-production.md), style file |
| 6 | Sound | Direct scene-specific sound priorities; measure assets, author gains and cues, inspect preflight diagnostics, mix and review | procedural assets, audio profiler, mix preflight, mixer, sync check | [sound design](references/sound-design.md) |
| 7 | Review and delivery | Run all gates, assemble the review packet, report honestly | `scripts/qa.py` (unified QA report, delivery report, human review checklist), `scripts/captions.py` (SRT/VTT) | [quality review](references/quality-review.md) |

Iterate between stages when evidence requires it: duration off target, an unverifiable claim, an unclear visual. Record why each iteration happened. Ledger stage names: `research`, `script`, `narration`, `creative-plan`, `visual-production`, `sound`, `review-delivery`. Technical completion is not approval: human review and publication are separate gates recorded with `project.py approve`.

## Review modes

- **guided**: stop for user approval after research, script, narration, creative plan, keyframes and the preview.
- **checkpoint**: stop after the script and after the preview.
- **autonomous** (default for unset preferences): run through to the final render only when all required agent reviews and technical checks pass within the approved budget, then stop for human review. Saved and explicit review modes still override this default.

Every mode keeps the human gates in [quality review](references/quality-review.md) open. Autonomous mode never skips automated checks and never publishes.

## V3 candidate boundaries

The supported production path is a single implemented style with verified local narration. Mixed-style timelines, fully narration-free production, automatic translated subtitles, dedicated persistent brand profiles and general reference-free localized frame reuse are not established production capabilities. Report an unsupported request explicitly; do not simulate support by silently choosing one style, generating fake speech or changing language. Use the existing source and knowledge registries only with their review and provenance requirements. Use the delivery/retention tools with explicit authorization; never delete original assets or automatically publish. See [quality review](references/quality-review.md).

## Stop conditions

Stop and report (stage, reason, evidence path, how to recover) when:

- A required capability or packaged tool is missing.
- A claim cannot be sourced and the user hasn't accepted it as uncertain.
- The requested locale or voice is unavailable. Never switch language or voice silently.
- An asset's rights are unknown.
- A validation check fails after your one budgeted correction.
- The user's review mode requires approval.

Never fabricate sources, quotations, statistics, licenses or evaluation results.

## Experimental V3 source reuse

When constructing reusable original artwork, consult [shared source assets](references/source-assets.md). During creative planning search reviewed source first, inspect compatibility and pinned dependencies, checkout exact source into the project and record manifest/source outputs in the ledger; verify before visual production and customize separate project-local copies, and keep new source as a candidate until actual review. The registry is optional during development; it does not execute assets or replace the project ledger. Do not automatically promote benchmark artwork.

## Extensibility

The workflow is independent of language and style.

- **Styles:** each style has a reference file in `references/styles/` (design DNA, illustration, motion, quality criteria) and a rendering backend in `scripts/styles/<name>/`. See [rendering](references/rendering.md). [Paper Explainer](references/styles/paper-explainer.md), [Tech Explainer](references/styles/tech-explainer.md), [Whiteboard](references/styles/whiteboard.md), [Flat Science](references/styles/flat-science.md), [Data Storytelling](references/styles/data-storytelling.md), [Kinetic Typography](references/styles/kinetic-typography.md), [X-Ray Explainer](references/styles/x-ray-explainer.md), [Documentary](references/styles/documentary.md) and [3D Explainer](references/styles/3d-explainer.md) are implemented. Production evidence so far: Paper Explainer (P013); Tech Explainer (one technically passed development Full HD production, E42); the other seven have only development keyframes or short preview windows. No production has passed human review; any other style name fails with `unsupported-style`.
- **Locales:** each locale has a file in `references/locales/` covering narration, pronunciation, alignment, typography and captions. All five target locales have technically validated routes: [hi-IN](references/locales/hi-IN.md) (Kokoro, or Mithi as an alternative), [te-IN](references/locales/te-IN.md), [kn-IN](references/locales/kn-IN.md), [ta-IN](references/locales/ta-IN.md) and [en-IN](references/locales/en-IN.md) (Mithi). None of them has been human-reviewed for quality.

Add a style or locale with new files, never by editing this workflow, and never fall back silently to another one.

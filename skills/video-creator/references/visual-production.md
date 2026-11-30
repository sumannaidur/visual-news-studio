# Visual production

Author each topic as a **topic module**: original inline SVG artwork plus motion data, evaluated by the shot engine. The style file supplies the visual grammar; the topic module supplies every topic-specific shape, scene and cue.

Before authoring detailed artwork in a new V3 production, check the [creative-plan review gate](creative-direction.md#creative-plan-review-gate-v3-development-before-detailed-artwork). The creative-decisions note must contain a ready review of the current plan, resolved narration and delivery configuration. A technical ledger completion alone does not satisfy this agent-executed prerequisite. If evidence is stale, missing or unresolved, return to planning and preserve the checkpoint.

## Original construction and adaptive detail

Follow [practical SVG construction](svg-construction-method.md), especially [living scene construction](svg-construction-method.md#h-execute-a-living-physical-scene), for visual argument, construction, anatomy, mechanics, material and contact. This is the controlling method; historical scene-construction experiments are archived and not production procedures. Apply it at existing creative-plan and visual-production gates; no additional ledger or fixed template.

For important artwork, establish projection, structural components, material and lighting, spatial relationships and visible action using the new craftsmanship method. Prioritize a representative hero frame before multiplying weak artwork across shots.

Build important objects from recognizable structure, not generic placeholders. Identify functional parts, proportions, view, material, attachment points and how the object interacts with its surroundings. Use existing SVG paths, gradients, symbols, procedural textures and motion helpers; for genuine 3D use existing WebGL geometry. Construct independent moving components and explicit contact anchors where the action needs them. Keep reusable functions parameterized where useful; use scoped IDs and seeded variation. Do not introduce a framework or a universal rig for a single shot.

Compose the environment as a coherent layout: ground or support plane, appropriate architecture and props, foreground occlusion, background depth, coherent lighting and shadows. Match the level of detail to delivery size: silhouette and broad tonal masses for distant objects; functional construction, surface variation and joints for close focal objects. Prefer inexpensive repeated symbols and selective detail over large filters or thousands of invisible elements. A close-up may require distinct artwork, not simply enlarging a wide shot. For diagrams and typography, precision and legibility take priority over decorative scenery.

Keep scene code editable, separate newly authored project-local construction from placement and timing, and preserve source in the project. No cross-project visual assets. The existing project retention contract remains in force until safe cleanup is implemented. Do not delete intermediate files manually as part of this phase.

## Character action gate (required when applicable)

Follow [character performance review](character-performance-review.md) for every character action, including repeated instances within the same project and revisions. Plan the view, anatomy, support and interaction poses before drawing, validate actual artwork anchors and scene geometry in addition to rig anchors, and inspect the rendered action at the intended framing. Correct pose, anchor, staging or layer order rather than changing appearance to hide the defect. Record the review and correction outcome before advancing to Full HD; if unavailable or unresolved, stop with a review candidate. This is an agent-executed gate, not a new automated renderer check.

## Topic module contract (as implemented by the experimental engine)

`globalThis.paperTopic = { shots, symbols(ctx), css, build(ctx) }`

- **`shots`** is a list of `{id, scene, phrases:[first,last] | start, accent, transition}`.
  - The default cut is the midpoint of the pause between phrases.
  - An explicit `start` (seconds, or `{phrase, offset}`) allows several shots within one phrase.
  - Transitions belong to the outgoing shot: `dissolve` (needs a texture symbol) or `sheet`.
- **`symbols(ctx)`** returns `<symbol>` markup. Give symbol IDs a different prefix from object IDs, because a collision breaks lookups.
- **`build(ctx)`** returns `{scenes, cameras, checks}`. Use `ctx.motion` helpers: `track`, `show`, `showHide`, `reveal`, `ambient`, `emit` and `cue(id, phraseIndex, offset)`. A cue must make its object invisible before the cue time and visible after it.
- **Speech cues from the resolved plan** (render with `--plan`; see [rendering](rendering.md)): `ctx.motion.speechCue(cueId, objectId?)` returns the cue's time in seconds and registers the visibility check on the plan's object (or the one you name). `ctx.cue(cueId)` returns the time without a check, for anything else you want to time to speech. `ctx.plan` exposes the resolved shots and cues. Use these instead of typing speech timestamps; every plan cue with an `id` must be used. With a plan, `shots` lists the plan's shot IDs in order with only `scene` and `transition`: boundaries come from the plan, and a `start` or `phrases` is rejected. How an object appears, moves and leaves stays entirely your choice.
- `cue(id, phraseIndex, offset)` remains for legacy topics rendered without a plan.
- **Production checks (P024.1B, shared shot-core styles):** preflight also runs `ink-legibility` (board lettering), `data-marks` (objects with `dataMark: true` may not use overshoot, settle or anticipate) and `mechanism` (`checks.ratios` returned by `build`; `motion.angle(id)` gives a track's rotation). Legacy optional Blender layer interface exists but is excluded from V3 production.
- **Shared motion primitives (optional, P022.2):** `globalThis.vcMotion` adds track curves (`inOut`, `outQuart`, `anticipate`, `overshoot`, `settle`, `hold`) and key builders (`arrive`, `follow`, `stepped`, `stagger`, `jitter`, `sample`). See [creative direction](creative-direction.md) for when each serves the story. The original curves are unchanged.
- **Style kits:** a style may ship optional helpers for its own look. Paper Explainer's is `globalThis.paperKit` (see [Paper Explainer](styles/paper-explainer.md)); its motion helpers accept cue IDs, and `planCamera` places camera keys at the plan's camera moments. Kits are building blocks, not templates; other styles are not bound by them.
- **`checks`** optionally sets `keyframes`, `repeatAt` and `absentAfter`.
- **`composition`** (optional, P024.13) declares, per keyframe name, what `--keys-only` must verify geometrically: `{name: {regions: [{id, box?: [x, y, w, h]}], annotations: [{id, target, leader?}], allow: [{check: 'crop' | 'overlap', id, with?, reason}]}}`.
  - A **region** is protected evidence: an object, or a fractional box within it. It must be visible, stay inside the stage and be free of labels, captions and the hook.
  - An **annotation** names its label's target region. Label contrast is checked only on an opaque, solid label background. A label beside its target is anchored only through a declared SVG `leader` path or line whose two ends reach the label and the target.
  - **`allow`** records an intentional crop or overlap with a written reason.
  - A failure stops the render and writes `keyframes/composition-failure-<name>.json`. Checks that cannot be decided are reported as `unsupported`, never passed: 3D mesh occlusion, contrast on gradient or translucent labels, and anchors without a leader. The result is stored per keyframe in `keys-evidence.json`.
  - Supported by the shared shot core (eight styles, 3D on projected proxies) and Paper. These are geometric checks only; they say nothing about artistic quality.
- **Paper stage coordinates (P041.3A):** use `stageLayout: 'final'` and `ctx.stage` for new stage-sized artwork; see the [Paper coordinate contract](styles/paper-explainer.md#final-stage-coordinates-p0413a-paper-only). The canvas and framed stage are not interchangeable. Align contacting pieces in a common coordinate space and verify actual rendered anchors.
- **Timing:** every state is a pure function of time. Seed any variation; no randomness at render time.

## Diagnostic scope and actual visual coverage (P041.5–P041.6 candidate)

During incremental construction, explicitly list authored and placeholder shots, their cue IDs, and the diagnostic time window in the existing review note. Placeholder labels are not authored explanatory actions even when their cue visibility checks pass. Do not count placeholder or out-of-window cues as visually reviewed. Before the whole-sequence production preview, replace all placeholders and verify each essential beat against actual visible action, not merely its registered cue. Compare the current plan, source hash, rendered preview identity and the beat-to-shot review. Record the visible relationship, critical time range, observation and passed/failed/unreviewed status. Missing evidence, unresolved material defects or placeholder artwork block agent acceptance. A diagnostic contact sheet cannot establish continuous motion or listening quality. The technical QA tools do not yet enforce these subjective judgments; preserve the distinction.

## Structured whole-sequence review (P042.5A)

For physical actions and visible dialogue, compare actual source and rendered preview with the creative plan and observed subject. Inspect hardest contact, mechanism phase extremes, actual accumulated result, active speaker/listener and realized view, not just a still per shot. Retain specific measured/observed checks in the existing review notes. A stretched limb, functionally incorrect machine, frozen dialogue from missing data, or promised close-up still at wide framing is a failed review, even if native preflight passes. Correct source and refresh affected preflight/preview pins. No separate user checkpoint; no false continuous-playback claim.

For a production preview, use the same preflight, source, layout and FPS as delivery, with a lower output scale. After actual continuous playback, write a project-local `visual/preview-review.json` using the contract in [rendering](rendering.md#structured-preview-review-p0425a). Record what each shot visibly communicates and what happens at every adjacent cut or transition, not just cue visibility or generic pass statements. A contact sheet alone cannot establish playback. Record audio review honestly. Use `--preview-review visual/preview-review.json` on the subsequent scale-1 render. The opt-in checker rejects stale hashes, incomplete previews, missing shot/cut entries and declared placeholders. It verifies evidence integrity and declared coverage, not the reviewer's observation or artistic truth. New skill-directed productions must be initialized with `project.py init --production`. For those projects full-range scale-1 capture (including batches) requires this option and matching preflight. Visual-stage completion requires recording the final render evidence and video, preview review JSON, preview evidence JSON and preview MP4 as outputs. QA checks the chosen final render against those retained pins. Legacy unmarked projects and diagnostic invocations remain compatible; do not use them to bypass the production contract.

Before declaring the whole-sequence review passed, examine the first-read subject, visible cause/result, timing and transitions against the actual intended audience and claim ledger. Record the concrete observed strength or defect in each existing shot/join entry. Check on-screen labels against claims, including qualifiers and schematic scales; a technically visible label can still be false. If the host can only sample stills, report that limitation and stop at a diagnostic or unapproved review candidate rather than declaring continuous playback. Do not manufacture a review record to unblock the renderer.

## Production loop

1. Build one shot at a time. Render keyframes only with the packaged renderer (`scripts/render.mjs --keys-only`; see [rendering](rendering.md)). Cue, layout and repeatability checks run automatically.
2. Apply the [keyframe review gate](creative-direction.md#keyframe-review-gate) before advancing. When the representative artwork depends on performance, a moving contact, camera-led reveal or other time-dependent relationship, inspect one bounded motion sample of that action (with its existing narration where available) before multiplying that construction. A diagnostic sample is not the whole-sequence preview; clearly record its window, untested neighboring shots, placeholder cues and any missing preflight. Run available scoped checks, and do not bypass the full preflight gate in step 3 for a production preview. Use the [character performance review](character-performance-review.md#coordinate-performance-with-the-camera-p0414) where applicable. If the action or composition is weak, use the existing correction budget or stop with evidence; do not multiply a known defect. Follow the approved correction budget and stop point.
3. **Before the preview, run the visual preflight** (`scripts/preflight.mjs`; see [rendering](rendering.md)). It inspects every output frame time, including mid-move frames that keyframes miss (such as a label still visible while the camera pans away), without capturing images. Fix every defect; then render with `--preflight <out>/preflight.json`. Mark art that must stay fully in frame with `required: true`; undeclared art may bleed or move off-screen on purpose.
4. Render a low-resolution preview at delivery aspect ratio. Review the whole sequence in order, with narration and intended sound where available: pacing, physical contacts, continuity, camera moves and transitions. Record untested sound or motion as unreviewed, not passed. Fix material problems within the correction budget before Full HD, checkpointed, with one writer per checkpoint folder.

## Original artwork and rights

Use agent-authored current-project SVG or native WebGL geometry. General-purpose primitives, procedural textures generated from current-project instructions and mathematical helpers are permitted. No prewritten subject artwork, prior-project asset checkout, stock/third-party artwork import, Blender or new dependencies. Documentary native media manifests, when needed, may describe only actual agent-authored project-local illustrations/frames with accurate provenance and authenticity. Retain source, rights and hashes. Do not claim an illustration is a photograph. Legacy media imports and Blender workflows are inactive on this branch. For resource limits consult [resources](resources.md) and report capability blockers honestly.

## Layout rules learned so far

- **Pans:** hide a zone's labels before the camera leaves that zone.
- **Camera bounds:** keep the camera inside the artwork. For an exact plate, keep |offset| ≤ 0.5 − 0.5/zoom.
- **Font clearance:** Devanagari marks and large numerals need line-height ≥ 1.4 in labels.
- **Duplicate helpers:** watch for duplicate helper names when one module holds several scenes.

All topic-specific artwork must be original to the current project. Preserve editable source and applicable provenance/license records. Existing manifest tools remain for technical verification and legacy reconstruction.

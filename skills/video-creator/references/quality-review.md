# Quality review and delivery

Never claim success until the file exists, decodes fully, and passes every applicable automated check. Automated checks never replace the human gates.

## Automated gates (stage evidence)

| Gate | Pass criterion |
|---|---|
| Narration | WAV hash matches its timeline; one run ID; sample count equals the predicted duration; 100% word coverage, or unmapped words listed |
| Captions | `captions.py check` passes: built from the current verified narration, exact text, valid non-overlapping sample ranges, SRT/VTT matching the cues. With burn-in, preflight `caption-layout` passes. Technical only; language and readability stay human gates |
| Visual preflight | `preflight.json` status `passed` and bound to the current configuration: every output frame time checked for safe area, text clipping, required-object bounds, transforms, visibility rules, cue visibility and plan cue/camera timing. Technical only; not an artistic judgement |
| Frames | Every frame passes the safe-area, label, text-overflow, plate-coverage and viewport checks |
| Cues | Each cue's object is hidden 20 ms before its cue and visible 0.6 s after it; every cue falls at or after its phrase start |
| Coverage | All shots, captions and declared transitions appear |
| Repeatability | A frame re-rendered out of order is identical, or SSIM ≥ 0.999 |
| Media | Codec, resolution, `yuv420p`, fps, exact frame count, duration (video, audio and container) and full decode |
| Audio | Loudness and true-peak targets; speech-over-bed separation; narration sync; asset provenance |
| Mux | Video stream unchanged by the audio mux |

## Unified QA report (`scripts/qa.py`)

```
python scripts/qa.py report <project> --video <final.mp4> --render-evidence <render dir>/<name>-evidence.json     --preflight <preflight.json> --mix-evidence <mix.evidence.json> [--captions captions/captions.json] [--out-dir qa] [--complete]
```

It reuses the existing validators; it adds no new ones and no scores.

1. **Stages:** `project.py verify` is run first. Each stage before review-delivery must be completed. Its evidence file must be present, unchanged since completion, and record a pass.
2. **Ownership:** the video, render evidence, preflight and mix evidence must be recorded artifacts of their stage, with current hashes.
3. **Narration:** the timeline passes the provider-independent timeline validator.
4. **Visual preflight (required for delivery):** status `passed`, and the exact result the final render was gated on (`render.mjs --preflight`). Bound to the current timeline and resolved plan.
5. **Captions:** `captions.py check` passes. With burn-in, the render used this exact artifact.
6. **Audio:** the mix evidence passed, was made from the current narration WAV, and produced this MP4. Narration sync is re-checked with `mix_audio.py --check-sync`.
7. **Final MP4:** H.264/AAC `yuv420p`. Size and frame rate match the resolved configuration (`resolution`, `orientation`, `fps`). The frame count equals the rendered frames. The video stream is unchanged through the mux. Video, audio and narration durations agree, and a full decode is clean.

Each check is `passed`, `failed`, `missing`, `stale` or `unsupported`. Anything but `passed` blocks technical completion, including checks that can't run because FFmpeg is unavailable.

**Outputs:** `qa-report.json`, a readable `delivery-report.md` and `human-review-checklist.md`.
- The report lists deliverables: the video, subtitle files, sources and supporting artifacts.
- It records provenance where available (provider, voice, model, timing method and status, fonts, audio assets, renderer) and writes `MISSING` where it is not.
- `--complete` records the result in the ledger's `review-delivery` stage: completed on a technical pass, failed otherwise.

**Three separate states:**
- **Technical:** the checks above.
- **Human review:** pending until a person records `project.py approve human-review`.
- **Publication:** ready only with a technical pass, an approved human review and an explicit `approve publication`. Any later invalidation revokes both approvals.

The tools never approve artistic quality, native-language quality, acoustic timing accuracy or licensing. In autonomous mode the agent performs the applicable editorial review and available inspection, corrects and rerenders when necessary, and delivers the completed file and package when production checks pass. Pending final human review or publication permission is not a reason to interrupt production. Report any unperformed native listening/playback truthfully, using the supported sampled-frame method where applicable; an unresolved material defect or missing essential evidence still prevents declaring production complete.

## Agent content and editorial acceptance (all styles)

Before scale-1 render and again at delivery, review the current [content-to-scene evidence](creative-direction.md#content-to-scene-execution): verified event/report dates and current status; actual claim-to-visual mapping; source-derived numeric geometry; implemented rather than merely declared actions; truthful schematic/illustration labels; meaningful hook and payoff; clear captions; and sound consistent with the scene and uncertainty. Require observed before/change/result or accurate comparison evidence at relevant times, with source and plan/preview identities. A material failed or unreviewed essential visual/semantic check blocks the agent's artistic acceptance even when automated QA passes; follow existing correction/blocked-candidate rules. This is an instruction-level review, not an added automated gate or schema. Report technical, editorial/semantic and human/publication states separately in the delivery note, including unresolved native listening, timing and licensing checks. Never mark human or publication approval yourself.

### Independent creative critic and repair

The critic's purpose is to improve the actual film, not help the producer get a passing JSON. A program may enumerate exact windows, timestamps, hashes and empty review fields; it must never synthesize observations, hold reasons, artistic acceptance or pass verdicts from narration, planned shot descriptions or repeated templates. Author each judgment after direct inspection of the corresponding evidence. If evidence has not been inspected, leave that judgment unreviewed; do not generate passing rows and later seek images to justify them. In physical-world stories review the complete narrative carrier and the meaning/continuity of specialist inserts, not only isolated mechanics or palette consistency. Use this procedure at the existing script, resolved-plan, representative prototype, whole-preview and final mixed-delivery reviews as appropriate; do not create another stage, report schema, subjective score or routine user checkpoint. Technical, editorial, listening and human/publication judgments remain distinct. Do not use a critic's predicted retention, approval wording or confident summary as evidence.

**Give the reviewer current evidence, not the desired verdict.** When the host supports a separate critical context, provide the original request and editorial/visual requirements, actual project artifact paths (and current revision/hash), the relevant saved claims, script/plan/clock, actual decoded images or playable media, and installed review instructions. The reviewer must have direct access and actually inspect them. Ask it to challenge rather than certify, without giving the producer's previous pass statements as ground truth. If direct access or a separate critic is unavailable, perform a distinct critical pass yourself and say which method was used. Never invent a second agent, playback, viewer study or listening results. Before checking the plan, let the critic encounter the artifact as a viewer wherever possible. With burned-in captions this is not a blind test; if only sampled frames are available distinguish them from continuous motion/audio.

**First read the story as a viewer.** For a script, reconstruct the opening question, tension, discoveries and payoff from its actual words and proposed visual sequence. For a prototype or film, inspect the actual opening, ordered shots and ending, at delivery aspect and phone size, initially without producer explanations (mute or hide captions only where supported). State what situation/subject is recognizable, what the viewer would understand or remain confused about, what changes, why the next passage matters, and whether the answer is earned. Then compare that reading with the actual speech, sources and plan. Explicitly look for a visually beautiful but empty sequence, lecture-like passage, narration doing all the work, unsupported drama, lost subject identity, missing physical world, repeated views without new information, awkward motion, weak material construction or a disappointing ending. A still, chart or quiet moment may be right when it communicates necessary information. Do not force novelty, characters, action, loudness or motion quotas.

**Challenge the actual craft and causal state.** Inspect focal subject without relying on a label, appropriate detail, physical setting, perspective/support/occlusion, meaningful actions and intermediate states, camera placement and cut-side continuity. Follow every essential spoken proposition and pause window; check the actual visual evidence, not just its presence or animation. Compare with observed reference landmarks and applicable quantitative/source constraints. For a final mixed review, examine scene-specific sound, audible onset and material identity, sustained source movement, narration naturalness and clarity, transition continuity and music/rests using actual listening if supported. A sampled frame, waveform, hash or loudness metric cannot establish all-motion quality or acoustic realism. Check authentic evidence, reconstruction disclosure and rights/credits. Critique against the actual request, not an unrelated style reference or a fixed plot.

**Return an actionable diagnosis.** In the existing review notes, prioritize concrete findings by impact on truth, comprehension, interest and promised craft. For each material finding identify the actual shot/phrase/time range or script passage; what was actually observed (or is unreviewed); what the viewer cannot understand or what requirement fails; likely cause in the actual scene, artwork, code/track, narration, source selection or mix; and the smallest substantive repair that addresses it. Cite the inspected artifact/state and distinguish observed defects from hypotheses. If the reviewer cannot identify the cause, investigate the current source rather than guess. Record the strongest working passage too, so repairs preserve its quality. Do not require an invented defect when inspection supports readiness. Avoid vague advice such as add detail, make cinematic, improve animation or increase quality without a specific diagnosis. A material defect is one that changes the factual meaning, harms comprehension/engagement substantially, fails the requested creative treatment or produces an obviously unconvincing essential subject/action/sound. Optional preferences and honestly unperformed nonessential inspection are separate.

**Producer repairs; critic rechecks.** Preserve the rejected candidate and its current review. Resolve the highest-impact defects first by editing actual inputs/source, not changing verdicts, renaming a hold, relaxing technical checks, adding a label to hide a missing action, or rewriting the review to get past a validator. If needed reopen only the earliest affected stage through the existing project workflow, keep unaffected artifacts, refresh dependent plan/clock/render/audio evidence. Use the bounded prototype or a short diagnostic for the changed passage and its neighboring states when helpful; compare with the prior candidate, then regenerate the required complete preview and current whole-sequence review before proceeding. Re-inspect the corrected artifact directly, verify the originally observed problem is gone and no important regression was introduced. A plan-only fix cannot be represented as a corrected render. Use the existing execution-control limit of up to three substantive repair/review rounds per failing stage; do not add infinite critic loops, routine owner decisions or accept repeated failed output merely because effort was spent. If the central treatment is infeasible, choose a truthful supported alternative that still serves the request and revalidate; if material defects remain, preserve the best candidate and report the blocker.

**Final verdict is evidence-specific.** State ready, revise or blocked in the existing relevant notes, with concrete observations and limits; never use a generic quality score. Ready means the applicable editorial review has no unresolved material defect in the current inspected version, not guaranteed audience retention, objective artistic superiority or human approval. The structured preview-review JSON retains its existing schema; its declaration and checks cannot independently establish that review happened. At final delivery inspect the actual final mixed video/package (including final framing, captions and sound as supported), verify it still fulfills the original request and corrected preview's intent. A successful preview or QA report alone is not final creative acceptance. Record remaining limitations in delivery notes; if essential evidence is unavailable or a material problem remains, do not promote it as finished. Pending human review and upload approval remain separate and do not interrupt an otherwise complete autonomous production.

### Visual storytelling acceptance — every production

Use the current preview and measured narration, not the planned intent alone. Review the entire film in order. For default reality-based stories, test whether the opening shows the promised real situation or verified evidence, each passage adds a meaningful discovery, consequence or necessary context, and the ending answers the actual question. Compare the actual film with the story-role map, source claims and chosen audience angle; reject a lecture-like sequence, filler montage, unsupported dramatization or weak payoff that undermines the intended story. Repair the script and visual progression together if needed, invalidating only affected dependencies. An explicit educational request is judged against its own purpose. Do not invent retention statistics or assume a visually polished film will retain viewers. Where available, first view with sound/captions off to judge whether the central visual question, progression, mechanisms/relationships and payoff can be inferred; then view/listen with narration to judge correspondence and clarity. Inspect the decoded frames at useful scale and cover all measured speech and pause windows. For each essential idea, identify the actual visible subject or evidence, what the image conveys, the relevant change or static relationship, and the result. Check focal scale, framing, composition, continuity, causal order, visual accuracy and enough reading time. Apply [reference-led art direction](original-svg-craftsmanship.md#reference-led-art-direction) to the rendered hero views: distinguish substantive construction, material/lighting and environmental depth from cosmetic refinements; compare actual recognizable subjects and coherent world relationships to the inspected references and story needs. A sparse schematic can be appropriate for a specific relationship, not a default replacement for a promised real-world scene. A caption or generic movement does not replace a missing mechanism; a justified still or schematic can pass when it actually explains the idea.

Treat an absent essential visual, a late or premature result, misleading causality, unreadable detail, empty or irrelevant holds, repeated compositions without information progression, and unclear action as material defects when they impair comprehension. Fix the actual project artwork, geometry, scene direction, timing or script (retaining factual content), regenerate affected evidence, rerender and inspect the corrected sequence using the existing workflow. Do not add more checklists, assets, engines or schemas as a substitute for the repair. If inspection or correction is unavailable within the authorized resources, retain a clearly labeled review candidate, name the unresolved passages and report the limitation. Record observations in the existing speech/action/editorial reviews; this is an agent instruction, not a new automated gate or guarantee of viewer comprehension.

### Critique rather than certify

Read each actual measured phrase and inspect its decoded samples. Describe the visible relationship or change, the specific proposition it communicates, and missing information. Generic caption/visual-state alignment statements do not establish comprehension. If a mechanism is missing, correct the artwork, dependent state, framing, timing or narrative and regenerate actual evidence. Distinguish related imagery from an implemented explanation; verify comparable conditions and meaningful intermediate states. Check the actual state against the script's physical/logical assumptions: material contacts, constraints, balances, quantities and their units, operating limits, and continuity where relevant. Confirm dependent geometry or markers track the real represented state and that revealing existing information is not mistaken for a change in magnitude. Refer to the existing [demonstration review](narrative.md#test-the-demonstration-before-synthesis); repair source or narration if the preview contradicts it. Repeated phrases or genuine holds may share visual state but different ideas need specific observations. Use existing correction budgets and reports, not new paperwork or automated artistic scores. Review the original locale and delivery request. Report unavailable playback/listening honestly.

## Real-world sound acceptance

For default reality stories, inspect the current sound plan, actual render evidence, selected audio bytes/provenance, timed mix and available listening. For meaningful audible actions verify the chosen source/material and audible onset against the actual event; for sustained sources verify state/duration, perspective and transitions. Check environmental identity, narrator naturalness, score/rests, gain and intelligibility. Generic effects standing in for specific real sounds, unexplained repeated transients, wrong continuous motion sounds, missing essential ambience or narration problems require source/timing/selection repair within the existing budget. Prefer rights-verified recordings where appropriate; never certify naturalness from a waveform, filename or loudness pass. Check source/rights/credits for recorded assets and distinguish illustrative reconstruction audio from event recordings. State exactly what could be listened to and what remains unverified. Do not add a new approval stage or fabricate listening; unresolved material defects remain blockers/candidates under existing delivery rules.

## Agent character-action evidence (when applicable)

Before advancing or delivering, check the [character performance gate](character-performance-review.md) evidence against the current source and preview. Missing, stale, unreviewed or unresolved material pose/contact defects prevent claiming character-action acceptance. Deliver only an explicitly labeled review candidate when blocked; do not mark visual production complete on the basis of numerical results alone. This is an additional agent workflow obligation; qa.py does not yet enforce the evidence schema or judge the rendered anatomy. Human review remains separate.

## Human gates (always open until a person records them)

`human-review-checklist.md` lists them: factual accuracy, storytelling, visual composition, illustration quality, motion, pronunciation, accent, narration naturalness, timing alignment, caption readability, audio balance and licensing.


- Native listening review of the narration.
- Timing alignment review.
- Visual and motion review, including a full-motion viewing.
- Native-reader review of captions and labels, including line breaks.
- Source verification.
- Mix intelligibility.
- Licensing review: fonts baked into frames, voice and model terms, any external assets.

## Delivery note

Report:

- Output paths.
- Checks passed and failed, with their evidence.
- Every human gate still open.
- Known weaknesses and illustrative values.
- Measured versus target duration.
- How to resume from the retained artifacts.

Keep all intermediates. In autonomous mode return the final deliverables in the same task; no intermediate review request is required. Distinguish a completed file awaiting final human review from a blocked or incomplete review candidate. Do not publish or upload.

For adaptive-hybrid delivery, retain the pinned manifest, every topic module, any verified evidence manifest and its local image files, native style assignments and narration speaker-turn evidence as project outputs. Review actual cross-style joins, consistent caption identity, environment/subject coherence, evidence source/rights and readable credits (including full source/license links and edits in the platform copy for acquired photographs), accurate context-versus-event captions, safe reconstruction boundaries, and distinct voices when used. Full production remains subject to all preflight and Visual News editorial checks. A correctly routed cut or passed source hash is not proof of event truth or legal rights.

## Exact-request delivery and honest review (v3)

Before reporting completion, compare the final file and resolved preferences with the original invocation and every explicit user requirement. Inspect actual output, not only preflight or stage status. Technical QA and declared preview review are not evidence of professional visual quality. New production review evidence includes all narration/pause windows in addition to shots and motion flags; review their actual subject, action, alignment and result. If a material visual defect remains, do not promote the file as finished or persuade the user to accept it. Repair the source and rerender within available budget; otherwise identify the blocked stage, concrete defects, retained candidate and precise recovery step. Do not invent native listening, source access or user approval. Provide a playable final MP4 only as complete when scope and applicable checks are satisfied. Human publication approval remains separate.

## Channel publication derivative

Follow [audience and publishing](audience-publishing.md) after canonical QA for every production unless declined. Build named platform MP4s, platform copy, cover, subtitles and manifest even without branding. The optional branded derivative is not the canonical QA-approved stream. Inspect actual export framing, watermark if present, captions and sound where available. Retain canonical video and report explicit paths per platform. No automatic upload or guarantee of reach.

Canonical QA completion pins the current verified captions and subtitle files among review-delivery outputs. Publication checks subtitle pins before encoding; do not bypass missing pins. Repair an earlier incomplete publication through the documented ledger flow, then export to a fresh directory. Never overwrite a partial export. Mark discovery created only after the applicable publication manifest verifies unless explicitly opted out. Existing queue enforcement remains compatible with older records.

## Pixel-grounded review

Legacy projects initialised by RC.20 with `project.py init --production --subject-neutral` carry `review_grounding: "frame-audit-v1"`. Their preview review is bound to measured pixels, not only to declared text:

1. **Frame audit.** `node scripts/preview-frame-audit.mjs <preview.mp4> --storyboard <storyboard.json> --out <audit.json>` decodes the exact storyboard sample frames (stage area: the central 68% of the frame height, excluding the title bar and caption band) and measures an 8×8 tile grid. It reports `sparse-composition` runs (window median ≥60% empty tiles), `blank-frame` samples (≥98.5% empty) and, for each action beat and phrase window, whether the sampled frames changed. Thresholds are fixed constants in `scripts/lib/frame-audit.mjs` and are recorded in the audit.
2. **Contradictions are fatal.** If a measured action beat or a speech window declared `action` does not change between its samples, the review cannot pass, whatever the notes say. Repair the action in source and rerender; do not reclassify a failed action as a hold to get past the gate.
3. **Findings need resolutions.** Pin the audit in the review as `"frameAudit": {"path": "visual/frame-audit.json", "sha256": "...", "resolutions": [{"finding": "sparse-001", "disposition": "intentional", "observation": "what is deliberately in the frame and why"}]}` in finding order. Every resolution must be distinct and grounded. Justified sparse windows may cover at most 40% of the film; beyond that the composition must be rebuilt.
4. **Re-derivation.** The full-scale render recomputes the audit from the reviewed preview and storyboard and rejects a pinned audit that differs. Project completion and canonical QA require the pinned audit.
5. **Grounded notes.** Every shot, join, opening, payoff, action, speech-sample, motion and resolution note must contain at least three content words after removing stop words, review boilerplate (state, visible, frame, caption, legible…), numbers, file names and the words of its own context (the narration spoken in that window or shot, shot and beat ids), and at least one word absent from the narration. No sentence skeleton (context words and numbers abstracted) may repeat across more than 15% of samples (minimum 3).

These checks are measurements and fabrication filters. They do not establish that a subject is recognisable, that a mechanism is explained or that a film is worth watching. Those remain the critic's direct inspection and the separate human review. Older projects keep their pinned RC.19 policy; revisions of them are created with `--review-grounding none`.

## RC.19 — Distinguish inspection from metadata

A generated scaffold is an inventory, never a review. Do not run project helpers that fill passing rows from scene IDs, planned subjects, caption substrings or sample timestamps. These were observed in multiple real production attempts and do not prove observation even when all notes are unique. The checker rejects several known RC.18 patterns across speech, motion, action and editorial observations; it remains a text/evidence-integrity validator, not a perception detector. For each essential visual proposition examine the actual decoded state(s) and articulate the specific geometry, visible change, relative location or continuity that supports or contradicts it. Compare the final ending as well as opening, including the last frame. Never report an unavailable inspection as passed. Repair source defects within the existing budget; do not change measurements to fit incorrect output. Preserve separate human review and explicit upload approval.

## Independent artistic review (RC.21)

For independent-v1, apply the [scene-first acceptance](scene-first.md) to actual frames and clips, not plan summaries. Do not classify broken visible anatomy, unsupported furniture, absent essential environments, obscured focal evidence or missing causal action as minor when they undermine the story. Style changes are not evidence of camera direction. A rating of 3 is not permission to overlook a material defect. Where feasible inspect clean visuals without explanatory captions, narration, quiz answers or script first, then inspect the narrated sequence; do not claim blind visual comprehension or continuous playback/listening when only captioned stills were inspected. Keep the existing review schema and thresholds; no new score or paperwork.

New subject-neutral projects use `review_policy: independent-v1`. The producing session makes the film and the evidence; someone else judges it. A self-critical pass is useful for repairs but is not an independent review. If the required reviewer is unavailable, retain a candidate and report the limitation; do not record a fabricated accept.

1. Render the complete lower-scale preview and its storyboard as usual.
2. Build the packet: `node scripts/review-packet.mjs build --project P --evidence visual/preview/video-evidence.json --video visual/preview/video.mp4 --storyboard visual/preview/storyboard/storyboard.json [--hero visual/hero] [--references research/visual-references.json]`. It contains frames and short clips per shot, an overview sheet, hero views, reference images, the narration lines, the frame-audit diagnostics and a blind comprehension quiz (answer key kept separately). It contains no verdict.
3. Render the full-scale candidate with `render.mjs ... --review-packet visual/review-packet/packet.json`. The renderer re-hashes the packet, the preview and the storyboard, checks that the packet matches the current topic binding and shots, and refuses when a required action stays static in the decoded preview. A producer cannot reclassify a required action as a hold to get past this.
4. The owner, a fresh session given only the packet, or an external reviewer fills in a review (`schema: video-creator.independent-review`): a 1–5 rating and notes for each of the twelve criteria (recognizability, environment, physical and scientific correctness, cinematography, composition, lighting, materials, animation, storytelling, continuity, sound and narration), defects with place and severity, comprehension answers and a verdict. Record it with `node scripts/review-packet.mjs record --project P --packet ... --review review.json`. `reviewer.kind` must be `owner`, `independent-session` or `external`; an accept with a blocker defect or a criterion below 3 is refused.
5. `qa.py` reports `artistic-review` as passed only for a recorded accept on the current packet. Without one the film is delivered as a **review candidate**, said plainly in the delivery note.

Few findings from a reviewer are advisory, not proof of quality. Reviewer independence is declared, not verified by code; say so in the report.

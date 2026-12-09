# Rendering: core renderer and style backends

The core renderer is style-agnostic. It handles arguments and paths, the single-writer lock, cue, keyframe and repeatability checks, checkpointed frames, encoding and media validation. Each **style** supplies a backend that draws frames. A different style, including 3D or non-browser renderers, adds a backend. It does not change the core.

## Command

```
node scripts/render.mjs --project <project dir> --topic <topic module> --timeline <timeline.json> --out <dir>
  [--style paper-explainer | --backend <file.mjs>] [--locale <bcp47>] [--font "<css family>"]
  [--width 1080 --height 1920 | --width 1920 --height 1080] [--scale 0.5] [--fps 30] [--quality 95] [--crf 18]
  [--keys-only | --validate-only | --window <start:end>] [--stop-after <n>] [--options <json>] [--chrome <path>] [--clean-frames] [--plan plan/resolved-plan.json]
| `--key-names <a,b>` | With `--keys-only`, capture only selected declared named keyframes in a fresh diagnostic directory; `selected-keys-evidence.json` is partial inspection evidence, never a full preview or delivery. |
  [--captions captions/captions.json | --no-captions] [--paired-clean] [--preflight <dir>/preflight.json]
```

- **Paths:** relative paths, including the timeline's audio path, resolve against `--project`. The timeline's audio path must be relative and inside the project.
- **Network isolation (P026.2, every mode and preflight):** pages may load only `file:`, `data:`, `blob:` and `about:` content. Any other request (remote fonts, images, scripts or `fetch`) is blocked in the browser, and the run stops with `[network-blocked] <url>`. Embed assets locally instead: verified manifest media, `data:` URIs or packed layers.
- **Pre-render validation (P024.14B, every mode):** after the topic is installed and before any capture, `lib/prerender.mjs` checks:
  - duplicate DOM ids, inside each shot (for example an object id equal to a symbol id);
  - that the browser canvas matches `--width`×`--height`;
  - that cue and keyframe times lie inside the narration;
  - that shots are contiguous;
  - that every transition fits between its shot and the next.

  The engines already refuse bad layers, label styles, missing symbols, unknown transition types and unknown plan cues. A failure stops with `[validation]`. `--validate-only` stops after validation and writes `validation.json`; it is the cheapest check of a topic edit.
- **Short windows (`--window start:end`, seconds):**
  - Renders frames `round(start·fps)` to `ceil(end·fps)−1` at their absolute narration times, into the same `frames/` checkpoint and configuration hash as the full render. Window frames are the full render's frames, and a later full render reuses them.
  - The MP4 contains only the window, with audio cut at the same absolute times. Its evidence records `window` (seconds, frame range, start), and the coverage and speech-onset checks are skipped.
  - Use it for 4–5 s motion previews around a key transformation. A window is never a full-video validation.
- **Outputs:** `keyframes/`, `frames/` (checkpoint), `<name>.mp4`, and either `<name>-evidence.json` or `keys-evidence.json`.
- **Exit codes:** `2` usage error, `3` checkpoint locked by a live process, `75` simulated interruption, `1` any other failure, reported as `[code] message`.
- **Style errors:** an unknown style fails with `unsupported-style`. Never substitute another style.
- **Language:** `--locale` and `--font` are configuration. Precedence: a locale declared by a topic scene wins, and `--locale` is the default for scenes that don't declare one. The engine is unchanged across languages; caption shaping quality still needs per-locale review.

## Native API card and topic lint

`node scripts/native-api.mjs <style>` prints the installed globals, kit members (with parameter lists) and scene `ctx` members of a native style; `--json` gives the same data. `node scripts/native-api.mjs <style> --check <topic.js> [--check <more.js>]` reports globals, kit members and `ctx` members that the topic uses but the style does not provide, with the nearest real names, and exits 1. Run it before the first preflight of every assembled topic. It reads source files with a stub DOM and never renders.

## Rendering from a resolved creative plan (`--plan`)

With `--plan`, shot boundaries and speech-cue times come from the plan that `scripts/plan.py resolve` wrote; the topic module never types a speech timestamp. Without `--plan`, the renderer behaves exactly as before (legacy and experimental topics).

**Before rendering**, `scripts/lib/resolved-plan.mjs` checks, and fails with the code shown:
- the plan file is a byte-identical output of the **completed** `creative-plan` ledger stage in `--project` (`plan-not-verified`, or `stale-plan` if it changed since);
- it was resolved against exactly this `--timeline` and its audio, which are still the verified narration outputs (`stale-plan`);
- its shots tile the narration from sample 0 to the last sample with no gaps or overlaps (`conflicting-shot-boundaries`);
- cue IDs are unique and inside their shot (`invalid-plan`);
- the backend declares the contract in `backend.plans` (`plan-unsupported`).

**After the topic is installed:** every plan cue with an `id` must have been used (`missing-cue`), and none that are not in the plan (`unknown-cue`).

The plan and the loader are hashed into the checkpoint configuration, so a re-resolved plan invalidates old frames, and an unchanged one reuses them.

**Render-plan contract** (`video-creator.render-plan` v1), passed to `install({..., plan})`, the same for every backend and language:

```
{sample_rate, sample_count, duration,
 shots: [{id, start: {sample, seconds}, end: {sample, seconds}, cues: [cue ids], camera: [{sample, seconds, intent}]}],
 cues:  {<id>: {id, shot, object, action, sample, seconds, timing_source}},
 source: {path, sha256, timeline_sha256, timing_status}}
```

Times stay integer samples; `seconds` is `sample / sample_rate`, computed once at this boundary. Backends must not re-derive or round cue times.

## Experimental Flat Science action checks

On this development branch, complete Flat Science production requires `--action-checks plan/action-checks.json` and matching preflight (see [action verification](action-verification.md)). Other backends do not implement this experimental contract. The action spec, shared measurement implementation and preflight runner are bound as rendering inputs. The preflight reports individual sampled measurements and failures, and a missing, failed or unsupported result is refused by the gated renderer. This includes relative travel, proportional dimensions and sampled directional compression. This is SVG bounding-box geometry only, not pixel visibility, artwork quality, physical contact, stress simulation or semantic truth.

## Visual preflight (`scripts/preflight.mjs`)

```
node scripts/preflight.mjs <the same options as render.mjs> --out <dir>
node scripts/render.mjs ... --preflight <dir>/preflight.json
```

It installs the topic once and inspects **every frame time at the output `--fps`** (intermediate frames, camera moves, transitions) with geometry and visibility checks. It captures no images: the 68.8 s P013 flight timeline (2,064 frames) took 14.7 s. It writes `preflight.json` and a short `preflight.md`. Exit `0` passed, `1` failed, `6` incomplete, `2` usage.

| Check | Scope | Defect when |
|---|---|---|
| `safe-area` | backend | The stage or caption leaves the safe area |
| `text-clipping` | backend | Text overflows its box, or a label leaves the stage |
| `required-object-bounds` | backend | An object declared `required: true` is visible and not fully inside the stage (outside transitions) |
| `invalid-transform` | backend | A NaN or infinite transform, opacity outside 0-1, or a camera zoom ≤ 0 |
| `visibility-requirement` | backend | A declared visibility rule is broken (`absentAfter`, hidden headline) |
| `caption-layout` | Paper Explainer | Too many caption lines, text outside the caption card, a grapheme or word split across lines, or rendered text differing from the cue (see [captions](captions.md)) |
| `plate-coverage`, `viewport` | Paper Explainer | A cover plate leaves a gap; the page scrolls |
| `frame-cadence` | core | Not every output frame time was inspected |
| `cue-visibility` | core | A cue's object is visible 20 ms before its cue or not visible 0.6 s after |
| `speech-cue-timing` | core, with `--plan` | A speech cue's time differs from the resolved plan |
| `camera-timing` | core, with `--plan` | A camera moment in the plan has no camera key at that time |

- **Not defects, but counted:** undeclared art outside the stage (decorative bleed, off-screen entrances and exits), and required objects during transitions. Objects at zero opacity are never checked.
- **Unsupported is never passed:** a check the backend doesn't perform is reported `unsupported`, and the result is `incomplete`.
- **Results:** each defect records its type, object, shot, first and last frame, time and geometric evidence. Results are bound (`binding.sha256`) to the hashes of the topic, plan, timeline, audio, renderer and backend sources, the geometry settings (not output scale or JPEG quality) and the browser build.
- **Gates:** `render.mjs --preflight` refuses a result that is failed or incomplete (`preflight-failed`) or bound to anything else (`preflight-stale`). The project ledger refuses failed or incomplete `preflight.json` as completion evidence, because it records `passed: false`.
- **Scope:** these are technical checks, not an artistic review. A passed preflight says nothing about the quality of the artwork.

## Presentation modes (`topic.presentation`)

**Visual News theme (opt-in):** set `theme: 'visual-news'` inside the existing `mode: 'full-bleed'` topic presentation object. Shared caption/hook styling and conservative safe margins apply across the shared presentation backends; the theme is included in the presentation summary and topic source fingerprints. This is editorial chrome only, not a mixed-backend timeline, brand asset library or guaranteed platform UI fit. Unknown themes or a theme on framed mode fail. Read [Visual News](visual-news.md). Legacy full-bleed/framed topics without this property retain their existing styling.

The default is `framed`: each style's original stage plus a caption panel. Existing topics are unchanged.

A topic can opt into **`full-bleed`** (P018.2, `scripts/styles/shared/presentation.js`):

```js
presentation: {
  mode: 'full-bleed',
  captions: {position: 'lower', emphasis: 'word'},              // position: lower | middle | upper; emphasis: word | none
  hook: {text: '…', highlight: '…', until: 1.6},                // optional opening headline
}
// topic.shots[i].captionPosition overrides the position for one shot
```

- **Layout:** the artwork fills the whole frame, with no frame, card or caption panel. Captions are drawn over it as short, speech-synchronized phrases with optional active-word emphasis ([captions](captions.md#integrated-captions-full-bleed-presentation-p0182)).
- **Hook:** the agent writes it for the video and it is not narration. It is visible from the first frame and fades out before `until` (default: the end of the first shot, at most 4 s).
  - `highlight` must be a whole-word part of the text, so graphemes and compounds are never split.
  - Its wording needs the same native-language review as captions.
- **Text-safe area:** captions, the hook and labels must stay inside a text-safe area (`--safe-top`, `--safe-bottom`, `--safe-x`; defaults 7 / 15 / 6.5 % portrait).
  - These defaults are conservative assumptions, not measured platform UI zones.
  - Compose labels for the full frame (`ctx.aspect` changes with the mode), and keep them clear of the hook and captions.
- **Style ownership:** typography, contrast and the default caption offset belong to each style's stylesheet (`html[data-presentation="full-bleed"]` rules). The shared module sets only geometry and timing.
- **Preflight** also checks, in addition to the usual checks:
  - the stage covers the frame (`safe-area`);
  - the hook stays inside the text-safe area (`safe-area`);
  - labels stay inside the text-safe area (`text-clipping`);
  - the hook and captions don't overlap visible labels (`caption-layout`);
  - each caption's box is stable within its cue (`caption-layout`).
- **Selecting it:**
  - Through the project preference `presentation=full-bleed` ([preferences](preferences.md)). `render.mjs` and `preflight.mjs` read the project's resolved configuration and bind the mode into the checkpoint and preflight configuration. A topic without its own spec then gets full-bleed with default captions and no hook.
  - Or by the topic's own `presentation`. A topic spec that names a different mode from the preference fails with `presentation-mismatch`.
  - A style that does not list the mode in `registry.json` fails with `presentation-unsupported`.
- **Status:** all ten styles have their own full-bleed typography and caption treatment.
  - Paper Explainer and Tech Explainer: P018.2.
  - The other seven: P018.6, validated on their existing fixtures. Each style reference lists its composition rules.

## Backend contract

A module exporting `backend = {name, sources, settings?, plans?, open(opts)}`.

- **`plans`** (optional): the resolved-plan contracts this backend consumes, for example `['video-creator.render-plan/1']`.
- **`captions`** (optional): caption contracts the backend draws, for example `['video-creator.captions/1']`. `install` then receives `captions: {visible, locale, max_lines, cues: [{id, start, end, text, words?}]}` (`words`: measured word starts for active-word emphasis, see [captions](captions.md#integrated-captions-full-bleed-presentation-p0182)); the visual treatment is the style's own. Without the declaration, `--captions` fails with `captions-unsupported`.
- **`preflight`** (optional): `{checks: [names]}`, the geometry checks the session's `inspect(t)` performs. Each backend defines its own rules; Paper Explainer's are not required of other styles.

- **`sources`:** absolute paths of every file that can change pixels. They are hashed into the checkpoint configuration.
- **`open({chrome, width, height, locale, font})`** returns a session with:
  - **`version`:** the renderer identity, part of the checkpoint configuration.
  - **`install({timeline, topicSource, topicOptions, plan?})`** → `{duration, phrases, captions, shots, cues, checks}`, plus `planCuesUsed` (the plan cue IDs the topic consumed) when a plan was given. Cue entries without a `phrase` index are speech cues and are checked for visibility only.
  - **`seek(t)`** → `{shot, captionId, transition, labels, opacity, outside[]}`. A non-empty `outside` fails the frame.
  - **`capture({format: 'png'|'jpeg', quality, scale})`** → image bytes.
  - **`inspect(t)`** (optional) → `{shot, transition, findings: [{type, object, evidence}], exempt, zoom}`, with no capture. Without it, every backend check is reported unsupported.
  - `install` may report `shots[].cameraTimes` so preflight can check camera timing.
  - **`describe()`** (optional) → presentation facts for the evidence.
  - **`close()`**.
- **Determinism:** every state must be a pure function of `t`. Seeded variation only.

## Implemented backends

| Style | Backend | Status |
|---|---|---|
| Paper Explainer | `scripts/styles/paper-explainer/` (Chromium, inline SVG, shot engine) | Implemented. Regression-identical to P013 |
| Tech Explainer | `scripts/styles/tech-explainer/` (Chromium, inline SVG; its own engine, kit and CSS; shot core derived from Paper Explainer) | Implemented (P017.1). Validated on a compact fixture in portrait and landscape; no full production yet. See [Tech Explainer](styles/tech-explainer.md) |
| Whiteboard | `scripts/styles/whiteboard/` (its own host page, board stylesheet, marker kit and `erase` transition on the shared shot core via `createShotBackend` and `vcShotStyle` hooks) | Implemented (P017.2). Fixture-validated in portrait, landscape and Hindi; no full production yet. See [Whiteboard](styles/whiteboard.md) |
| Flat Science | `scripts/styles/flat-science/` (its own host, stylesheet, science kit and `magnify` transition on the shared shot core) | Implemented (P017.3). Fixture-validated with Telugu in portrait and landscape; no full production yet. See [Flat Science](styles/flat-science.md) |
| Data Storytelling | `scripts/styles/data-storytelling/` (its own host, stylesheet, data kit with integrity rules and the `bars` transition on the shared shot core) | Implemented (P017.4). Fixture-validated with Kannada in portrait and landscape; no full production yet. See [Data Storytelling](styles/data-storytelling.md) |
| Kinetic Typography | `scripts/styles/kinetic-typography/` (its own host, stylesheet, word-motion kit and `shutter` transition on the shared shot core) | Implemented (P017.5). Fixture-validated in English and Telugu, portrait and landscape; no full production yet. See [Kinetic Typography](styles/kinetic-typography.md) |
| X-Ray Explainer | `scripts/styles/x-ray-explainer/` (its own host, stylesheet, cutaway and mechanics kit and `sweep` transition on the shared shot core) | Implemented (P017.6). Fixture-validated with Telugu in portrait and landscape; no full production yet. See [X-Ray Explainer](styles/x-ray-explainer.md) |
| Documentary | `scripts/styles/documentary/` (its own host, stylesheet, media kit, verified asset manifest in `prepare` and the `dip` transition on the shared shot core) | Implemented (P017.7). Fixture-validated with original procedural assets and Telugu in portrait and landscape; no full production yet. See [Documentary](styles/documentary.md) |
| 3D Explainer | `scripts/styles/3d-explainer/` (genuine 3D: the kit's own WebGL2 renderer on CPU SwiftShader, on the shared shot core; `dolly` transition) | Implemented (P017.8). Fixture-validated with Telugu in portrait and landscape; about 0.64 s per 1080x1920 frame on the reference laptop; no full production yet. See [3D Explainer](styles/3d-explainer.md) |
| Cinematic World | `scripts/styles/cinematic-world/` (three.js CPU WebGL) | Admitted subject to native world requirements; see [world production](world-production.md). Full artistic qualification unverified. |
| (none) | — | **Not implemented.** The renderer fails with `unsupported-style` |

`scripts/tests/fixtures/solid-backend.mjs` is a test-only backend with no browser. It shows that the boundary works for non-Chromium renderers.


## Bounded frame batches (P037.4)

Add --batch-frames N to the ordinary full-range render command to capture at most N missing or corrupt frames and return a JSON progress line without encoding. All normal install, timing, cue, keyframe and repeatability checks still run. Repeat with identical configuration, project and output directory; already verified frames are reused. When status is frames-ready, run the same command without --batch-frames to reverify all frames, encode and perform the normal media gates. Batch success is not stage completion; an existing MP4 in the output directory is not a result of a batch invocation. Do not use --clean-frames during batching. Batch mode is incompatible with window, keys-only, validate-only and stop-after. The limit bounds newly captured frames, not browser memory, full checkpoint scans, keyframe work or cumulative storage. Renderer source changes invalidate prior configuration hashes; rerun preflight for the new renderer and use an isolated output directory when preserving old checkpoints. The normal disk estimate is applied to the pending batch without the encoding allowance; final encoding uses the ordinary estimate. No automatic scheduling or memory enforcement.


## Cooperative resource guard (P037.5)

Optional --min-free-memory-mib N and --min-free-disk-mib N enable the guard; specifying either enables both, with defaults 1024 and 2048 MiB respectively for the omitted threshold. It samples Node OS free memory (not the Python MemAvailable metric) and free target-volume bytes before browser launch, keyframes, each new frame, and encoding/decode boundaries. A threshold breach or unavailable counter exits 76, writes resource-pause.json when disk permits, closes the session and releases the lock. Existing checkpoints remain. Resume with the same configuration after resolving the shortage; do not lower reserves solely to force a pass. An older pause report is historical, not current status. An encoded partial file may remain after a pause; it is not validated delivery. This is cooperative boundary monitoring, not continuous process-tree measurement, a hard memory limit or an ability to interrupt synchronous FFmpeg or a blocked browser call. It does not enforce WSL/cgroup ceilings. Guard options are not pixel settings; this renderer source update itself changes checkpoint identity. Use fresh preflight and separate output directories when preserving older checkpoints.


## Recorded source preservation (P038.7A.2)

Full-range renders (including bounded batches) preserve the exact declared textual input bytes before opening the browser. The content-addressed source-snapshots directory under the render output holds a manifest and package/project-relative source copies; external textual inputs are stored by hashed input key. Render evidence sourceSnapshot pins the manifest path (relative to render output), SHA-256 and byte count. Repeated matching configurations verify existing copies rather than overwrite them. The audio WAV remains a separate retained dependency. The source snapshot is bounded to 256 entries, 4 MiB per file and 32 MiB total; unsupported inputs fail explicitly. Core prerender, resource guard and snapshot helper are now included in configuration pins, so old preflights/checkpoints require regeneration. Preserve the entire snapshot directory and declare its manifest among visual-production outputs. This records declared inputs only, not all transitive imports, binary assets, browser/font/model installations or actual loaded code under concurrent edits; do not modify source during rendering. It is not a runnable environment or proof of reconstruction. Preview and validation-only modes do not create snapshots. Existing productions are not retroactively repaired.

## Structured preview review (P042.5A)

Render the whole sequence at lower scale (for example .5) with the same geometry, FPS, input hashes and passed preflight as delivery. Do not use a window or batch result. The renderer now records `media.sha256` for the completed MP4. After actual continuous playback, a reviewer may author this project-local JSON (example placeholders must be replaced). When using sampled storyboards record that method instead. Programs may prepare IDs, clocks, hashes and blank rows; they must not generate passing observations, justify holds automatically or certify any row from plan text. Inspect each actual window before writing its verdict. Do not replace a rejected review with a newly worded pass without repairing and inspecting the actual source/output:

```json
{"schema":"video-creator.preview-review","version":1,"status":"passed","method":"continuous-playback","reviewer":"actual reviewer","summary":"actual review summary","audioReview":"reviewed","placeholders":[],"evidence":{"path":"renders/preview/video-evidence.json","sha256":"<actual hash>"},"video":{"path":"renders/preview/video.mp4","sha256":"<actual hash>"},"shots":[{"id":"actual-shot-id","status":"passed","visibleAction":"what visibly changes","meaning":"what this communicates","observation":"actual playback observation"}],"joins":[]}
```

For Visual News-themed previews also include the required editorial object below. Include every current shot in order and one join per consecutive pair, each `{from,to,status:'passed',observation:'actual continuity observation'}` (JSON requires double quotes). A failed/unreviewed shot or join, or remaining placeholder, cannot pass this contract. Audio may be explicitly `unreviewed` if unavailable; this does not grant sound or publication approval. Pass `--preview-review visual/preview-review.json` with `--preflight ...` on the full-range scale-1 render. The renderer checks preview evidence and MP4 bytes, current preflight binding, source/configuration identity, media metadata and shot/cut coverage before capture. Review paths must resolve inside the project. The final evidence records a *declared-passed* review, not an independently verified viewing or objective artistic judgment. For a project initialized with `project.py init --production`, it is mandatory for full-range scale-1 capture (including batches). Mark every new skill-directed production at init; unmarked legacy projects remain compatible. Record the review JSON, preview evidence and preview MP4 as visual-production outputs, alongside final render evidence and video. QA requires the chosen final evidence to carry this review and the exact retained pins. Diagnostic windows and lower-scale previews cannot satisfy production visual completion. Legacy previews without media SHA-256 must be rerendered for this option; source changes invalidate existing preview/preflight binding. Preserve prior failed reviews and original artifacts.

### Visual News editorial extension

When the installed topic has `presentation.theme='visual-news'`, the existing preview-review document must additionally contain `editorial:{version:1,status:'passed',opening:{status:'passed',samples:[{seconds:0,observation:'actual observed frame'}, {seconds:2.8,observation:'actual observed frame'}],audienceQuestion:'specific question',stakes:'observed opening stakes and central news',visualRead:'actual phone-size subject and headline readability',spokenHook:'actual opening narration and its timing; state limits if audio unreviewed'},shots:[{id:'actual-shot-id',status:'passed',subject:'actual primary subject or evidence',composition:'actual phone-size hierarchy and space use',progression:'actual change or comparison and contribution',accuracy:'actual on-screen qualifier/source comparison'}],payoff:{status:'passed',seconds:12,observation:'actual ending answer or qualified consequence'}}`. Example timestamps and IDs are placeholders, use actual shot bounds. Opening samples must be strictly increasing in the first min(3 seconds, opening shot duration), with at least one in its first third and one in its final third (2–8 samples); sample at 0, ~1 and ~2.8 seconds for typical openings. Payoff must be in the last shot. Notes must be specific, nonempty strings, not generic pass tokens. For subject-neutral previews the existing shot and join observations must also be specific and not copied verbatim across different shots or cuts; editorial progression observations cannot be repeated as a blanket verdict. Distinct narration propositions need their own actual alignment observations; split windows or repeated identical speech may share a genuinely applicable observation. These checks reject obvious boilerplate, not poor art, and cannot verify a critic's honesty. Describe what is actually seen, not a paraphrase of the validator. The required statuses, samples and ordered shot coverage are validated; the renderer does not judge the truth, aesthetics or viewer retention. Retain the previous review, correct defects, and rerender the preview when inputs change. The full render binds the declared editorial review to its existing preview and evidence hashes. For old non-theme productions the original contract remains unchanged. For theme projects made under visual-news.1, a new render with visual-news.2 needs the new review and matching preflight/preview; existing delivered files are not modified.

### Motion audit extension

New `project.py init --production --subject-neutral` projects use preview-review-v3 plus measured beat, cast/source and storyboard admission; the v3 preview policy includes the v2 motion audit and the speech review below. Existing v1 and v2 projects retain their original contract. After the complete preview, run `python scripts/preview-motion-audit.py <preview MP4> --out <project>/visual/preview-motion-audit.json`. Hash that report and add to the structured preview review:

```json
{"motionAudit":{"path":"visual/preview-motion-audit.json","sha256":"<actual audit hash>","reviews":[{"start":0.2,"end":2.0,"disposition":"justified-hold","observation":"Specific observed evidence and reason for holding it on screen."}]}}
```

Replace all example fields with actual results. Each ordered review must match a reported interval exactly; only meaningful-action and justified-hold are resolved dispositions. If an interval has a material defect, correct source and re-render/re-audit instead of declaring it resolved. Use an empty reviews array only for a scan with no intervals. The final-render verifier checks the report hash, preview hash, sample counts, interval bounds and matching resolved review coverage; it does not rerun the scanner or establish that the reviewer actually watched the video. Register the audit report as a visual-production output; final QA checks its retained pin. The gate does not impose any minimum motion fraction or forbid purposeful static compositions. Existing v1 projects may opt into the extension by including motionAudit. No new dependencies.

### Speech review extension (v3)

The renderer derives required review windows from the actual narration `phrases` in the matching preview render evidence and its `duration`. Each nonempty intervening gap (including lead-in and tail) is included with `phrase: null, text: ""`. Phrase numbers are one-based and text must match exactly. Each span longer than four seconds is split into equal subwindows using `ceil(span/4)`; this is review granularity, not an editing requirement. Use `speechReviewWindows(phrases,duration)` exported by `scripts/lib/preview-review.mjs` to generate the window list, or the identical arithmetic. Do not invent narration times. Read the actual rendered preview at early and late points within each window; include intermediate observations wherever the action requires them. Review all windows, not just motion flags. A short window may contain one actual captured image; accurately report that limit and do not invent additional captured states.

Add `speechReview: {version:1,status:"passed",windows:[...]}` to the existing `preview-review.json`. Each row extends the exact generated window `{start,end,phrase,text}` with `status:"passed"`, `mode:"action"|"comparison"|"evidence"|"continuity"`, specific observed `subject`, `source` (actual native topic/track or asset identifier), `alignment` (what spoken meaning corresponds to what visible change or evidence, and actual listening limitations), and `samples:[{seconds,observation},...]` (2–8 ordered timestamps inside the window, one in its first third and one in its last third). For action, record distinct observed states; otherwise include a specific `holdReason` explaining why the relevant comparison, evidence or continuing scene communicates that window. State the particular spoken proposition and actual visible relationship/change in alignment; boilerplate that a caption and visual state align with measured narration is not evidence. The existing validator rejects that observed formula; it cannot judge meaning, and rephrasing a generic note does not repair missing imagery. For very short pauses explain relevant continuing state; do not manufacture an extra cut or animation. Never claim a sample or listening check you did not perform. Failed/unreviewed windows block full rendering under v3. Repair source and regenerate actual preview and review when a material mismatch exists; a rewritten note alone is not a repair.

The gate checks ordered completeness, exact phrase text/time, observed-state declarations, and current pinned preview evidence. It is not a visual model, automatic speech understanding, objective quality score, proof of actual viewing or human approval. A passing declaration must not be advertised as independently verified artistic quality. Legacy v1/v2 completed projects are unchanged; new production revisions use v3.

## Rendered preview storyboards (experimental)

After a successful complete preview render, generate a bounded contact-sheet package from the actual encoded MP4, not freshly drawn substitutes:

```powershell
python scripts/preview-storyboard.py <preview.mp4> --evidence <preview-evidence.json> --out <new-storyboard-directory>
```

This tool verifies the MP4 SHA-256 and complete render evidence, checks the encoded constant frame clock, derives every phrase and pause review window (maximum four seconds per window), and decodes early/middle/late frames. The output directory must not exist. Up to 400 windows, three rows per PNG page, each tile fits a 320×320 viewport. It writes `index.html` with the UTF-8 transcript and actual frame timestamps, PNG pages and `storyboard.json` with source and page hashes. Open the HTML for annotated review, or give the PNG pages without the transcript to an independent visual critic when supported. Baked-in captions may still expose narration; do not describe that as a truly blind test. Short windows may share one frame; sampled frames cannot prove uninterrupted action, sound quality or semantic alignment. For detail and timing, inspect the actual preview at full size and playback where possible. Repair visual defects in source and regenerate evidence, not the notes. Capture status is deliberately `captured-not-reviewed`. In grounded projects, run `node scripts/preview-frame-audit.mjs <preview.mp4> --storyboard <dir>/storyboard.json --out <audit.json>` immediately after capture and before writing notes; see [pixel-grounded review](quality-review.md#pixel-grounded-review). The full-scale render re-derives that audit from the same preview. The storyboard is additional evidence; the current v3 review and production gates are unchanged. The verifier also checks the current encoded frame clock and each declared early/middle/late sample index, requested time, frame timestamp and distinct-frame count against the capture procedure. Shared frames in short windows remain valid; a hash or a sample index does not prove the corresponding image was actually reviewed. No extra dependencies beyond Python, FFmpeg/FFprobe.

## Paired clean preview (P07.3 candidate)

For a compatible packaged full-bleed lower-scale preview with visible artifact captions and matching passed preflight, optionally append `--paired-clean` to the ordinary render command. Do not pass it to preflight. It captures the ordinary frame, temporarily suppresses only the native footer's opacity and captures a clean image from the same scene state, restoring the footer before continuing. Authored titles/labels remain. Already invisible captions reuse the ordinary frame. The complete silent H.264 companion and its evidence are written under the preview output's `clean-companion/`; the original render evidence pins both. The review-packet builder discovers those paths automatically. Keep the same output directory and arguments for interrupted compatible retries. Both frame sets are hash-checked; a source/configuration change invalidates incompatible checkpoints. No reuse across edited scene sources is implied. A single timeline traversal still requires extra screenshots and encoding; benchmark before treating it as a speed improvement. No batch, diagnostic window, keys-only, cleanup or scale-1 combination is supported. If unsupported, use an isolated ordinary captioned preview and matching native no-captions preview with its own preflight. Do not crop captions or manufacture evidence.


## Focused preview refresh

Use `--refresh-window` with a lower-scale `--window` render to explicitly recapture the selected range in the current checkpoint. Other frames remain reusable only under the identical configuration hash. Use a separate clip name; then render the full preview normally. Changed input hashes still invalidate all old frames. This option is not paired-clean or final-render evidence.


### Preview review before full-resolution capture

New independent-v1 projects pin `review-before-capture-v1`. Record the actual independent provisional review against the current packet before starting scale-1 rendering (verdict `revise`, without finalReview). The renderer checks this before browser startup and again at the packet gate. Material defects and stale or missing findings are refused; a genuinely unavailable independent reviewer may be declared via `--review-unavailable "<specific host limitation>"` only if no review record exists. It remains a candidate, never an acceptance. Diagnostic windows, keyframes and lower-scale previews remain available. Review in parallel with non-rendering work, not speculative full-resolution capture. Existing policies remain unchanged.


For a bounded lower-scale diagnostic correction, `--window-frames-only` with `--window start:end` (optionally `--refresh-window`) captures and verifies the requested frames without intermediate MP4 encoding. Inspect the actual JPEGs; then run the ordinary complete preview with identical source/configuration to assemble and verify the whole sequence. The diagnostic is not review or delivery evidence. Source changes still invalidate all incompatible frames; no cross-source reuse is implied.

## TP2-B.1–B.3 — native authoring and dependency diagnostics

Use `node scripts/native-api.mjs --shared` for the common state/action contract. For a concrete JSON specimen, use `node scripts/native-api.mjs --probe FILE.json`. The document schema is video-creator.authoring-probe v1, with kind actions or world, clock {duration,cues,shots,turns}, spec (native scene-actions or scene-world v1), and optional samples (seconds). This invokes the actual existing compiler and evaluator without launching Chromium. It is not a substitute for topic name lint, assembled scene preflight, contact audit, measured narration validation or actual preview review. No arbitrary artwork is generated.

New planned render evidence records sceneDependencies v1: global identity of actual hashed inputs, settings, browser and resolved plan; each shot has a local diagnostic identity including adjacent shot records, related cues and native group pins when present. Absolute input file paths are not part of file identity, though resolved plan and settings may themselves contain host-specific values. All input changes still invalidate conservative shot identities. These are diagnostic foundations, NOT authorization for cross-revision reuse. Arbitrary topic JavaScript, shared art, persistent state, transitions, fonts and browser raster history must be isolated and qualified before reuse. The existing checkpoint configuration remains authoritative.

## TP2-B.4–B.6 — verified preview transfer and bounded paired capture

Use `--reuse-from <other-preview-directory>` only for a full-range lower-scale preview in the same project. The renderer locks the other directory and copies independently stored JPEGs whose logged bytes and SHA-256 match, only when the entire checkpoint configuration and frame count match. A changed source/plan/runtime/configuration forces ordinary capture; local shot diagnostics never authorize cross-revision reuse. This enables exact checkpoint transfer between output revisions, not selective reuse after visual source edits. Retain original review artifacts; new previews still need normal review. No hard links between revisions.

`--paired-clean --batch-frames N` now captures at most N missing absolute frame positions across both captioned and clean checkpoints. A clean-only missing position counts toward N. It returns progress only and does not encode a video or satisfy review. Continue using the same options; then remove --batch-frames for full validated encoding. Storage estimates count actual missing primary and companion frame writes instead of counting clean-only positions twice; reserve space for both encodes. No quality, FPS, or resolution reduction. Performance improvements require measured benchmarks. The existing native paired-clean path already avoids an extra screenshot when the overlay is hidden; it remains unchanged.

### FFmpeg clock compatibility (TP2-B.7 repair)
The ordinary audiovisual encoder bounds both streams by the verified frame interval (`-t count/fps`) rather than combining a video-only frame cap with `-shortest`. Narration is padded only within this finite interval. Existing frame-count, duration, full-decode and audio-onset checks remain mandatory; the low-FPS integration fixture additionally checks both stream durations and the known onset independently. The decoded-media benchmark uses `-vsync 0` for FFmpeg 4.4 compatibility.

## P04 exact checkpoint reuse and decoder compatibility

The decoded parity benchmark detects the installed FFmpeg timing options from its full help. It prefers output-stream `-fps_mode passthrough` and uses legacy `-vsync 0` only when the modern option is unavailable. It rejects builds exposing neither; frame timing remains part of the comparison. The fixture checks the actual five-frame decoded sequence.

The existing `--reuse-from <other-output-dir>` now accepts full-resolution checkpoints as well as lower-scale previews. It still requires identical input hashes, settings, browser identity, total frame count, verified bytes and an independent project-local output directory. All existing production preview, preflight and final media checks still apply. No scaling, arbitrary cross-revision reuse or reused artistic approval is authorized. A changed topic, plan, runtime or settings invalidates the checkpoint; local shot hashes alone cannot establish safe reuse. Explicit window refresh avoids reading frames that will be replaced, and checkpoint scans reject oversized, nonregular or incorrectly sized files before reading. Performance gains require actual workload measurement.

## P04 resource-aware capture and encoding

Optional `--encode-threads 2` bounds x264 video encoder threads (1–16); omitting it retains FFmpeg's automatic threading. This does not cap the whole FFmpeg process or Chromium and may change encoded bytes, so decoded parity must be checked separately. The existing sequential seek/capture order, JPEG quality, native dimensions, frame cadence, preflight and repeatability checks are unchanged. Diagnostic PNG references are released after repeatability checks.

Every render collects passive sampled system memory/disk and Node RSS, throttled to once per second during frame capture. Explicit resource thresholds continue checking every frame and pause on unavailable measurements or threshold violations. Passive measurements do not stop a render. Performance evidence records awaited seek, screenshot, clean screenshot, frame-write and encode durations, plus call counts; these are not total browser CPU times or process-tree memory. The benchmark exposes retained performance evidence without inferring host tokens.

Opt-in `--clean-frames` now removes only recognized checkpoint files after validated media and evidence are written, retains unrelated files and reports removed bytes. It does not automatically delete source snapshots, review evidence or other projects. Use existing bounded batches on memory-constrained hosts. Actual speed and resource savings require production benchmarks.


For window-first-v1 projects, full-range capture also verifies visual/prototype-review.json against the current render configuration and its pinned lower-scale window clip/evidence. Follow [P08 prototype checkpoint](visual-production.md#p08-bounded-prototype-checkpoint). Window, keyframe and validation diagnostics remain usable before the checkpoint; do not use their output as final delivery. No new CLI flag is required.


## P09 bounded transfer and prototype reuse

A full-range --batch-frames N render with --reuse-from now selects at most N missing absolute frame positions before any import or capture. The same selection applies to captioned and clean checkpoints. Imported frames count toward the limit; corrupt or absent selected source frames are captured normally. Progress reports positionsHandled, imported, rendered, reused, remainingFrames and transfer bytesCopied when available. Storage estimation covers selected new checkpoint writes rather than the whole outstanding sequence, and the existing cooperative resource guard checks before each copy. Do not interpret frames-ready as encoded or reviewed media.

For an ordinary lower-scale full preview in a window-first-v1 project, if the current approved prototype's separate render directory retains its frames/manifest.json and frames/frames.jsonl, the renderer automatically considers it for exact checkpoint transfer when no --reuse-from is supplied. Keep prototype and preview as distinct sibling output directories. A same-directory continuation with a different media name can reuse its own exact checkpoint without copying. The same configuration, total frames, browser identity, frame byte count and hash checks still apply. Missing or corrupt source JPEGs are captured instead. A mismatched checkpoint is not reused. Paired-clean capture retains its distinct configuration identity; it does not automatically import an ordinary prototype. Do not turn off paired clean or required clean evidence simply to increase reuse. No cross-revision or resolution conversion is authorized.

Continue to use compact stage handoff, scoped native API inspection, existing resource probes and the existing post-delivery cleanup procedure. Do not remove the pinned prototype MP4/evidence or review artifacts. No savings benchmark is implied by the regression tests.

## O03 compound preview capture

For the usual current subject-neutral full preview use [capture-preview](production-controller.md#compound-production-operations-o03). It calls the same lint/preflight/render implementations with pinned native settings; it does not bypass the prototype, resource guard, complete sequence checks or change final quality. Use original commands for bounded prototype, keyframes, specialized diagnostics and final capture. A current passed preflight may be supplied only subject to normal renderer binding checks.

## O04 isolated diagnostic capture

See [isolated native scene prototype](visual-production.md#o04-isolated-native-scene-prototype). The --isolated-shot and --prototype-beats options are restricted to an encoded lower-scale native window within one verified shot and separate visual/prototypes/ paths. The actual timeline remains global. Only selected source assembly and cast are needed; complete pose and full-sequence preflight/review admission are unchanged. Scoped settings prevent exact checkpoint reuse with the full film, and isolated evidence is refused by the current full-source prototype gate. No isolated preflight CLI or full-scale render.


## O08 isolated group preview reuse

The normal checkpoint identity remains global; scene-dependencies.json is diagnostic only. For a suitable Adaptive Hybrid film with independently installed Paper/Tech groups, an optional lower-scale preview route can verify unchanged group interiors across artwork edits:

```sh
# Baseline: ordinary full-range lower-scale preview with actual current preflight
node scripts/render.mjs ... --local-reuse --out visual/preview-v1
# Corrected source: rerun the normal current prototype/preflight first
node scripts/render.mjs ... --local-reuse --reuse-from visual/preview-v1 --out visual/preview-v2
```

Use actual standard native flags, not the literal ellipsis. Both captures need --plan, --preflight, explicit caption mode and the same lower scale, dimensions, FPS, JPEG quality, settings and browser. Keep the old frame checkpoint immutable. The route is opt-in; use it only when large unchanged groups make additional comparison worthwhile. It does not apply to paired-clean, batch, custom backend, window or native final capture. Ordinary exact-configuration reuse remains available for those supported routes. A single native JS topic still invalidates globally after source changes because its scenes may share arbitrary state; never split a story or select a style only for reuse.

The local checkpoint binds the exact actual global execution payload (including the complete cast/beat state, narration clock, plan, captions, claims), all nonvisual input pins, backend/runtime files, platform, browser and group topology. Assembled group source must match byte-for-byte. A changed cast/beat binding or other global input disables reuse, even if an individual scene appears similar. Only self-contained native SVG/HTML Paper/Tech groups without external media can be considered. Their browser state fingerprint covers actual current DOM, pinned stylesheet identity/available CSSOM, viewport and focus; active animations, external resources, unsupported media, external fonts and large/unavailable snapshots refuse the fingerprint. The baseline records a state only if equal before and after the actual JPEG capture.

The renderer opens and validates the current complete film normally. Candidate groups have two fresh frames on either side of each group cut and require three distinct current raster probes equal byte-for-byte to retained JPEGs. For every other imported position it still seeks the current actual scene, checks bounds, exact current state fingerprint, shot/caption/transition metadata and the original JPEG bytes/hash before making an independent copy. Failed probes exclude a group, mismatched/absent frame state or invalid bytes exclude a frame, and global changes disable the local route. Actual renderer exceptions remain failures; there is no hidden repair or acceptance. All missing frames are captured normally and the complete sequence is encoded and validated as before. This is conservative evidence for deterministic isolated SVG previews, not a proof of arbitrary browser pixel equivalence or an artistic verdict. Always inspect actual preview and cuts. Final native-resolution capture remains unchanged. Existing full-source prototype, preflight and independent review admission remain mandatory.

The checkpoint transfer report identifies local group indices, imported frames, failed probes and state refusals; renderer metrics include actual fresh probe captures and seek work. There is no fixed credit quota or guaranteed speed gain; large DOM comparison can cost more than recapture. If a scene or style is unsuitable, leave the flag off. Use a new directory for changed source, retain prior evidence and use ordinary exact-configuration resume for interrupted work.

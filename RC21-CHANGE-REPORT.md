# Video Creator 3.0.0-rc.21-dev — change report

Starting point: your upload `visual-news-studio-main_3.zip`, which is byte-identical to RC.19 (`3.0.0-rc.19-dev`). This package contains RC.20 (already delivered, see `RC20-CHANGE-REPORT.md`) plus the RC.21 work described here. Existing user projects, runtimes, preferences, branding, editorial history and YouTube authentication are stored outside the skill and are not touched by installing this version.

**Status: development candidate.** Every new feature has automated tests and was checked on rendered frames, but no complete narrated film made with RC.21 has been watched and accepted by a person yet. That is the next acceptance step.

---

## 1. Your eleven requirements: what is enabled

"Before" means it already existed in RC.19/RC.20. "RC.21" means it was added or fixed now. "Limit" is what is still not covered.

| # | Requirement | Status | How it works now |
|---|---|---|---|
| 1 | **Research**: accurate information, references, authentic assets | Enabled; improved | Before: source-first claim ledger with pinned snapshots, shared verifier, research completion gate, authorised documentary stills with licence evidence. **RC.21:** claims about events carry a status (scheduled, planned, predicted, confirmed-completed, unconfirmed, cancelled, postponed); "confirmed-completed" is refused unless a source published on or after the event confirms the outcome. 3D subjects are built from referenced published dimensions with an automatic size check. Real Natural Earth coastlines (public domain) are bundled. *Limit:* web searching is done by the agent's host tools; code checks traceability and dates, not meaning. |
| 2 | **Storytelling**: engaging story | Enabled; improved | Before: story-first development, story-role map, demonstration review, discovery of timely stories. **RC.21:** the review packet includes a blind comprehension quiz, so an outside reviewer's understanding of the film is measured, not assumed. *Limit:* no code can certify that a story is engaging; that remains the reviewer's judgement. |
| 3 | **World construction**: environments, subjects, characters, objects | Enabled; **new 3D route** | Before: 2D worlds (Paper scene world, shared-camera spatial projection, character rigs with walk, carry, transfer, seat and conversation actions). **RC.21: Cinematic World**, a physical 3D world in real units: subjects built once and reused in every shot (shared geometry), sets for space, outdoor, interior and studio, planets with real coastlines, the true Sun position for a date, cutaways. *Limit:* Cinematic World has no human character rig yet; people are still drawn in the 2D styles (combine them through Adaptive Hybrid). |
| 4 | **Visual quality**: proportions, textures, materials, lighting, shadows, atmosphere | Enabled; **new** | **RC.21:** physically based materials (metal, paint, glass, rubber, foil insulation, solar cells, concrete, wood, tile), environment-map reflections, shadows fitted to the subject, atmosphere and cloud layers, procedural textures, star fields, floating origin and logarithmic depth so a 30 m spacecraft and a 12,742 km Earth render cleanly together. Six-view hero sheets (`world-proof --hero`) to check proportions before making the film. Earth ice fixed (was a flat white disc). *Limit:* CPU rendering, no global illumination; the worked example's close-pass shot is still too dark. |
| 5 | **Cinematography**: meaningful angles, perspectives, movement | **New** | **RC.21:** real perspective cameras with a shot grammar: frame, orbit, dolly, track, point of view, over-the-shoulder, compose (subject against a planet or building) and authored paths; sizes from establishing to extreme close-up; camera scouting grids (`world-proof --scout`). A browser test proves two views of the same scene produce genuinely different pictures. |
| 6 | **Animation**: natural movement, physical interaction, correct mechanisms | Enabled; improved | Before: 2D action verbs with measured beats, frame audit that rejects static required actions. **RC.21:** `world.mechanism` traces what each moving visual depends on and flags motion that depends only on the clock (progress-bar animation) as a failure. Physics models checked against closed-form answers: gravity-assist flyby (hyperbolic Kepler motion; speed unchanged relative to the planet, changed relative to the Sun), Sun position, boiling point versus pressure, plane embedding. *Limit:* a few models, not a general rigid-body simulator. |
| 7 | **Adaptive styles**: combine Paper, Technical, Data, Documentary, 3D and others | Enabled; **3D now usable** | Before: Adaptive Hybrid combining eight 2D styles shot by shot. **RC.21:** Cinematic World is registered in the style registry, the API card and lint (`native-api.mjs`), Adaptive Hybrid routing, plan validation and the installer, so a film can cut between 3D world shots and Paper, Data, Documentary, X-Ray, Whiteboard, Flat Science, Kinetic Typography and Tech. *Limit:* a mixed 2D + Cinematic World hybrid film has not yet been rendered end to end. |
| 8 | **Narration**: natural multilingual speech, multiple voices | Enabled; fixed | Before: Kokoro and Mithi, five locales (hi-IN, kn-IN, ta-IN, te-IN, en-IN), up to 16 speakers with distinct voices, measured word timing, captions. **RC.21:** Mithi word mapping is case-insensitive, so "NASA" in the script no longer fails against the model's "nasa"; captions keep the script spelling and timings are unchanged; a genuinely different word is still rejected (26/26 Mithi checks). Kokoro was checked and was not affected. *Limit:* the narration suites that need a configured Kokoro runtime were skipped in this environment (see section 4). |
| 9 | **Sound design**: environmental sounds, action sounds, music | Enabled; improved | Before: mixer with loudness and vocal-activity analysis, action-synchronised Foley, an original score composer, ambience beds. **RC.21:** environment sets (kitchen: burner, simmer, steam, cooker whistle, lid; railway: welded-rail rolling, jointed-rail clacks, wind, flange squeal; airport: apron, jet idle, fuel pump; water: channel, water wheel; space: non-diegetic bed only, because sound does not travel through vacuum) with provenance per file. *Limit:* these are procedural approximations; real rights-cleared recordings remain preferred. |
| 10 | **Quality review**: inspect the actual video, find mistakes, correct honestly | Enabled; **redesigned** | Before (RC.20): frame audit on decoded preview frames. **RC.21:** the producing session can no longer approve its own film. It builds a verdict-free **review packet** (frames, short clips, hero views, references, narration lines, diagnostics, comprehension quiz); the full render requires that packet and refuses it if anything changed or a required action is static; only the owner, a fresh session or an external reviewer can record a review, rating twelve criteria; an "accept" with a blocker or a criterion below 3 is refused; QA reports `artistic-review` as accepted only for a recorded accept of the current packet. *Limit:* reviewer independence is declared, not provable by code. |
| 11 | **Delivery**: Full HD video, synchronised captions, branding, thumbnail, title, description | Enabled; thumbnail added | Before: final render at 1080×1920 or 1920×1080, burned and sidecar captions (SRT/VTT), owner watermark with measured contrast protection, per-platform title, description, hashtags, keywords and pinned comment, cover frame. **RC.21:** the package now includes `thumbnail.png`: the cover moment with the headline rendered large (Chromium, so Hindi, Telugu, Tamil and Kannada shape correctly), sized for landscape or portrait, with its status recorded in the manifest. |

---

## 2. Files changed from RC.20 to RC.21, and why

### New

| File | Why |
|---|---|
| `scripts/styles/cinematic-world/backend.mjs`, `kit.js`, `host.html`, `world.css` | The Cinematic World style: physical 3D world, materials, environments, subjects, cameras, mechanisms, physics, geography (requirements 3–7). |
| `scripts/styles/cinematic-world/vendor/three-r170.cjs` + licence | three.js r170 (MIT), so 3D works offline without a GPU or download. |
| `scripts/styles/cinematic-world/vendor/natural-earth-land-50m.topo.json` + licence | Real coastlines (public domain) for Earth (requirement 1). |
| `scripts/world-proof.mjs` | Fast hero-first loop: hero sheets, camera scouting, timed frames, mechanism checks, render-time measurement. |
| `scripts/lib/review-packet.mjs`, `scripts/review-packet.mjs` | Independent review: build, verify, record, status (requirement 10). |
| `scripts/thumbnail.mjs` | Headline thumbnail from the cover frame (requirement 11). |
| `references/world-production.md`, `references/styles/cinematic-world.md` | How to author a world film; asset licences and hashes. |
| `references/examples/europa-clipper-world.js` | Worked example (NASA Europa Clipper Earth flyby, 3 Dec 2026) using only the kit's API. |
| `scripts/tests/test-cinematic-world.mjs`, `test-cinematic-world-browser.mjs`, `fixtures/world-mini.js` | Physics, geography, registry, hybrid routing; real rendering, viewpoint difference, shared geometry, reference check, decorative-motion detection. |
| `scripts/tests/test-review-packet.mjs` | Producer self-approval refused, accept consistency, packet binding, comprehension grading. |
| `scripts/tests/test-event-status.mjs` | Event status rules. |
| `scripts/tests/test_environment_sound.py` | Environment sets generate, carry provenance, are audible and unclipped; space is non-diegetic. |

### Modified

| File | Why |
|---|---|
| `scripts/narration/providers/mithi_mapping.py` | Case-insensitive word match (NASA/nasa) without changing captions or timing. |
| `scripts/lib/claim-contract.mjs` | Event status verification. |
| `scripts/render.mjs`, `scripts/lib/preview-review.mjs` | `--review-packet` gate for independent-v1 projects. |
| `scripts/project.py`, `scripts/qa.py`, `scripts/revision.py` | `independent-v1` default for new subject-neutral projects; packet verification at completion; QA `artistic-review` status; revisions keep their parent's policy. |
| `scripts/publish.py` | Thumbnail in the publication package (non-fatal when the browser step cannot run). |
| `scripts/audio/make_procedural_assets.py` | `--environment` sound sets with provenance. |
| `scripts/styles/tech-explainer/backend.mjs`, `scripts/lib/chrome.mjs` | Shared backend accepts extra sources and longer install time; world camera/projection/facts hooks; CDP timeouts configurable. |
| `scripts/styles/registry.json`, `scripts/native-api.mjs`, `scripts/styles/adaptive-hybrid/backend.mjs` | Register Cinematic World everywhere a style must be known. |
| `install-skill.ps1` | Required-file list includes the new style, tools and guides. |
| `.github/workflows/repository-integrity.yml`, `scripts/tests/run_all.py` | Run the new tests in CI and in the unified runner. |
| `scripts/tests/test_project.py`, `test_mithi_timing.py`, `test-native-api.mjs`, `test_publication.py` | Cover the RC.21 policy default, NASA/nasa mapping, the tenth style and the thumbnail. |
| `SKILL.md` | Version `3.0.0-rc.21-dev`; Cinematic World as the supported 3D route; RC.21 rules (hero first, real viewpoints, model-driven motion, environment sound, event status, thumbnail, independent review). |
| `references/quality-review.md`, `research.md`, `sound-design.md`, `narration.md`, `audience-publishing.md`, `reference-index.md`, `rendering.md`, `creative-direction.md`, `README.md` (both), `RELEASE-NOTES.md` | Document the above; style count ten. |

Against RC.19 (your upload) the package also contains every RC.20 change: frame audit, native API card, contour containment, watermark protection, FFmpeg 6/7 storyboard fix. `RC20-CHANGE-REPORT.md` lists them.

---

## 3. Problems found while checking, and fixed

- `world-proof --hero` reported every mechanism as decorative because it sampled only one moment; it now traces mechanisms across the whole film.
- Hero and scout frames recorded 0 ms render time; they are now timed.
- Hero views framed a 30 m spacecraft at half the frame width; the default is now close framing.
- Earth showed a flat white disc south of 62°S; ice now follows the real land outline with patchy sea ice.
- `physics.flyby` returned NaN when given a vector instead of an angle; it now refuses with a clear message.
- The cover image had no headline on it; the thumbnail step adds one.
- Camera scouting failed on views with a custom camera function; it now falls back to the view's subject or asks for `--subject`.
- A label anchored to an object of another set crashed the render 55 s in (the worked example's Jupiter shot); anchors are now checked when the topic installs, with a clear message, and the example is fixed.

---

## 4. Test results

Full unified runner (`python scripts/tests/run_all.py`) on the final code, Linux, Node 22, FFmpeg, headless Chromium, 2 CPU cores, 8 GB RAM, 15 min 32 s:

| | Suites |
|---|---|
| Passed | **92** |
| Failed | **0** |
| Skipped | **5** — `test_doctor.py`, `test_preferences.py`, `test_narration_stage.py`, `test_narration.py`, `smoke_integration.py`: they need a configured Kokoro hi-IN runtime file, which this environment does not have (the same five were skipped for RC.20). Skipped is not passed. |

Inside passing suites, 2 individual checks were skipped (repository-only checks in `test-package.mjs` and an optional check in `test_audio.py`).

New or changed suites in that run: `test-cinematic-world.mjs` 10/10, `test-cinematic-world-browser.mjs` 5/5, `test-review-packet.mjs` 8/8, `test-event-status.mjs` passed, `test_environment_sound.py` 13/13, `test_mithi_timing.py` 26/26, `test_project.py` 23/23, `test-native-api.mjs` passed (10 styles), `test_publication.py` passed (thumbnail made).

After that run, three fixes were made while producing the evidence (scout fallback, install-time anchor check, example label). Every suite they touch was re-run and passed: `test-cinematic-world-browser.mjs` now 7/7 (scouting and bad-anchor checks added), `test-cinematic-world.mjs` 10/10, `test-native-api.mjs`, `test-adaptive-hybrid.mjs`, `test-adaptive-hybrid-browser.mjs`, `test-package.mjs` 10 passed / 1 skipped, `test_tech_explainer.py` 9/9, `test_flat_science.py` 9/9, `test_documentary.py` 10/10, `test_publication.py`. The full log is `evidence/test-results-full-run.txt`.

Repository audit (`.github/scripts/audit_repository.py`, run in a temporary git copy): no errors.

---

## 5. Acceptance evidence and performance

The `evidence/` folder in this package was produced with the skill's own tools (`world-proof.mjs`, `thumbnail.mjs`, `make_procedural_assets.py`) on the worked example, not hand-made:

| File | What it shows |
|---|---|
| `fullhd-frames/` | Nine 1080×1920 frames across the whole film, contact sheet and `proof.json` (per-frame render time, subject identity, reference check, mechanism results). |
| `hero-sheet/` | Six views of the spacecraft (front, three-quarter, side, rear, high, low) built once from NASA's published dimensions. |
| `camera-scout/` | Twelve candidate camera angles around the spacecraft; shows which angles are sunlit. |
| `flyby-animatic-diagnostic.mp4` | 30 s, 540×960, 15 fps, with the measured narration: the flyby seen from Earth and from the Sun, with arrows driven by the hyperbolic-orbit model. Assembled from `world-proof` frames for inspection; it is **not** a production render (no mix, QA or packet). |
| `thumbnails/` | English portrait and landscape and Hindi landscape thumbnails from `thumbnail.mjs`. |
| `sound-sets/` | One preview per environment set (kitchen, railway, airport, water, space) and the provenance manifests. |
| `test-results-full-run.txt` | The full regression log. |

Performance (Linux, 2 cores, 8 GB, no GPU, CPU WebGL):

| Measurement | Value |
|---|---|
| World install (build Earth textures, coastlines, spacecraft, all sets) | 9.4–9.7 s |
| Full HD frame (1080×1920), mean of 9 across the film | 0.79 s |
| 540×960 frame, mean of 450 (animatic) | 0.24 s |
| Hero / scout frames (540×960 / 324×576) | 0.15 s / 0.14 s |
| Peak memory, all browser processes summed (over-counts shared pages) | about 2.7 GB |
| Estimated Full HD render of a 75 s film at 30 fps | about 30 min of frame rendering |

What the evidence also shows (an honest review of the example, not of the tool): the close-pass shot at 30 s is nearly black, the payoff at 70 s is dark, the Jupiter shot around 60 s shows almost nothing because Jupiter is out of frame, the spacecraft in the 5 s arrival shot is partly behind the caption, and in the Sun-frame shots the vector diagram is small at phone size. These are the kind of defects the independent review packet is meant to catch before a full render.

---

## 6. Install and migrate

Windows (PowerShell, from the extracted folder):

```powershell
powershell -ExecutionPolicy Bypass -File .\install-skill.ps1
```

Then in a new session:

```powershell
python skills\video-creator\scripts\doctor.py
node skills\video-creator\scripts\native-api.mjs cinematic-world
python skills\video-creator\scripts\tests\run_all.py --only core,node
```

- Existing projects keep their pinned policy (RC.19 or RC.20); nothing to migrate.
- New subject-neutral projects get `review_policy: independent-v1`. To keep the RC.20 behaviour for a new project: `project.py init ... --production --subject-neutral --review-policy frame-audit-v1`.
- No new downloads, models or services. Cinematic World adds about 1.9 MB (three.js and coastlines) to the skill.

---

## 7. Limits (honest list)

- No complete narrated Cinematic World film has been produced and watched end to end with RC.21; only frame-level evidence exists.
- The worked example still has visible defects (dark close pass, dark payoff, near-empty Jupiter shot, caption over the spacecraft at 5 s). It is an API example, not finished artwork.
- Cinematic World has no human character rig; people stay in the 2D styles.
- A mixed 2D + Cinematic World Adaptive Hybrid film has not been rendered end to end.
- Environment sounds are procedural approximations, not recordings.
- Reviewer independence is declared by whoever records the review; code cannot prove it.
- The Kokoro-runtime narration suites were skipped here (no runtime file in this environment); run `run_all.py` on your machine with your runtimes.
- GitHub: no valid authenticated write access was available (the session's token is invalid), so nothing was committed and there is no commit SHA. The repository keeps its single main branch.

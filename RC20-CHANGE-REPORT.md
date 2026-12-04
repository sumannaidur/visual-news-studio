# Video Creator 3.0.0-rc.20-dev — change report

This report covers what was changed from `3.0.0-rc.19-dev`, why each change was made, how it was tested, and what it still does not solve.

## 1. Approach

Your document asks not to add another instruction, schema or validator before checking why existing capabilities are not being executed. Reading the repository showed a pattern across RC.13 to RC.19: each production failure was answered with more prose in `SKILL.md` and the references, plus one more regular expression for the latest fabricated review phrase. The RC.19 release notes say so directly: "These are text checks and agent-executed craft procedures, not automated pixel perception."

So RC.20 adds almost no new instructions. It turns four instructions the agent was already given, and kept failing to follow, into code that runs and blocks:

| Your requirement (document section) | What RC.19 had | What RC.20 adds |
|---|---|---|
| 4.11 Honest artistic review | A regex list of known RC.18 phrases | Review notes are checked against measured preview pixels. If a declared action does not change on screen, the review fails, whatever the notes say. A generic grounding rule replaces the phrase-by-phrase list. |
| 4.3 / RC.18 "unnecessary empty space" | An instruction to avoid empty holds | Measured empty-stage detection. Every sparse or blank frame must be resolved individually, and sparse frames are capped at 40% of the film. |
| 4.13 Native API errors and wasted re-renders | "Use the installed native API reference" (none existed) | `native-api.mjs`, which prints each style's real API and lints topic files before preflight. |
| RC.18 Jupiter bands outside the planet | "Use appropriate clipping" | A shared `vcTexture.within()` helper in every style. |
| 4.12 Watermark on light backgrounds | Not implemented | Measured, automatic contrast protection in `publish.py`. |

Two regressions were failing in the RC.19 code itself, and both are fixed (see section 4).

## 2. What each new mechanism does

### 2.1 Pixel-grounded preview review (main change)

**Problem.** In RC.18 the agent wrote passing reviews from metadata ("Early state of the spacecraft at 3.2 s"). RC.19 rejected those exact sentences, but any rewording got through, because the checker never looked at the video.

**Change.** New subject-neutral projects are created with `review_grounding: "frame-audit-v1"`.

- `scripts/preview-frame-audit.mjs` (built on `scripts/lib/frame-audit.mjs`) decodes the exact storyboard sample frames of the reviewed preview. It works on the stage area only, leaving out the title bar and the caption band. It measures:
  - **sparse composition**: most of the stage carries no visual information;
  - **blank frames**;
  - **unchanged actions**: whether each declared action beat, and each phrase window, actually changes between its before, during and after samples.
- `scripts/lib/preview-review.mjs` now enforces:
  - **Contradictions are fatal.** If an action beat, or a speech window declared as `action`, shows no pixel change, the review cannot pass. The agent has to repair the animation; a note cannot fix it.
  - **Every finding needs its own resolution.** Each sparse or blank finding needs a distinct, grounded `intentional` explanation. Sparse frames may cover at most 40% of the film.
  - **No forged audit.** `render.mjs` recomputes the audit from the reviewed preview before the full-scale render and rejects a pinned audit that differs.
  - **Grounded notes.** Each note needs at least three content words after removing boilerplate, numbers, file names and the words of its own narration or shot context, and at least one of those words must be absent from the narration. This rejects all the RC.18 template families and any copy of the caption. It still accepts real descriptions, including Kannada.
  - **No slot-filled templates.** A sentence skeleton reused across many samples is rejected, even when the subject nouns change.
- `project.py` and `qa.py` require the pinned audit at stage completion and in canonical QA. `revision.py` keeps older projects on their pinned RC.19 policy.

**Limit.** This finds contradictions and fabrication patterns. It cannot tell whether a spacecraft looks like Europa Clipper or whether gravity assist is explained.

### 2.2 Native API card and topic lint

**Problem.** In RC.18 the agent wrote many scenes against guessed APIs and then went through repeated whole-film preflight failures.

**Change.** `scripts/native-api.mjs <style>` loads the installed sources (with no browser) and prints:

- the globals;
- the kit functions with their parameter lists;
- the scene `ctx` members.

`--check topic.js` reports unknown names with suggestions (for example "did you mean organic?") and exits 1. It produces no false positives on any of the nine existing fixture topics.

### 2.3 Contour containment

`vcTexture.within(id, shape, content)` is available in every native style. It clips interior detail (planet bands, liquid, glass layers) to the body's own outline.

### 2.4 Watermark contrast protection

`publish.py` measures the actual video under the watermark at 2 fps:

- If near-white parts of the mark sit over a light background (or near-black parts over a near-black one), it adds one subtle rounded backing plate for the whole video, so the mark does not flicker on and off between scenes.
- New profile option `watermark.protection`: `auto` (default), `plate` or `none`.
- The decision and the measurements are recorded in the publication manifest.

I checked this on an actual rendered frame: white logo over pale paper, legible with a soft translucent plate.

## 3. Files changed and why

### New files

| File | Why |
|---|---|
| `skills/video-creator/scripts/lib/frame-audit.mjs` | Pixel measurement, finding rules and deterministic re-derivation for grounded review. |
| `skills/video-creator/scripts/preview-frame-audit.mjs` | Command that writes the frame audit after the storyboard. |
| `skills/video-creator/scripts/native-api.mjs` | Prints actual native style APIs and lints topic files before preflight. |
| `skills/video-creator/scripts/tests/test-frame-audit.mjs` | Real encoded-video test: empty stage, blank frame, static vs moving action, re-derivation, wrong-video refusal. |
| `skills/video-creator/scripts/tests/test-grounded-review.mjs` | Full verifier path: grounding, templates, static-action contradictions, missing or forged audit, resolutions, sparse cap, policy pinning. |
| `skills/video-creator/scripts/tests/test-native-api.mjs` | All 9 styles load; 9 fixtures lint clean; guessed names caught; containment helper output and validation. |

### Modified code

| File | Change | Why |
|---|---|---|
| `scripts/lib/preview-review.mjs` | Grounded-note check, skeleton-template check, frame-audit verification with re-derivation hook; `review_grounding` policy handling | Review integrity (4.11), empty space (4.3) |
| `scripts/render.mjs` | Passes the real `auditPreviewFrames` re-derivation into the review verifier | Prevents edited or invented audits |
| `scripts/project.py` | `init` sets `review_grounding` for subject-neutral productions; `--review-grounding frame-audit-v1\|none`; completion requires the pinned frame audit | Enforcement at stage completion; older projects keep their pinned policy |
| `scripts/qa.py` | Canonical QA requires the pinned frame audit in grounded projects | The same rule at delivery |
| `scripts/revision.py` | Revisions inherit the parent's grounding policy (RC.19 parents get `none`) | Does not break existing projects |
| `scripts/publish.py` | Measured watermark protection (`auto`/`plate`/`none`), manifest record, profile validation, checklist wording | Watermark visibility (4.12) |
| `scripts/styles/shared/texture.js` | `vcTexture.within()` containment helper | Contour containment (RC.18 Jupiter defect) |
| `scripts/preview-storyboard.py` | Uses FFmpeg's `-/filter` option-file syntax only on FFmpeg 7 or later | **Bug fix:** the storyboard failed on FFmpeg 6.x (Ubuntu 24.04) |
| `install-skill.ps1` | Adds the three new production scripts to the required-file check | Installation verification |
| `.github/workflows/repository-integrity.yml` | Runs the new tests and `test_project.py` in CI | Keeps the new gates under regression |

### Modified tests

| File | Change |
|---|---|
| `scripts/tests/test_qa.py` | **Fixture fix:** it repeated one alignment note across different phrases, which the RC.15+ verifier correctly rejects. This suite was failing before my changes, and it is not in the CI focused list, so CI did not catch it. |
| `scripts/tests/test_publication.py` | Three real-pixel watermark tests (light plate, dark plate, untouched dark video) plus a profile validation check. |
| `scripts/tests/test_project.py` | Grounding pinned at init, `none` for revisions, flag allowed only with `init`. |
| `scripts/tests/run_all.py` | Registers the three new suites. |

### Modified documentation (the agent's instructions)

| File | Change |
|---|---|
| `SKILL.md` | Version `3.0.0-rc.20-dev`; a short "RC.20 executable enforcement" block with the exact commands and their order; Stage 5 mentions the storyboard and frame audit. |
| `references/quality-review.md` | New "Pixel-grounded review" section with the review JSON format, thresholds, what is fatal and what remains human judgement. |
| `references/visual-production.md` | New "RC.20 — Executable API and containment checks" section. |
| `references/rendering.md` | Native API card section; frame audit step after storyboard capture. |
| `references/audience-publishing.md` | `watermark.protection` option and behaviour. |
| `references/original-svg-craftsmanship.md` | Use `vcTexture.within` for interior patterns. |
| `references/subject-neutral-production.md` | Adds the frame-audit step between storyboard capture and review notes. |
| `RELEASE-NOTES.md`, `README.md`, `skills/video-creator/README.md` | RC.20 entry; versions corrected. The root README still said rc.14. |

## 4. Test results (same machine: Linux, Node 22, Python 3.13, FFmpeg 6.1, Chrome)

| Run | Suites passed | Failed | Skipped |
|---|---|---|---|
| Original RC.19 code | 82 | 2 (`test_storyboard.py`, `test_qa.py`) | 5 |
| RC.20 (89 original + 3 new suites = 92) | 87 | 0 | 5 |

Both previously failing suites now pass (`test_qa.py`: 32/32 checks; `test_storyboard.py`), and the 3 new suites pass. The 5 skipped suites need a local Kokoro/Mithi narration runtime, which is not available here. Skipped is not passed. The repository audit script (`audit_repository.py`) reports no errors.

## 5. What this release does NOT solve

These need real productions and cannot be claimed from code or tests:

- **Professional artwork quality** (4.1, 4.2, 4.3): the skill can now *detect* empty frames and unchanged actions. It cannot make a spacecraft look like Europa Clipper or a cooker look real. That is still the agent's craft, guided by the existing reference-led procedure.
- **Characters and physical interaction** (4.4), **3D** (4.7), **cinematic storytelling** (4.8), **sound realism** (4.9) and **multi-character voices** (4.10): unchanged.
- **Meaningful animation** (4.5): only partially enforced. A declared action that does not move now fails, but motion that moves without explaining anything can still pass.
- **YouTube end-to-end upload** (2.12): unchanged and still untested against a real account.
- **Calibration**: the thresholds (60% empty tiles, 40% sparse cap, the static-change limits) are first calibrations from synthetic video. A real production may show that some are too strict or too loose; they are named constants in one file.

## 6. Recommended next step

Run one fresh production with RC.20, preferably the pressure cooker or railway topic from your document, using `--production --subject-neutral`. Watch three things:

1. Whether `native-api.mjs --check` removes the preflight failure loop.
2. What the frame audit flags on the first preview, and whether the agent repairs those frames or tries to justify them.
3. Whether the grounded-note rule pushes reviews toward concrete visual descriptions, or produces false rejections that need threshold adjustment.

## 7. Full test output

```
PASSED  test_artifact_inventory.py (no check summary; 0.1 s)
PASSED  test_cleanup_plan.py (no check summary; 0.1 s)
PASSED  test_cleanup_purge.py (no check summary; 0.2 s)
PASSED  test_cleanup_quarantine.py (no check summary; 0.1 s)
PASSED  test_cleanup_restore.py (no check summary; 0.2 s)
PASSED  test_edit_impact.py (no check summary; 0.1 s)
PASSED  test_knowledge.py (no check summary; 0.4 s)
PASSED  test_pixel_diagnostics.py (no check summary; 0.1 s)
PASSED  test_reconstruction_audit.py (no check summary; 0.1 s)
PASSED  test_recovery_inspect.py (no check summary; 0.2 s)
PASSED  test_resource_budget.py (no check summary; 0.1 s)
PASSED  test_resource_probe.py (no check summary; 0.1 s)
PASSED  test_revision.py (no check summary; 0.3 s)
PASSED  test_revision_compare.py (no check summary; 0.3 s)
PASSED  test_revision_seed.py (no check summary; 0.3 s)
PASSED  test_shot_isolation.py (no check summary; 0.3 s)
PASSED  test_source_restore.py (no check summary; 0.1 s)
PASSED  test_audio_profile.py (no check summary; 2.7 s)
PASSED  test_mix_preflight.py (no check summary; 2.0 s)
PASSED  test-render-batch.mjs (no check summary; 1.0 s)
PASSED  test-native-host.mjs (no check summary; 0.0 s)
PASSED  test-chrome-startup.mjs (no check summary; 0.0 s)
PASSED  test-render-memory.mjs (no check summary; 0.1 s)
PASSED  test-resource-guard.mjs (no check summary; 0.0 s)
PASSED  test_source_snapshot.mjs (no check summary; 0.1 s)
PASSED  test-preview-review.mjs (no check summary; 0.1 s)
PASSED  test-grounded-review.mjs (no check summary; 0.1 s)
PASSED  test-native-api.mjs (no check summary; 0.2 s)
PASSED  test-frame-audit.mjs (no check summary; 0.3 s)
PASSED  test-speech-choreography.mjs (no check summary; 0.0 s)
PASSED  test-subject-neutral-contract.mjs (no check summary; 0.1 s)
PASSED  test_research_completion.py (no check summary; 0.4 s)
PASSED  test-scene-actions.mjs (no check summary; 0.0 s)
PASSED  test-scene-craft.mjs (no check summary; 0.1 s)
PASSED  test-scene-world.mjs (no check summary; 0.0 s)
PASSED  test-spatial-projection.mjs (no check summary; 0.0 s)
PASSED  test-scene-runtime-browser.mjs (no check summary; 1.4 s)
PASSED  test_production_vocal_activity.py (no check summary; 0.1 s)
PASSED  test_publication.py (no check summary; 2.2 s)
PASSED  test_discovery.py (no check summary; 0.3 s)
PASSED  test_youtube_publisher.py (no check summary; 0.1 s)
PASSED  test-pose-sheet-contract.mjs (no check summary; 0.0 s)
PASSED  test-parametric-construction.mjs (no check summary; 0.5 s)
PASSED  test_storyboard.py (no check summary; 2.0 s)
PASSED  test_action_foley.py (no check summary; 0.7 s)
PASSED  test-adaptive-hybrid.mjs (no check summary; 0.1 s)
PASSED  test-adaptive-hybrid-browser.mjs (no check summary; 7.2 s)
PASSED  test-action-checks.mjs (no check summary; 0.0 s)
PASSED  test-action-checks-browser.mjs (no check summary; 0.5 s)
PASSED  test-directional-deformation-browser.mjs (no check summary; 7.3 s)
PASSED  test-carry-browser.mjs (no check summary; 22.0 s)
PASSED  test-relocate-browser.mjs (no check summary; 42.8 s)
PASSED  test-shared-performance-browser.mjs (no check summary; 40.5 s)
PASSED  test_asset_registry.py (no check summary; 0.1 s)
PASSED  test_dialogue.py (no check summary; 0.1 s)
PASSED  test_plan.py (50 passed, 0 failed, 0 skipped; 3.6 s)
PASSED  test_project.py (22 passed, 0 failed, 0 skipped; 3.0 s)
PASSED  test_mithi_timing.py (23 passed, 0 failed, 0 skipped; 0.1 s)
PASSED  test_runtime_discovery.py (no check summary; 0.1 s)
PASSED  test-prerender.mjs (no check summary; 0.0 s)
PASSED  test-paper-world.mjs (no check summary; 0.5 s)
PASSED  test-paper-dynamic.mjs (no check summary; 2.6 s)
PASSED  test-paper-profile.mjs (no check summary; 2.7 s)
PASSED  test-paper-flow.mjs (no check summary; 2.4 s)
PASSED  test-paper-radial.mjs (no check summary; 1.7 s)
PASSED  test-paper-courtyard.mjs (no check summary; 12.6 s)
PASSED  test-paper-face.mjs (no check summary; 2.1 s)
PASSED  test-network.mjs (no check summary; 1.5 s)
PASSED  test-composition.mjs (no check summary; 0.5 s)
PASSED  test_render_plan.py (16 passed, 0 failed, 0 skipped; 47.0 s)
PASSED  test_captions.py (30 passed, 0 failed, 0 skipped; 50.4 s)
PASSED  test_preflight.py (16 passed, 0 failed, 0 skipped; 20.2 s)
PASSED  test_paper_kit.py (7 passed, 0 failed, 0 skipped; 7.9 s)
PASSED  test-visual-news-presentation.mjs (no check summary; 0.5 s)
PASSED  test_presentation.py (43 passed, 0 failed, 0 skipped; 62.6 s)
PASSED  test_richness.py (22 passed, 0 failed, 0 skipped; 211.4 s)
PASSED  test_tech_explainer.py (9 passed, 0 failed, 0 skipped; 10.1 s)
PASSED  test_whiteboard.py (13 passed, 0 failed, 0 skipped; 14.2 s)
PASSED  test_flat_science.py (9 passed, 0 failed, 0 skipped; 8.1 s)
PASSED  test_data_storytelling.py (10 passed, 0 failed, 0 skipped; 7.5 s)
PASSED  test_kinetic_typography.py (16 passed, 0 failed, 0 skipped; 17.8 s)
PASSED  test_xray_explainer.py (10 passed, 0 failed, 0 skipped; 10.6 s)
PASSED  test_documentary.py (10 passed, 0 failed, 0 skipped; 16.3 s)
PASSED  test_3d_explainer.py (11 passed, 0 failed, 0 skipped; 128.8 s)
PASSED  test_qa.py (32 passed, 0 failed, 0 skipped; 77.6 s)
PASSED  test-package.mjs (10 passed, 0 failed, 1 skipped; 40.8 s)
PASSED  test_audio.py (23 passed, 0 failed, 1 skipped; 15.6 s)
SKIPPED test_doctor.py: no kokoro-onnx runtime file (pass --runtime kokoro-onnx=<file> or create /root/.config/video-creator/runtimes/kokoro-onnx.json)
SKIPPED test_preferences.py: no kokoro-onnx runtime file (pass --runtime kokoro-onnx=<file> or create /root/.config/video-creator/runtimes/kokoro-onnx.json)
SKIPPED test_narration_stage.py: no kokoro-onnx runtime file (pass --runtime kokoro-onnx=<file> or create /root/.config/video-creator/runtimes/kokoro-onnx.json)
SKIPPED test_narration.py: no kokoro-onnx runtime file (pass --runtime kokoro-onnx=<file> or create /root/.config/video-creator/runtimes/kokoro-onnx.json)
SKIPPED smoke_integration.py: no kokoro-onnx runtime file (pass --runtime kokoro-onnx=<file> or create /root/.config/video-creator/runtimes/kokoro-onnx.json)

Suites: 87 passed, 0 failed, 5 skipped (of 92). Checks skipped inside passing suites: 2.
Skipped coverage is NOT passed coverage.
EXIT 0
```

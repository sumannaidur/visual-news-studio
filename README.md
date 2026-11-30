## Install for Codex and Claude Code (Windows)

Clone this repository, then run its installer in PowerShell. The default installs both agents globally for the current Windows user. Existing installations are backed up outside skill discovery directories. The package is hash-checked before replacement. Models, runtime configuration, saved preferences, projects and Antigravity are not changed.

```powershell
git clone --depth 1 --branch main https://github.com/sumannaidur/visual-news-studio.git
Set-Location visual-news-studio
powershell -NoProfile -ExecutionPolicy Bypass -File .\install-skill.ps1 -Agent Both -Check
```

For one host use `-Agent Codex` or `-Agent Claude`; omit `-Check` to skip the read-only doctor report. For a project-local install use `-Scope Project -ProjectPath D:\video`. To update, run `git pull --ff-only` from the checkout and repeat the installer. Start new sessions and invoke `$video-creator` in Codex or `/video-creator` in Claude Code. Native Windows installations are the target; WSL hosts have separate home/config paths. This installer does not install the agents or dependencies, bypass host permissions, certify runtime readiness or automatically publish. The installer still needs actual Windows execution verification.

## Current owner workflow — scene-first (vns.14)

Use a topic-only invocation with saved preferences. [Scene-first direction](skills/video-creator/references/scene-first.md) replaces routine isolated diagnostic experiments with complete native scene production across the nine style routes. Existing narration supports sequential speaker turns; added Mithi voice candidates require actual pinned runtime verification and are not certified synthesis results. Existing ambience mixer can place separately synthesized background lines with verified provenance. No Blender, new dependencies or paid services. Previous experiments below are historical, not normal workflow instructions. Full quality and all-style execution remain unverified.

# Visual News Studio

Experimental test repository for the Video Creator Agent Skill.

Install or load `skills/video-creator/SKILL.md` using a compatible agent host; see `skills/video-creator/README.md` for setup. The package is based on `sumannaidur/video-creator-skill` dev commit `6e141b58916a03e647ecfe5106880c76b4b22127` with a quality-first instruction revision. Original runtime scripts and tests are preserved. This is an evaluation candidate, not a validated quality improvement or release. See `skills/video-creator/references/creative-acceptance.md` for the A/B evaluation protocol.

## P001 — subject craftsmanship evaluation

Version `3.0.0-rc.2-vns.2` adds a mandatory physical-subject construction and rendered-study gate, including static character appearance, functional components and visible support. Runtime code is unchanged. The flight-ticket evaluation identified icon-like passengers and unsupported aircraft artwork; actual improvement remains unverified. Use a subject-study-only request for the next Antigravity test and review the real frames before expanding production. See [P001 procedure](skills/video-creator/references/procedural-craftsmanship.md#p001-subject-construction-gate).

## P001.1 — structure-first evaluation

Version `3.0.0-rc.2-vns.3` requires an inspected neutral structure study before finished physical-subject artwork where pose/support depends on depth. Paper adds the opt-in `art.structureStudy` helper on the existing world camera, with named world anchors, shared projected faces, declared point-contact measurements and a diagnostic wireframe. No new dependencies; no renderer or narration replacement. The existing cabin study was front-like despite an oblique description; the new study must demonstrate actual visible seating geometry. Geometry tests are not evidence of artistic improvement. Run the packaged `test-paper-world.mjs` and review actual Antigravity frames before advancing.

## P001.2 — artwork feasibility

Version `3.0.0-rc.2-vns.4` adds an original SVG seated-character specimen, its deterministic local topic adapter, and an independent artwork experiment. The specimen was rasterized and visually inspected outside Antigravity (CairoSVG, 900x960); it is a simplified contour illustration, not professional artistic acceptance, shared-world accuracy, a rig or a motion test. Native renderer compatibility and agent-generated artwork quality remain unverified. Runtime engine and dependencies are unchanged. See [P001.2 instructions](skills/video-creator/references/paper-character-artwork.md).

## P001.3 — modular character feasibility

Version `3.0.0-rc.2-vns.5` adds a bounded fixed-view modular specimen built from P001.2 original SVG layers, one independently redrawn arm/ticket pose, and an alternate authored head/palette. The specimen is a diagnostic, not a reusable approved production character, rig or 3D model. Its source assembly was checked in isolation; actual native artwork and independent authoring remain unverified. Core runtime unchanged. See [P001.3 protocol](skills/video-creator/references/modular-character-experiment.md).

## Owner decision — no Blender

Version `3.0.0-rc.2-vns.7` cancels P001.4 and restores the P001.3 tree except for this note and the stricter skill policy/version. Do not use Blender in any evaluation or production task, including diagnostics and pre-rendered layers. Existing upstream optional tools are retained solely for compatibility and are not part of the authorized workflow. No replacement experiment has been approved or implemented.

## P002.1 — complete scene construction

Version `3.0.0-rc.2-vns.8` records the owner's eight [final capability requirements](skills/video-creator/references/capability-charter.md), adds a coherent-scene construction method and bounded native port of the accepted standalone preview's original SVG assets. Exact SVG files must be extracted from the previously supplied ZIP, not duplicated in the package. Native rendering and independent transfer remain pending. No new dependencies, renderer changes or Blender. See [P002.1 protocol](skills/video-creator/references/scene-construction.md).

## P002.2 — composition and atmosphere

Version `3.0.0-rc.2-vns.9` adds a self-contained paired lighthouse composition specimen, native Paper adapter, source-assembly test and independent scene study protocol. Existing runtime and no-Blender policy unchanged. Source checks are not visual acceptance; native rendering and independent transfer are pending. P002.1 final visual review remains open. See [P002.2 protocol](skills/video-creator/references/composition-atmosphere.md).

## P002.3 — creative intelligence and explanatory continuity

Version `3.0.0-rc.2-vns.10` integrates evolving world state, causal visual storytelling and purposeful cuts into existing narrative and creative acceptance guidance. The explicit benchmark is an independently authored, sourced pressure-cooker explainer, using actual local narration and existing native preview gates, stopping before full-resolution sequence rendering or final mix. No supplied cooker artwork, new runtime code/dependencies, Blender or external assets. See [P002.3 protocol](skills/video-creator/references/explanatory-continuity.md). Native execution remains pending; P002.1/P002.2 open review findings are preserved.

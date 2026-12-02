---
name: video-creator
description: Discover and explain timely news or create a sourced, narrated, topic-specific animated explainer video (nine visual styles, framed or full-bleed) from a topic, documents or research, using only free local tools. Use when the user asks to make, plan, resume, validate or revise an explainer video. Not for editing existing footage, slideshows from fixed templates, or paid/cloud video services.
license: Apache-2.0 (see LICENSE). Third-party tools, models, voices and fonts keep their own terms (see THIRD_PARTY_NOTICES.md).
compatibility: Requires shell access, Node 22+, Python 3, FFmpeg/FFprobe and local Chromium. Narration uses locally configured Kokoro ONNX (hi-IN) or Mithi on WSL 2 (hi-IN, kn-IN, ta-IN, te-IN, en-IN). Windows 11 evidence includes Claude Code release validation (P019) and development keyframe workflows run natively in Claude Code (P024.2–P024.4) and Codex (P024.5–P024.10).
metadata:
  version: 3.0.0-rc.5-dev
  status: V3 subject-neutral development candidate; nine native backends plus a hybrid dispatcher; five locale routes; adaptive native-style groups, evidence-grounded speech-led workflow; additional local voice candidates require runtime verification; full V3 acceptance unverified
  contract: skill-contract v0.1
---

# Video Creator

Create a complete original narrated animated explainer from a topic. A supplied topic defaults to an explainer; Visual News is opt-in for explicit news/channel/discovery requests. Choose visual styles, voices, camera, evidence and sound from content and available local tools. Optimize for truthful curiosity, audience comprehension and sustained attention, not sensationalism. Read [audience and publishing](references/audience-publishing.md) for every new film; a configured local channel profile enables its branded publication package unless explicitly declined. Do not ask for routine artistic decisions.

## Non-negotiable

- Free, local, CPU-first, 8 GB target. No Blender, paid services, large models or silent substitutions. Verify actual runtime.
- All recognizable people, places, props and artwork are project-authored, never reused across projects. The owner-supplied channel mark is a branding exception, not subject art. Generic rig, projection, texture, motion, charts and renderer code are reusable. Authentic evidence needs rights and traceability; distinguish reconstructions.
- Technical success is not visual success. Inspect actual output, correct actual source, rerender and revalidate. Never invent observations or relabel defective action as a hold. Human publication approval is separate.
- Keep work outside the skill; never copy fixtures as production artwork. Preserve originals and input pins.

## Start or resume

Run doctor.py with actual runtime settings and preferences.py resolve --check. Explicit request > saved preferences > defaults. Choose supported locale, voice, duration and presentation; if style is auto, defer the choice until the scene-by-scene visual treatment review after research/script. Do not reconfigure to a single backend just because the topic contains numbers. use the subject-neutral-compatible auto choices in the capability report, not the general backend list. 3D is diagnostic/legacy only under the current contract. record invocation, capabilities and config. Initialize with `python scripts/project.py init --root <projects> --topic <topic> --config <config.json> --capabilities <capabilities.json> --production --subject-neutral`. Existing projects retain pinned policy. Use project.py next and verify artifacts. Candidate native paths are not all qualified; report unsupported capability instead of silently bypassing. See [production contract](references/subject-neutral-production.md), [projects](references/projects.md), [resources](references/resources.md), [preferences](references/preferences.md), [capabilities](references/capabilities.md).

## Seven stages

1. Research: actual sources, dates, claim status, visual facts, exact accessed excerpts in research/claims.json. Pin the ledger and all referenced snapshot files as research outputs. [Research](references/research.md).
2. Script: visual narrative, real subjects, causal actions, clear explanations and natural speech. [Narrative](references/narrative.md).
3. Narration: verified installed voices; measured words, phrases, pauses and speaker turns; captions and actual vocal activity. [Narration](references/narration.md), [captions](references/captions.md), locale guide.
4. Creative plan: coherent setting, functional parts, camera, action, continuity and causal beats. Compare at least two compatible native styles per auto shot, record actual reasons and choose adaptive-hybrid when different scenes need different native treatments. No arbitrary style quota; an explicit style constraint is honored. Use plan.py and sample-exact beat schedule. Design the opening visual question, information progression and earned payoff. [Creative direction](references/creative-direction.md), [speech choreography](references/speech-choreography.md), [SVG construction](references/svg-construction-method.md), native guide.
5. Visual production: write actual cast in visual/cast, inspect pose sheets and repair actual art. Assemble native topics. Use ctx.scene and ctx.beats, draw meaningful state changes, stage recognizable subjects in advance, show intermediate states, make result readable. Valid evidence, comparison and purposeful pauses may remain still. Read [pose sheets](references/pose-sheet.md), [motion contract](references/parametric-construction.md), [scene craft](references/scene-craft.md), [rendering](references/rendering.md), [visual production](references/visual-production.md). Full preflight, complete lower-scale preview, rendered storyboard inspection and repair before matching scale-1 render. Retain all applicable legacy technical checks, including Flat Science action geometry. Human articulated drawing is currently Paper-only.
6. Sound: actual narration and appropriate material/contact sounds, ambience, mix and sync checks; report whether listening occurred. [Sound design](references/sound-design.md).
7. Review/delivery: ledger, render hashes, decode, captions, audio sync and requested settings. After canonical QA, prepare channel-specific publication metadata, actual cover frame and checked branded derivative with scripts/publish.py if the owner profile is enabled; do not replace or misrepresent canonical QA. Inspect actual branded playback and placement before recommending upload. Provide native-language platform copy and subtitle files; never claim virality or upload automatically. Deliver final MP4 only when applicable gates and requested scope pass, otherwise report concrete defects and recovery. [Quality review](references/quality-review.md), qa.py report --complete. Human approval remains separate.

Consult [reference index](references/reference-index.md) only for relevant stage references. Visual News uses [channel guide](references/visual-news.md) and existing editorial checks. Complete each ledger stage or block honestly. Invalidate dependents if source changes. Work autonomously within resource limits; keep one browser and bounded previews. Do not claim artistic or native qualification from numeric tests.

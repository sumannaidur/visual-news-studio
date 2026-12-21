---
name: video-creator
description: Discover, research, create, resume or revise a sourced video story, documentary or explainer. Produce original visuals, local narration, captions, sound and a checked publication package for Shorts, Reels or requested platforms.
license: Apache-2.0 (see LICENSE and THIRD_PARTY_NOTICES.md).
compatibility: Shell, Node 22+, Python 3.10+, FFmpeg/FFprobe, Chromium and local voice runtime. Mithi uses WSL2 on Windows. Kokoro ONNX supports Hindi.
metadata:
  version: 3.0.0-rc.31.5-dev
  status: Development candidate pending real-film qualification
  contract: skill-contract v0.1
---

# Video Creator

Make the story understandable from the pictures. Start with a specific subject already doing something that raises a question. Show how the answer was established. End on its strongest visible evidence and distinguish what remains unknown. For Shorts and Reels, plan one brief, relevant invitation after the payoff unless the owner declines or the evidence needs that time.

## Execution control — one invocation to delivery

Work autonomously through delivery unless the owner requests a narrower task, checkpoints or a stop. Honor explicit choices, then saved settings, then defaults. Stay free, local and CPU-first with an 8 GB target. Use free network sources for research and cleared assets. Avoid Blender, paid services and large model downloads. Keep projects and runtimes outside the skill.

Use the [controller](references/production-controller.md). Run `python scripts/production.py handoff PROJECT` once on resume or stage change. Use its verified paths and the [index](references/reference-index.md) for the current operation. Check existing workers and locks before recovery. Run `project.py ensure PROJECT STAGE` for manual stages with stable inputs. Let self-managed tools handle their own transitions.

Keep full production inside the seven stages. Use the native renderer, mixer and publisher. If blocked, report the first incomplete stage and preserve work. Do not build a parallel pipeline, substitute standalone checks or label an unadmitted MP4 a delivery.

Preserve pinned policies, sources and evidence. Resume with the matching version or an explicit revision. Start repairs at the earliest affected stage. Batch related defects and reuse verified unchanged work. Follow existing review budgets. Stop on a genuine blocker or exhausted repair path and identify the best valid candidate and remaining defects. Never invent inspection, listening, reviewer identity, approval or source facts.

When [Economy Mode](references/preferences.md#economy-mode) is active, keep the owner’s explicit duration and voice choices. Batch local commands that need no intervening decision. Keep successful logs on disk and inspect only the summary and necessary evidence. Use the estimate from script validation once. Group fixes in one pass and retry only changed work. Preserve all source checks, prototypes, review gates and delivery checks.

## Start or resume

1. Honor a supplied topic. On bare invocation resume active work first. Otherwise follow [discovery](references/discovery.md) for timely undercovered stories across India, then worldwide. Check the queue once and refresh live sources. Require a sourced visual puzzle, early answer and further reveal before reserving. If no story qualifies, stop before rendering. Link the selection, retain evidence and export changed queue data. Preserve duplicate history.
2. Check `publish.py profile` for branding. Keep an explicitly requested voice. Otherwise choose a compatible [voice](references/narration.md#voice-selection-and-auditions) with the required story auditions. Preserve approved resumed choices. Verify actual resources, playback and listening capabilities.
3. Use a short project path. Run `python scripts/preferences.py resolve locale=... narration.provider=... narration.voice=... --check --json CONFIG.json` with actual overrides and the discovery locale when applicable. For requested realistic settings include `realistic_environments=true`. This includes Doctor. Initialize with `python scripts/project.py init --root PROJECTS --topic TOPIC --config CONFIG.json --production --subject-neutral`.
4. Resolve publication targets with `python scripts/publish.py targets --project PROJECT` before writing. For explicit Shorts and Reels add `--platforms youtube_shorts instagram` here and at build. Portrait defaults to both absent overrides. Author different aspect ratios separately.

## Seven stages

1. **Research.** Pin verified claims, source passages, status, dates, limits and rights under the [production contract](references/subject-neutral-production.md). Inspect references for named subjects and places. Distinguish real evidence, contextual imagery and illustration. Use [visual news](references/visual-news.md) for current events. Check audience language and competing coverage where accessible.
2. **Script.** Write natural speech for the chosen audience. In the existing story-role map pair each claim with what viewers will see. Include targets, audience question or access limitation, first visible subject, early answer and final proof. Open on a visible clue or consequence. Cut repeated setup. Return to the opening clue with a changed meaning before the invitation. Give a useful answer early, then show what changes or complicates it. Resolve the opening visually before any invitation. Pin the [three spoken passages](references/narrative.md#spoken-passages) in script.json and validate before synthesis.
3. **Narration.** Check pronunciation, generate the actual performance and measure words, pauses and speaker activity. Listen where possible. Correct failed takes and retain exact caption text and timing.
4. **Creative plan.** Use the measured clock. For realism specify art_direction.surface, lighting, viewpoint and environment. Verify scale, contact and materials in the prototype. For real events in auto mode prefer grounded, lifelike proportions, motion and settings. Compare cleared documentary evidence and an original reconstruction. Reserve diagrams or stylization for details they explain better. For each new claim ask what a muted viewer can point to that changed. For journeys show verified places in relation to one another. Use dated sightings or an explicitly schematic locator when the route is unknown. Never invent a track. For mechanisms show the cause, operation and observable result. Pick the native or mixed treatment that can show each relationship. Use staging_review.story_shots to inspect the opening, answer and payoff against actual speech. Check segment fallbacks by ear. Inspect long holds and reused settings. Check that a change of place or time reads without titles. Plan a distinct visual result for each method or causal claim. Keep object IDs, directions, alternatives, dependencies and beats. Reserve the independent challenge with `plan.py review-request` and finalize the exact reviewed draft with `--review-note`.
5. **Visual production.** Check `native-api.mjs STYLE` and `--check TOPIC.js`. Author original project artwork or use rights-cleared evidence. Keep fixtures out of production. Test the hardest action and setting in the [bounded prototype](references/visual-production.md#p08-bounded-prototype-checkpoint). Inspect decoded frames for anatomy, support, perspective, continuity and caption clearance at phone size. Test a difficult angle or physical interaction in that same clip. For supported side views use [grounded strides, depth and framing](references/speech-choreography.md#grounded-strides). Check weight transfer, joint bends, cast shadows and edge clearance through the move. Fix weak artwork before repeating it. Complete native preflight, preview, storyboard and the pinned review below before full capture. Preserve resolution and FPS with bounded batches and resource guards.
6. **Sound.** Match effects to visible contacts, setting and timing. Leave room for the opening sound cue and vary the score at the reveal. Check [local masking](references/sound-design.md#speech-clarity) as well as overall loudness. Retain provenance and credits. Check the actual mixed video and ending.
7. **Delivery.** Obtain the required final mixed review and run `qa.py report --complete`. Verify decode, timing, subtitles, sources and pins. Unless declined, build a fresh [publication package](references/audience-publishing.md) from canonical QA. Inspect the actual master, covers and distinct platform copy. Short-form exports must fit 50 MB. Run `production.py finish PROJECT --manifest publication/first/manifest.json` once with the actual path. For authorized cleanup follow [retention](references/retention.md). Preserve source, required evidence and final files. Report the retained size separately. For a portable edit copy use [compact export and restore](references/retention.md#build-a-50-mb-compact-candidate-and-restore-edit-inputs) and verify its digest.

## Preview decision

Follow the project's [review policy](references/quality-review.md#independent-artistic-review-rc21). For independent review use a separate authorized reviewer, seal the silent first pass before context and use the generated templates. Inspect the complete preview and required shot, pose, object, action and speech evidence. Check the promised viewpoint against the actual head and body orientation in each shot. Compare similar compositions across adjacent lines. Blinking, ripples, a new label or a zoom alone cannot show a new location or explain how an instrument works. Keep an intentional hold when the visible evidence still serves the story.

Record original findings unchanged. Resolve incomplete visual explanations before full capture. Repair material defects in source and inspect the changed passage and neighbors. Preserve preview judgments through final mixed review. If realism is required and independent review is unavailable, retain the preview and stop before full capture. Otherwise use the documented candidate route only for genuine unavailability. Sampled frames cannot establish continuous playback. Apply legacy review only to projects pinned to it.

## Return to the owner

Lead with the upload MP4, paste-ready files from `platforms.copy`, YouTube upload details, subtitles, credits, cover status and dated posting advice or its limits. Distinguish technical QA, artistic review and owner approval. Mark discovery created only after verified delivery. Upload or schedule only with explicit authorization and mark published only with actual confirmation. Never promise engagement.

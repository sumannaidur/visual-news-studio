# Audience-first storytelling and publication

## Compare complete treatments

In the existing story-role map compare a viable single-carrier story and a viable mixed native story across the same major passages, with each alternative covering the actual opening, mechanism/evidence and payoff. Explain which specific visible relation or evidence a specialist scene improves, and how its cut preserves the world state. Reject a specialist only for a concrete editorial or verified feasibility reason, not merely because one renderer is convenient. If a single style really serves the whole story, keep it. No style quota or forced hybrid.

The goal is a viewer who wants to know what happens next and receives the promised explanation. Retention is an editorial objective, not a guaranteed metric. Never invent engagement statistics, use deceptive hooks, imply evidence that does not exist, or make false promises. Respect the selected locale, format and factual uncertainty.

## Design the experience before synthesizing speech

For default reality-based storytelling, start with the situation, evidence or human consequence that the audience cares about, not a classroom concept. Follow the story-first development in [narrative](narrative.md#develop-the-story-before-the-script). Start with a recognizable subject, surprising but sourced observation, real stakes or unresolved question. Make the first frame legible on a phone and put the question/action immediately in the spoken opening. No obligatory logo intro, generic greeting, lengthy title animation, or repeated CTA. Give useful information early, then build a causal chain: question, observable change, why it occurs, consequence, and a payoff that actually answers the opening. Keep one dominant visual idea at a time. Show intermediate actions, actual environments and real objects rather than an endless sequence of icons and text. Where human activity is central, author believable people with purposeful actions; do not add irrelevant characters. Let charts explain numbers, not replace every scene.

Use pace changes when the explanation calls for them: a meaningful reveal, new evidence, viewpoint shift, comparison, consequence or purposeful pause. Do not enforce arbitrary cut intervals, constant zooming, fake suspense, noisy effects or visual gimmicks. Maintain clear narration, readable captions, consistent sound levels, suitable environmental sound, and restrained music. A good video can be calm. Avoid burning the same sentence into both headline and subtitles.

## Select treatments per scene, not per topic

If style is auto, first decide what the viewer follows from hook to payoff. For physical-world stories consider Paper first as a narrative carrier only if the planned pictures actually depict the relevant situation: complete authored scenes, people when their actions matter, recognizable surroundings, purposeful camera views and believable material/depth. A different carrier can win for an evidence-led, quantitative or other genuinely different story. Compare a credible connected-world treatment with a credible specialist-insert treatment; never compare an intentionally weak alternative merely to justify the easiest backend.

| Visual job | Native treatment to consider |
| --- | --- |
| Real situation, human experience, unfolding action, return to context | Paper Explainer |
| Mechanical, technical, electrical or system operation | Tech Explainer, grounded in the actual subject or a motivated detail view |
| Quantities, comparisons, trends and measured relationships | Data Storytelling, with sourced values, units and scale |
| Hidden components, sections and internal interactions | X-Ray Explainer |
| Scientific or material transformation | Flat Science |
| Relevant rights-cleared authentic evidence or original illustrative reconstruction | Documentary |
| A genuinely useful written or drawn argument | Whiteboard |
| Essential wording, quotation or textual emphasis | Kinetic Typography |
| Genuine spatial depth, scale, lighting or physical mechanism | [Cinematic World](world-production.md), subject to its native admission/proof requirements; authored projected 2D or a cutaway when that better explains the content. Legacy 3D Explainer is diagnostic-only. |

Assign each scene its visual job before selecting its renderer. Compare at least two supported native alternatives per auto shot using the actual scene and what each reveals. Keep one coherent narrative, not a collection of unrelated style demonstrations. When different native treatments win, choose Adaptive Hybrid, group adjacent same-style shots, and use clean motivated cuts at measured caption boundaries. Share current-project subject geometry/design landmarks, state, consistent color semantics, camera-side relationships, captions and continuous sound where appropriate. A specialist insert should answer a question raised by the narrative and reconnect to its consequence; a matching palette alone is not continuity. Decide what new evidence, relationship or viewpoint the insert contributes and which consequence it explains. Do not disguise a continuous run of information cards as a world-led story by adding a mascot or switching renderers. If the entire argument genuinely is quantitative or documentary, choose its strongest coherent evidence-led treatment instead. No compulsory style count, unnecessary data charts, irrelevant human characters or unsupported 3D. A single backend is valid when it genuinely serves the whole story. Explicit supported user/saved constraints win; explain limitations.

New project plans need `style_review: {"mode":"auto","reason":"why the chosen route serves the whole story"}` (or mode explicit with `constraint` recording actual owner preference). Every shot needs `style_options: [{"style":"paper-explainer","reason":"specific suitability or limitation"},{"style":"data-storytelling","reason":"specific suitability or limitation"}]` and `style_reason` explaining the actual selection. Hybrid shots also set `style` to the selected native backend. For explicit single-style constraints one option is allowed; never falsely label an agent choice as an owner constraint. The validator checks declared coverage, not creative merit. Existing projects can use these fields voluntarily. Do not reinitialize an existing project to bypass the measured beat gate.

## Review actual video

At the plan and preview checkpoints ask what makes a viewer stay, what new information arrives in each scene, what can be understood without the caption, and whether the promised answer is earned. Inspect the opening, intermediate explanatory states, cuts and payoff at phone size. Watch continuously and listen when available; distinguish sampled frames from playback. Repair actual unreadable/overlapping labels, weak subject construction, idle filler and confusing cuts in source, not the review report. Use appropriate evidence and action, not a prescribed artistic style. An editorial self-review cannot predict actual audience retention.

## Platform delivery by default; optional channel branding

Run `python scripts/publish.py profile` to check the optional local profile before production. The default is the per-user config directory video-creator/channel/profile.json (on Windows: %APPDATA%/video-creator/channel/profile.json). Use only an explicit owner-supplied profile; if absent or disabled, still create the full unbranded platform package; absence of a watermark must not skip platform delivery. A profile specifies schema video-creator.channel-profile, version 1, enabled, name, tagline, platforms, assets (watermark and optional avatar/banner with file and sha256), and watermark (corner, fraction of short dimension, opacity, margin_fraction, optional protection `auto` | `plate` | `none`, default `auto`). With `auto`, the publisher measures the actual video under the mark at 2 fps; if the mark has substantial near-white parts and any sampled background there is light (or near-black parts over a near-black background), it adds one subtle rounded backing plate for the whole video, so the mark stays legible on pale paper, sky and white scenes without flickering between scenes. The decision and measurements are recorded as `watermark_protection` in the publication manifest; still inspect the lightest and darkest scenes. Use owner-supplied transparent PNG/WebP. Keep the original assets and profile outside the reusable skill; branding is not reusable subject artwork. Do not use a banner or large logo as the opening. Reserve a small corner for the watermark from planning onward; avoid captions, evidence, essential subject details and platform interface areas. Adapt positioning with actual visual review, not an assumed universal safe zone.

After canonical QA report --complete, produce a project-local publication-input.json. Use the actual final topic, language and claims; include a truthful source list, relevant disclosures and platform-specific copy, not generic filler. For actual Documentary stills include creator/title, original source page, license link, modifications and required attribution in the existing platform copy/disclosures; include photo credits even when a short credit is already visible on screen. Use the retained asset manifest as the source, not inferred credits. Verify license compatibility with the intended platform; the publisher does not automatically establish visual rights. Schema:

```json
{
  "schema": "video-creator.publication-copy",
  "version": 1,
  "locale": "kn-IN",
  "platforms": {
    "youtube": {"title": "actual title", "copy": "actual description with answer and context", "hashtags": ["#Relevant"], "keywords": ["relevant search phrase"], "pinned_comment": "genuine follow-up question"}
  },
  "sources": ["actual direct URLs from verified claim ledger"],
  "disclosures": "actual relevant illustration, synthetic narration, uncertainty and evidence disclosures",
  "cover": {"time_seconds": 2.0, "headline": "short accurate cover concept", "reason": "why the actual frame communicates the topic"}
}
```

Include exactly the selected platform keys (youtube, youtube_shorts, instagram, facebook, tiktok, x, linkedin). Explicit owner selection wins; otherwise use the enabled profile or orientation defaults: portrait targets all seven; non-portrait targets YouTube, Facebook, X and LinkedIn. Plan 1080 × 1920 portrait for short-form social delivery unless the user requests another format. These are local targets, not current platform eligibility. If both landscape and short-form targets are requested, prepare a separate authored, QA-pinned portrait revision rather than cropping or silently skipping it. Verify current official requirements at upload when accessible. For YouTube prepare a searchable title, helpful description and sources; for Shorts lead with the question/payoff in a short description; for Instagram/Reels make a natural caption and useful cover; for Facebook add share-worthy context; for TikTok when applicable provide a concise curiosity-led caption; adapt other copy to the audience. Research actual search language and audience interests when host search is available. Write distinct platform-specific title, opening caption/description, accurate explanation and viewer benefit, useful follow-up, a few precise relevant hashtags and nonempty search keywords. Use the video's language; add accurate secondary-language terms only where appropriate. Do not invent search volumes or trending claims, stuff keywords or promise universal reach. Verify current platform text limits when available, including sources and disclosures; local fields are not API constraints. The suggested pinned comment should invite a meaningful question or discussion; not every platform supports pinning. No engagement bait, fake urgency, misleading title or fake thumbnail. The metadata fields are local draft fields, not platform API constraints. If longer content has useful chapters, include verified actual timestamps in the YouTube copy. Select an actual rendered frame as cover, and supply optional headline/design concept separately; do not claim a custom thumbnail exists unless actually created. Keep original-language copy and captions, with optional accurate translation when requested.

Run `python scripts/publish.py build --project PROJECT --metadata publication-input.json --qa qa/qa-report.json --out publication/first`. Add `--platforms youtube youtube_shorts instagram facebook tiktok` for explicit targets or `--unbranded` to decline branding. The tool preserves canonical media/QA, makes an independent checked export even without a profile, applies owner watermark only when enabled, checks media/decode/audio, exports actual cover, pinned subtitles and platform copy, and creates a hashed manifest mapping each target to its named MP4, copy, cover and subtitles. Compatible targets share encoded bytes (hard links or copies within the export directory); treat exports as immutable. Inspect actual framing and playback. Platform duration/format eligibility and interface overlays still require verification at upload; different ratios need separately reviewed canonical revisions. Report each target's actual file paths and missing artifacts; do not claim publication or guaranteed reach.


The package includes `cover-frame.png` (the raw frame at `cover.time_seconds`) and, from RC.21, `thumbnail.png`: that frame with `cover.headline` set large over a legibility gradient (1280×720 for landscape, 1080×1920 for portrait), rendered by local Chromium so Indic scripts shape correctly. `manifest.json` records `thumbnail.status` (`made`, `made-headline-overflows` or `not-made` with the reason). Pick a cover moment with the subject clearly visible and no burned-in caption, keep the headline short and accurate, and inspect the thumbnail at phone size.

## Future feature — scheduled YouTube publishing (not implemented)

A later feature may consume only owner-approved, current packages, use the official YouTube Data API and authorized OAuth credentials outside the repository, verify channel identity and quota, persist queue state and UTC publish times, support owner timezone and a configurable interval such as one hour, prevent duplicate uploads, handle retries and verify remote video IDs and scheduling status. Distinguish local preparation from confirmed remote scheduling. This release adds no uploader, credentials, network dependency or timer.

## Improve from actual performance

If the owner supplies analytics later, compare actual first-seconds retention, average viewing duration, completion, rewatches, click-through or shares as applicable to that platform and format. Identify the actual drop points and match them to timestamps, story changes, captions and sound. Use comparable videos and acknowledge sample size, traffic source and audience differences. Suggest a focused test of the hook, title/cover or explanatory pacing, not an invented performance target or mass-spam strategy.

For ongoing channel work, use [discovery and editorial queue](discovery.md) to carry the actual audience hypothesis and selected topic into production and keep created/published records distinct. Do not mark a project published based on a local MP4.

For each scene, judge alternatives by what the viewer can see and understand, not renderer convenience or easy preflight. Compare a feasible mixed route with the single-style route. Test the hardest representative action early. Distinguish verified findings, models, generalizations, uncertainty and future work. If the evidence does not answer the hook, revise the angle before synthesis.

For physical mechanisms on the shared SVG shot engine, use the direct compiled-world binding described in [executable scene construction](executable-scene.md) instead of independently timing a cosmetic animation. Test a genuinely difficult scene with actual art and intermediate contact/deformation before completing the rest. Static evidence and accurate comparisons remain valid.


Thumbnail export is optional but honest: if the native thumbnail renderer fails, reports a non-fitting headline or returns unreadable diagnostics, no invalid thumbnail is advertised. The retained actual cover frame remains available; inspect it and revise the headline in a fresh publication package when needed. Human review remains pending.


Before authoring platform-specific copy, run `python scripts/publish.py targets --project PROJECT` with the same explicit `--platforms` override (if any) that build will use. It reports the resolved local target set from project orientation and the owner profile without generating an export. Build independently verifies actual canonical media and stage validation evidence. This is not platform eligibility verification or a guarantee of caption-free cover placement.

## TP2-E.1–E.3 local copy and cover checks

Publication build checks assembled YouTube/Shorts title and UTF-8 description including sources, disclosures and recorded audio credits against the existing local uploader contract before creating an export. It also checks metadata locale against the canonical project. Other platform limits remain unverified until upload review. This does not generate factual metadata automatically.

Publication thumbnails use a separate headline panel and contained full source frame, preserving image proportions. Optional `cover.headline_side` (`auto`, `left`, `right`, `top`, `bottom`) selects panel placement. Portrait projects targeting ordinary YouTube also attempt a 1280×720 `thumbnail-youtube.png`, independently of the portrait cover. The original video is never cropped. Browser layout evidence records fit and panel overlap; missing browser or failed layout is explicitly not-made. Source frame may contain burned-in captions; choose an appropriate moment and inspect it. No automatic artistic certification or upload.

## TP2-E.6 publication inventory recovery

Use `python scripts/publish.py inspect --project P --manifest publication/first/manifest.json --manifest-sha256 SHA` with an independently retained original manifest digest. The report distinguishes verified, missing and changed deliverables. Restore only a missing inventory member using `recover` with the same options plus `--artifact FILENAME --source EXACT_BACKUP --offline` after stopping writers. The backup must match the original size and hash. Atomic no-overwrite restoration uses a temporary file and hard link; filesystems without hard-link support refuse. No manifest, canonical ledger, approval or upload state is changed. Re-run normal delivery and QA checks after recovery; this is not media QA or publication authorization. Changed files are retained for diagnosis, not automatically replaced.

# Audience-first storytelling and publication

The goal is a viewer who wants to know what happens next and receives the promised explanation. Retention is an editorial objective, not a guaranteed metric. Never invent engagement statistics, use deceptive hooks, imply evidence that does not exist, or make false promises. Respect the selected locale, format and factual uncertainty.

## Design the experience before synthesizing speech

Start with a recognizable subject, surprising but sourced observation, real stakes or unresolved question. Make the first frame legible on a phone and put the question/action immediately in the spoken opening. No obligatory logo intro, generic greeting, lengthy title animation, or repeated CTA. Give useful information early, then build a causal chain: question, observable change, why it occurs, consequence, and a payoff that actually answers the opening. Keep one dominant visual idea at a time. Show intermediate actions, actual environments and real objects rather than an endless sequence of icons and text. Where human activity is central, author believable people with purposeful actions; do not add irrelevant characters. Let charts explain numbers, not replace every scene.

Use pace changes when the explanation calls for them: a meaningful reveal, new evidence, viewpoint shift, comparison, consequence or purposeful pause. Do not enforce arbitrary cut intervals, constant zooming, fake suspense, noisy effects or visual gimmicks. Maintain clear narration, readable captions, consistent sound levels, suitable environmental sound, and restrained music. A good video can be calm. Avoid burning the same sentence into both headline and subtitles.

## Select treatments per scene, not per topic

If the effective style is auto, keep it open through research and script. List the visual job of each shot and compare at least two actual subject-neutral-compatible native styles per shot. A human experience may benefit from Paper, a mechanism from Tech or X-Ray, a process from Flat Science, a quantitative comparison from Data Storytelling, a verified still from Documentary, and a genuine textual argument from Whiteboard or Kinetic Typography. These are examples, not templates. Select the best supported treatment; if different native styles win, group adjacent shots with the same backend and choose Adaptive Hybrid (full-bleed). Keep the same visual identity, color logic, caption typography, world relationships, narrator clock and sound across groups; clean cuts across native backends. 3D remains excluded. No forced multi-style quota or unsupported action: a single backend is valid when it best serves each scene. Explicit user/saved style constraints take precedence; explain limitations.

New project plans need `style_review: {"mode":"auto","reason":"why the chosen route serves the whole story"}` (or mode explicit with `constraint` recording actual owner preference). Every shot needs `style_options: [{"style":"paper-explainer","reason":"specific suitability or limitation"},{"style":"data-storytelling","reason":"specific suitability or limitation"}]` and `style_reason` explaining the actual selection. Hybrid shots also set `style` to the selected native backend. For explicit single-style constraints one option is allowed; never falsely label an agent choice as an owner constraint. The validator checks declared coverage, not creative merit. Existing projects can use these fields voluntarily. Do not reinitialize an existing project to bypass the measured beat gate.

## Review actual video

At the plan and preview checkpoints ask what makes a viewer stay, what new information arrives in each scene, what can be understood without the caption, and whether the promised answer is earned. Inspect the opening, intermediate explanatory states, cuts and payoff at phone size. Watch continuously and listen when available; distinguish sampled frames from playback. Repair actual unreadable/overlapping labels, weak subject construction, idle filler and confusing cuts in source, not the review report. Use appropriate evidence and action, not a prescribed artistic style. An editorial self-review cannot predict actual audience retention.

## Local channel profile and branded export

Run `python scripts/publish.py profile` to check the optional local profile before production. The default is the per-user config directory video-creator/channel/profile.json (on Windows: %APPDATA%/video-creator/channel/profile.json). Use only an explicit owner-supplied profile; if absent or disabled, make the unbranded deliverables. A profile specifies schema video-creator.channel-profile, version 1, enabled, name, tagline, platforms, assets (watermark and optional avatar/banner with file and sha256), and watermark (corner, fraction of short dimension, opacity, margin_fraction). Use owner-supplied transparent PNG/WebP. Keep the original assets and profile outside the reusable skill; branding is not reusable subject artwork. Do not use a banner or large logo as the opening. Reserve a small corner for the watermark from planning onward; avoid captions, evidence, essential subject details and platform interface areas. Adapt positioning with actual visual review, not an assumed universal safe zone.

After canonical QA report --complete, produce a project-local publication-input.json. Use the actual final topic, language and claims; include a truthful source list, relevant disclosures and platform-specific copy, not generic filler. Schema:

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

Include exactly the configured platform keys (youtube, youtube_shorts, instagram, facebook, tiktok, x, linkedin are supported metadata destinations; actual availability and upload rules vary). For YouTube prepare a searchable title, helpful description and sources; for Shorts lead with the question/payoff in a short description; for Instagram/Reels make a natural caption and useful cover; for Facebook add share-worthy context; for TikTok when applicable provide a concise curiosity-led caption; adapt other copy to the audience. Use relevant keywords and a few precise hashtags, not unrelated trending tags. The suggested pinned comment should invite a meaningful question or discussion; not every platform supports pinning. No engagement bait, fake urgency, misleading title or fake thumbnail. The metadata fields are local draft fields, not platform API constraints. If longer content has useful chapters, include verified actual timestamps in the YouTube copy. Select an actual rendered frame as cover, and supply optional headline/design concept separately; do not claim a custom thumbnail exists unless actually created. Keep original-language copy and captions, with optional accurate translation when requested.

Run `python scripts/publish.py build --project PROJECT --metadata publication-input.json --qa qa/qa-report.json --out publication/first`. This preserves canonical MP4/QA, creates a separate watermarked MP4 (H.264, copied AAC), checks dimensions, frame count, durations, audio packet hash and decode, extracts a real PNG cover frame, exports subtitles where pinned, copies branding inputs, produces platform text files and a hashed manifest. The derivative is not the canonical QA-approved stream. Inspect and listen to it before recommending publication; any placement/format problem requires a new output directory and corrected input. No automatic uploads, auto-cropping, platform-specific re-encoding variants, copyright assurance, reach prediction or publication approval. If different aspect ratios are needed, author/render them as separate verified revisions; don't silently crop important subjects or captions.

## Improve from actual performance

If the owner supplies analytics later, compare actual first-seconds retention, average viewing duration, completion, rewatches, click-through or shares as applicable to that platform and format. Identify the actual drop points and match them to timestamps, story changes, captions and sound. Use comparable videos and acknowledge sample size, traffic source and audience differences. Suggest a focused test of the hook, title/cover or explanatory pacing, not an invented performance target or mass-spam strategy.

For ongoing channel work, use [discovery and editorial queue](discovery.md) to carry the actual audience hypothesis and selected topic into production and keep created/published records distinct. Do not mark a project published based on a local MP4.

For each scene, judge alternatives by what the viewer can see and understand, not renderer convenience or easy preflight. Compare a feasible mixed route with the single-style route. Test the hardest representative action early. Distinguish verified findings, models, generalizations, uncertainty and future work. If the evidence does not answer the hook, revise the angle before synthesis.

For physical mechanisms on the shared SVG shot engine, use the direct compiled-world binding described in [executable scene construction](executable-scene.md) instead of independently timing a cosmetic animation. Test a genuinely difficult scene with actual art and intermediate contact/deformation before completing the rest. Static evidence and accurate comparisons remain valid.

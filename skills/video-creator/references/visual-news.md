# Visual News — general-interest channel production

**Purpose:** Explain important current events in the appropriate available supported language for the intended audience, across local, Indian and international news, crime, politics, society, culture, science, business, technology, sports, environment and other subjects. The promise is "understand the story behind the headline", not simply recount a viral claim. Visual News is the internal editorial identity, not a required public channel name. Use the existing seven-stage workflow, original art and free local tools. No new rendering backend, artwork library, schedule or extra approval stage.

## 1. Choose a story before initializing the project

A bare invocation or "today's news" means choose autonomously. Search accessible current public reporting, primary announcements, relevant official documents and emerging discussions across categories and geography. Start with the preceding 24–48 hours in Asia/Kolkata, unless requested otherwise. Broaden to the preceding week only for a genuine fresh development or important under-explained angle. Record research cutoff/timezone, event date, original publication date, latest report date and actual new development. Honor a supplied topic or source; do not replace it.

When choosing freely compare normally 3–5 plausible stories on significance, timeliness, strength of evidence, distinctive explanatory angle, achievable visual treatment and responsible handling. Prefer public importance plus curiosity over shock. Public engagement can support selection but is not a requirement; never claim virality from the mere presence of search results. Check available public YouTube searches for matching explainers in the chosen audience language and relevant other languages using relevant names and alternative wording. Distinguish straight news coverage from coverage of the proposed deeper angle. Record actual queries, dates, results and limitations. "Not found in these searches" is not "nobody has covered it." Never invent search access, audience metrics or exclusivity.

Pick one defensible candidate without routine user questions. Initialize the ledger with the actual selected topic and angle; retain the candidate comparison, coverage check, reasons and sources in the research note or registered research output. If current search is unavailable or no candidate can be verified, state that limitation; do not label old news as today's or fabricate a story. A supplied verifiable brief may still be used with its real date.

## 2. Investigate the explanation

Read actual evidence, using a primary source and independent credible corroboration when available. Verify consequential and disputed claims; duplicated wire stories are not independent confirmation. Preserve source links, units, dates, denominators, estimates, attribution and uncertainty. A single-source announcement remains a single-source announcement. Follow [research](research.md); recheck spoken and visual claims before delivery.

Identify the central audience question: what happened, why or how did it happen, why does it matter, what evidence supports the explanation, and what remains unknown? Build a causal explanation from verified context, the actual process or decision, consequences and limitations. When cause is not established, present the known sequence and attributed explanations rather than inventing causation. Explain unfamiliar background and jargon. Connect to the intended audience where the facts justify it, never force a local connection. Clearly distinguish historical context from today's development.

**General-news care:** distinguish allegations, charges, judgments and convictions; respect privacy and dignity; use non-graphic evidence-led crime illustrations, without harmful operational details or glamorization. Never present imagined real people's conduct, dialogue or reactions as observed fact. Explain political disputes fairly using relevant evidence and attributed perspectives; no partisan advocacy, manipulated statistics or false equivalence. Attribute conflict/disaster estimates and avoid sensational images. Use accurate map geography and explicit disputed-boundary/uncertainty labels as needed. Never fabricate authentic footage, photos, quotes, voices or witness accounts. Clearly label illustrative reconstruction and synthetic depictions when they could be mistaken for actual evidence.

## Audience-first execution and review

**The viewer, not the renderer, is the design target.** Before locking the script, articulate the audience's actual question and why this story matters now, in one sentence each. Choose an achievable treatment that makes the question visible immediately. Compare two concise opening treatments and select the stronger factual one. For a short video, by the first three seconds the viewer should understand the central news or question and see its principal subject; the opening spoken sentence must support this rather than spend time on dates, greetings, or background. A headline alone does not count when the visual is empty or generic. For longer work still establish stakes immediately, but allow necessary context instead of forcing an arbitrary cut schedule. Put material conditions close to the claim, not only at the end or in the description. No fabricated suspense, guarantees, or fear-based bait.

**Direct the scene for a real phone screen.** At keyframe review, inspect the actual first frame, a frame around one second and a frame around three seconds (or just before the end of the opening if shorter); inspect full rendered frames at phone size, not SVG source alone. The principal subject should dominate the available visual space where the story permits: use roughly half the usable picture area as a starting composition heuristic for a single-subject close view, not a mandatory size threshold for maps, charts, comparisons or wide establishing scenes. No giant unused backdrop, tiny floating blocks, generic icons replacing identifiable subjects, uniform card stacks or duplicated headline/caption/label text. Intentional negative space, simple diagrams, static evidence and typography remain valid when justified by the explanation. Use a clear foreground/background hierarchy, contrasting focal subject and readable text. Do not add gratuitous zoom, shadows, texture or characters merely to simulate production value. Original artwork can be simple, but recognizable and appropriate; do not impersonate real evidence. Avoid repeated composition by choosing a closer view, useful change of scale, comparison or other viewpoint when it advances understanding. A real diagram should retain the same entity/meaning across the beats.

**Animate the explanation, not every object.** Choose the actual observable before/change/result or evidence comparison for each shot. Use shared state and speech-anchored timing to connect effects to causes. Carry a recurring subject, question, evidence or visual relationship between shots as appropriate; show the new information each scene contributes. Repeated icons that only appear, bounce or glow are not a demonstrated mechanism. Do not force cinematic reconstruction where a map, data chart or simple accurate diagram explains better. For sensitive news stay non-graphic and evidence-led. End with a concrete answer, consequence, useful verified action where appropriate, or a clearly attributed unresolved question; no generic outro substituted for the payoff.

**Repair loop in the existing production stage:** Review the hardest explanatory shot and the opening first. If a subject is unreadable at phone size, an essential action is absent, a claim is misleading, or the ending does not answer the hook, correct the actual artwork/layout/script/timing at the affected stage, not the review text. Run the existing ledger invalidation for changed upstream work, refresh hashes, preflight and preview. Use bounded resources and stop with the best unapproved candidate if a material defect remains or actual viewing is unavailable. No new user checkpoint. Verify the final source links and time-sensitive facts again before delivery; source publisher homepages, generic search result URLs and unsupported claims are not adequate evidence for a specific event.

After actual continuous playback, extend the existing `visual/preview-review.json` for the Visual News theme with an `editorial` object (version 1), including the opening, payoff and one ordered entry for every current shot. Each required note is a specific observed result, not "good", "passed", or a future intention. Use actual preview timestamps in seconds, and keep them inside the shot. Opening samples cover the first second and the last second of the first three seconds (or the opening shot if shorter); when the opening shot is exceptionally short use distinct times in its available interval. Payoff timestamp is inside the last shot. See [rendering](rendering.md#structured-preview-review-p0425a) for exact fields. All editorial statuses must be passed only after viewing; failed/unreviewed findings cannot pass. Do not invent continuous playback, audio listening, source verification or audience metrics. This is a declared evidence-completeness check, not an objective aesthetic score, actual retention prediction or independent verification of observations. Existing non-Visual-News topics retain the legacy preview contract.

## 3. Write a substantive native-language story

Start immediately with a verified striking fact, relevant change or audience question. Connect it to the current story, establish necessary context, show the evidence or mechanism, explain implications and give a qualified answer. These are editorial roles, not a fixed shot count or mandatory timeline. No long intros, headline repetition, fake dialogue or filler. Narration should sound native and natural; use a single narrator unless dialogue actually helps. Choose duration from verified complexity and estimated natural speech before configuration resolution, within the supported 10–600 second range. Choose vertical or horizontal according to the content and requested format; don't assume platform Shorts eligibility from aspect ratio alone. Respect explicit and saved preferences. No fixed 60-second limit. Correct duration mismatches through the existing validated workflow.

## 4. One channel identity, all nine visual approaches

Choose the simplest capable native backend after checking availability. Read its guide and selectively borrow compatible techniques from other guides. All nine remain available across videos; do not call other backends' unsupported APIs or pretend mixed-backend timelines exist.

| Native style | Contribution |
| --- | --- |
| Paper Explainer | Human context and social/historical scenes |
| Whiteboard | Chronology, causes, policy and process relationships |
| Flat Science | Biology, environment, material processes (measured action gate applies) |
| Tech Explainer | Devices, infrastructure, networks and mechanisms |
| Data Storytelling | Evidence, economics, proportional comparisons |
| Kinetic Typography | Essential dates, quotes with attribution and headlines |
| X-Ray Explainer | Internal structures and hidden mechanisms |
| Documentary | Original illustrated places, atmosphere and context |
| 3D Explainer | Spatial/mechanical understanding when feasible; respect CPU and native limits |

Favor achievable editorial animation over photorealism or unnecessary complex character performance. A well-authored map, comparison or timeline can explain better than a fake cinematic reconstruction. Show observable changes, relationships and results; not arbitrary moving decoration. Follow [content-to-scene execution](creative-direction.md#content-to-scene-execution) and SVG construction. Use large recognizable subjects, coherent framing, meaningful moves and accurate state continuity. Reserve text panels for information genuinely needing text. No permanent large title strip, small artwork inside a card or repetitive dashboard by default. Label schematics honestly.

Common editorial palette: midnight #0B1422, ivory #F4F3ED, amber #FFCF5A for headline and caption emphasis, teal #59C9BB for selected callouts. Do not recolor scientific encodings, maps, safety symbols or real-world subject colors to match branding. The common theme styles headline/captions, not scene art. For new channel productions resolve full-bleed presentation and use:

```js
presentation: {
  mode: 'full-bleed',
  theme: 'visual-news',
  captions: {position: 'lower', emphasis: 'word'},
  hook: {text: 'short native headline', until: 2.5}
}
```

The snippet illustrates syntax only. Author a story-specific accurate hook, validate timing, and use optional highlight only for complete words. Use supported per-shot captionPosition when needed. Respect actual dimensions, safe geometry, supported API and phone-size inspection. Insets are conservative assumptions, not measured platform UI masks. Use readable native phrases and measured word timings; no manual fabrication of verified captions. Don't force stage height or override the theme with custom topic CSS. If the effective framed choice wins, honor it and report theme not applied. No fabricated public channel name, logo or watermark.

Simplify difficult scenes without losing their central relationship. Keep all existing technical, Flat Science action, preview, audio and human review gates. Do not choose a backend just to escape measurable checks. No imported artwork, fixed subjects or reused fixture art. A technical pass is not artistic or journalistic approval.

## 5. Publication brief

In the existing review-delivery stage register qa/youtube-brief.md as an output: actual event/report date and cutoff; angle and verified claims with caveats and direct links; one accurate native title, description, relevant tags/hashtags without spam; reconstruction/synthetic disclosure where needed; thumbnail concept with one recognizable subject and short headline, identifying an actual rendered frame or independently authored project-local artwork; final video/source paths, format/duration, technical and semantic status, unresolved native listening/rights/editorial checks and publication status. A thumbnail concept is not an image unless one was actually made. No fake event photographs, exclusive reporting or viral guarantees.

When blocked preserve the best verified candidate and truthful reason. No automatic upload or human approval. Visual News is an agent-executed editorial workflow and shared full-bleed theme, not a built-in search service, automated news feed or mixed-renderer runtime. The host must have actual search access. Native acceptance still requires a real production.

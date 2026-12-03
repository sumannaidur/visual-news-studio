# Narrative development

Write for the ear, natively in the target language. Never translate a script written in another language. Use the locale file for numbers, dates, currency, code-switching and pronunciation notes.

## Structure

Choose narrative structure according to the content and audience. The following is an explainer pattern, not a mandatory film template. A story may develop through character action and consequence; a product film may demonstrate use or contrast; a data story may reveal a pattern. Develop a visual premise, world or abstract visual language and audience payoff before locking narration. Let images convey information where possible instead of illustrating each word. The current speech-based contract supports sequential narrator and character dialogue through script speakers and per-segment speaker IDs (see narration.md). Write lines as natural speech for each role and time their physical actions to the actual speaker turns. Silent and music-led production remain outside the supported workflow.

- **Hook:** a concrete question or tension the viewer recognises.
- **Progression:** one idea per sentence, each building on the last. Use contrast where it helps ("not only…, but also…").
- **Example:** one relatable case that makes the mechanism tangible.
- **Payoff:** answer the hook explicitly in words that echo it. An open question left in the middle (a «?» moment) must be resolved by the end.

Split the script into **segments**, one to three sentences each. Give each segment a role: hook, mechanism, contrast, example or resolution. These segments become the units for synthesis and timing.

## News narration and visual beats

Open with the verified surprising event, question or evidence in the first few seconds; do not spend the hook reciting a full date, long list of names or filler. Give the audience a reason to keep watching, then establish necessary context, show the problem, discovery/change or evidence, and answer why it matters with the correct current status. Do not invent suspense, dialogue by real people, private actions, quotes or a causal story not supported by evidence. Use native conversational language, explain uncommon units or jargon concisely, say estimates as estimates and attribute reporting without turning its date into the event date. Choose one narrator unless a genuine question/answer or character interaction adds value; do not force multiple voices or artificial "yes!" exchanges. Do not add characters simply because an agent can draw them.

Before locking speech, compare achievable treatments for the actual content (physical demonstration, visual investigation, quantitative comparison, illustrative reconstruction, typography, etc.). Choose by audience understanding, visual truth, selected backend capability and budget. An abstract or data story can be compelling without a room or people. For each essential beat map what the viewer will witness, not merely the label that will appear: initial evidence or condition, meaningful change/relation, observable result, and essential uncertainty. Use fewer claims if that gives the central explanation room; do not merely compress a list of statistics. Align the ending with the hook and the verified status. Apply [content-to-scene execution](creative-direction.md#content-to-scene-execution).

## Write the visual explanation and narration together

Read the saved completed claim ledger and source notes before drafting. Map each essential factual spoken or visual proposition to its supporting claim IDs. Preserve their conditions and uncertainty; do not use an unverified visual note as evidence or add incidental figures, mechanisms or consequences from memory. If a new fact is essential, return to the existing research workflow for verification rather than silently expanding a verified claim. Use fewer facts when that makes the explanation clearer.

Begin with the question the viewer needs answered and the causal or logical sequence they must understand. Outline that sequence in pictures before polishing the words. Ask what new information the viewer can infer from each visual passage; then write the speech that directs attention, connects steps and supplies detail that cannot reasonably be shown. Do not write a finished voice-over and subsequently search for matching nouns to illustrate.

For each essential meaning unit, use the existing story-role map to identify the visible setup, event or relationship, intermediate development where relevant, result and connection to the next idea. Consider a continuous demonstration, a before/after comparison, an internal view, an evidence excerpt, a map or a diagram according to the subject. Show causal mechanisms and outcomes, not merely named objects. A pause can let the audience read a meaningful result; a still can explain a static relationship. No need for a new illustration, shot or motion for every word.

Read the script once as narration and once as a sequence of images with sound/captions mentally removed. The main question, progression and answer should remain intelligible visually to the extent the topic permits; use accurate labels and narration for necessary details, values and uncertainty. If a significant spoken idea has no feasible visual counterpart, revise the treatment or rewrite redundant wording without sacrificing required facts. Do not solve the gap by using a caption as the entire visual explanation. Confirm the complete sequence again using actual measured speech after synthesis.

## Story-role map (write before the creative plan)

For each segment, record:

- Its role.
- The question it opens or the promise it pays off.
- The single idea the viewer should keep from it.

For each segment, also sketch what the viewer sees change, what establishes context and what can be understood without words. Explicitly distinguish a visible event from a title/label, a real observation from an illustrative reconstruction, and a quantitative comparison from a not-to-scale schematic. Record claim IDs, visual proof and key uncertainty in the existing note. Develop this alongside the spoken text before synthesis; revise together if the visual argument is weak. This map drives shot planning later. For connected mechanisms or comparisons, apply [content-to-scene execution](creative-direction.md#content-to-scene-execution): a shot should reveal information, establish a meaningful condition, show a change or pay off the question; preserve evolving state across views. Do not turn every sentence into a separate illustration. The map was the most useful decision aid in P013, where the conclusion paid off a «?» from the mid-video turn.

## Check meaning rather than nouns

For every essential spoken proposition, identify what the viewer sees, what changes or relates, what causes the result and which qualification matters. If a scene covers only one part of a sentence, show the missing relation in that scene or a coherent adjacent view. Do not use a relevant static object as a substitute for an unimplemented explanation. Revise redundant narration if needed without discarding required facts. Verify actual measured speech and its requested locale before visual production.

## Duration control

The narration stage (`scripts/narration/stage.py run`; see [narration](narration.md)) measures the real duration and names the segments to revise. It never changes voice speed.

- Estimate first, before synthesis: `python scripts/narration/estimate.py --script <project>/script/script.json --voice <provider>/<voice>`. It divides each segment's speech characters (letters and marks, so it suits Indic scripts) by the voice's measured characters per second from `scripts/narration/duration-rates.json`, then adds the 0.2 s joins. Aim within about ±5% of the target, then measure the actual audio after narration; the measured value always decides.
  - Evidence (P024.14A, 45 retained Mithi segments): en-IN `anirban` is moderate confidence, with 6.6% held-out segment error and −4.3% to +5.9% held-out whole-script error across 5 projects. The te/kn/ta/hi-IN voices are low confidence: one project each, 4–7 segments.
  - Pause terms and word counts did not improve accuracy on this data. Spelled-out numbers count as their spoken words. An unmeasured voice (Kokoro) is refused with `insufficient-data`; estimate from a short trial instead.
- If the measured length misses the target by more than ±10%, revise the script: cut redundant clauses or merge examples. **Never** speed up the voice or alter audio to hit the target. Record each revision and the reason.
- Short pauses between segments (about 0.2 s) are part of the length budget.

## Review

Check the script against these questions before synthesis:

- Is every claim in the ledger?
- Does the first spoken line create immediate interest and does the hook get answered without overstating certainty?
- Does every essential spoken idea have a feasible visual explanation throughout its measured window, with a coherent causal or logical progression and an earned answer? Does dialogue add value?
- Would a native speaker say it this way?
- Are any terms ambiguous to the ear?
- Does it fit the length target?

Native-speaker review remains a human gate.

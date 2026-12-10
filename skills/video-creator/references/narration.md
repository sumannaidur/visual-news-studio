# Narration and timing

The front end, `scripts/narration/narrate.py`, is provider-independent and runs on system Python. Each **provider** synthesizes one segment and returns its own timing. Providers are listed in `scripts/narration/providers/registry.json` with their locales, voices, timing method and status.

## Storytelling performance

For reality stories, direct a natural narrator who sounds like a person revealing a meaningful situation, not reciting a textbook or announcing every label. Before synthesis use the story-role map to choose speech intent for each passage (curiosity, factual discovery, consequence, resolution or actual dialogue), with natural short clauses, intelligible names/units, idiomatic phrasing and meaningful punctuation/pauses. Do not write unsupported emotion tags or assume a provider can execute acting controls it does not expose. Select a compatible available local voice; when choices matter and listening is supported, audition comparable real story lines, not just a generic isolated sentence. Keep role identities consistent; add speakers only when authentic attribution or explicitly illustrative dialogue serves the story. Never fabricate a real person's voice or words.

Review actual speech at sentence starts, meaningful emphasis, pauses, joins, pronunciation, pace and ending. Correct awkward text/segmentation or select another compatible installed voice when appropriate, using the existing measured duration and listening workflow. Do not speed-shift, fake timing, claim expressive control or use background music to hide unnatural speech. In autonomous mode make these decisions without requesting routine approval. Actual TTS quality and listening remain bounded by the local provider and host; report unperformed listening and unresolved defects honestly.

## Voice selection and auditions

For a new story with no explicit or already approved voice, when the host or guided owner can actually listen, audition the same actual hook or decisive passage in a small set of compatible installed voices before locking narration. Start with two suitable candidates; expand only when the story or genuine audible findings justify it. Without listening, select an established technically compatible voice from verified locale/provider choices; run a single short trial only if needed for route feasibility, pronunciation timing or a missing measured rate. Do not claim naturalness from technical evidence. This is a default decision path, not a fixed per-film credit or audition limit. The executable comparison is:

`python scripts/narration/narrate.py audition --workspace <separate-folder> --locale en-IN --text-file <short-story-passage.txt> --candidate mithi/anirban --candidate mithi/charvi`

Choose candidate routes from the actual doctor output; these are examples, not defaults. For autonomous discovery, the researched audience selects the language; use the per-story `--discovery-locale` preference resolution so an older fixed narrator does not override the new story. When a real listening comparison is possible and useful, compare compatible male and female samples when both fit the story and no current request fixes a voice. Decide by actual audible delivery, clarity, pronunciation and narrative intent, not gender stereotypes. Record the chosen locale, voice, rationale and listening limitations in existing story notes; never auto-score voice quality from audio metrics. Pass --runtime provider=runtime.json when needed. Candidates run sequentially and retain individual validated WAV/timeline and measured durations; audition.json never rates or selects a voice. Listen to the samples if possible and pick natural delivery, intelligible pronunciation and the intended storytelling tone. If listening is unavailable, select only a technically verified route without claiming subjective superiority. Never silently change an explicit owner-selected voice.

Use optional integer `pause_after_ms` (0–2000) on existing script segments to direct intentional breathing space between complete spoken thoughts; the final segment may include a short motivated ending hold. Default remains 200 ms between segments and zero at the end. This is added silence, not emotion synthesis, and does not remove the provider's own pauses. Estimate includes those durations, synthesis reuses unchanged segment WAVs, and the combined timeline records exact samples. Review actual joins and avoid redundant or excessive silence; let the ending image and sound resolve. Do not add pauses merely to reach a duration target.


Once the locale is chosen, inspect doctor.py JSON or preferences.py resolve --check for the actual available, timing-capable routes and their installed voice options. Mithi has ten published candidates (five male, five female) in the five packaged locales; the pinned bundle and probe determine which can actually be offered. The registry records the publisher's voice-category metadata, not a promise of accent, personality, emotion or performance. Do not infer gender from names or invent availability/quality. Keep previously exercised and candidate routes distinct. See the [publisher model card](https://huggingface.co/Oomni/mithi-v2-flash#voices).

For a new guided production, ask the owner to choose before script length is locked and before full narration. If an exact compatible voice was already requested or saved, use it; offer change if the owner asks. Show every verified installed choice grouped by male, female or unknown category, using display name, exact provider/voice ID and technical status. Offer Auto (agent recommendation), and optionally ask which group or shortlist to audition. The owner can choose a named voice immediately, or ask for samples. If no member of a requested group is installed, say so and offer actual alternatives. Do not silently substitute. Do not reopen an already approved narrator on resume unless asked. In autonomous mode or explicit delegation, choose from the installed timing-capable routes and explain why; do not block for routine decisions. For checkpoint mode offer selection at the existing setup checkpoint when the owner has not specified a route.

Generate comparable short real WAV auditions in the requested locale on request (or offer a small balanced shortlist by default for guided setup). Use one identical, naturally spoken, locale-appropriate sample sentence for each candidate, containing useful narration rhythm and a complete ending. Run sequentially, normally start with two total suitable choices; provide further samples when requested or when actual listening reveals a meaningful need. Use the existing provider interface and discovered runtime file, not a new TTS engine or a full project narration run:

```
python scripts/narration/narrate.py synth --project <audition-workspace> --provider <provider> --locale <locale> --voice <voice> --runtime <runtime.json> --text-file <utf8-sample.txt> --id <unique-id> --out-dir auditions
```

Use a separate writable audition workspace outside the installed skill and outside active production artifacts, retain the WAV, matching timeline and sidecars, and validate with narrate.py validate. Do not mark project stages complete or change project preferences during an audition. Only expose actual playable WAV paths/links supported by the host; if playback is unavailable, provide the local file paths and explicitly say so. Present the measured sample duration and status, report failed candidates honestly, and allow the owner to listen before selecting. A probe or successful audition is not general voice qualification.

After explicit selection (or delegation), resolve the exact provider/voice with preferences.py resolve --check and retain the full effective configuration in the existing project ledger. For dialogue, choose stable distinct voices per genuine speaking role and offer auditions if requested. Do not silently save the choice for future projects; use preferences.py set only on explicit request. When changing a voice in a resumed project, preserve the old audio/evidence, recheck script duration and reconfigure through the existing workflow; regenerate only affected stages. Do not invalidate approved narration solely because the menu changed.

For a selected route without a measured rate for the requested locale, use the actual audition's letters/marks count divided by its measured duration as a rough local estimate, with the planned segment joins added; record the sample text, rate, duration and uncertainty in the existing story-role map. If no audition exists, run a short separate trial before finalizing the script. Do not use another language's measured voice rate, claim a benchmark from one sentence, alter the packaged rate table, or synthesize the full narration before script approval. Actual full narration duration always decides.

## Narration stage (script → narration, recorded in the project ledger)

```
python scripts/narration/stage.py validate <project> [--script script/script.json]
python scripts/narration/stage.py run <project> --runtime <provider>=<runtime.json> [--script script/script.json]
       [--tolerance 0.10] [--max-attempts 3] [--gap-ms 200] [--accept-deviation "<reason>"]
```

Before estimating or validating the script, resolve an explicit compatible provider and voice from the verified locale/runtime choices and apply the effective configuration to the project; retain explicit user preferences. `auto` is appropriate during discovery but not at `stage.py validate`. See [duration control](narrative.md#duration-control). Full narration synthesis is not necessary for selection; optional short auditions are described above.

**Script artifact** (`video-creator.script` v1, the output of the ledger's `script` stage):

```json
{"schema": "video-creator.script", "version": 1, "locale": "hi-IN",
 "segments": [{"id": "s1", "role": "hook", "text": "...", "claims": ["c1"]}]}
```

- **Segments:** IDs are stable and unique. `role` is one of hook, context, mechanism, contrast, example, transition or resolution. `claims` must exist in the research stage's claims file.
- **Provider limits:** segment-length limits come from the chosen provider's registry entry (`segment_limits`, for example Kokoro's 300 characters per segment). They are not universal rules.

**What `run` does:**

1. **Checks before synthesis.** It requires the script to be a verified output of the completed script stage. Locale, provider, voice and target duration come from the project configuration; `auto` provider or voice fails with `decision-required`, so the owner selects one in guided setup or the agent chooses one when delegated, then reconfigures. The script is validated.
2. **Builds the narration.** Each segment is synthesized through the provider interface. Segments are named `<id>-<content hash>`, so unchanged, still-valid segments are reused. A corrupted segment is moved aside as `*.corrupt-<time>` (never deleted) and synthesized again. The segments are then combined.
3. **Measures and records.** It measures the duration against `duration_seconds`, writes `narration/narration-evidence.json` and `duration-history.json`, and updates the ledger: `complete` when in tolerance with every word mapped, otherwise `fail` with a reason.
4. **Off target.** The stage fails with `revision_hints` naming the segments to shorten or expand. The agent revises the script and re-completes the script stage. Voice speed is never changed. After `--max-attempts` the reason becomes `unresolved-duration-deviation`; only an explicit `--accept-deviation "<reason>"` completes the stage anyway, and that is recorded.
5. **Single runner.** `narration/.runner.lock` records the runner and its active synthesis process. A resume refuses (`synthesis-active`) while either is alive, and a stale lock is recovered.

Changing `duration_seconds` invalidates the script stage as well as narration, because scripts are written to a duration. Re-confirm the script, then run again.

## Listening rejection and correction

P08.6: the existing stage.py validate command returns a bounded pronunciation_risks advisory, with segment IDs and exact original tokens/offsets for uppercase acronyms, numeric expressions, units/symbols and compound separators. Review only the consequential risks before full synthesis; test ambiguous pronunciation with a short original local audition if needed. An acronym may be spoken as a word or letter-by-letter depending on its meaning; do not blindly expand it. Use natural locale-appropriate spoken wording, including explicit number/unit wording when necessary, and preserve factual meaning. Captions follow the actual authored speech in the existing pipeline; do not silently substitute a different caption string. This scan is not a phonemizer or a listening check. The runner now refuses incomplete word/phrase mapping at the individual segment, identifies the affected text and retains the rejected candidate. A retry with identical unmapped text refuses rather than synthesizing the same failed candidate again; revise and re-complete only the affected script segment, then reuse valid unchanged segments. Combined-cache identity includes segment timeline hashes as well as WAV hashes so changed alignment is not hidden by unchanged audio. No invented timing, speed changes or new provider.

P08.9.7B.3: stage validation now includes a provider-specific speech_preflight result. Mithi whitespace-separated punctuation, symbols or isolated combining marks without a letter or number cannot form timed lexical words; validation and run refuse them before loading the synthesis runtime. Attach punctuation appropriately or author the intended spoken expression in the requested language. Numeric ranges, dates, units and abbreviations still need semantic editorial decisions; do not automatically expand them or infer pronunciation. The native mapper accepts equivalent Unicode decimal glyphs without changing the original label or offsets, but rejects changed digits, invented spoken expansions and nonlexical model words. The failure message exposes the retained provider mapping rejection when available. No estimated timings, automatic text substitutions, or changes to good cached audio are introduced. These checks are not a guarantee of live model pronunciation or alignment.

A technical pass is not a listening pass. Review the current combined narration and the suspect source segments, with particular attention to sentence onsets, endings, joins, pronunciation and the final payoff. If playback is unavailable, report it; never infer audibility from PCM levels or say listening occurred just because analysis ran. If the listener rejects a passage, identify it from the feedback and inspect the relevant artifacts; distinguish a segment boundary discontinuity, a defect within speech, and an editorial or prosodic problem. Preserve the rejected candidate and its evidence. Do not continue to creative planning on a known material listening defect in any mode. In autonomous mode investigate and repair it directly using the available listening/analysis tools, preserving verified evidence and documenting actual limitations.

For an unnatural or incomplete ending or awkward phrasing, make a targeted revision of the spoken text using the existing script workflow, with short complete natural sentences and a clear final answer. Preserve verified meaning, conditions and visual continuity. Re-estimate and revalidate the revised script and rerun narration; unchanged valid segments are reused within the same output revision. A deterministic rerun of identical text and route is not a different candidate. If text revision does not resolve the actual problem, evaluate another installed compatible voice when appropriate with explicit configuration and actual listening; preserve a consistent narrator rather than switching voice for one sentence. Do not hide a defect with music, delete samples, fabricate word timings, stretch speech, or overwrite a pinned WAV. A very short edge ramp can remove a discontinuity at digital silence but cannot restore a clipped word or fix internal vocoder artifacts. Report what was actually changed and what is still uncertain. Keep attempts bounded using the execution-control correction budget. Re-review the corrected combined audio yourself in autonomous mode and proceed once the applicable review passes; request renewed owner listening approval only at an explicitly guided listening checkpoint. If actual listening is unavailable, distinguish that from a detected or unresolved essential defect; report the unreviewed human listening status and do not fabricate a pass.

## Commands

```
python scripts/narration/narrate.py providers
python scripts/narration/narrate.py synth --project <dir> --provider <name> --locale <bcp47> --voice <id> \
    --runtime <runtime.json> --text-file <utf8.txt> --id <segment> --out-dir narration/segments
python scripts/narration/narrate.py combine --project <dir> --id <name> --gap-ms 200 \
    --out-wav narration/narration.wav --out-timeline narration/narration.timeline.json A=narration/segments/A.timeline.json ...
python scripts/narration/narrate.py validate --project <dir> <timeline.json> ...
```

- **Runtime JSON:** lives **outside** the Skill package: `{"python": "<provider environment interpreter>", "model": "<path>", "voices": "<path>"}`.
  - **Discovery (P026.3):** `--runtime <provider>=<file>` wins. Otherwise `doctor.py` and `stage.py` check exactly one file, `<runtime dir>/<provider>.json`, where the runtime directory is `$VC_RUNTIMES` or `<APPDATA | XDG_CONFIG_HOME | ~/.config>/video-creator/runtimes`. Nothing is scanned.
  - A missing file is reported with the exact path expected.
  - Paths inside the package are rejected, and nothing is downloaded.
  - Tested versions are in [tested configurations](tested-configurations.md).
- **Explicit failures:** `unsupported-provider`, `provider-not-packaged`, `unsupported-locale`, `unsupported-voice`, `script-mismatch`, `invalid-text`, `missing-runtime` or `provider-failed`. Nothing falls back to another provider, voice or language.
- **Text:** UTF-8, read with whitespace collapsed and otherwise unchanged. No Unicode normalization, so the author's exact characters and pronunciation boundaries are kept.
- **No overwriting:** an existing segment WAV is never overwritten. Timings always belong to the exact WAV that the same run produced.

## Provider contract

**Input** (one segment): text, locale, voice, segment ID, project-relative output folder, runtime paths.

**Output**, all inside the project:
- `<id>.wav`: mono PCM16.
- `<id>.timeline.json`: version 1, `unit: sample`.

The timeline has the following fields; `scripts/narration/timeline.py` enforces them.
- `run_id`, and `validation: unreviewed`.
- `timing: {method, provider}`. The method is, for example, `native_durations` or `forced_alignment`.
- `audio: {path, sha256, sample_rate, sample_count}`.
- `text: {display, speech}`.
- **Word** and **phrase** records, each with integer sample `start` and `end`, a `source` and a Unicode `text_ref`. A word that can't be mapped keeps `start`/`end` set to `null` with `source: null`. Never estimate it silently.
- Optional `pause` records.

**Provider-specific evidence** goes in sidecar files and is **not** part of the contract. Kokoro, for example, writes phoneme durations (`<id>.raw-duration.json`, `<id>.native.timeline.json`) and mapping diagnostics (`<id>.mapping.json`). Other providers never have to produce Kokoro's phoneme or duration formats.

**Downstream tools** consume only the contract fields: the segment combiner, the renderer and the caption tools. Combining keeps each segment's ID, run ID, source hashes and review status, and offsets every record by whole samples.

## Providers

| Provider | Locales | Timing | Status |
|---|---|---|---|
| `kokoro-onnx` (`hf_alpha`) | hi-IN | Native phoneme durations from the same inference call, mapped to words and phrases with full-context eSpeak separators | Experimentally validated. Timings are model-predicted, **not** acoustically verified. Native listening and human timing review pending |
| `mithi` (te-IN `ahana`, kn-IN `vaidehi`, ta-IN `malini`, en-IN `anirban`, hi-IN `charvi`) | te-IN, kn-IN, ta-IN, en-IN, hi-IN | Native token durations from the same inference (exact sample edges; 600 samples per duration unit at 24 kHz), mapped to words through the model's own token-to-word ownership, then joined into phrases (`providers/mithi_mapping.py`) | Synthesis and word/phrase timing technically validated per locale (te-IN P015.2B; kn-IN, ta-IN, en-IN and hi-IN on one sample each in P016). English apostrophe contractions use group reconciliation (see [en-IN](locales/en-IN.md)). Timings are model-predicted, **not** acoustically verified. Native listening and word-boundary review pending |

### Provider runtimes

The runtime JSON lives outside the package. Its `kind` must match the registry entry's `runtime`, or the request fails with `invalid-runtime`:

- **Kokoro (`python-environment`):** `{"python": <interpreter>, "model": <file>, "voices": <file>}`.
- **Mithi (`wsl-python-environment`):** `{"kind": "wsl", "distro": "Ubuntu-24.04", "python": <Linux interpreter inside the distribution>, "model": <Windows path to the pinned model folder>}`.

Mithi runs on CPU inside WSL2 because Windows Application Control blocks a native dependency on this host (see `docs/history/experiments/E03-P005.2-mithi.md` in the source repository; not part of the installed package).
- The model folder is hash-checked against `providers/mithi-v2-flash.manifest.json` before every synthesis.
- Synthesis is refused below 1 GiB of available memory.
- Text must fit in one model piece (at most 400 phonemes); longer text is rejected rather than split.
- The provider writes `<id>.raw-duration.json` with the model revision and file hashes, voice, seed, runtime versions, phonemes, token IDs, durations, the model's own word split, load and synthesis seconds, peak RSS, peak sample and full-scale sample count.
- With the pinned seed, synthesis is deterministic: a repeated run gave identical audio and durations. Re-running identical text is not an independent attempt to improve prosody.
- Current Mithi word mapping compares words case-insensitively (Unicode NFC, `casefold`), so an all-caps acronym in the script ("NASA") maps to the model's lowercased token while the caption keeps the script spelling and measured sample offsets are unchanged. A genuinely different word is still rejected. Kokoro maps by phoneme prefixes and was not affected.
- Newly synthesized Mithi segments receive a raised-cosine ramp of at most 5 ms at each edge before PCM conversion; sample count, interior waveform and native timing stay unchanged. Raw-duration evidence records the conditioning revision and edge values. The Mithi cache key includes the revision, so earlier unconditioned segments are preserved but not reused by a new narration run. The combined WAV remains byte-exact to the resulting segment WAVs. This addresses abrupt silence boundaries only, not interior glitches, missing speech or natural delivery.
- **Word timing policy:**
  - A word spans its first to last phoneme token.
  - Space, punctuation, breath and BOS/EOS tokens are never word time; they become `pause` records.
  - A text word must equal one or more consecutive model words, compared on Unicode NFC case-folded letters, marks and digits only; supported apostrophe reconciliation preserves the original text. A hyphenated word may span several model words.
  - Any mismatch is rejected (codes such as `word-mismatch`, `non-contiguous-word`, `orphan-phoneme`, `duration-sample-mismatch`), and the reason goes to `<id>.mapping.json`. The words then stay `null`, so the narration stage refuses the segment. Nothing is estimated.

## Adding a locale or provider

1. Add a registry entry declaring the locales, voices, script ranges, timing method and status.
2. Add an implementation that reads the JSON request on stdin and writes the contract outputs.
3. Add a locale reference file covering writing, pronunciation, alignment, typography and captions.

Don't edit the workflow or the downstream tools. Record a provider's status as experimental until listening and timing evidence exist.

## Multi-speaker dialogue (P035.1)

Optional script v1 `speakers` maps stable project-local IDs to explicit `{provider,voice}` routes. Every segment must name its declared `speaker` when this map exists (at least two segments). For example, a Hindi script can use `{"speakers":{"guide":{"provider":"kokoro-onnx","voice":"hf_alpha"},"visitor":{"provider":"mithi","voice":"charvi"}}}` and alternate segment `speaker` values. Keep the same IDs and routes throughout a production; reuse them explicitly in future scripts for recurring characters. The project locale and explicit default configuration remain required; all dialogue routes use that locale. Distinct speaker IDs must use distinct registered routes. All five target locales now expose additional Mithi candidate voices from the same installed model. Prefer the already technically exercised default for narration, select distinct candidates only if doctor reports their presence in the installed pinned bundle, and verify actual synthesis, timing and listening. Candidate availability and quality have not been established by this registry change; no model or voice downloads are authorized. Runtime discovery checks every used provider before synthesis, and provider-specific limits apply per segment. Segment caching uses text, locale, provider and voice as before.

The existing combiner remains sample-exact and refuses different sample rates/locales (no resampling or overlapping speech). `narration-evidence.json` records speaker assignments, each segment's route, and `speaker_turns` with segment ID, speaker, provider, voice, locale and start/end samples plus `speaker_turn_sample_rate`. These are complete segment audio windows including provider-internal pauses, not acoustically verified word or mouth timing. Use combined timeline records and the matching speaker turns for later performance synchronization. The evidence belongs to the completed narration stage; do not reuse stale assignments. Legacy single-route scripts are unchanged. Cross-project voice identity is author-pinned, not a new persistent voice registry. Native listening, cross-provider join quality and real synthesis require an actual runtime benchmark; no automatic voice cloning, language substitution, mixing or lip-sync is introduced.

## Scene-first cast selection

Use multi-speaker script v1 for foreground turns whenever conversation serves the story. For example in Kannada, after checking actual installed voice metadata, keep the narrator on mithi/vaidehi and choose mithi/anirban and mithi/satvik for distinct characters if present. Every spoken segment includes its speaker ID; do not include speaker names or stage directions in spoken text. A single installed provider can serve several voices sequentially, with no parallel model loading. Cross-provider turns remain supported only at compatible locale/sample rate. For voices without measured duration estimates, use conservative planning and measured actual synthesis; do not invent duration rates. A missing candidate or failed synthesis is a real blocker for required dialogue, not license to reuse the same voice. If another available distinct route is appropriate and no explicit voice was requested, choose it before finalizing the cast and record the choice. Offscreen narration can have its own voice. Overlapping background dialogue uses the spatial sound workflow; it is not part of the sequential main speech combiner.

## Adaptive Hybrid editorial casting

The existing script v1 supports 1–16 speaker IDs, not a two-person limit. Actual distinct supported installed routes constrain the number; do not promise 16 available voices. Use three or more only when editorially useful, e.g. narrator, explanatory question voice and attributed quote reader. Assign each role a distinct actual route in speakers; record role intent in story-role-map.md (not extra fields inside the strict route object). A quoted statement is read verbatim with attribution and a clear reading/reconstruction disclosure where needed; never impersonate a named person, invent witness testimony or pretend a synthetic expert is a real source. Keep one locale per production, measured speaker turns, actual voice synthesis and listening checks. All groups use one combined audio/timeline, not separate per-style narration. No new voices or downloads.

## Production audio-envelope character activity

When an original scene depicts speaking characters and measured phonemes are unavailable, use the actual combined narration and speaker identities, never invented syllable or mouth timing. After the narration stage passes, run:

```text
python scripts/audio/production_vocal_activity.py --project <project> --out visual/vocal-activity.json
```

The output folder must already exist inside the initialized project; use a new output filename for a revision. The adapter reads the actual narration-evidence.json, resolves its combined timeline and WAV, checks the run ID, audio hash, sample rate, segment IDs, speaker/voice routes, and exact sample boundaries against the combined segment metadata. It emits per-turn 20 ms RMS envelopes with source hashes. It supports explicitly declared multi-speaker narration (up to 16 identities and 300 seconds), not an unlabelled single-speaker fallback. No TTS calls, new assets, models or external services.

For a Paper scene, load the generated project-local JSON into the project's authored and hash-pinned topic source (or an assembled local source module). Check the recorded timeline and narration-evidence hashes against the current files before assembly, and rebuild after any narration change. Use one `paperConstruction.vocalEnvelope(track)` function per measured track. Group tracks by their actual speaker ID, then supply a per-character `vocalActivity(t)` callback returning the active track's amplitude (zero outside its measured interval). Use actual resolved conversation turn times, and never use another actor's track. The Paper conversation helper prioritizes measured phoneme curves when present. For other native styles use only their supported motion APIs. This is approximate jaw activity, not phoneme-based lip-sync, acoustic speech review, or proof of realistic performance. Keep the ordinary preview and human gates.

Development checks: `python scripts/tests/test_production_vocal_activity.py` creates temporary synthetic PCM only. No test media is bundled or retained.

## TP2-D.1–D.3 foundation
Mithi now validates the original text against its actual frontend word split and group count before acoustic inference. A lexical mismatch preserves a mapping rejection diagnostic without writing a WAV. Case-folded NFC and equivalent decimal glyph matching retain original labels and offsets; no inferred pronunciation, number expansion or timing. The same ownership plan is validated again against the captured native token durations, including out-of-range owner rejection. The provider also supports an internal bounded batch JSON request (`batch`: 1–8 ordinary provider requests, unique IDs, same model/project), loading the verified CPU engine once and processing sequentially with memory checks. Each segment retains its own WAV, native duration evidence and timeline; failures stop further synthesis and preserve earlier files. The ordinary stage/front-end continues to use single requests until batch integration and real model equivalence are qualified. No speed claim.

## TP2-D.4–D.5: bounded onset repair candidates and dialogue clock

Run `python scripts/narration/onset_repair.py --project P --timeline narration/segments/ID.timeline.json` to inspect a single mapped Mithi segment for a strong isolated burst within its first 12.5 ms, with a quiet following 25 ms and a measured speech guard. `--out-dir narration/repair-ID` creates a separate candidate WAV, unchanged sample-count/word/phrase clock, rebound timeline hash and repair evidence; original files and ledger are never edited. Use actual listening before adopting any candidate through an explicit project revision and regenerate dependent artifacts. This is not automatic repair, broad denoising or proof that model-predicted silence contains no speech. Sustained noise and insufficient guard are not repaired. Dialogue turns now reject noninteger, nonpositive, overlapping or out-of-range sample intervals; existing speaker identity/route and vocal activity contracts remain unchanged.

TP2-D opt-in batch front end: `python scripts/narration/narrate.py batch --project P --provider mithi --locale en-IN --voice charvi --runtime RUNTIME.json --out-dir narration/segments --batch-file BATCH.json`. BATCH.json is an ordered array of 1–8 `{id,text_file}` rows, same explicit route. All outputs independently validate against original text, hashes and run identity. Incomplete batches fail and retain existing segment files. Automatic production batching remains disabled until real-model equivalence and performance qualification.


## O05 production synthesis grouping

Use ordinary stage.py run. Contiguous missing Mithi segments with exactly the same locale/provider/voice use the existing native batch command (up to eight per process); this is a provider resource boundary, not a film budget. A cached segment, different route, rejected candidate or batch boundary ends the group. The same original text inputs, individual WAVs, measured word/phrase sidecars, edge conditioning, exact segment identities and final combination are retained. A provider failure stops the group and stage, retains earlier artifacts and exposes the actual failing segment and any mapping rejection available. On resume validated successful segment files are reused; do not delete them or rerun the whole script for a local lexical defect. No automatic text changes. Where a mixed apostrophe/compound expression causes native ownership rejection, inspect the retained exact mapping reason and author the smallest natural, fact-preserving wording change; do not remove every apostrophe or hyphen from otherwise valid speech. Existing frontend checks the actual model's word/group ownership before acoustic inference; static lexical checks cannot predict every provider split. The stage verifies every actual segment, measured timing, authored pauses and duration. Use --single-segments for a necessary isolated synthesis diagnostic or if actual listening establishes a performance reason to avoid batching. Both paths must meet the same review and technical standards. Narration evidence reports synthesis process count and batch sizes for a successful run; these are not model-credit or audio-quality measurements.


## RC.30.26 duration boundary

For newly initialized hardening-policy projects the measured duration may exceed nominal tolerance by at most one output frame, capped at 50 milliseconds. Evidence records nominal versus accepted tolerance and slack; actual audio, words, captions and frame clock remain unchanged. Larger differences still require genuine editorial revision or explicit deviation acceptance.

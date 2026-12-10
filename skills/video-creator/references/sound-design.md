# Sound design and mixing

## Real-world sound before procedural fallback

For each important audible physical event or sustained setting, identify the actual source, material, motion and listener viewpoint. Attempt authorized free acquisition of fitting reusable recordings when feasible; note concrete search/source and rights or availability results in the existing sound plan. Use procedural substitutes only where suitable or when a recorded source cannot be acquired, with the reason stated. Reconcile planned ambience and sound events against the actual mix specification; retain source rights and hashes for recordings. No new report or required sound count.

**Narration comes first.** Music and effects support comprehension and never compete with speech.

For short-form films, make the first audible moment support the actual subject or hook; avoid an obligatory intro sting or dead air that delays the question. Let the final spoken answer complete naturally, then resolve environment, music and any signature with a short intentional tail within the measured video. Inspect the actual mixed opening and ending for clipped words, clicks, abrupt truncation or a generic outro overwhelming the payoff. Do not force sound into a purposeful silence or vacuum, or introduce a new sound pack solely for branding.

## Environment sets (RC.21)

When no rights-cleared recording is available, choose only matching procedural sources via [O09 demand preparation](#o09-demand-driven-audio-preparation), or the legacy generator with `--ambience-seconds N --environment SET --only NAME ...`. Available environment sets (provenance retains environment, diegetic flag and note):

| Set | Files |
|---|---|
| kitchen | room tone, gas burner, simmer, steam hiss, pressure-cooker whistle, lid clink |
| railway | welded-rail rolling, jointed-rail clacks, trackside wind, flange squeal |
| airport | apron rumble, turbofan idle whine, fuel-truck pump |
| water | flowing channel, water-wheel paddles |
| interior | ventilation, fan motor, indistinct distant activity texture |
| street | distant road rumble, passing road-noise envelope |
| space | a non-diegetic drone bed only — sound does not travel through vacuum |

P08.3 adds local material approximations for carpet/gravel steps, page turns, door closure, key taps and latch clicks through the existing `--foley` switch. Generate only appropriate assets with `--only`; for example, `--ambience-seconds 12 --environment interior --foley --only ventilation key-tap page-turn` generates three selected sources and their existing hash-bound manifest, not an automatic scene soundtrack. Generate separate project-local asset directories when different lengths or settings are needed, and preserve all actual asset entries and paths in the mix manifest. These signals are synthetic approximations, not real recordings; distant-activity is noise texture, not convincing conversation or actual crowd speech. No mandatory download or sound inventory.

If host permission prevents searching or acquiring recordings, respect it and continue with authorized original local synthesis for suitable sources instead of dropping the entire environment. Reconcile the actual selected beds and Foley with the sound plan. Do not substitute a generic pad or an unrelated pop for a planned audible world. If synthesis is inadequate or actual listening unavailable, disclose the limitation rather than certifying realism.

For existing scene-event compiler ambience entries, use `"shots":["first-shot","next-shot"]` instead of `"shot":"first-shot"` only when the same source continues across those ordered contiguous shots. Supply an authored `why`, a source long enough for the entire interval, and optional relative position keys on that continuous interval. The compiler emits one existing mixer ambience track with outer fades only, preserving source phase and avoiding repeated restarts at cuts. Noncontiguous, reversed, repeated or unknown shot IDs refuse. For separate environments or source state changes choose appropriate separate tracks. No automatic environment choice or sound at every cut.

These are approximations, not recordings: listen to them in the mix and replace them with real recordings when you can. Map each sound to something visible; do not default to whooshes or pops between shots.

## Decisions (yours)

- **Music:** choose whether to use it, its mood and its level. Prefer a quiet bed that is ducked under speech. If no licensed or original music is available, leave it out and say so.
- **Effects:** choose scene-specific diegetic sources first: actual contact, material, motion, machinery, environment and other meaningful sounds. Non-diegetic transitions/reveals are optional, never substitutes for a physical event. Keep small editorial taps at least 20 dB below speech; stage significant physical events according to the listening viewpoint and speech priority, with existing separation/peak checks. Do not shift real contact to avoid a spoken word.
- **Shape:** fade the bed in at the opening, fade it out at the end, and keep an optional subtle resolve cue.

## Direct the real-world soundscape

A believable 2D world should sound like its actual setting, objects and actions. For default reality stories the agent is the sound director, not a user-operated effects selector. Read the resolved creative plan, measured narration, current topic source and actual rendered preview (including contact and sustained-motion intervals). In the existing sound plan identify each meaningful audible source, its material or mechanism, location, onset, duration, variation with actual motion/state, viewpoint and transition. Distinguish environmental ambience, foreground Foley, sustained moving sources, speech, music and intentional silence. The list follows the content, not a fixed inventory or mandatory sound at every cue. SFX density controls optional editorial accents, not meaningful diegetic sound or sustained ambience; respect an explicit owner instruction to omit sound. For each consequential real-world source, try a targeted authorized search and acquisition before selecting a substitute. In the existing sound plan retain concise actual search/rights/access outcome, selected asset and exact rationale for any fallback. No obligatory music bed; an outdoor scene with no matching ambience or motion sound needs a specific creative justification or correction, not a default pad.

- **Select the right acoustic identity:** a fracture differs from a metal impact; glass fragments differ from a single chime; tires and engines differ by vehicle, speed and surface; footsteps differ by footwear/surface; a door includes the relevant latch/hinge/contact. These are examples of source reasoning, not stock sound recipes. Do not assign pop/whoosh/chime to an unrelated physical action. Avoid generic room-tone/wind/pad as a universal bed, irrelevant effects, repeated identical transients where meaningful variations are audible, or decorative noise.
- **Acquire appropriate actual recordings:** use the host's authorized public search/browser access to find genuinely matching, free-to-use recordings for the intended distribution, preferring public-domain/CC0 or permissively attributed recordings with verified terms (including commercial use and editing as needed). Inspect the actual asset page, listen when available, check the creator, license/version, source and attribution/other obligations. No paid libraries, required subscriptions, access bypass, mass downloading, unlicensed media ripping or fabricated licenses. Download only the necessary authorized files into the current project; retain the original source bytes, source page/license evidence, exact original hash, edited asset hash and documented trim/conversion. Verify rights for each item rather than assuming a website's entire catalog is free. If authenticity or rights cannot be established, do not use it. Do not present a library recording used in an illustrative reconstruction as actual incident audio.
- **Edit for the actual action:** use existing local FFmpeg tools to extract the appropriate excerpt into a project-owned WAV (retain originals; no automatic source separation or generated-audio model). Inspect onset and tail; trim pre-roll to align the audible event, preserve the relevant decay, avoid cut clicks and inappropriate pitch/time distortion. Use short fades for continuous layers; do not normalize blindly. Use original verified recordings or authorized original Foley when feasible; use a carefully designed and honestly identified procedural approximation only where a matching recording is unavailable and the result is suitable. If an essential natural sound cannot be produced/verified, repair the treatment or report the remaining limitation; omit nonessential sounds rather than inserting misleading substitutes. Never claim listening occurred when unavailable.
- **Synchronize the actual world:** for generated contact events select an explicit matching asset per event ID in scene-event mode (see below), with action/material checked against actual render evidence. For other visible onsets use the existing Foley mix contract with exact narration-clock samples, current render evidence hash and actual observed time. For sustained movement (a passing vehicle, operating machine, flowing water) author ambience/source intervals over the actual operating period, with appropriate changes of sound excerpt, gain, pan and distance driven by scene/listener positions. The existing spatial mixer supports relative pan/distance keys, not automatic engine RPM, Doppler, occlusion acoustics or 3D sound. Use appropriate recorded variants for materially different states or author appropriate local excerpts; never represent a stopped object with a continuously accelerating engine. Carry continuous location sounds across cuts using a single sustained track where appropriate; shift/fade listening perspective when the scene changes. Verify source coverage, no accidental loops or gaps, and actual visual/sound alignment.
- **Direct narration and score together:** follow [storytelling performance](narration.md#storytelling-performance), keep dialogue meaningful, establish place and consequence with sound, use purposeful rests and restrained original or licensed music whose intensity and transitions serve the story. No obligatory music pad or whoosh at every cut. Ensure foreground sounds have room in natural speech gaps; do not drown narration or move an event off its visible contact.
- **Review the actual audiovisual result:** listen to candidate sounds and representative mixed windows, then the complete output if supported. Compare event onsets, material identity, motion/level changes, environment transitions, repeated sound, clarity and music against the current visible scene; repair wrong source selection, trimming, timing, placement or gain rather than certifying technical loudness. Use the existing preflight, mixer, sync and QA, record actual listening limitations and do not invent subjective acceptance. No new user checkpoint, sound model or objective realism score.

## Editorial truth and action-driven sound

Read the actual implemented scene state as well as the plan; place effects on real visible events, not simply every narration cue. If a planned contact/scan/filter did not happen on screen, correct the animation or remove its misleading effect. Do not use triumphant chimes, official-sounding confirmations or other cues implying certainty beyond the evidence; distinguish provisional evidence from final confirmation. Use one narrator or motivated sequential dialogue according to the content, and appropriate listening perspective. An abstract non-diegetic music bed is acceptable, but do not present space ambience or synthesized reconstruction sounds as recordings of real events. Preserve the existing loudness, mix and provenance checks and human listening requirements.

## Assets and provenance

Use only assets with known rights: original procedural audio generated with FFmpeg, or licensed files whose license and source appear in the asset manifest. The mixer refuses any file whose hash is not in the manifest. For externally sourced recordings add the optional recording metadata below to the existing asset entry (the values shown are field descriptions, not usable evidence):

- file, kind (foley/ambience/music/sfx), seconds (actual duration), sha256 (actual edited/used file hash), license (actual license name/version).
- recording: {title, creator, source_url, license_url, rights_basis, original_sha256, edits}. Use the actual asset page and license URL, verified rights basis, original file SHA-256, and concise exact edits or 'none'. These fields are required when recording metadata is present. Keep original and evidence in the project. The mixer carries this metadata into its provenance and canonical QA; the existing publication builder includes recorded-audio credits in each platform copy and a separate audio-credits.txt. This is declared provenance, not legal verification. Fulfill all applicable license conditions and identify other necessary credits/disclosures in publication metadata. Do not omit recording metadata to evade attribution.

Do not relabel procedural or generated recordings as real-world recordings.

## Tools (packaged)

Every path in a spec is relative to the spec file. Outputs and generated assets must live in the project, **outside** the Skill package. Existing outputs are kept unless you pass `--overwrite`.

```
python -I scripts/audio/prepare_assets.py PROJECT --request audio/demand.json --out audio/selected-assets-v1.json
# Legacy explicit selection, only when needed:
python scripts/audio/make_procedural_assets.py PROJECT/audio/assets --only metal-contact --foley
python -I scripts/audio/profile_audio.py <asset.wav> [--detailed] [--window-seconds 0.25]
python -I scripts/audio/analyze_mix.py <project>/audio/mix-spec.json [--intent <project>/audio/intent.json]
python scripts/audio/mix_audio.py <project>/audio/mix-spec.json [--overwrite]
python scripts/audio/mix_audio.py --check-sync <narration.wav> <mix.wav> [<bed.wav>]
```

## Scene-aware authoring and measured gain staging (P035.7)

Direct sound as part of the visual story, not as a fixed bed or a checklist of effects. Use the following workflow for narrated productions supported by the existing mixer. Music-led and silent production remain separate capabilities; do not manufacture narration to satisfy this mixer's contract.

### Author before mixing

- Read the resolved scene timeline, narration timing and actual action cues. For each meaningful scene, record its narrative purpose, listening viewpoint, intended foreground sound, supporting layers, transition, and any deliberate rest in a project-local sound plan. Speech remains the priority whenever present. An establishing scene may foreground environment; an action may warrant one synchronized effect; a reveal may benefit from music or quiet. Omit layers that have no purpose.
- Profile candidate source assets with `profile_audio.py`. Use basic profiling for gain staging and `--detailed` when frequency overlap, rests or dynamics need investigation. Reuse results only for the same asset SHA-256 and analysis settings. Store evidence outside the Skill package. Do not normalize original assets or change their provenance merely to make gain authoring convenient.
- For spatial ambience and Foley use the **mono-folded** source RMS. At constant distance, estimated stereo RMS = mono RMS + authored gain − 20 log10(distance) − 3.01 dB (average over both output channels). Derive a candidate gain from an explicitly chosen scene-relative level; respect the existing −80..0 dB spatial gain range. For moving positions consider nearest and farthest distances. These are whole-source estimates before fades, trim and master processing, not guaranteed scene levels. For music and legacy SFX use native measurements as a starting point and account for channel conversion, ducking and fades. Null RMS denotes digital silence, not 0 dBFS. LUFS, sample peak, true peak and RMS are distinct measurements.
- If a quiet asset cannot reach its intended contribution within allowed gain, reconsider distance only if the visual viewpoint supports it, reduce a competing score locally, choose another appropriate verified asset, or accept intentional subtlety. Do not bypass gain bounds, automatically boost source files, or apply arbitrary equalization. Author score notes, intensity, instrumentation and rests to support the intended foreground sound.
- Keep action timing derived from rendered scene state. Where a contact overlaps speech, consider omitting or lowering its sound; do not shift a physically meaningful cue simply to avoid a spoken word. Treat the existing conservative short-tap recommendation as authoring guidance, not a new numeric gate.

### Analyze, render, refine

Write the existing mix spec unchanged. Optionally supply a separate project-local intent JSON to the read-only preflight:

```json
{"speech": [[0.2, 2.4], [3.1, 5.0]], "background_rests": [[2.5, 3.0]]}
```

Times are absolute narration seconds; each array is ordered, nonoverlapping and within duration. Derive speech intervals from available timing evidence and record whether timing is estimated, model-generated or human-verified in the sound plan. A background rest means the **entire background** should be quiet, not just the score. Omit unknown interval categories; an empty array is an explicit declaration of no intervals.

Run `analyze_mix.py` before the first mix when background layers are present. Capture its stdout as project-local JSON using a UTF-8-safe method on the current shell. Inspect these report fields rather than treating preflight as a pass/fail score:

| Field | Editorial use |
| --- | --- |
| `layers[].estimated_rms_range_dbfs` | Compare candidate source contributions, including distance attenuation. |
| `layers[].speech_overlap_seconds` | Identify scheduled effects or beds coinciding with authored speech. |
| `pairs[].spectral_shape` | Compare normalized shapes over common approximate octave bands for layers scheduled together. |
| `maximum_scheduled_background_layers` | Locate possible congestion by inspecting scheduled intervals and pair overlaps. |
| `layers[].potential_background_rest_conflict` | Inspect scheduled material against full-background rest intent. |

Shape overlap is dimensionless (0–1), not a masking probability; a low-level sound can have high shape overlap. Bands are overlapping filters, not an additive energy partition. Whole-source profiles are not scene-specific stem measurements. Scheduled overlap includes silent portions; a score spanning the full film may correctly contain a rest. Missing timing intent means unknown overlap, not zero. Preflight validates some input contracts and provenance, not every mixer requirement. Its success does not replace mixer gates.

Render with the existing mixer, inspect its evidence and listen to the actual preview. Where evidence suggests a meaningful conflict, compare relevant isolated stems or short scene excerpts; distinguish source-level, authored gain, spatial attenuation, score composition and mix processing causes. Make evidence-based corrections within the existing execution-control budget, preserve prior candidates and record the reason, changed sources/parameters and comparative measurements. Do not treat a wrong sound source as a gain-only defect. Stop and report unresolved critical failures. Do not repeatedly render to chase arbitrary ambience levels.

Keep the sound plan, intent if used, preflight report, mix evidence and revision rationale with the project's sound-stage artifacts under the existing ledger. Narration-only production may skip background analysis and record why. Do not claim artistic quality, intelligibility, native pronunciation or publication readiness from automated measurements; review actual audio and meaningful contact timing, and retain the required human review gate.

## Mix spec

```json
{
  "narration": "../narration/narration.wav",
  "manifest": "assets/assets-manifest.json",
  "music": {"file": "assets/music-pad.wav", "gain_db": 2, "fade_in": 1.5, "fade_out": 2.5,
            "duck": {"threshold": 0.03, "ratio": 8, "attack_ms": 30, "release_ms": 600}},
  "sfx": [{"file": "assets/pop.wav", "at": 4.375, "gain_db": -22, "why": "reveal"}],
  "loudness": {"integrated_lufs": -16, "true_peak_db": -1.5},
  "intelligibility_min_lu": 12,
  "output": "mix.wav",
  "video": {"input": "../renders/preview/video.mp4", "output": "../renders/preview/video-mixed.mp4"}
}
```

- **Optional sections:** `music`, `sfx` and `video` are optional. Leave out `music` and `sfx` for a narration-only mix; it is still loudness-normalized, peak-limited and sync-checked.
- **Narration:** never altered, only mixed.
- **Provenance:** every music or effects file must match a manifest entry by SHA-256, and that entry must carry a license. Otherwise the mix is refused.
- **Outputs:** `<output>` (48 kHz stereo PCM16), `<output>.bed.wav` (music and effects only, used for validation), `<output>.evidence.json`, and the muxed MP4 when `video` is set. The video stream is copied, never re-encoded or truncated. If the render ends up to a frame after the narration, the audio tail is padded with silence.

## Checks (thresholds unchanged from P013)

The mixer refuses to report success unless all of these hold:

- Integrated loudness is within 1 LU of the target (default −16 LUFS).
- True peak is at or below the limit (default −1.5 dBTP).
- Speech is at least the minimum separation above the bed (default 12 LU).
- Narration sync, measured by subtracting the bed stem and cross-correlating the envelope with the narration: lag ≤ 2 ms and correlation ≥ 0.95.
- Duration equals the narration's.
- When muxing, the video stream is unchanged and the file fully decodes.

The limiter has latency compensation on (`latency=1`); without it P013 measured a 5 ms shift. The mix is measurement-equivalent across runs but **not bit-identical**, because the FFmpeg graph isn't bit-reproducible.

These are technical measurements. They do not establish human intelligibility or musical quality; a human listening check is still required.

For listener-relative positions and explicit material/event matching from shared scene state, use the optional [integrated scene craft](scene-craft.md#sound-design) helper. It emits mixer-compatible positions and Foley layout, not media or verified provenance. Verify actual source hashes, rights and audio through existing gates.

## Environmental ambience and spatial positioning (P035.3)

Select optional original beds through O09 demand preparation with the needed length per bed (0.1–600 seconds), or legacy `make_procedural_assets.py OUT --ambience-seconds N --only room-tone` if room tone is the chosen source. The synthetic room-tone, wind, rain and machine-hum assets have recorded hashes and commands, not realistic field-recording provenance. Choose only sources the scene needs.

Add an optional `ambience` list to the mix spec, e.g. `[{"file":"assets/wind.wav","start":0,"end":8,"gain_db":-24,"fade_in":0.3,"fade_out":0.5,"positions":[[0,-0.6,2],[4,0,1],[8,0.6,2]]}]`. Each source begins at its own audio sample zero. Start/end are absolute narration seconds rounded to 48 kHz samples; position keys are source-local seconds, pan (-1 left to +1 right), distance (relative units 1–100). First key must start at zero; keys interpolate linearly, last holds. Defaults: full duration, -24 dB, centered at distance 1, short fades. Sources are folded to mono, then equal-power panned and attenuated by inverse distance. No looping, resampling of narration beyond the existing mixer, propagation delay, Doppler, HRTF, reflections or automatic camera coupling. Author listener-relative positions from scene state; do not claim 3D acoustics. Sources must cover the requested interval and pass existing provenance checks. All ambience is included in the bed stem, separation, loudness and sync validation. Evidence records authored positions and sample intervals. Listening review remains mandatory.

## Action-synchronized Foley (P035.4)

Generate optional original one-shots through O09 demand preparation or legacy `make_procedural_assets.py OUT --foley --only NAME ...`. Original procedural sounds include: step-wood, step-stone, cloth-rustle, paper-rustle, wood-impact, metal-contact and gear-click. Choose appropriate sounds for the actual action and material; these are stylized synthetic sounds, not field recordings.

Derive events from the same pure scene state that drives animation (e.g. a foot changing from swing to planted, a grasp attachment transition, a mechanism crossing a tooth boundary). Use analytical boundaries when available; otherwise report sampling resolution and verify the visible contact. Do not trigger every planted frame or independently guess event timestamps. Export the action source hash and events into the mix spec, for example `{"foley":{"schema":"video-creator.foley","version":1,"source_sha256":"<64 hex characters>","sample_rate":24000,"events":[{"id":"step-1","sample":24001,"action":"foot plant","material":"wood","file":"assets/step-wood.wav","gain_db":-24,"pan":-0.3,"distance":1}]}}`. Up to 64 unique events per mix, nonnegative integer samples on the narration clock. Onsets round to the nearest 48 kHz output sample. Gain -80..0 dB, pan -1..1, distance 1..100. One-shots may overlap and are trimmed at narration end; repeated assets share a decoded input. Foley requires a hashed/licensed manifest entry of kind foley. Existing narration, loudness, sync and bed separation gates apply unchanged. Evidence records the supplied source hash and resolved events; the mixer validates hash syntax, not actual scene bytes or event causality. Verify source hash and action contact correspondence in the production review. No automatic collision detector, duration-dependent friction synthesis, or general-purpose event extractor is implemented. Listening and rendered contact synchronization remain review gates.

## Narrative-driven original score (P035.5)

When music serves the story, author an original score rather than always choosing the legacy pad. Use `python scripts/audio/compose_music.py <score.json> <new asset directory>`; no models or downloads. The score v1 contract is `{"schema":"video-creator.score","version":1,"seconds":12,"sections":[{"start":0,"end":12,"intent":"curiosity to discovery","intensity":0.4,"notes":[{"at":0,"duration":3,"instrument":"pad","midi":60,"velocity":0.5,"pan":0}]}]}`. Sections use absolute seconds, notes use section-local seconds. Sections must be ordered and nonoverlapping; gaps are silent. Choose original harmony, motif, bass, rhythm, rests and a resolved ending in response to the narrative; intent is descriptive, not an automatic emotion classifier. Four synthetic instruments (pad, bass, pluck, pulse), MIDI pitch 24–96, velocity/intensity 0–1, pan -1..1. Shape energy with notes, section intensity and envelopes. Bounds: 1–600 seconds, 64 sections, 4096 notes, 2400 summed note-seconds; one-second render blocks keep PCM working memory bounded. Output is stereo PCM16 at 48 kHz, deterministic on the same runtime, with copied source and hash-bearing manifest. Silent or clipped scores are refused; existing outputs never overwritten. Use a new asset directory for each revision. If also using ambience/Foley, use O09 demand preparation to generate the score and selected sources together or reference an existing verified score manifest without copying audio. Preserve hashes/licenses; the mixer matches hashes, not filenames. Use the existing music ducking, fade, loudness and intelligibility checks. The composer does not automatically infer musical intent, orchestrate, perform adaptive gain correction or guarantee aesthetic quality. Listen to the whole score with dialogue and correct weak transitions or masking within budget.

## Scene-first background conversation

Main narration and intelligible character turns use the existing multi-speaker narration stage and its exact sample clock. When a scene calls for actual overlapping background voices, write short original contextual lines in the selected locale; choose distinct local voice routes confirmed available by doctor. Synthesize them sequentially into a separate project-local audio/background folder using the existing low-level tool, without altering the combined narration timeline:

`python -I scripts/narration/narrate.py synth --project <project> --provider mithi --locale kn-IN --voice <available-distinct-voice> --runtime <runtime.json> --text-file audio/background/line.txt --id background-line --out-dir audio/background`

Use the real generated WAV and its validated timeline; inspect duration and spoken content. The example is a route pattern, not an instruction to invent a voice. For other locales use their actual routes. Retain synthesis evidence, source text, voice/provider/model revision and WAV hash. Verify provider/model/output rights and record the applicable actual license/provenance in the existing asset manifest with kind ambience; never assert a license merely because a model is local. Then schedule the WAV as an existing ambience track with a start/end within the main narration duration and within source audio length, quiet gain, listener-relative pan/distance and suitable fades. Use different speaker voices, clear timing and intelligibility; avoid overlapping foreground lines. If background conversation is meant to be understood, place it in a foreground speaker turn instead. Match a visible speaking character's mouth/action to its actual secondary audio time; do not pretend automatic lip-sync. Use analyze_mix.py and the existing mixer, preserve sync and exact final video frame count, inspect actual audio. If synthesis, rights or mixing cannot be verified, omit optional background chatter with a disclosed reason; do not claim natural speech exists. This is reuse of existing synthesis and ambience interfaces, not a new multitrack speech engine.

## Generated action contact compiler (experimental)

For compiled Paper actions, including Paper groups in Adaptive Hybrid, the render evidence includes generated-state measurements and contact timestamps. This does not prove a visible contact; inspect the actual preview. Select the materials and listening perspective in a project-local policy, for example:

```json
{"version":1,"rules":[
  {"shot":"arrival","verb":"walk","kind":"footstep","material":"wood","gain_db":-30},
  {"shot":"transfer","verb":"transfer","kind":"set-down","material":"wood","gain_db":-30,"pan":0.2}
]}
```

Supported contacts: footstep (wood/stone), grasp (cloth), set-down (wood/metal). Unmapped contacts are omitted and reported. Do not add sound to a silent gesture. Use only selected matching original procedural Foley assets through O09 demand preparation or `make_procedural_assets.py --foley --only NAME ...` and their existing manifest. Use a mix spec without an existing Foley block and with the same narration and video as the inspected render. Compile a new spec in the same directory, then run the existing mixer:

```powershell
python scripts/audio/action_foley.py --video <render.mp4> --evidence <render-evidence.json> --timeline <timeline.json> --mix-spec <base-mix.json> --policy <material-policy.json> --out <new-mix.json>
python scripts/audio/analyze_mix.py <new-mix.json>
python scripts/audio/mix_audio.py <new-mix.json>
```

The compiler verifies render, narration, timeline and asset hashes, checks shot/action bounds, converts generated seconds to the actual narration sample rate, and writes a separate provenance report with omissions. Gain is limited to -80..-20 dB; the existing mixer still performs loudness, separation, sample-sync and mux checks. No new sound assets, downloads or models are required. Generate fresh evidence when visuals or narration change. The existing mixer records, but does not independently verify, the source evidence hash; the compiler performs that binding at generation. Inspect final sound and visual timing; do not promote `compiled-not-listened` to acceptance. Not a full automatic sound director or a claim of field-recorded acoustics. The compiler is media-regression-tested; the new compiler-to-native-mixer regression and real narrated benchmark still need execution.

Scene-event mode now defaults to no implicit procedural mapping. Older legacy scene-event policies requiring the old behavior must explicitly set `use_legacy_defaults:true` or use their pinned older skill version. For new reality-based productions set `use_legacy_defaults:false`, and select matching manifest assets per actual event ID; never automatically use a generic substitute. Example policy structure (identifiers are placeholders, replace with the current render's actual events and manifest names): `{"version":1,"scene_events":true,"use_legacy_defaults":false,"listener":{"position":[450,300],"pan_width":450,"reference_distance":300},"gain_db":-30,"event_assets":[{"id":"actual-event-id","action":"actual-action","material":"actual-material","asset":"selected-recording","gain_db":-24}],"ambience":[{"shot":"actual-shot","asset":"selected-setting-recording","why":"actual audible source and scene","gain_db":-32,"positions":[[0,-0.5,2],[1,0.5,2]]}]}`. Explicit rules must match the generated event's exact action/material; stale/unused rules and missing or hash-mismatched assets fail. Unmapped events are omitted and reported. Any selected hash-verified manifest kind ambience asset may be used for a shot, with a reason required for nonlegacy names; optional source-local position keys follow the existing spatial contract. For cross-shot continuous or independently authored sustained sources, keep the existing mix spec ambience and omit policy ambience; the compiler preserves those tracks without replacing them. It does not infer the appropriate recording or verify sound identity, rights or naturalness. Existing authored Foley is not overwritten; existing ambience cannot be replaced by compiler beds. `make_procedural_assets.py OUT --foley --ambience-seconds 12 --only step-wood room-tone paper-rustle` creates only selected assets. Scene mode creates a normal mixer spec; analyze, mix and listen as before. Carry, relocate, reach and seat-transition are supported alongside existing actions. No automatic field-recorded realism or listening guarantee.

## P07.5 — Reconcile the sound direction before mixing

For generated scene contacts use the existing scene-event compiler with explicit event_assets and event_omissions (even an empty array). Each omission contains the exact event id, action, material and a specific reason (inaudible, silent gesture, vacuum, intentional perspective, or an honestly disclosed asset limitation). Missing events are errors in this mode; never invent contacts or select generic substitutes merely to satisfy coverage. For scenes without generated contacts, use authored sound timing from actual rendered states. Read the approved shot sound directions and reconcile each meaningful planned source against the actual mix spec in the existing sound-plan.md: actual asset/interval or explicit editorial reason for absence. Include continuous setting beds when audible, carry them across cuts in the same location, and change listener perspective only when motivated. Music and generic accents do not replace a planned physical sound. Silence is legitimate when the subject or treatment calls for it. Retain compiler output with the mix evidence and inspect the actual final soundtrack; unavailable listening remains unavailable. Compiler coverage does not establish naturalness or that every visually meaningful event was emitted.

## TP2-D.6: optional speech-sensitive ambience

An authored ambience track may include `duck: {threshold:0.01,ratio:8,attack_ms:20,release_ms:200}` using the actual narration waveform as the compressor key. This is optional, independent of music ducking, and preserves the existing sample-clock onset, pan/distance interpolation and fades. Delayed ambience is padded on the output clock before compression; settings are retained in mix evidence. Use only when the environment masks speech, not as automatic atmosphere or a substitute for relevant sound selection and listening. Existing unducked tracks remain unchanged.


## O09 demand-driven audio preparation

Use the existing scene sound plan and the current rendered contact evidence to decide which sources actually contribute. Prefer appropriate rights-cleared recordings when available, retain their exact license/source/edits, and use procedural approximations where appropriate. Do not generate every environment/foley/music asset in advance. Prepare explicit selections using a project-local JSON document, for example:

```json
{
  "schema": "video-creator.audio-demand",
  "version": 1,
  "assets": [
    {"name": "actual-contact", "procedural": "metal-contact"},
    {"name": "selected-setting", "procedural": "distant-road", "seconds": 8.5},
    {"name": "original-score", "score": "audio/score.json"},
    {"name": "verified-recording", "manifest": "audio/recordings/assets-manifest.json", "asset": "actual-recording-id"}
  ]
}
```

Example names and times are illustrative, not requirements. Select only appropriate sounds. Empty assets is valid for an intentional narration-only mix. The command does not infer settings or event sounds. Use names from the existing procedural catalog; variable sustained sources (ambience, music-pad, space-drone) require their actual needed duration, 0.1–600 seconds. Fixed one-shots retain their native duration and must omit seconds. For a continuous sound spanning cuts use one bed sized for the actual continuous interval, not one per shot. Music must still cover the narration where required by the mixer; do not trim a selected original score to save space. Write an original score with the existing composer plan as needed. Existing manifest entries must have current matching bytes, license, kind and duration; preserve recording attribution.

```sh
python -I scripts/audio/prepare_assets.py PROJECT --request audio/demand.json --out audio/selected-assets-v1.json
```

Paths in the request are project-relative and output is a fresh audio/ JSON file outside audio/generated/. The result uses the ordinary assets manifest schema; choose that manifest in the base mix, action_foley policy and mixer. Each asset file is relative to the output manifest directory; use the appropriate relative path in the actual mixer spec. Different selections may reference the same original file. No copies of existing recordings or score WAVs are needed.

Original generated recipes are retained at audio/generated/<recipe-sha256>/asset.wav and recipe.json. Recipe identity includes the actual synthesis command and metadata, generator hash and FFmpeg runtime or authored score hash and Python runtime. Same-project subsequent demands reuse a recipe only after checking its metadata, WAV hash, PCM16 stereo 48 kHz and length. Distinct durations/score edits are new recipes. Keep original score/demand/recipe pins and prior manifests intact. Corrupted entries refuse rather than silently replacing earlier evidence. New cache recipes may remain after a later failed request; inspect and preserve rather than blindly delete. No cross-project caching, automatic deletion, hardlinks, new acceptance gate or paid tools. Existing make_procedural_assets.py --only and compose_music.py remain available. Do not run both paths for the same score/sound unless deliberately comparing output.

Profile only the selected sources, compile actual event policy, mix, analyze, listen and perform existing acceptance checks. Generated assets are still approximations or original synthesized compositions, not recordings or evidence of realism. The command reports generated/reused/referenced counts and unique logical asset bytes, not an artistic verdict or measured model-credit savings.


## Short-form audience experience

Use the opening's real environment/action sound or meaningful silence to establish the situation immediately; avoid a compulsory sting or attention-grabbing effect. Direct voice emphasis around the useful reveal, leave breathing/reading time, and motivate sound transitions by what changes on screen. Sound should make the world and explanation clearer, not fill every pause. End the thought and its sonic consequence before optional concise channel identity. Review actual mixed playback in the existing audio review; no extra loudness, effect count, speed or retention target.

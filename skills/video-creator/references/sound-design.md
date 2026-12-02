# Sound design and mixing

**Narration comes first.** Music and effects support comprehension and never compete with speech.

## Decisions (yours)

- **Music:** choose whether to use it, its mood and its level. Prefer a quiet bed that is ducked under speech. If no licensed or original music is available, leave it out and say so.
- **Effects:** use them sparingly, tied to visual events that already exist (transitions, reveals, the resolution). Keep short taps 20 dB or more below speech. Avoid effects on stressed words.
- **Shape:** fade the bed in at the opening, fade it out at the end, and keep an optional subtle resolve cue.

## Editorial truth and action-driven sound

Read the actual implemented scene state as well as the plan; place effects on real visible events, not simply every narration cue. If a planned contact/scan/filter did not happen on screen, correct the animation or remove its misleading effect. Do not use triumphant chimes, official-sounding confirmations or other cues implying certainty beyond the evidence; distinguish provisional evidence from final confirmation. Use one narrator or motivated sequential dialogue according to the content, and appropriate listening perspective. An abstract non-diegetic music bed is acceptable, but do not present space ambience or synthesized reconstruction sounds as recordings of real events. Preserve the existing loudness, mix and provenance checks and human listening requirements.

## Assets and provenance

Use only assets with known rights: original procedural audio generated with FFmpeg, or licensed files whose license and source appear in the asset manifest. The mixer refuses any file whose hash is not in the manifest.

## Tools (packaged)

Every path in a spec is relative to the spec file. Outputs and generated assets must live in the project, **outside** the Skill package. Existing outputs are kept unless you pass `--overwrite`.

```
python scripts/audio/make_procedural_assets.py <project>/audio/assets [--music-seconds 70] [--overwrite]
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

Render with the existing mixer, inspect its evidence and listen to the actual preview. Where evidence suggests a meaningful conflict, compare relevant isolated stems or short scene excerpts; distinguish source-level, authored gain, spatial attenuation, score composition and mix processing causes. Make at most one evidence-based correction within the approved budget, preserve the prior candidate and record the reason, changed parameters and comparative measurements. Stop and report unresolved critical failures. Do not repeatedly render to chase arbitrary ambience levels.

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

Generate optional original beds with `make_procedural_assets.py <out_dir> --music-seconds 70 --ambience-seconds 70` (0.1–600 seconds). The four new synthetic assets are room-tone, wind, rain and machine-hum; their manifest hashes and commands establish procedural provenance, not realistic field recordings. Choose only sources the scene needs.

Add an optional `ambience` list to the mix spec, e.g. `[{"file":"assets/wind.wav","start":0,"end":8,"gain_db":-24,"fade_in":0.3,"fade_out":0.5,"positions":[[0,-0.6,2],[4,0,1],[8,0.6,2]]}]`. Each source begins at its own audio sample zero. Start/end are absolute narration seconds rounded to 48 kHz samples; position keys are source-local seconds, pan (-1 left to +1 right), distance (relative units 1–100). First key must start at zero; keys interpolate linearly, last holds. Defaults: full duration, -24 dB, centered at distance 1, short fades. Sources are folded to mono, then equal-power panned and attenuated by inverse distance. No looping, resampling of narration beyond the existing mixer, propagation delay, Doppler, HRTF, reflections or automatic camera coupling. Author listener-relative positions from scene state; do not claim 3D acoustics. Sources must cover the requested interval and pass existing provenance checks. All ambience is included in the bed stem, separation, loudness and sync validation. Evidence records authored positions and sample intervals. Listening review remains mandatory.

## Action-synchronized Foley (P035.4)

Generate optional original one-shots with `make_procedural_assets.py <out_dir> --foley`. Six procedural sounds: step-wood, step-stone, cloth-rustle, wood-impact, metal-contact and gear-click. Choose appropriate sounds for the actual action and material; these are stylized synthetic sounds, not field recordings.

Derive events from the same pure scene state that drives animation (e.g. a foot changing from swing to planted, a grasp attachment transition, a mechanism crossing a tooth boundary). Use analytical boundaries when available; otherwise report sampling resolution and verify the visible contact. Do not trigger every planted frame or independently guess event timestamps. Export the action source hash and events into the mix spec, for example `{"foley":{"schema":"video-creator.foley","version":1,"source_sha256":"<64 hex characters>","sample_rate":24000,"events":[{"id":"step-1","sample":24001,"action":"foot plant","material":"wood","file":"assets/step-wood.wav","gain_db":-24,"pan":-0.3,"distance":1}]}}`. Up to 64 unique events per mix, nonnegative integer samples on the narration clock. Onsets round to the nearest 48 kHz output sample. Gain -80..0 dB, pan -1..1, distance 1..100. One-shots may overlap and are trimmed at narration end; repeated assets share a decoded input. Foley requires a hashed/licensed manifest entry of kind foley. Existing narration, loudness, sync and bed separation gates apply unchanged. Evidence records the supplied source hash and resolved events; the mixer validates hash syntax, not actual scene bytes or event causality. Verify source hash and action contact correspondence in the production review. No automatic collision detector, duration-dependent friction synthesis, or general-purpose event extractor is implemented. Listening and rendered contact synchronization remain review gates.

## Narrative-driven original score (P035.5)

When music serves the story, author an original score rather than always choosing the legacy pad. Use `python scripts/audio/compose_music.py <score.json> <new asset directory>`; no models or downloads. The score v1 contract is `{"schema":"video-creator.score","version":1,"seconds":12,"sections":[{"start":0,"end":12,"intent":"curiosity to discovery","intensity":0.4,"notes":[{"at":0,"duration":3,"instrument":"pad","midi":60,"velocity":0.5,"pan":0}]}]}`. Sections use absolute seconds, notes use section-local seconds. Sections must be ordered and nonoverlapping; gaps are silent. Choose original harmony, motif, bass, rhythm, rests and a resolved ending in response to the narrative; intent is descriptive, not an automatic emotion classifier. Four synthetic instruments (pad, bass, pluck, pulse), MIDI pitch 24–96, velocity/intensity 0–1, pan -1..1. Shape energy with notes, section intensity and envelopes. Bounds: 1–600 seconds, 64 sections, 4096 notes, 2400 summed note-seconds; one-second render blocks keep PCM working memory bounded. Output is stereo PCM16 at 48 kHz, deterministic on the same runtime, with copied source and hash-bearing manifest. Silent or clipped scores are refused; existing outputs never overwritten. Use a new asset directory for each revision. If also using ambience/Foley, explicitly merge their verified manifest entries into a project-local manifest (preserve hashes/licenses; mixer matches hashes, not filenames). Use the existing music ducking, fade, loudness and intelligibility checks. The composer does not automatically infer musical intent, orchestrate, perform adaptive gain correction or guarantee aesthetic quality. Listen to the whole score with dialogue and correct weak transitions or masking within budget.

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

Supported contacts: footstep (wood/stone), grasp (cloth), set-down (wood/metal). Unmapped contacts are omitted and reported. Do not add sound to a silent gesture. Use original procedural Foley assets from `make_procedural_assets.py --foley` and their existing manifest. Use a mix spec without an existing Foley block and with the same narration and video as the inspected render. Compile a new spec in the same directory, then run the existing mixer:

```powershell
python scripts/audio/action_foley.py --video <render.mp4> --evidence <render-evidence.json> --timeline <timeline.json> --mix-spec <base-mix.json> --policy <material-policy.json> --out <new-mix.json>
python scripts/audio/analyze_mix.py <new-mix.json>
python scripts/audio/mix_audio.py <new-mix.json>
```

The compiler verifies render, narration, timeline and asset hashes, checks shot/action bounds, converts generated seconds to the actual narration sample rate, and writes a separate provenance report with omissions. Gain is limited to -80..-20 dB; the existing mixer still performs loudness, separation, sample-sync and mux checks. No new sound assets, downloads or models are required. Generate fresh evidence when visuals or narration change. The existing mixer records, but does not independently verify, the source evidence hash; the compiler performs that binding at generation. Inspect final sound and visual timing; do not promote `compiled-not-listened` to acceptance. Not a full automatic sound director or a claim of field-recorded acoustics. The compiler is media-regression-tested; the new compiler-to-native-mixer regression and real narrated benchmark still need execution.

Scene-event mode: `{"version":1,"scene_events":true,"listener":{"position":[450,300],"pan_width":450,"reference_distance":300},"gain_db":-30,"ambience":[{"shot":"room","asset":"room-tone","gain_db":-32}]}` uses actual render-evidence `sceneSoundEvents`, maps supported authored action/material pairs to hash-verified procedural Foley, calculates pan and distance from measured positions, and schedules explicitly chosen setting beds to shot boundaries. Unsupported pairs are omitted and reported; never guess the setting. Existing authored Foley or ambience is not overwritten. `make_procedural_assets.py OUT --foley --ambience-seconds 12 --only step-wood room-tone paper-rustle` creates only selected assets. Scene mode creates a normal mixer spec; analyze, mix and listen as before. Carry, relocate, reach and seat-transition are supported alongside existing actions. No automatic field-recorded realism or listening guarantee.

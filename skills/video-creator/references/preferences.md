# Preferences and configuration

`scripts/preferences.py` stores the user's defaults **outside** the Skill package and resolves the effective configuration for each video. The store location is `--store <file>`, else `$VC_PREFERENCES`, else the per-user config folder (`%APPDATA%\video-creator\preferences.json`, or `$XDG_CONFIG_HOME` / `~/.config`).

## Commands

```
python scripts/preferences.py show
python scripts/preferences.py init  key=value ...          # first-use setup; refuses if a store exists
python scripts/preferences.py set   key=value ...          # partial update, validated, atomic
python scripts/preferences.py unset key ...                # back to the documented default
python scripts/preferences.py reset --confirm              # backs up the store, then clears it
python scripts/preferences.py resolve [key=value ...] [--check] [--runtime provider=<runtime.json>] [--json <file>]
```

- **Values:** a value is parsed as JSON when possible (`fps=25`, `music.enabled=false`, `locale=null`), otherwise as text.
- **Precedence:** **request** (`key=value` on `resolve`) > **saved** > **default**. For a new autonomously discovered story, `resolve --discovery-locale <supported locale>` inserts a per-story editorial selection between request and saved: chosen locale, auto provider and voice, no inherited accent and default tone. This does not modify saved preferences, unrelated settings or pinned existing projects. Explicit current request values still win; run again with the final exact provider/voice when selected. `resolve` reports where each value came from.
- **Exit codes:** `0` ok, `1` invalid or unsupported (the store is never changed on failure), `2` usage.

## Configuration contract (schema `video-creator.preferences`, version 1)

| Key | Allowed values | Default |
|---|---|---|
| `locale` | a planned target locale: kn-IN, hi-IN, te-IN, ta-IN, en-IN | `null` (must be chosen) |
| `narration.provider` | `auto` or a registered provider | `auto` |
| `narration.voice` | `auto` or a voice ID | `auto` |
| `narration.accent`, `narration.tone` | free text, up to 64 characters | `null`, `conversational` |
| `style` | `auto` or a planned style ID (see `scripts/styles/registry.json`) | `auto` |
| `duration_seconds` | 10–600 | 60 |
| `orientation` | `vertical`, `horizontal`, `square` | `vertical` |
| `resolution` | short side in pixels: 540, 720, 1080 | 1080 |
| `fps` | 24, 25, 30, 60 | 30 |
| `captions.enabled`, `captions.burn_in` | true / false | true, true |
| `captions.subtitle_files` | subset of `["srt", "vtt"]` | `["srt", "vtt"]` |
| `music.enabled`, `music.level` | true / false; `subtle`, `moderate` | true, `subtle` |
| `sfx.enabled`, `sfx.density` | true / false; `sparse`, `moderate` | true, `sparse` |
| `review_mode` | `guided`, `checkpoint`, `autonomous` | `autonomous` |
| `output_dir` | a path outside the Skill package | `null` |
| `realistic_environments` | `true` requires material direction, setting, lighting, viewpoint and per-shot realism review | `false` |
| `economy` | `true` or `false` | `false` |
| `cost_policy` | `local-only`, `local-plus-free-network` (paid services are never an option) | `local-only` |
| `presentation` | `auto` (the topic decides; framed unless the topic authors full-bleed), `framed` (each style's stage and caption panel), `full-bleed` (artwork fills the frame, short word captions, optional hook; see [rendering](rendering.md#presentation-modes-topicpresentation)) | `auto` |

A style must list the chosen `presentation` in `scripts/styles/registry.json` (`presentations`). `resolve --check` reports `presentation-unsupported` otherwise, and the renderer refuses the same combination. All nine styles support both modes since P018.6.

SFX density is guidance for optional editorial accents, not a reason to omit necessary scene ambience, sustained movement or meaningful physical contact sounds when sound is enabled. The `music` preference permits a score; it does not require a generic pad. Respect explicit owner audio constraints and direct the actual soundscape.

## Economy Mode

Use `economy=true` for a single resolve or save it in preferences. Override with `economy=false` for a standard run. It changes the following defaults for new projects.

- A vertical short with a default or saved 60-second target can finish naturally between 45 and 60 seconds inclusive. If the owner supplies a duration, pass it explicitly on resolve. Request durations, other formats and other targets keep the usual ±10%. An explicit narration `--tolerance` overrides either window. Use `--tolerance 0` only for an exact requirement.
- `resolve --check --json CONFIG.json` keeps the full verified configuration in CONFIG.json and prints a summary on success. Inspect the file for compatible auto choices. Script validation includes a local estimate when available. Never rewrite solely because an estimate falls outside the target.
- Successful narration prints timing and reuse counts. The full report stays in narration/narration-evidence.json. Draft plan resolution summarizes phrase coverage. Use `plan.py resolve PROJECT --full` when the full phrase index is needed. Handoff reports retries and plan review requests. Use host usage records to measure credits.

The mode cannot select a host model, set a billing limit or waive reviews. Network policy remains separate. Avoid using it for fixed-duration qualification runs.

### Review mode and delegation

Autonomous is the normal production mode: the agent owns creative choices, intermediate reviews, corrections, retries and stage progression through final delivery. Guided/checkpoint modes are optional user-selected stopping arrangements, not mandatory parts of the production contract. An explicit request to finish without interruptions takes precedence over an older saved or pinned guided mode for that task; use the project resume procedure rather than resetting unrelated preferences. A request to make this the normal preference authorizes setting only review_mode=autonomous in the existing preference store (initialize only if absent). Do not erase any other saved values. Explicit user-selected future guided stops still take precedence. Missing locale may be selected from the request language and compatible installed routes when delegated; if a required locale is explicit but unavailable, report the blocker rather than substitute silently.

There is deliberately no default language, provider, voice or style. Hindi, Kokoro and Paper Explainer are only the first implementations.

- **Unsupported versions:** a store with another schema or version, or invalid JSON, is refused and left untouched.
- **Atomic writes:** a temporary file in the same folder, then a replace.

## Preferences versus capabilities

The two checks are separate:

- **Preferences** are validated against the *planned* registries. Kannada or Whiteboard can be saved as preferences.
- **Capabilities** are checked with `resolve --check`, which runs `doctor.py` on the effective configuration.

An unavailable locale, style, provider or voice fails with its doctor code (`unsupported-locale`, `unsupported-style`, `unsupported-provider`, `unsupported-voice`, `narration-unavailable`), as does an unset language (`locale-unset`). Nothing is substituted.

`auto` values request a selection rather than a capability. In guided setup, follow [voice selection and auditions](narration.md#voice-selection-and-auditions) for an unspecified narrator; preserve an explicit or saved compatible choice unless asked to change it. In autonomous mode or explicit delegation, the agent selects and records its reasoning. `resolve --check` lists available style and timing-capable narration routes; `voice_options` annotates verified bundle members with published voice category and technical status. Candidate availability is not listening qualification. Choosing a voice for one project does not change saved preferences.

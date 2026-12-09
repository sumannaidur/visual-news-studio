# Projects and the stage ledger

`scripts/project.py` creates video projects **outside** the Skill package and tracks the production stages from `SKILL.md`. The ledger records facts: fingerprints, artifacts, hashes, evidence, states and approvals. A technically completed ledger and a checked local publication package do not imply creative acceptance. In the existing delivery note distinguish technical completion, actual agent editorial verdict (ready/revise/blocked), unperformed playback/listening checks and pending human/publication approval; return an explicitly labeled review candidate if an essential creative defect remains. It never records or makes creative decisions, and it doesn't depend on language, provider, style or backend.

## Commands

```
python scripts/project.py init --root <projects folder> (--topic "<text>" | --topic-file <file>) \
       --config <resolve.json> [--capabilities <doctor-or-resolve.json>] [--id <id>] --production --subject-neutral
python scripts/project.py status <project>  # compact read-only navigation
python scripts/project.py show <project>    # complete reconciled ledger
python scripts/project.py next <project>
python scripts/project.py start <project> <stage> [--input <file> ...]
python scripts/project.py ensure <project> <stage> [--input <file> ...]
python scripts/project.py complete <project> <stage> --output <artifact> [...] --evidence <evidence.json>
python scripts/project.py fail  <project> <stage> --reason "<text>" [--evidence <file>]
python scripts/project.py block <project> <stage> --reason "<text>"
python scripts/project.py reconfigure <project> --config <resolve.json> [--capabilities <json>]
python scripts/project.py verify <project>
python scripts/project.py approve <project> human-review|publication --by "<name>" [--notes "<text>"] [--reject]
```

- **`--production --subject-neutral`:** required for new skill-directed productions. The first flag selects the v3 preview policy; the second activates measured beats, current cast/evidence and storyboard admission. Legacy reconstruction commands remain available for existing projects.
- **`--config`:** for new subject-neutral productions, the final JSON written by `preferences.py resolve --check --json` with explicit locale, provider and installed voice, supported style (or auto), and all actual request/discovery overrides. The checked resolver supplies capabilities; `--capabilities` is optional and accepts the same document or a compatible supplemental doctor report. Refuse missing, partial, unchecked, non-ready or mismatched evidence. Do not hand-author capability passes.
- **Exit codes:** `0` ok, `1` refused or invalid, `2` usage.

## Manifest (`project.json`, schema `video-creator.project`, version 1)

- **Identity:** a unique `id` (`vc-<date>-<random>`), creation time, and the original topic (`inputs/topic.txt` plus its hash).
- **Configuration:** `config.effective`, `config.source` and the config file's hash. `capabilities` holds the doctor or resolver report.
- **Stages:** `stages.<name>` records:
  - `state`, `depends_on`, `inputs_fingerprint`.
  - `outputs` (project-relative path, SHA-256, bytes), and `validation` (evidence path and hash).
  - `attempts`, `started`, `finished`, `failure` (reason and evidence), `invalidated` (reason).
- **Approvals and history:** `approvals.human_review` and `approvals.publication`, plus an append-only `history`.

## Stages and dependencies

| Stage | Depends on | Configuration it depends on |
|---|---|---|
| research | — | locale, cost_policy |
| script | research | locale, duration_seconds, narration.tone, narration.accent |
| narration | script | locale, narration.*, duration_seconds |
| creative-plan | script, narration | style, orientation, duration_seconds |
| visual-production | creative-plan, narration | style, orientation, resolution, fps, captions.* |
| sound | narration, visual-production | music.*, sfx.* |
| review-delivery | visual-production, sound | review_mode, captions.*, output_dir |

The review-delivery stage is completed (or failed) by `qa.py report --complete`; see [quality review](quality-review.md).

## Rules

**States:** a stage is `pending`, `running`, `completed`, `failed`, `blocked` or `invalidated`.
- `start` refuses a stage whose dependencies aren't all completed.
- `start` also refuses an already completed stage, so verified work is never repeated.
- P08.7: use `ensure` at manual stage entry before doing the work. It starts a pending/failed/invalidated/blocked stage subject to dependency checks, or continues the same current running attempt without resetting its start time or incrementing attempts. It refuses completed work, changed running inputs or changed supplied input lists. Inspect and resolve real blockers first; explicitly `start` a new attempt when inputs change or a deliberate retry is necessary. No stage command proves a worker is inactive: check actual process/renderer locks before resuming. Existing self-managed stage tools retain their own transitions.

**Completion:** a stage is `completed` only when all of these hold:
- At least one output artifact exists inside the project.
- An evidence JSON records a pass (`passed: true`, `failures: []` or `ready: true`). For subject-neutral research, omit `--evidence` to generate the canonical research traceability evidence automatically; the shared source verifier runs even when explicit evidence is supplied. Pin claims.json, sources.md and every referenced snapshot as outputs. This verifies source traceability, not factual entailment. Use absolute artifact paths or run from the project directory.
- The stage's inputs haven't changed since it started.

**Inputs fingerprint:** the hash of the topic, the stage's own configuration keys, and the verified outputs of the stages it depends on. Changing a voice therefore invalidates narration onward, but not research or script.

**Reconciliation** runs on every command. It invalidates a completed stage, and everything downstream of it, when any of these happen:
- An artifact goes missing or its hash changes.
- An upstream stage stops being completed.
- The stage's fingerprint no longer matches.

Declared input files are now rehashed from actual project bytes during reconciliation and completion, rather than comparing only their saved fingerprint. Missing/changed declared inputs invalidate completed dependent work and refuse completion of a stale running attempt. Pass only stable input files, not outputs being authored during the stage. This does not infer undeclared dependencies or prove that work began after registration.

The artifacts themselves are never deleted. `next` resumes at the earliest unfinished stage and lists the verified stages it reuses. A `running` stage is reported as resumable, since the ledger can't tell interrupted work from work in progress.

**Approvals are separate from technical completion:**
- `approve human-review` requires every stage to be technically completed.
- `approve publication` requires an approved human review.
- Any later invalidation revokes both approvals.

**Safety:**
- Every write is atomic: a temporary file, then a replace.
- A per-project `project.lock` holding the owner's process ID refuses a second writer. A stale lock is recovered.
- Paths must stay inside the project, and projects must stay outside the package.
- An unsupported or corrupt manifest is refused and left untouched.

## Resume with autonomous execution

For an explicit switch from guided/checkpoint to autonomous on an existing project, use project.py show to obtain the pinned config.effective and config.source. If review_mode differs, write a new project-local config JSON containing copies of those two objects, changing only effective.review_mode to autonomous and source.review_mode to request. Use project.py reconfigure --config with that file; retain the existing capability report unless a fresh probe is needed. Do not mutate the old config file or reset the project to current global defaults. Run project.py verify and next. Only review-delivery depends on review_mode in the stage fingerprint; all otherwise unchanged verified upstream artifacts remain eligible for reuse. If final QA had already completed, rerun applicable delivery QA after reconciliation; never fabricate human approval. Do not reopen creative-plan solely to change how the agent proceeds. Actual source defects still require repairing and invalidating the affected stages normally.

The agent continues through the existing stages without routine owner approval when autonomous, including full-resolution visual production, sound and review-delivery. Ledger completion is a technical state; autonomous delivery does not grant human-review or publication approval. Do not invoke project.py approve on the owner's behalf.

## Contextual learning evidence (P036.4)

Use [contextual learning](learning.md) for project-local application reports and pinned snapshots. Declare them among the applicable stage outputs to retain their hashes. Late feedback belongs in separate records; do not mutate completed stage outputs or reopen a stage merely to record a lesson. This convention does not change the ledger schema or enforce semantic learning quality.

## New production review policy (P042.6A)

Initialize new skill-directed productions with `project.py init ... --production --subject-neutral`. This persists `production_policy: preview-review-v3` and `scene_contract: subject-neutral-v1` independently of preferences; reconfiguration does not remove them. Revisions of subject-neutral projects retain both flags. Declare research/claims.json and its source snapshots as research outputs so revision reuse preserves verified source bytes. Existing v1/v2 projects retain their existing contract. Use the [structured preview review](rendering.md#structured-preview-review-p0425a) before full-range scale-1 capture. Include the final render evidence and MP4, actual preview review (including speech coverage for v3), preview render evidence, preview MP4 and applicable motion audit in visual-production outputs. Generic preflight success alone cannot complete that stage. Legacy unmarked projects retain their earlier contract; there is no automatic migration or protection against deliberate manifest editing. A declared review is not human approval or publication permission.


## Reliable completion and evidence registration

A completed stage's separately recorded validation evidence is checked during reconciliation; missing or modified evidence invalidates dependent work and revokes approvals. Exact retries of `complete` with the registered output set and evidence are idempotent. For production visual completion, the local ledger registers the full renderer's declared current passed preflight automatically when present, checking its binding. Use the actual renderer evidence and retain all existing required outputs. No guessing, approval, or stale packet repair is implied.


## Checked production initialization (RC.29.8 / P01)

New subject-neutral projects pin `initialization_policy: checked-config-v1`. The controller keeps a content-addressed normalized copy of the checked resolver document at inputs/config-<sha256>.json. The ledger config.file and capabilities.path are project-relative and refer to the same immutable evidence. Ledger access and native render admission verify the saved bytes and matching config/capability mirrors, and the topic pin; changed/missing evidence blocks access rather than silently accepting defaults. Resolve all settings before creating a project directory. Explicit locale, provider and voice must be verified available, with timing, and an admitted native style available. Auto style remains valid. A runtime probe is not a guarantee of continuing host availability or artistic quality. Recheck the actual runtime when moving hosts or after runtime changes. A reconfigure that only changes non-runtime settings may retain the existing checked report; changing locale, voice, provider, style, presentation or output location requires fresh checked evidence. Old snapshots remain retained; existing unmarked projects and their historical revisions retain their pinned policy and are not automatically migrated. New-policy revisions preserve the checked configuration and require actual host compatibility before rendering. This is not a protection against intentional manifest manipulation.

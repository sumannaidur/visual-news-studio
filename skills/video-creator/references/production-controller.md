# Common production controller

Use the installed `scripts/production.py` from the pinned package. This is a host-neutral command interface over the existing ledger, not an autonomous creative agent or a shell sandbox.

- `python scripts/production.py next PROJECT`: read-only reconciled navigation, verifies pinned package and topic bytes, reports earliest stage and attempts. A running stage needs actual worker/process inspection.
- `python scripts/production.py enter PROJECT`: registers the earliest pending stage via the existing ledger. For tools that own stage entry use their documented commands instead. Running, failed, invalidated and blocked stages require explicit recovery decisions; never blindly start a second worker.
- `python scripts/production.py delivery PROJECT --manifest publication/first/manifest.json`: final read-only admission after QA and packaging, checks all seven stages, current QA identity and mandatory checks, canonical video/subtitle pins and publication manifest inventory. If the owner explicitly declined packaging, use `--no-package-reason "Owner explicitly declined local platform packaging"` instead. Never infer this decision. A candidate is not artistic acceptance or permission to upload. Re-run admission after any change.
- `python scripts/production.py recover PROJECT --artifact RELATIVE_PATH --source EXACT_BACKUP --offline`: only when every project worker is stopped. Restore a missing completed-stage pinned artifact from an exact matching independent backup, before persisting any invalidation. Uses a verified temporary copy and atomic no-overwrite hard link; refuses unsupported filesystems, changed bytes, existing destination, unpinned/invalidated outputs. Does not rewrite ledger, restore approvals, create backups automatically or regenerate files. If already invalidated use ordinary stage recovery instead.

Do not return a custom external MP4 as canonical delivery. Report blocked or incomplete if admission cannot pass. Existing QA remains the authority for media validation; this command verifies retained evidence, not a fresh decode or perceptual review. Host agents can still ignore commands; no claim of sandbox enforcement. The package pin deliberately refuses an upgraded package on an older project; resume with the pinned release or explicit revision. No automatic changes to past ledgers. Run only on a quiescent project for reliable read-only reports.

The controller does not itself dispatch a creative host, guarantee worker liveness, or establish cross-host equality. For controlled replay and measurement use the existing qualification guide.

## Compact stage handoff
Use `python scripts/production.py handoff PROJECT` once per stage transition or resume. When this gives the required reconciled decision, do not immediately repeat it with next/status/show. For manual work use project.py ensure before the stage; self-managed tools retain their own entry/completion contract. A later state change or diagnostic may justify a new query. It returns the current effective settings, earliest reconciled stage, relevant stage guides and verified upstream artifact paths without dumping full history or evidence. Read the actual selected evidence and conditional native guides when needed. Do not repeatedly retrieve the full ledger or re-run successful upstream work. A running stage still requires worker inspection.


After canonical delivery use `production.py finish PROJECT --manifest <manifest>` (or the explicit no-package reason). For the owner's standing authorization to remove generated checkpoint frames, use the three scoped flags in [retention](retention.md#normal-post-delivery-retention-rc297) only when the actual review, dependencies and worker state permit. This wraps the existing guarded cleanup lifecycle, not arbitrary recursive deletion. A cleanup blocker is separate from valid canonical delivery.


## Unified invocation O02

At the start of a task use the installed package's existing controller:

```sh
python scripts/production.py invocation --root PROJECTS
python scripts/production.py invocation --topic "Owner's topic" --root PROJECTS --runtime-inventory
python scripts/production.py invocation --project PROJECT
```

The first command is bare discovery/resume routing; the second is a fresh explicit topic (not an automatic override of existing projects); the third is an explicit resume. --root is the actual intended projects folder, not a drive alias; otherwise the effective output_dir or current directory is used. --set KEY=VALUE can be repeated for current-request preferences. --db, --store and --profile may identify existing nondefault stores. This command does not reserve, create, change stores or save preferences. It returns bounded queue metadata and counts, not full candidate source/coverage records; use the actual records for evidence and the existing duplicate/refresh/reservation commands. The bare route selects the oldest active record as before. A reserved entry without a linked project returns resume-reserved-topic. An explicit topic is never redirected to an unrelated active project. A missing/changed linked project is a blocker, not permission to make a duplicate. A pinned-package-required result reports the actual retained origin and refuses current-package continuation. Current-package resume returns the existing reconciled handoff and preserves the pinned configuration; inspect workers if running. No new runtime probe on that resume route; use existing checks if changed runtime or failures require them.

New-project startup returns unchecked resolved preferences, actual profile target list, resource snapshot on the actual target volume and path-budget estimate including a typical generated project ID. --runtime-inventory is optional when route selection requires installed alternatives; it uses the same Doctor implementation and --runtime overrides, excludes the legacy diagnostic style and reports only installed timing-capable voice candidates. This inventory does not establish the selected combination's readiness, voice quality or rendering capacity. Resolve the final exact configuration with preferences.py resolve --check and preserve the actual runtime flags; no cross-invocation probe cache or relaxed checked-config contract. If necessary choose a different feasible target before creating a project.

The host may declare its planned authorized review route with --review-visual unknown|continuous-video|sampled-frames|unavailable, --review-audio unknown|audio-playback|unavailable and --independent-review unknown|available|unavailable. Base this on actual host capability or known limitations, not the model name or local decoder availability. Unknown is the default; a declared full route is not verified playback, listening or review. A candidate-review-limitation indicates likely incomplete artistic acceptance unless an actual qualified reviewer/owner route is available. Consider the feasible delivery path early; never waive a pinned gate, fabricate a review, or override known defects. The command grants no acceptance. Do not launch extra model calls just to convert unknown into a declaration; determine capability from actual host tools/authorized reviewer and report the truth. No required new report file. The existing final review evidence remains authoritative.

A startup report is a point-in-time navigation result. Recheck only changed selectors, resources at expensive capture, actual workers, or other relevant failures; use normal stage handoff after state transitions. No background execution or automatic publishing.


## Compound production operations O03

Use these commands instead of repeatedly assembling equivalent technical commands by hand. They require the current pinned subject-neutral package and the actual project; inspect active workers first, do not run a concurrent writer, and retain the normal stage entry and recovery contracts. No automatic retries or artificial credit/time limits. On a failed child command the controller stops with its exit code and bounded diagnostic text; inspect its existing detailed artifacts and fix the cause. Use the original command if deeper diagnostics or specialized flags are needed.

### Capture the complete preview

After the actual prototype and current authored source are ready, while visual-production is running:

```sh
python scripts/production.py capture-preview PROJECT --topic visual/topic.js --style paper-explainer --out visual/preview --options visual/options.json --paired-clean
```

Paths are project-relative; options are the actual authored JSON object, not an invented default (omit when not needed). Use the authored style; for Adaptive Hybrid pass its manifest as --topic and omit --options (native options belong to the manifest). The controller finds the single verified narration timeline and registered resolved plan, derives width/height/FPS/locale from the pinned config, runs native lint on each actual group, then calls existing preflight and render. Default preview scale .5; use an explicitly suitable lower scale giving even dimensions. This does not affect native delivery quality. Supply --action-checks for applicable Flat Science, --font/--chrome when needed and resource guard settings as appropriate. --paired-clean is only for compatible full-bleed captioned previews; use --clean in a separate directory for a separate captions-off companion where required, with its own matching preflight. Existing prototype/current-binding requirements apply to the renderer. When a current preflight already exists supply --preflight PATH; the native renderer independently verifies its binding. For exact interrupted checkpoint continuation or --batch-frames, keep the same options and supply the existing preflight; --reuse-from follows existing native verification. Remove --batch-frames for encoding. A batch is not a video. Never overwrite an existing encoded preview; choose a new output after source repair. This command does not mark the stage complete. Inspect the actual preview before preparing review evidence.

### Prepare actual independent review evidence

```sh
python scripts/production.py prepare-review PROJECT --video visual/preview/video.mp4 --evidence visual/preview/video-evidence.json --storyboard-out visual/preview/storyboard --out visual/review-packet
```

The controller verifies the actual complete lower-scale preview hash, calls the existing storyboard generator and packet builder (which includes frame audit). To reuse an already generated exact storyboard, pass --storyboard PATH instead of --storyboard-out; current video, evidence and every page must match. Packet output must be fresh; preserve old review evidence. Pass --hero or the existing --references when applicable, and --clean-evidence plus --clean-video for a separate clean companion. Paired clean evidence is found by the existing builder. No full-review coverage reduction: the actual reviewer still needs the required media and observations. The compact return contains the existing separate-review handoff. Never use its generated index as a verdict.

### Package the final delivery

After actual final mixed review and canonical QA have completed all seven stages:

```sh
python scripts/production.py package PROJECT --metadata publication-input.json --out publication/first
```

Uses the current registered QA path, actual authored metadata, existing profile or explicit --profile and selected --platforms (and --unbranded only if appropriate). Calls the existing publisher then canonical delivery admission. An existing package is not rebuilt; use production.py delivery with its manifest. Inspect exported video/cover/copy and upload details as before. The command does not perform final perceptual review, approve publication, upload, or authorize cleanup. Use finish only under existing retention safeguards.

These are compound technical operations, not a creative autopilot. Stage completion and all artistic/technical gates remain in their existing authorities. No new required report file.

## O04 early creative boundary

Before capture-preview, use the [isolated native prototype route](visual-production.md#o04-isolated-native-scene-prototype) to inspect the hardest actual scene without constructing unrelated scenes. It is a separate authored diagnostic, not a complete preview or approval. Expand the design only after meaningful visual inspection; keep the existing complete-source prototype and capture-preview admission. The controller does not generate artwork or invent a critique.

## O05 plan and narration operations

After the story and actual measured narration are ready, use plan.py review-request PROJECT --prepare to combine resolution and reservation at the existing critic boundary. Do not call ordinary resolve first just to repeat computation; use it for local diagnostics or when a full phrase index is needed without dispatch. The first challenge receives the full index; unchanged reservations must not launch another critic. The narration stage manages same-route bounded Mithi batches and individually validated segment reuse; do not manually synthesize each missing segment before running it. Keep actual listening, review and repair boundaries intact. See [narration](narration.md#o05-production-synthesis-grouping) and [creative direction](creative-direction.md#o05-compact-plan-preparation).

## O07 defect-focused repair handoff

After building the corrected complete preview packet, use [repair-scope](quality-review.md#o07-defect-focused-provisional-repair-review) against the latest immutable provisional record when the same reviewer can return a targeted repair response. Do not repeat the initial blind quiz on eligible provisional repairs. Use current actual media, explicit adoption of only verified unchanged observations, fresh global assessment and evidence-bound prior defect closure. The recorder re-derives eligibility; the existing full capture and final review gates remain authoritative. If comparison fails or no reuse is safe, use ordinary current review. No automatic review invocation, no acceptance and no fixed review or credit quota.

## O08 localized optional preview capture

For a suitable already-chosen Adaptive Hybrid film, capture-preview accepts --local-reuse on ordinary full-range lower-scale previews; use --reuse-from OLD_PREVIEW on a corrected revision. The renderer derives and verifies the actual isolated group scope; no manually supplied dependency hash grants reuse. Current authored source, prototype and preflight still apply. Paired-clean, batch and other styles use existing exact-configuration capture. Do not change artistic routing just to use this option. See [rendering](rendering.md#o08-isolated-group-preview-reuse).

## O10 optional matched production measurement

For a deliberate optimization trial retain real baseline/candidate film assessments and actual host-export counters when available. Run [O10 comparison](qualification.md#o10-quality-preserving-optimization-comparison) once outside normal production. It is read-only, decodes delivered media for the explicit trial and cannot provide model/provider counters the host does not expose. No artificial budget, new mandatory stage, or repeated report generation. Existing film acceptance and owner review remain authoritative.


RC.30.27: the normal research handoff uses authoring.py complete-research directly; missing source hashes are prepared by that operation, and malformed source values receive indexed diagnostics. The normal script handoff uses complete-script directly. Optional check commands remain useful for targeted diagnostics, not required repeated work. Native preflight and render consume the same strict authoring policy. Release-wide offline tests are not a substitute for actual host execution.

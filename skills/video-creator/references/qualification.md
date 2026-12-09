# Testing Point Two — cross-host qualification contract

Testing Point One is frozen. TP2-A starts with observable, host-neutral qualification, not a new renderer.

Two distinct tests are mandatory:
- Autonomous parity: same explicit prompt, pinned release, explicit effective settings, independent clean project directories, same fixed research snapshot and hardware budget. Compare semantic story, artistic rubric, completion, actual native resolution, attempts and measured resources. Bare live discovery is a separate test; it cannot guarantee the same topic.
- Replay parity: freeze approved research, script, narration, creative plan, original scene sources, fonts, asset bytes, seeds, runtime versions and render settings. Run the same executable production steps from independent directories. Compare decoded frame/audio hashes and encoded bytes separately. A differing MP4 container hash alone does not establish visual difference.

The long-term controller owns stage transitions, recovery, validation and delivery admission. Host agents supply creative decisions under a common structured contract; no external pipeline substitution. Do not introduce a paid shared model or new runtime dependency. Independent creative runs cannot guarantee identical creative decisions or model tokens. Host tokenizers, context, reasoning and scheduling differ. Do not pad tokens or idle deliberately to match metrics.

Initial executable: `python scripts/qualification.py report PROJECT` or `python scripts/qualification.py compare PROJECT_A PROJECT_B PROJECT_C`. Read-only integrity reconciliation; compares effective settings (excluding destination), topic bytes, package inventory, pinned policies, stage states, attempts and output hashes. Missing host token/time telemetry is null, not zero. This is not a delivery gate, replay executor, media verification or artistic review. It does not yet freeze inputs or normalize host-specific evidence.

Proposed controlled benchmark acceptance: all seven canonical stages, no noncanonical substitutions, real native 1080p, human-reviewed visual quality >=8/10, shared story and treatment criteria, no material factual or visual differences. Measure active host time, render time and token counts separately; establish variance from repeated runs before setting tolerance. Prioritize quality and actual work reduction over artificial equality. Report missing metrics honestly. Keep all five locales, free local tooling and 8 GB target.

Remaining TP2-A: controller entry and admission, artifact lifecycle protection and path budgets, telemetry schema and replay-input binding. Later batches retain API/render efficiency, artistry/review, narration/research, publication/discovery, integration. No modification of Testing Point One release or old projects.

## TP2-A.5–A.7 scoped executable additions

- Before new Windows production, choose a short real root. `python scripts/path_budget.py PROJECT_FOLDER --windows` estimates a conservative 240 UTF-16-unit budget; actual snapshot paths are checked before creation. This is not a universal Windows OS limit or automatic migration. No drive aliases or long-path bypass.
- The qualification report now includes ledger attempt intervals, observed failures and retained hash-verified render evidence, including checkpoint and paired-clean counts where present. Intervals include idle time, missing metrics remain null, overwritten historical previews cannot be reconstructed. No host token/active time collector is available yet.
- Freeze explicit portable input files using `python scripts/replay_inputs.py freeze PROJECT SELECTION.json` (stdout JSON; save to a separate UTF-8 file). Selection is an array of objects with project-relative path and role: research, script, narration, plan, artwork, assets, runtime, fonts, settings. Verify with `python scripts/replay_inputs.py verify OTHER_PROJECT MANIFEST.json`. Keep the original manifest independently trusted and compare its input_sha256 across hosts. Inventory can include retained runtime version records; it does not prove the runtime was used. No automatic copying, executing, binding into a ledger or completeness assertion. Replay execution and enforcement remain future work.

## TP2-B.7 — decoded-media benchmark

Run `python scripts/render_benchmark.py report VIDEO --render-evidence EVIDENCE.json` on a complete native rendered preview or render output (not the later mixed video unless it matches the supplied evidence). Omit render evidence for independent final mixed delivery comparison. Optional `--project PROJECT --frozen-inputs MANIFEST.json` verifies selected input bytes before and after observation, not actual runtime use.

Run `python scripts/render_benchmark.py compare VIDEO_A VIDEO_B VIDEO_C` to compare the exact decoded yuv420p frame sequence, normalized frame clock, stream timing and decoded interleaved s32le PCM plus stream properties. Exit 1 on mismatch or error. Container hash is separately reported; metadata-only differences need not imply audiovisual differences. Decoder version and executable hash are recorded. This is a read-only comparison, not a render executor or production approval. Use the same FFmpeg build and equivalent pinned rendering inputs on equivalent hardware for controlled tests; compare reports for each run, not just decoded bytes. Capture wall time, rendered/reused frames, clean companion counts and available resource guard records come from hash-matched retained render evidence. No per-frame active CPU or model token measurement is implied. This does not yet implement isolated changed-source reuse or enforced replay.

For artistic qualification use the common twelve-criterion rating anchors and semantic review evidence in [quality review](quality-review.md#tp2-c7c9-measured-proposition-review-and-common-qualification-rubric). Compare actual current independent reviews under comparable inspection conditions. The derived 8/10 target and 0.5/10 spread are qualification objectives, not proof of equality or automatic publication authorization.

TP2-D.7–D.9: production visual claim context includes measured segment/phrase links from the pinned canonical script when the combined timeline is available. Missing overlapping visual claim references are advisory, not proof of a missing depiction. Compare actual source scope, spoken meaning and rendered result. Qualification reports summarize hash-bound research/narration/sound evidence when present; unavailable evidence or listening is explicit. Signed numeric source tokens in context-v2 cannot be silently changed to their opposite sign. No automated factual or artistic certification.

## TP2-F.1–F.3 benchmark and frozen comparison

`python scripts/qualification.py contract CONTRACT.json` validates a video-creator.tp2-benchmark v1 document with topic_sha256, skill_files_sha256, research_inputs_sha256, explicit effective settings (duration_seconds 60, locale, orientation, fps; no output_dir), and policies from the intended project report. The common target values are fixed by the validator. `benchmark CONTRACT.json ENTRIES.json` takes exactly three entries `{host,project,research_manifest}` with host claude/codex/antigravity, distinct nonnested project roots and IDs, and verifies a shared research-only frozen inventory against registered research output hashes. It decodes current canonical video only for completed projects with pinned passing QA. Missing metrics remain null; the report never grants qualification. Host identity is supplied, not attested. Contract setup must use the actual resolved settings and common research snapshot, not fabricate identity hashes.

`python scripts/render_benchmark.py frozen-compare MANIFEST.json ENTRIES.json` accepts exactly three `{host,project,video}` entries and a common frozen inventory covering every replay role. The video path is project-relative and not an input. Verify selected input bytes before and after decoding; compare full decoded frames, PCM and clocks, separately from container hashes. Exit nonzero on mismatch. This is a verifier for independently executed replay outputs, not an executor or proof the selected inventory was actually used. All role presence does not guarantee dependency completeness. Actual three-host qualification, artistic review, token/active-time collection and runtime enforcement remain pending.

## TP2-F.4–F.6 final evidence assessment and release candidate procedure

Run `python scripts/qualification.py assess CONTRACT.json ENTRIES.json [--replay-manifest MANIFEST.json --replay-entries REPLAY.json]`. This reruns the autonomous inventory and optional frozen decoded comparison. Each autonomous entry may include `publication: {manifest,sha256}` (project-relative manifest and independently retained digest) and `host_evidence: {path,sha256}` (external JSON export). Host evidence schema video-creator.host-measurement v1 binds host, project, video_sha256, output_tokens (integer), active_seconds, external_paid_cost (zero for no paid external production tools), and measurement_scope (explain actual measurement source, units/currency and inclusion of all producer/critic/reviewer activity). Null means missing. This is a declaration format, not a native telemetry collector or authenticated log. Never fill unavailable metrics with zero.

The report distinguishes failed and missing targets, recomputes the twelve-criterion score from the pinned current independent record, requires full declared inspection and semantic coverage, and compares the exact scores with the 0.5 spread target. Actual dimensions and average frame rate are decoded; the native-scale test checks retained complete render settings. A 54–66 second duration range (10% tolerance) is used for the 60-second benchmark. Retained render throughput and minimum sampled free system memory are reported separately from missing process peak memory; historical renders may be absent. Render efficiency improvement requires a comparable baseline and repeated runs; no universal time equality threshold is invented. Publication inventory and canonical delivery admission are checked when supplied. Even evidence-targets-met is not proof of artistic merit, actual execution or final release approval. Nonzero exit for failed/incomplete evidence.

Release candidate checklist: preserve testing-point-1 unchanged; verify full CI and exact candidate commit; pin and distribute the same commit to all three hosts using the existing install-skill.ps1 and verify installed inventory/doctor; run independent controlled 60-second productions with common research and a separate frozen replay; capture original host telemetry, actual video, QA, review, package and discovery association; use the assessment report; inspect and listen to every output; compare against matched performance baselines and repeat where necessary. Record unresolved mapping, onset, batching, clean-frame, reuse and runtime limitations. Do not label TP2 accepted or publish a final release before actual owner-reviewed evidence. Release candidate packaging is distinct from final acceptance.

## RC.29 measurement and partial-host audit
Host measurement v1 now optionally accepts `usage_events`: measured delta rows {session,id,role,output_tokens,active_seconds}, role producer/critic/reviewer/other. Exact repeated identities are deduplicated; conflicting duplicates fail. Null deltas make the corresponding total unknown. Output tokens must match the deduplicated sum. Declare `usage_complete:true` only for a complete measured export including every relevant producer, critic and reviewer session; the token target is missing otherwise. Do not treat cumulative usage counters as deltas or estimate tokens from source length. Summed active intervals may overlap and are not wall time. No transcript collection or paid instrumentation is automatic.

Use `benchmark ... --allow-partial` or `assess ... --allow-partial` for two available hosts when a third is genuinely blocked. Missing hosts remain explicit, a partial assessment cannot meet all targets, and frozen three-host replay remains strict. Default behavior still requires all three. RC.28 review integrity is rechecked for new-policy projects. Reports include sampled renderer RSS and retained capture seconds when available. No actual token/time reduction or release qualification follows from CI alone.


## P10 single-film qualification

The three-host testing-point-two contract above remains unchanged. First test one complete realistic film on the actual target host. Use a fresh project initialized from the current installed candidate; do not reclassify an old project or a technical fixture as a new production. Select a source-grounded topic with meaningful environment, physical action or evidence, and human interaction when relevant. A useful regression is the earlier Bengaluru flyover reconstruction, if reliable site photographs and source context are available; otherwise choose a source-grounded local or engineering subject that can genuinely be represented. Never fabricate location details or a news claim for the test. Use the requested style or adaptive selection, natural supported locale narration, appropriate sound, and portrait native 1080×1920 at 30 FPS for Shorts, with a truthful opening and meaningful ending.

After the existing seven stages, independent review and publication package are complete, run from the pinned installed package:

```
python scripts/qualification.py film PROJECT --manifest publication/first/manifest.json --shorts
```

Optional --expected-commit accepts the exact 40-character candidate commit and compares the recorded origin. Omit --shorts for a non-Shorts film. Without a complete canonical project and publication manifest, the report retains missing evidence and exits nonzero. It reuses delivery admission, exact canonical video decoding, current native render metadata and retained prototype pins, current independent review and the existing 8/10 rubric. Shorts additionally checks native portrait dimensions, duration and existing opening/ending review context plus the publication package's Shorts upload details. It does not score opening/ending automatically. No new mandatory report in ordinary production or independent critic dispatch.

Use the actual final MP4, actual preview, source references, QA, independent review, publication upload-details text, and the assessment stdout for owner review. Inspect the opening, complete story, ending, actual subject/environment fidelity, physical actions, natural speech and sound, captions and every material defect; owner acceptance is not inferred. If a material defect exists, repair the actual source and re-review current media. Report actual free storage/cleanup outcome from the existing owner-authorized finish command; unavailable host usage and resource telemetry remain unknown. Do not delete required review/source/final evidence. The command reports evidence-targets-met only when its checks pass; qualified and publication_authorized remain false. No claim that a reviewer watched, that artwork is realistic, that the film is accurate, that the owner accepted, or that cross-host parity has been proven. Real production evidence is still required before P10 can be closed.


## O10 quality-preserving optimization comparison

Use a controlled same-host pair to test the optimization, separate from the existing three-host TP2 targets. Pick a stable source-grounded topic and an explicit common request (locale, requested duration, output, format, audience, review conditions). Freeze the actual completed research outputs using the existing replay_inputs.py freeze research-only selection, preserve the common manifest and copy the same exact research inputs into distinct fresh projects using the appropriate pinned-release stage contract. Do not pretend a copied source was read, or bypass research validation. The paired run must use independently pinned baseline and candidate skill commits, the same host/model/effort/machine/runtime/review method and request protocol. These latter conditions are owner declarations, not attested. Keep creative work adaptive; do not force both outputs to reuse a finished script or scene solely to reduce effort. For a strictly frozen rendering experiment use render_benchmark.py instead. Preserve the same output/retention checkpoint (prefer before cleanup); do not compare a cleaned candidate's storage against an uncleaned baseline as proof of generation savings. Record the actual final files, full independent review and owner viewing. The earlier unfinished Section 224A preview can be used as diagnostic context, but cannot establish equivalent quality or completed-film credit savings.

From EACH run's pinned installed skill, after the real film is complete, run the existing qualification.py film PROJECT --manifest ACTUAL_MANIFEST [--shorts] --expected-commit ACTUAL_COMMIT and retain stdout JSON outside the project, together with its SHA-256. Do not re-pin an older project to make the new assessor run. A candidate-only or incomplete run may omit film_report; it cannot count as an eligible matched film. Current actual media, QA and review records and package must still be present. This optional O10 comparison verifies actual hashes, recomputes ratings and re-decodes the delivered video and audio; it is not another creative reviewer. One trial is not a statistically controlled causal estimate; repeat if differences are important or noisy.

Create a JSON pair document outside the projects:

```json
{
  "schema": "video-creator.optimization-pair",
  "version": 1,
  "research": {"path": "ABSOLUTE_COMMON_RESEARCH_MANIFEST", "sha256": "ACTUAL_SHA256"},
  "baseline": {
    "project": "ABSOLUTE_OLD_PROJECT_ROOT",
    "shorts": true,
    "conditions": {
      "host": "claude", "model": "ACTUAL_MODEL", "effort": "ACTUAL_EFFORT",
      "machine": "ACTUAL_HARDWARE_AND_OS", "runtime": "ACTUAL_BROWSER_FFMPEG_TTS_VERSIONS",
      "review_method": "ACTUAL_INDEPENDENT_REVIEW_METHOD",
      "request_protocol": "SAME_REQUEST_AND_PRE_CLEANUP_MEASUREMENT_PROTOCOL"
    },
    "film_report": {"path": "ABSOLUTE_PINNED_FILM_REPORT", "sha256": "ACTUAL_SHA256"},
    "usage": {"path": "ABSOLUTE_ACTUAL_HOST_USAGE_EXPORT", "sha256": "ACTUAL_SHA256"}
  },
  "candidate": {
    "project": "ABSOLUTE_NEW_PROJECT_ROOT",
    "shorts": true,
    "conditions": {
      "host": "claude", "model": "ACTUAL_MODEL", "effort": "ACTUAL_EFFORT",
      "machine": "ACTUAL_HARDWARE_AND_OS", "runtime": "ACTUAL_BROWSER_FFMPEG_TTS_VERSIONS",
      "review_method": "ACTUAL_INDEPENDENT_REVIEW_METHOD",
      "request_protocol": "SAME_REQUEST_AND_PRE_CLEANUP_MEASUREMENT_PROTOCOL"
    },
    "film_report": {"path": "ABSOLUTE_PINNED_FILM_REPORT", "sha256": "ACTUAL_SHA256"},
    "usage": {"path": "ABSOLUTE_ACTUAL_HOST_USAGE_EXPORT", "sha256": "ACTUAL_SHA256"}
  }
}
```

Replace placeholders with actual values. Omit research/film_report/usage when unavailable, never fabricate pins. The two projects must have different IDs and nonnested roots; release identity comes from the ledger, not an edited version label. The comparison is read-only:

```sh
python -I scripts/optimization_measurement.py PAIR.json
```

Usage export is optional and externally supplied, not an automatic Claude/Codex/Antigravity billing adapter. Normalize actual measured deltas, including all producer, critic and independent reviewer sessions, into video-creator.optimization-usage v1. Preserve the original export separately. Example shape (numbers below are illustrative only):

```json
{
  "schema": "video-creator.optimization-usage",
  "version": 1,
  "project": "ACTUAL_PROJECT_ID",
  "video_sha256": "ACTUAL_CANONICAL_VIDEO_SHA256",
  "complete": false,
  "source": "ACTUAL_NATIVE_EXPORT_METHOD",
  "scope": "ACTUAL_INCLUDED_SESSIONS_AND_COUNTER_SEMANTICS",
  "allowance_unit": null,
  "meter": null,
  "events": [
    {"session": "ACTUAL_SESSION_ID", "id": "ACTUAL_EVENT_ID",
     "role": "producer", "stage": "visual-production",
     "input_tokens": 123, "output_tokens": 45,
     "cache_read_tokens": null, "cache_write_tokens": null,
     "active_seconds": null, "allowance_units": null}
  ]
}
```

Use null for unknown values. For an unfinished film video_sha256 is null. Role is producer/critic/reviewer/other; stage is a canonical stage or invocation/other if attribution is unavailable. Only actual deltas, not cumulative counters or duplicated session summaries; exact duplicate session/event identities deduplicate and conflicting ones refuse. Mark complete only if the export covers the entire run's relevant producer/critic/reviewer activity. Cache counters are separate (some providers' input counts overlap); don't add them or turn tokens into credits. Use allowance_units only if the host exposes an additive measured allowance delta with the same meter, unit and comparable quota semantics across both runs. A reset, different pool, estimated percentage or five-hour window is not an additive project cost. Keep unavailable values null. Active time may overlap across sessions; ledger elapsed includes interruptions and is not active model time. Matching source/scope declarations and completed matched films are required for total usage comparison. Role/stage breakdown describes measured activity only.

Inspect the twelve individual rating changes, not only average; a lower score on any criterion is a regression signal requiring actual owner review and investigation, never a reason to lower acceptance. Compare actual subject, environment, physical action, timing, narration and sound through full playback. No automatic visual-equality claim from ratings. Existing quality gates are unchanged. Use stage attempts, retained complete render seconds, captured/reused frames, retained review snapshot count and logical storage as descriptive diagnostics, not complete operation history. Unknown or overwritten history cannot be recovered by this tool. Inventory exclusions or issues make storage deltas unavailable. Preserve evidence, distinguish logical from physical storage and existing guarded cleanup. Report all conditions, blockers and measurements, no fixed credit reduction or artificial iteration count. Even favorable measurements never set qualified or publication_authorized true.

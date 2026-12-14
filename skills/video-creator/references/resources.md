# Resource profiling (P037.1)

Run a cheap read-only snapshot before resource-intensive work, separately in each actual execution environment:

```
python -I scripts/resource_probe.py --project <target-project-directory>
```

Output is JSON on stdout; optionally save it to a project-local QA file. Exit 0 means memory and target disk counters are available, not that production is safe; exit 1 means one or both are unknown. The nearest existing directory ancestor is measured for a not-yet-created project; never silently substitute another volume. Zero free memory/disk is a real measurement, not missing data.

Windows uses GlobalMemoryStatusEx; Linux uses MemTotal and MemAvailable. These are OS-visible counters, not installed RAM. WSL guest and Windows host are distinct: measure both before WSL narration. Linux container/cgroup ceilings, Windows job limits, GPU availability and peak process-tree usage are not verified by this snapshot. CPU affinity count is not CPU quota. No runtime launches, downloads, or changes to output quality. Repeat before heavy stages when conditions change.

The existing doctor capability report remains unchanged for compatibility. Resource estimates, workload admission and measured stage peaks are subsequent work; do not infer 8 GB hardware support from a snapshot.


## Advisory workload budget (P037.2)

Save a fresh snapshot as UTF-8 JSON, then pass the exact output dimensions and frame count of the intended range:

```
python -I scripts/resource_budget.py <snapshot.json> --width 1920 --height 1080 --frames 1800
```

The renderer's existing checkpoint estimate is reused: 1.5 times pending frames times estimated frame bytes, plus 0.2 times total range frames times estimated frame bytes, plus 64 MiB. Default frame estimate is half a byte per output pixel; pass --frame-bytes only with representative measured JPEG size. Pass --pending only for verified compatible checkpoint frames. The estimate is not a guaranteed bound.

Initial advisory reserves are 1 GiB available RAM and 2 GiB free disk; override in bytes with --memory-reserve and --disk-reserve when justified. These are proposed planning values, not validated safety thresholds. Supply --measured-peak only for comparable measured incremental memory demand above idle, not total installed RAM or a single process RSS. A 25% margin is added. Supply --extra-disk for all additional expected disk demand, including audio, source, reports and other temporary artifacts. Without these estimates, capacity remains unknown unless already insufficient. Status estimated-fit is conditional arithmetic, not permission to render. CLI exit 0 means report generated; inspect status. No quality setting is changed.

Measure again before heavy work. Preserve snapshot and assumptions with the project; do not treat Windows and WSL free memory as additive. Admission rules and stage peak measurements remain separate work.


## Resource-aware production decisions (P037.3)

The agent owns the execution plan; resource_probe.py and resource_budget.py provide advisory evidence, not an automatic scheduler. Preserve the resolved locale, voice, style, duration intent, output dimensions, frame rate, caption requirements and QA criteria. Do not silently switch provider, lower final resolution or fps, change encoding quality, omit checks or remove essential storytelling content to fit a budget.

### Plan before heavy stages

1. At project initialization, retain a resource snapshot for the actual project volume. Record creative ambition, requested final configuration, hardware budget and permitted agent effort separately. Do not estimate hardware safety from installed RAM.
2. Before narration, check host and actual provider environment independently. WSL guest availability is not additional Windows memory. Run synthesis alone; verify its heavy child processes have finished before visual work. Do not terminate unrelated processes or shut down a shared WSL environment.
3. After narration, use actual timeline duration and intended frame count for visual budgeting. Prefer meaningful art detail at the focal plane, reused reviewed source, bounded keyframe work and short motion trials. Do not replace world construction with generic slides. Keep source and checkpoint identity consistent.
4. Before rendering, measure fresh resources and run the existing renderer disk preflight. Count only verified compatible existing frames as reusable. The budget formula is not a cap; use observed representative JPEG sizes where available, including dense scenes. A window can reuse final-quality frames only with identical settings and checkpoint identity; reduced-scale previews require separate checkpoints. Short windows bound work per invocation but do not establish a bound on browser memory or total disk retained across all windows.
5. Finish and release the browser before encoding, and finish encoding before heavy sound processing. Check free memory and target disk again before mix and full decode. Budget additional audio, temporary outputs and retained checkpoints explicitly. Do not overlap heavy stages merely to save wall time.

### Interpret resource evidence

| Budget result | Agent action |
| --- | --- |
| insufficient | Do not launch the proposed workload. Preserve completed work, inspect the deficient resource and revise the execution plan. Recheck once after a justified change. If still insufficient, block the stage and report evidence and remedy. |
| unknown | Do not infer safety. If counters are available and no known shortage exists, use a small representative trial with a fixed scope, time and stop conditions; observe resource demand. If counters are missing or safety cannot be established even for a trial, stop and report. |
| estimated-fit | Check freshness, environment, workload comparability, other active processes and existing gates. Proceed only with a bounded execution plan; the estimate does not guarantee safe execution. |

Default reserves and margins are provisional. Do not lower them simply to force a fit. A measured incremental peak must come from comparable work and account for the whole workload, not just a single process. A preview at lower output resolution cannot prove final-resolution memory demand. No automatic process-tree measurement or resource-pressure enforcement exists in this slice.

### Preserve decisions and resume

Retain project-local snapshots, budget reports and a compact attempt-specific resource decision record. Include stage, workload/range, requested final configuration, snapshot and budget references with SHA-256, assumptions and unknowns, chosen action, trial bounds, stop conditions, measured evidence where available and limitations. This is an agent-authored convention, not a new ledger schema. Declare these reports among stage outputs when the agent completes a stage; for stages completed by existing tools, retain separate QA artifacts without editing already verified outputs. Use existing fail/block and resume commands for unresolved resource issues. Do not repeat valid stages merely because available memory changed.

Never delete original inputs, verified checkpoints, shared caches or unrelated files to make space. Cleanup remains a separate controlled phase. Report resource shortages, actual elapsed time and measured peaks only when available. P037.4 and P037.5 will evaluate bounded execution and monitoring; actual 8 GB compatibility still needs production evidence.


## Bounded frame execution (P037.4)

Use the existing renderer with --batch-frames N for resource-limited full-range capture. See [rendering](rendering.md). Recheck resource headroom before each invocation; inspect the JSON progress line and keep exact render settings. Stop on failure, insufficient resources or a non-decreasing remaining-frame count before frames-ready. Run ordinary full render once after frames-ready, with its existing encoding and media validation. The limit is new frames per invocation, not elapsed time or peak RAM. Do not assume a batch estimate covers cumulative disk use.


## Cooperative pressure handling (P037.5)

For V3 render work use the optional resource guard described in [rendering](rendering.md), with justified free-memory and free-disk thresholds. Node free memory may differ from Python available memory, so the thresholds are conservative operational policy, not interchangeable calibrated measurements. Exit 76 is a paused attempt, not success; preserve checkpoint and report, inspect current resources, then resume once safe. Batch and completed render evidence record sampled minima, not actual peak workload RAM. Continue separate host/provider profiling and pre-stage checks for narration and sound; no continuous enforcement is implemented for those stages.


## Quality-preserving memory reductions (P037.6)

The renderer hashes input files in 64 KiB streaming chunks rather than reading complete files for SHA-256. Digest semantics are unchanged. Keyframe captures are still written and hashed in the original order; only the first keyframe matching repeatAt is retained for repeatability comparison, instead of retaining every PNG. These changes reduce avoidable buffer retention but do not establish actual peak RAM savings or faster rendering. Browser memory, checkpoint metadata and other stages are unaffected. Keep all quality gates; validate representative artwork against previous reference keyframes. Renderer source changes still invalidate older checkpoint/preflight identity, so preserve prior evidence in separate output directories. No claimed measured speed or memory improvement until production profiling.


## P09 bounded reuse and compact dispatch

Use `python scripts/production.py handoff PROJECT` to locate the current stage and relevant verified artifacts; inspect those rather than rereading every reference or redispatching earlier reviewers. The review-packet CLI now emits compact handoff paths by default; the packet remains the full evidence index and inspection scope is unchanged. Use `--compact false` only for a host that needs all explicit paths. Keep existing independent reviewer requirements and sealed first-pass isolation.

For limited disk/RAM, the renderer's --batch-frames N limit includes copied checkpoint positions as well as newly captured positions; inspect the imported/rendered/remaining counters. Use exact configurations and the same project, respect resource guard pauses, and do not lower final quality to force completion. Current ordinary prototype checkpoint reuse is automatic when eligible; paired-clean retains its distinct capture identity. See [rendering](rendering.md#p09-bounded-transfer-and-prototype-reuse). After verified delivery, invoke existing owner-authorized generated-frame cleanup with writer/dependency confirmations only; retain required source, evidence and final media. No benchmark of actual agent credits, RAM or render time is established by these changes.

## O01 requirement-driven effort

Quality is primary and credits matter: spend only the effort the actual film requires. No fixed token quota, equal per-film allowance, mandated percentage reduction or quality downgrade. Use the checked resolver's own Doctor evidence; a separate matching Doctor invocation is optional, unless a distinct capability selection/diagnostic or changed runtime justifies it. Reuse valid stage handoff and actual current artifacts, consolidate repairs, and use focused diagnostics before expensive renders. A maximum review/repair budget is not a minimum. Do not repeat a successful unchanged operation merely to satisfy an informal checklist. Retain existing executable review and quality gates; this phase changes production direction only. Measure actual credit/time savings in matched runs rather than infer them from document size.


## VQ07 — Less repeated work, identical inspection scope

The frame-audit and repair-sample decoder now selects the original requested frame numbers before scaling/pixel conversion and transfers only those frames when the selection expression fits a bounded command line. Dense or very long selections use the existing sequential path. The video still has to be decoded up to the requested samples; this is not skipped video decoding or lower delivery quality. The same crop, resolution, pixel format, sample clock and measured thresholds apply. The independent fresh audit is retained. Actual encoded-fixture tests compare the selected and sequential sample bytes.

The review-packet builder hashes the same read evidence bytes once, reuses identical clean/primary input hashes within that invocation, and extracts an exact same-video/same-time PNG once even when several review roles require it. It keeps separate copied PNG files and hashes for every role, including the anonymous first pass. No blind material is inferred from captioned media. The CLI reports the measured build elapsed seconds, new extraction count and reused extraction count in its compact `work` field; this is not a credit estimate or full production timing. Source snapshot creation likewise reads duplicate canonical source roles once per invocation and verifies each distinct stored target; all role pins remain in the snapshot. No cross-invocation hash cache, cross-revision frame reuse, or review bypass.

Use the existing stage telemetry/host usage import for measured attempts, durations and actual provider-reported deltas. Do not equate local CPU work, token counts or fewer FFmpeg processes with billed credits. Retain the actual host usage export when available; missing metrics stay unknown. In normal production, inspect the active stage via the existing handoff, use targeted native API focus and a single coordinated repair across related modules, then reuse verified unchanged upstream outputs. Only dispatch another reviewer when actual evidence or a real inspection limitation requires it. Do not reduce the material review standard or ignore newly discovered defects to save credits. Verify actual credit, RAM and end-to-end time effects in matched productions.

For matched cross-host production comparisons use the VQ08 commands in [qualification](qualification.md#vq08--quality-first-controlled-cross-agent-comparison). Preserve real provider usage measurements, do not enforce the historical TP2 fixed token cutoff on VQ08, and distinguish reduced processing from reduced billed credits.

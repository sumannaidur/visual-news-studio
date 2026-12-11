# Delivery and editable project retention

## Normal post-delivery retention (RC.29.7)

After current QA and local packaging, run `python scripts/production.py finish PROJECT --manifest publication/first/manifest.json` using the actual manifest path. Finish reports the delivery, cleanup disposition, and the project footprint against **50 MB (50,000,000 logical bytes)**. This is a storage target, not permission to remove evidence or lower quality.

When the owner has given standing permission for generated renderer-frame cleanup, verify that all writers are stopped, review and external dependencies have released the frames, and reconstruction inputs remain. Then use the existing scoped flags; no routine owner prompt is needed:

```text
python scripts/production.py finish PROJECT --manifest publication/first/manifest.json --owner-authorized-generated-frame-cleanup --confirm-writers-stopped --confirm-dependencies-released
```

The flags are verified caller assertions, not approvals for unknown files. Finish requires all seven stages, applicable artistic acceptance, canonical QA, and an intact package (or an explicit owner decision declining packaging). It can release only eligible full-range renderer JPEGs with QA, ledger, manifest, and journal pins. It plans, quarantines, runs live read-only QA and purges through the guarded lifecycle, then rechecks delivery. Incomplete projects, stale or ambiguous evidence, exclusions or active writers refuse cleanup. Never retrospectively apply these flags to an older project based on a new skill release.

## What stays and what the limit means

- Keep original source snapshots and artwork, project-authored code and media, the editable script/plan/configuration, narration and timing, licensed assets and edits, captions, and required review or recovery evidence. Keep canonical and publication media and manifests whose integrity depends on the stored bytes. Preserve `visual/prototype-review.json` and dependent diagnostic media/evidence while current gates reference them.
- Do not delete unknown files, independent published packages, studio exports, or old projects automatically. A filename that looks temporary is not evidence of safe deletion. For new throwaway diagnostics unrelated to accepted evidence, use producer-owned temporary workspaces and close their lifetime once their work ends.
- Project bytes count regular files in the project, not model installations, sibling quarantines, or filesystem block allocation. Incomplete measurement is not a pass. If protected files exceed the target, report it and keep them; lossless re-editability plus full-quality exports may exceed 50 MB even after eligible frame cleanup. Do not claim a universal cap until source-only reconstruction and safe external delivery retention are tested and authorized.

## Diagnose or recover a specific project

Use an offline project with all workers stopped. Keep inventory, proposal and recovery reports outside the scanned project. Hashes and artifact links are evidence, not deletion permission.

| Need | Entry point |
| --- | --- |
| Exact inventory and exclusions | `python -I scripts/artifact_inventory.py PROJECT`. The scan is capped at 50,000 entries and evidence JSON at 16 MiB. Links, reparse points, hardlinks and nonportable entries are excluded. |
| Independent media verification | `qa.py replay` with the original video, render evidence, preflight, mix evidence and captions. It refuses completion and output-directory mutation. |
| Manual checkpoint plan and quarantine | `cleanup_plan.py PROJECT RELEASE_JSON --mode minimal`, then `cleanup_quarantine.py` with the exact owner-authorized plan digest and verified writer inactivity. Quarantine is reversible on supported filesystems and is not reclaimed space. |
| Interrupted cleanup or restore | `recovery_inspect.py PROJECT QUARANTINE --plan-sha256 ORIGINAL_DIGEST` is read-only. Preserve the project and journal. Use `cleanup_restore.py` with the original authorized plan digest and stopped writers only for a valid reversible state. Never retry a torn or interrupted purge blindly. |
| Manual permanent purge | Use `cleanup_purge.py propose`, obtain owner approval for the exact purge digest, then use `purge` with that digest. It requires live QA and pin checks; no broad recursive deletion. |
| Confirm re-edit inputs or restore an exact missing source | `reconstruction_audit.py --render-evidence` (optionally `--extended --mix-evidence`) checks recorded input pins; it does not prove rebuildability. `source_restore.py` accepts only a matching trusted copy with the original pin and cannot overwrite. See each command's `--help`. |

For release testing only, run `python -I scripts/tests/test_qa.py --retention-lifecycle`. This exercises real media, QA, quarantine, restore, purge and isolated reconstruction in a disposable fixture, not in a user project. A successful fixture does not prove a particular production fits 50 MB.

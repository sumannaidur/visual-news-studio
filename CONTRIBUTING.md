# Contributing to Visual News Studio

Thank you for helping improve this early-stage, local-first Agent Skill. Please keep changes focused and establish what was actually tested. The project is maintained through GitHub issues and pull requests; no response time or release date is guaranteed.

## Choose a contribution

- Reproduce an installation or runtime problem on your own hardware.
- Correct inaccurate documentation or a broken link.
- Add a focused regression test for a reproducible defect.
- Improve a native backend, diagnostics, performance or recovery without changing established contracts unnecessarily.

For larger architectural changes, open an issue first with the problem, proposed scope, compatibility considerations and a way to verify the result. Do not open fabricated issues or claim that a feature is widely used without evidence.

## Develop in a source checkout

1. Fork the repository if you do not have write access, clone your fork and create a descriptive branch from the current main branch. Keep unrelated work in separate branches.
2. Read the [skill workflow](skills/video-creator/SKILL.md), [reference index](skills/video-creator/references/reference-index.md) and the relevant technical guide before changing behavior.
3. Use Python 3.10+ and Node.js 22+. Rendering tests also need Chromium and FFmpeg/FFprobe; the narration suites may need configured local runtimes. See [runtime requirements](skills/video-creator/references/capabilities.md) and [tested configurations](skills/video-creator/references/tested-configurations.md).
4. Keep generated projects, downloaded models, private assets, credentials and media outside the checkout and installed skill. Developer fixtures are for testing, not production artwork.
5. Modify the smallest relevant source and add or update a regression where applicable. Preserve existing projects and versions; do not silently change contracts or replace local tools with paid services.

The Windows installer can replace an existing skill installation (with recoverable backups). Review the [installation instructions](README.md#install-windows-powershell) before using it. Normal installations omit developer fixtures and tests; run development tests from the source checkout instead.

## Verify changes

From the repository root, run the relevant checks:

```sh
python .github/scripts/audit_repository.py
python skills/video-creator/scripts/tests/run_all.py --list
python skills/video-creator/scripts/tests/run_all.py --only core,node
```

The audit checks tracked files, including version labels, relative documentation links and licence consistency. Node.js is required by the repository audit. For new files, stage them with Git before running the audit so they are included. The test runner lists the actual suites and dependency requirements; use the [test guide](skills/video-creator/scripts/tests/README.md) for targeted and full checks. Use `--strict` when your environment has all required dependencies and you need skips to fail the run.

- Run relevant focused tests, and full suites where feasible.
- Report pass, fail and skipped checks separately. State dependencies you could not exercise.
- For media and rendering changes, inspect actual output and report what was observed. Synthetic fixtures do not establish real narration or artistic quality.
- For performance claims, specify the commit, machine, tools, inputs, output dimensions and measurement method; retain comparable baseline evidence.
- Review the [CI workflow](.github/workflows/repository-integrity.yml) and [qualification contract](skills/video-creator/references/qualification.md). CI does not establish full production qualification, 8 GB performance or cross-host parity.

## Submit a pull request

Open a pull request targeting main. Describe the problem, relevant issue (if any), changes, tests and limitations. Keep release/version changes coordinated across the descriptor, README and release notes; do not publish a release without maintainer approval. When a material change affects an existing candidate or project, explain recovery or compatibility implications. If using AI-assisted coding, review and take responsibility for the resulting changes.

## Report bugs responsibly

Use the [issue templates](https://github.com/sumannaidur/visual-news-studio/issues/new/choose). Include:

- Exact Git commit, agent host and OS; Python, Node, browser and FFmpeg versions where relevant.
- Minimal reproduction steps, expected and actual behavior, and the failing stage or error.
- Relevant sanitized diagnostic output, and whether a runtime/model was configured.
- Any checks you tried, including skips or blockers.

Never place API keys, OAuth tokens, personal project details or private/licensed source material in a public issue. For a suspected security vulnerability, use GitHub's private vulnerability reporting if enabled. If it is unavailable, ask the maintainer for a private reporting channel without posting exploit details.

## Community and licensing

Be respectful, constructive and evidence-focused. Welcome learners, give actionable feedback and avoid harassment, discrimination, spam or fabricated results. The maintainer may moderate clearly inappropriate contributions. Submit only work you have permission to contribute under the project's [Apache-2.0 licence](LICENSE); preserve third-party notices and attribution. Read the [third-party notices](skills/video-creator/THIRD_PARTY_NOTICES.md) before adding dependencies, fonts, model references or assets. The project licence does not establish rights to third-party material or generated videos.

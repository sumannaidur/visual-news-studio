# Visual News Studio — Video Creator

A local-first Agent Skill that creates original, sourced, narrated animated explainers from a topic. Main is the only development branch.

**Development version:** 3.0.0-rc.13-dev. The latest published prerelease remains [v3.0.0-rc.3](https://github.com/sumannaidur/visual-news-studio/releases/tag/v3.0.0-rc.3). Main is not a stable release. See the [skill workflow](skills/video-creator/SKILL.md), [package README](skills/video-creator/README.md) and [release notes](skills/video-creator/RELEASE-NOTES.md).

## Install

Use the published release ZIP for a pinned evaluation, or clone main to test the latest development version.

```powershell
git clone --depth 1 --branch main https://github.com/sumannaidur/visual-news-studio.git
Set-Location visual-news-studio
powershell -NoProfile -ExecutionPolicy Bypass -File .\install-skill.ps1 -Agent Both -Check
```

The installer supports Codex and Claude Code, not Antigravity. For Antigravity, close the host and copy the entire `skills/video-creator` directory into its configured skill directory (the existing Windows global installation may be under `$HOME\.gemini\config\skills`). Back up the existing installation first. Restart the host, check SKILL.md version and run doctor.py and preferences.py resolve --check. Keep models, settings and projects outside the installed package.

## Scope and constraints

- Nine native visual backends and a mixed-style dispatcher; backend availability does not establish production readiness. 3D is excluded by the current subject-neutral production contract.
- Original project-local drawings and traceable rights-cleared authentic evidence; no bundled production art, Blender, paid APIs or new models.
- Measured narration, project-owned cast, authored state/action changes, source pins, complete preview and storyboard inspection before full delivery. Paper and the shared SVG shot core expose bounded articulated motion; Paper and Tech have shared-performance browser demonstrations, not generalized character-animation qualification.
- Five locale routes through configured local narration runtimes. Technical QA, sampled visual review, continuous listening and human publication approval are distinct.
- Developer fixtures remain under scripts/tests only; never use them as production artwork.

The 8 GB target and professional visual quality are not yet verified. Run `python skills/video-creator/scripts/tests/run_all.py --list` to inspect test registration. Full testing requires the listed local dependencies; skipped suites are not passes.

Optional owner branding and platform-specific copy: [audience and publishing](skills/video-creator/references/audience-publishing.md). No automatic uploads or guaranteed engagement.

Ongoing channel planning: [topic discovery and editorial queue](skills/video-creator/references/discovery.md). The queue is local and persists outside the installed skill.

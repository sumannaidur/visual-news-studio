# Visual News Studio — Video Creator skill

Current prerelease candidate: `3.0.0-rc.3` on `main`.

Turn a topic into a complete original, sourced, narrated and animated MP4 with free local tools. The skill includes nine native styles, experimental multi-style dispatch on one narration timeline, original scene and character construction, speech-timed choreography, optional authenticated documentary evidence, local narration and audio mixing.

**Start here:** [SKILL.md](skills/video-creator/SKILL.md). The [reference index](skills/video-creator/references/reference-index.md) distinguishes current production instructions from historical experiments. The [package README](skills/video-creator/README.md) and [release notes](skills/video-creator/RELEASE-NOTES.md) contain capability history and limitations.

Installable release candidate, not production-qualified. See the [release page](https://github.com/sumannaidur/visual-news-studio/releases) for published versions and the release notes for limitations.

## Current quality contract

- Complete the requested task through all seven stages unless an actual blocker or requested review mode applies. A preview is not the completed video.
- Use meaningful topic-specific artwork, continuous narration-linked visual storytelling and actual subject animation. Correct defects in source, then rerender; never approve them by rewriting a review.
- Newly initialized production projects use preview-review-v3: mandatory pinned preview, motion audit, shot and narration/pause-window review. Production revisions preserve the mandatory policy. The gate verifies declared evidence coverage, not artistic or semantic truth.
- Technical QA, agent editorial assessment and human/publication approval remain distinct. Do not claim professional visual quality without evidence.

## Install for Codex or Claude Code on Windows

Close active sessions. From PowerShell:

```powershell
git clone --depth 1 --branch main https://github.com/sumannaidur/visual-news-studio.git visual-news-studio-v5
Set-Location visual-news-studio-v5
powershell -NoProfile -ExecutionPolicy Bypass -File .\install-skill.ps1 -Agent Both -Check
```

Use `-Agent Codex` or `-Agent Claude` to install for only one host. The installer backs up the prior installed skill, checks file hashes and preserves runtime models, saved preferences, projects and Antigravity. Open a new session and check the discovered version. For a pre-existing checkout, fetch the branch and confirm the intended revision before invoking the installer.

On other hosts use their supported complete skill installation mechanism. Check Node.js, Python, FFmpeg/FFprobe, Chromium, fonts, and the configured local narration runtime on the actual execution host. A cloud coding environment does not automatically have local narration models or WSL. No paid APIs, Blender or new model downloads are required by this change.

## Reusable skill only

The package includes configurable scene and character construction, speech-clock action choreography, audio-envelope jaw activity, contact-driven Foley, and the native Adaptive Hybrid dispatcher. See [construction API](skills/video-creator/references/parametric-construction.md). All actual topic-specific assets, evidence, narration and videos are created in the user's project during a skill invocation, not bundled into the skill repository. Synthetic developer fixtures remain only for regression testing; never copy them as production artwork. Previous native diagnostic runs demonstrated two- and three-style execution but did not establish professional artistic quality. Topic-specific benchmark scripts, finished scene modules, source-specific acquisition scripts and their dedicated workflows have been removed.

The integrated scene-craft layer adds contact-aware pose blending, deterministic atmosphere, analytical vertical impacts, projected support checks and existing-mixer spatial audio layout. See [scene craft](skills/video-creator/references/scene-craft.md). These are bounded mathematical primitives, not a natural-animation or general physics engine. The next qualification is ordinary topic-driven Antigravity production testing, not more standalone benchmark content.

## Acceptance status

Development only. The prior Antigravity V2 audit records technical production completion, but not the required visual quality. V5 native installation, full rendering, synchronized playback and artistic acceptance are not yet established. Older completed project artifacts remain unchanged. Main is the canonical skill branch; historical development commits remain in Git history.

See [rendering and speech review](skills/video-creator/references/rendering.md#speech-review-extension-v3), [quality review](skills/video-creator/references/quality-review.md), and [speech choreography](skills/video-creator/references/speech-choreography.md).

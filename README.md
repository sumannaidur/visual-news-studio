# Visual News Studio — Video Creator skill

Current development candidate: `3.0.0-rc.2-adaptive-hybrid.5` on `main`.

Turn a topic into a complete original, sourced, narrated and animated MP4 with free local tools. The skill includes nine native styles, experimental multi-style dispatch on one narration timeline, original scene and character construction, speech-timed choreography, optional authenticated documentary evidence, local narration and audio mixing.

**Start here:** [SKILL.md](skills/video-creator/SKILL.md). The [reference index](skills/video-creator/references/reference-index.md) distinguishes current production instructions from historical experiments. The [package README](skills/video-creator/README.md) and [release notes](skills/video-creator/RELEASE-NOTES.md) contain capability history and limitations.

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

## Experimental next-architecture slice (P0)

The current package additionally contains a bounded Paper construction prototype: generated adult contours, configurable interior and rigid box, fixed-length rig, supported two-hand transfer, bounded lateral gait, seated two-person performance and a resolved-cue action dispatcher with shared absolute-time state. The original-artwork policy permits reusable parameterized construction code but not copying finished artwork. See [prototype API](skills/video-creator/references/parametric-construction.md). Focused source checks passed 3,897 assertions across the transfer, gait and conversation fixtures. Native browser capture, visual acceptance and a real narration benchmark remain pending. The experimental dispatcher now computes generated-state action measurements. The FFmpeg storyboard tool has been exercised on the matching historical 81.2-second Kannada flight-ticket preview (53 review windows, 18 PNG pages) and a synthetic regression. This does not replace existing production gates or prove visual improvement. P0.9 adds a hash-bound contact-to-Foley compiler for generated Paper actions in single-style and hybrid render evidence, using explicitly authored materials and existing procedural assets. Its synthetic-media regression passed; the native mixer integration test and narrated benchmark remain pending. This is not a new production release or a claim of professional visual quality.

## Native narrated diagnostic

Run `python skills/video-creator/scripts/benchmarks/run_transfer.py <new-directory-outside-skill>` with installed eSpeak (English diagnostic only), Node 22+, Python, FFmpeg and Chromium. This is a bounded test of actual speech-timed transfer, native frame capture, storyboard and Foley mixing, not a normal production or artistic acceptance. The first public CI run failed at Chromium startup; switching to Ubuntu 24.04 and adding an explicit browser probe resolved that blocker. [Run 46704304010](https://github.com/sumannaidur/visual-news-studio/actions/runs/46704304010) produced a 146-frame native speech-timed MP4 and passed all seven audio/mux checks. Both MP4 hashes and both storyboard hashes were independently verified after retrieval; the final MP4 decoded without errors. The human-action sequence is readable but still stiff, with awkward raised elbows, flat near-front staging and a fixed wide shot. Artistic acceptance remains open. Do not migrate the remaining renderers based on technical success alone. Consult the [Native transfer diagnostic workflow](https://github.com/sumannaidur/visual-news-studio/actions/workflows/transfer-diagnostic.yml) for artifacts (seven-day retention). No production narration provider or rendering security flags were changed.

## Acceptance status

Development only. The prior Antigravity V2 audit records technical production completion, but not the required visual quality. V5 native installation, full rendering, synchronized playback and artistic acceptance are not yet established. Older completed project artifacts remain unchanged. Main is the canonical skill branch; historical development commits remain in Git history.

See [rendering and speech review](skills/video-creator/references/rendering.md#speech-review-extension-v3), [quality review](skills/video-creator/references/quality-review.md), and [speech choreography](skills/video-creator/references/speech-choreography.md).

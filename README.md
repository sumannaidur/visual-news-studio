# Visual News Studio — Video Creator

A local-first Agent Skill that discovers and creates original, sourced, narrated visual stories about the real world. Its default editorial direction is overlooked, verified and consequential real stories that deserve wider attention. Bare invocation searches India nationwide first, then worldwide, with no preference for any Indian city or state, and prioritizes current developments, and selects the language and voice for the researched audience. Explicit educational requests remain supported.

**Development version:** 3.0.0-rc.31.5-dev. The published [Testing Point One prerelease](https://github.com/sumannaidur/visual-news-studio/releases/tag/testing-point-1) is a historical baseline, not this candidate. Main is not a stable release. See the [skill workflow](skills/video-creator/SKILL.md), [package README](skills/video-creator/README.md) and [release notes](skills/video-creator/RELEASE-NOTES.md).

## Install

Add `-Economy` to the Windows install command to enable [Economy Mode](skills/video-creator/references/preferences.md#economy-mode) for new projects in the shared user preference store. Update every host using that store before starting a new project. Older skills may reject the extra key. To revert, run `python -I skills/video-creator/scripts/preferences.py unset economy` from this checkout before switching back.

For release evaluation, use a clean Git checkout of the exact CI-passing candidate commit on every host. A ZIP installation does not record Git origin and cannot satisfy the VQ08 origin check. The published Testing Point One ZIP is historical. The commands below select the combined candidate. See [controlled qualification](skills/video-creator/references/qualification.md#vq08--quality-first-controlled-cross-agent-comparison).

```powershell
git clone --depth 1 --branch release/rc-31-4-economy https://github.com/sumannaidur/visual-news-studio.git
Set-Location visual-news-studio
powershell -NoProfile -ExecutionPolicy Bypass -File .\install-skill.ps1 -Agent Both -Check
```

The installer installs production files only; developer tests and fixtures remain in the repository. Use `-IncludeDeveloperTests` only for development. Existing installations are moved to recoverable backups before replacement.

For Antigravity, close the host and explicitly supply its configured skills directory (example only; verify the path first):

~~~powershell
.\install-skill.ps1 -Agent Antigravity -SkillsDirectory "$HOME\.gemini\config\skills" -Check
~~~

To uninstall, close the host and run the corresponding command:

~~~powershell
.\install-skill.ps1 -Agent Both -Uninstall
.\install-skill.ps1 -Agent Antigravity -SkillsDirectory "$HOME\.gemini\config\skills" -Uninstall
~~~

Uninstall moves the named skill to a recoverable backup; it never deletes project data, models, preferences or runtimes. Restart the host after installation and run preferences.py resolve --check with actual runtime settings for a new project. It invokes Doctor; use standalone doctor.py for setup diagnostics or troubleshooting.

## Invoke

Restart the host after installation. In a fresh session, invoke:

`/video-creator`

Resume an active project first. Otherwise search current news India-wide, then worldwide, and compare the exact angle against recent public YouTube/Reels search results and channel history. Hold if searches are blocked or no verified, video-distinct angle qualifies. Autonomous discovery requires a truthful visual hook, early answer and a further evidence-backed reveal; within each geographic tier, freshness breaks quality ties. A supplied topic is honored. For autonomous social films, build one complete portrait story and both platform packages, with a brief invitation to like and follow after the answer. The optional owner channel profile, models, preferences, queue and projects are outside the skill. Explicit upload approval is separate.

## Release verification

1. **Discovery and script:** verify the exact-angle gate and India ranking; test one actual live discovery run and inspect the visible hook, payoff and closing line.
2. **Narration and creative plan:** audition actual story lines through an installed local voice. Check delivery by listening, not waveform or duration alone. Verify the scene plan against measured speech.
3. **Visuals and sound:** preview the hardest shot; then inspect the complete phone-size preview, final captions, and sound mix at the normal acceptance gates.
4. **Delivery and storage:** check exact platform copy, covers, publication admission and the footprint after scoped cleanup. Use `python scripts/production.py storage PROJECT` to inspect a quiescent project without cleaning it. Preserve editable inputs and disclose any 50 MB overage. [Compact delivery and restore](skills/video-creator/references/retention.md#build-a-50-mb-compact-candidate-and-restore-edit-inputs) checks a separate 50 MB limit on the entire portable folder.
5. **Before releasing:** test installer and project CLI on the exact candidate on Windows, and one real production including listening and re-editing from retained inputs. A fixture or passing CI is not production qualification.

## Scope and constraints

- Ten native visual backends (Cinematic World, CPU-rendered 3D, added in RC.21) and a mixed-style dispatcher; backend availability does not establish production readiness. The legacy 3D Explainer stays excluded from the subject-neutral contract.
- Original project-local drawings and traceable rights-cleared authentic evidence; no bundled production art, Blender, paid APIs or new models.
- Measured narration, project-owned cast, authored state/action changes, source pins, complete preview and storyboard inspection before full delivery. Paper and the shared SVG shot core expose bounded articulated motion; Paper and Tech have shared-performance browser demonstrations, not generalized character-animation qualification.
- Five locale routes through configured local narration runtimes. Technical QA, sampled visual review, continuous listening and human publication approval are distinct.
- Developer fixtures remain under scripts/tests only; never use them as production artwork.

New subject-neutral productions use the pinned independent review packet and actual visual evidence (see [independent artistic review](skills/video-creator/references/quality-review.md#independent-artistic-review-rc21)); `scripts/native-api.mjs` prints and checks native style APIs. The 8 GB target and professional visual quality are not yet verified. Run `python skills/video-creator/scripts/tests/run_all.py --list` to inspect test registration. Full testing requires the listed local dependencies; skipped suites are not passes.

Portrait delivery defaults to Shorts and Reels unless explicit targets or an enabled profile override. One checked short-form master up to 50 MB, separate paste-ready copy, optional per-platform covers and advisory posting times: [audience and publishing](skills/video-creator/references/audience-publishing.md). No automatic uploads or guaranteed engagement.

Ongoing channel planning: [topic discovery and editorial queue](skills/video-creator/references/discovery.md). The queue is local and persists outside the installed skill.

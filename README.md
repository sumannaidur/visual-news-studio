# Visual News Studio — original SVG craftsmanship

Branch: original-svg-craftsmanship. Skill version: 3.0.0-rc.2-svg.4.

A separate development line for agent-authored original artwork. The agent creates its own subjects, environments, objects, characters and motion for each new topic. No prebuilt object/character library, fixed visual templates or cross-project artwork imports. Existing local narration, nine native style routes, rendering, audio and QA infrastructure remain. The older asset-library direction and experiments remain on main. Technical capability is not evidence of artistic quality. The practical construction manual covers SVG contour design, projection, human posing, materials, animation and repair without supplying any finished visual assets.

Read [SKILL.md](skills/video-creator/SKILL.md) and [original SVG craftsmanship](skills/video-creator/references/original-svg-craftsmanship.md). Windows Codex/Claude Code install (after closing active sessions):

```powershell
git clone --depth 1 --branch original-svg-craftsmanship https://github.com/sumannaidur/visual-news-studio.git visual-news-studio-svg
Set-Location visual-news-studio-svg
powershell -NoProfile -ExecutionPolicy Bypass -File .\install-skill.ps1 -Agent Both -Check
```

This replaces the existing video-creator installation for the selected agents, with automatic backup; it does not change preferences, runtime models, existing projects or Antigravity. Do not install until ready to evaluate this branch. For rollback install from main using a separate checkout. Native installer execution and new production quality are unverified.

All nine native styles now have explicit original-artwork construction and review procedures. The style runtimes remain unchanged; no cross-style artistic parity or native acceptance has yet been established.

The production entry point is now a compact seven-stage workflow. Read the [reference index](skills/video-creator/references/reference-index.md) for active versus legacy guidance. The detailed drawing method remains in svg-construction-method.md. No rendering/runtime changes in this revision.

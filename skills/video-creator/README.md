# Video Creator 3.0.0-rc.30.12-dev

**Status: VQ01–VQ08 combined development candidate, not production-qualified.** See [SKILL.md](SKILL.md) for the controlling seven-stage workflow. [Release notes](RELEASE-NOTES.md) describe historical changes; they do not establish the current candidate's quality.

## Start

The normal editorial direction is cinematic, evidence-grounded reality-based storytelling, not classroom-style lessons. A bare /video-creator invocation first resumes active work, otherwise discovers verified undercovered public-interest stories, prioritizing India nationwide, then worldwide for current events, without preference for any Indian city or state. Investigate actual causes and consequences and develop a connected visual narrative before writing narration. Select the audience language and audition compatible voices for each newly discovered story; explicit requests take precedence. Explicit topics and educational requests remain supported; no fixed style or plot is imposed. Choose the strongest achievable native or mixed treatment for the actual story. Paper is one option, not a default carrier; use specialist views only where they improve understanding. Use Cinematic World (CPU-rendered 3D, RC.21) when space, scale or a physical mechanism carries the story; the older 3D Explainer remains diagnostic-only. See [discovery](references/discovery.md) and [narrative](references/narrative.md).

By default a video request runs autonomously from topic to final deliverable. Internal checkpoints are agent-owned review and recovery steps; no routine approval or repeated prompt is required. Use guided or checkpoint mode only when the owner explicitly wants intermediate decisions. See [execution control](SKILL.md#execution-control--one-invocation-to-delivery). The host must support the required tools and sufficient execution time; a material unrecoverable blocker is reported honestly, and publication remains a separate human decision.

- Resolve new-project settings with `python scripts/preferences.py resolve --check` using actual configured runtimes; it invokes Doctor. Standalone Doctor is useful for setup and troubleshooting.
- Use the [subject-neutral production contract](references/subject-neutral-production.md) for new projects; initialize with both `--production --subject-neutral`. Projects and downloaded evidence must stay outside the installed package.
- Read the [reference index](references/reference-index.md) for the current stage and chosen native style(s). Use the current project to author recognizable people, places, props and actions. Do not copy examples or generic stock characters.
- Complete the requested video only after actual validation; report any blockers instead of relabeling a preview as final.

## Capabilities and limits

| Area | Current scope |
| --- | --- |
| Visuals | Ten native backends, nine admitted by the subject-neutral gate; Adaptive Hybrid dispatches multiple native groups. Actual production execution still requires qualification. |
| Human motion | Project-owned planar rigs with walk, reach, transfer and conversation; bounded shared performance in Paper and the shared SVG shot core, with Paper/Tech browser demonstrations. No general physics solver, arbitrary-view realism or guaranteed lip-sync. |
| Narration | Local Kokoro (Hindi) or Mithi (five supported locale routes); requires configured runtime. Verify actual speech/timing. |
| Sound | Explicit material/contact events, bounded projected ambience/Foley layout and local mixer; automatic sound direction and full production audio quality are not qualified. |
| Evidence | Project-owned original illustrations or traceable rights-cleared authentic stills; exact source snapshot excerpts are checked, not factual entailment. |
| Delivery | Pinned preflight, preview, storyboard, rendering and QA; no claim of independent artistic acceptance or 8 GB performance. |

## Runtime and repository

Python 3.10+, Node 22+, FFmpeg/FFprobe, Chromium, fonts and local voice runtime. No Blender or paid services. See [capabilities](references/capabilities.md). Tests and synthetic fixtures are developer-only and omitted by the normal installer. Run `scripts/tests/run_all.py --list` from the source checkout (or an explicit developer installation); skipped checks are not passes. Historical production and diagnostic records remain in Git history and pinned releases, not a live instruction path. Preserve older projects with the matching historical version if their source APIs differ.

## Audience and channel publication

Per-shot style comparison for auto plans, truthful curiosity and payoff, optional owner-profile watermark and checked platform publication package by default, including one checked master for compatible targets, separate paste-ready copy, optional per-platform covers, subtitles and advisory posting times. Portrait defaults to Shorts/Reels; explicit/profile targets override. Use production.py finish directly for normal delivery. See [audience and publishing](references/audience-publishing.md). No guaranteed reach or automatic publication. Owner-approved YouTube native scheduling is supported separately, subject to actual account/API authorization.

## Topic discovery

Use [discovery and editorial queue](references/discovery.md) for host-led public research, evidence-based audience hypotheses, persistent ranked upcoming topics, duplicate checks and completed/published history. No internet-wide uniqueness or audience reach guarantee.

## Optional YouTube publishing

After reviewing a finished publication package, use the separate [YouTube publisher](references/youtube-publishing.md) for owner-approved private uploads, public uploads or native scheduling. Local OAuth, exact package/channel approval, durable duplicate protection and remote verification are required. Instagram stays manual. No change to the seven production stages.

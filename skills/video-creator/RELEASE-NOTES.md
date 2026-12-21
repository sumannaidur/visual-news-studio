# Release notes

## 3.0.0-rc.31.5-dev — Development candidate

- Draw paired paths and cross supports from a shared moving centreline. For realism, stop before full capture when independent preview inspection is unavailable.
- Show unfinished stages and unverified MP4s on resume. Report verified narration reuse separately from unknown host costs.
- For requested realism set `realistic_environments=true`. Require material, setting, lighting and viewpoint direction plus a reviewer decision on each shot. This requires actual inspection.
- Existing projects retain their package pins. Keep the matching install for resume. New version qualification remains open.

## 3.0.0-rc.31.4-dev — Combined development candidate

- Integrate RC.31.3 puzzle-based discovery, the narration-only audio path, storage reporting and verified compact export and restore. The portable folder cap includes the MP4 and edit inputs. Larger originals stay intact.
- Opt into Economy Mode with `-Economy` at installation or `economy=true` at resolve. Reduce routine output, estimate script length locally and allow natural 45–60 second endings for default vertical shorts. Preserve explicit targets and evidence.
- New vertical projects up to 60 seconds check three spoken passages before narration. Draft plans identify the shots covering each passage and distinguish word matches from wider segment ranges.
- Add optional distal leg joints, layered parallax, directional contact shadows and group framing. Reject identical action states and copied observation/meaning pairs on different spoken passages.
- Report short speech masking risks and support optional narration-driven SFX and Foley ducking. Consolidate planar construction and story guidance.
- Flag the longest multi-phrase shots and assets shared across a draft before rendering. Add a distance-driven stride helper for level ground. Check existing action evidence before full capture.
- Reviewers see timestamps for sustained similar compositions in existing contextual materials. The scan reuses decoded storyboard samples. Intentional holds remain available.
- Indexed provisional reviews must explain every speech window before full capture. Compare the observed viewpoint against the plan in the same shot review. Mismatches and incomplete visual explanations enter repair history. Complete observations before submitting the immutable response.
- Remove the unused premix WAV pass and create only active audio sidechains to avoid narration and Foley mix failures.
- Use supported FFmpeg timing options for prototype and review samples. Apply a 50,000,000-byte limit to short-form masters at packaging and final delivery.
- Consolidate repeated production guidance, remove obsolete experiment paths and keep historical change logs in Git. Use the matching pinned revision for existing projects.

This candidate needs a real full-resolution film, continuous audiovisual review and target hardware measurements before release. Automated checks alone cannot establish quality.

[Earlier release notes through RC.30.12](https://github.com/sumannaidur/visual-news-studio/blob/fffbdc76f7a851d82c4258bb4ea51e0fe8294747/skills/video-creator/RELEASE-NOTES.md)

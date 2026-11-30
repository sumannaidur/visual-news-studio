# P001.3 — modular character feasibility (Paper only)

P001.2 established that the native renderer can display the supplied original SVG specimen; the independent candidate remained artistically weak. Test a different asset-authoring approach before changing the renderer. Scope: static artwork, original local code, one seated character, generic aircraft-style seat and minimal floor. No full film, new dependencies, external asset downloads, Blender, or production ledger completion. Do not register or promote a diagnostic specimen as an approved production asset.

## A. Supplied capability specimen

The examples/p001-3-modular-study.mjs factory partitions the exact P001.2 SVG into ten authored layers (environment, seat, far/near leg, head, far arm, torso, ticket, near arm, foreground armrest). The original reading pose retains its original geometry. Resting swaps three independently drawn arm/ticket layers; lower body, torso and head remain unchanged. Alternate identity swaps authored hair/face artwork and palette; it deliberately shares the same body proportions and fixed view. This is a limited modular illustration, not general pose interpolation, an anatomy generator, a 3D model, an IK rig or evidence of correct support. A pose-specific redraw is permitted and often preferable to rigidly rotating a whole bent limb.

From the installed skill directory, run the Node source-assembly test:
`node references/examples/test-p001-3-modular-study.mjs`

For each new project-local topic file, run:
`node references/examples/build-p001-3-topic.mjs <new-topic.js> original reading finished`

Use the existing Paper keys-only diagnostic path and valid diagnostic timing covering 1.5 seconds. The adapter preserves aspect ratio, embeds local SVG, records source hashes and refuses overwrites. Render the following using separate output directories and matching settings:
- original / reading / finished
- original / resting / finished
- alternate / reading / finished
- original / reading / neutral
- original / resting / neutral

The neutral mode changes paint but retains the same shape paths, and is for silhouette review only; it is not a P001.1 world-anchor structure overlay. Compare the actual rendered shape, identity continuity, arm/torso seams, both hands, card placement, support, and alternate face. Preserve native frames and crop(s), including unsuccessful versions. Do not mark this specimen visually ready just because its assembly test passes.

## B. Independent modular candidate

Create a new character identity (not traced or copied from A) using the P001.1 shared structural approach and P001.2 authored organic contours. Choose a coherent fixed side/oblique view and make a single project-local artwork factory. Separate reusable seat, lower body, torso, head/hair, arms, hand/object occlusion layers and palette; document part pivots, overlap boundaries, support and meaningful world/projected anchors. Author two clearly different seated upper-body poses (e.g. reading a ticket versus resting the hand and ticket on the lap) with the same recognizable face and body. Maintain proportions and physical support; use pose-specific contours rather than forced rigid rotation or stretching when needed. Create a visually distinct alternate identity with independent face/hair shapes and deliberate appearance changes, not just a recolor. Do not require a second body type for this bounded study.

Use one versioned source factory for neutral structural and finished frames; generate both from the exact same final factory/source identity. Re-render neutral evidence after any geometry edits. Keep a clear manifest of source hashes, pose/identity, camera, frame settings, actual output hashes, and observations; separate diagnostic evidence from production evidence. Render neutral masses and shared anchors using P001.1; inspect meaningful anatomical joints, surfaces and occlusion rather than trusting matching contact coordinates. Preserve source and failed attempts. The existing planar characterIdentity/characterRig can be useful for later compatible articulated views, but do not force it into this fixed oblique study. No asset-registry changes are needed for the diagnostic.

## C. Acceptance and stop

Inspect A and B at delivery and crop scale. Require identity continuity, clearly different believable upper-body poses, connected organic contours, convincing seat/hand/sole contacts, correct perspective and a genuinely distinct alternate face. Record observations with image paths and visible defects. A source assembly pass or same-file hashes cannot establish artistry. If A is acceptable and B is not, distinguish authored asset quality from renderer capability; do not prescribe more generic geometry automatically. If A fails, inspect the actual artwork and seams, not just the renderer. Keep all results pending owner review and stop before animation or further integration. A static study cannot establish motion, sound or physics over time.

## P001.4 follow-up

The modular experiment retained identity but independent contours remained weak and declared forearm lengths changed across poses. An explicitly approved [bounded Blender diagnostic](blender-character-experiment.md) is the next feasibility test only; do not reinterpret this P001.3 procedure as general Blender authorization.

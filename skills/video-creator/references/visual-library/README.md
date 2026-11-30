# Original editable visual library

Normal scene-first production uses original source assets, not a sequence of mandatory tests. This directory begins a small authored scene library; it is not a preapproved professional asset pack. Do not reuse a design merely because it is available.

## Kitchen, cook and cooker — Paper candidate

- `kitchen-scene.mjs` is original editable SVG artwork with a shared kitchen/counter, a shallow side-view cook, vessel exterior/section, stove, bowl, plants, utensils and time-dependent spoon/steam/bubble movement. Inspect and extract component functions for compatible new scenes; keep lighting, scale, role, view and contact coherent. The function returns defs, body and viewBox, 720 x 1160, for establish/pressure/temperature/outcome and progress 0..1. It embeds Kannada example labels and is not a universal or locale-neutral topic template. A new topic must use its own script, localized labels, resolved plan, cues, scene timing, art and sound.
- SHA-256 of artwork: 3f95f169059b0279bfa35d65595df17a61f9fd018df2f24a872d6e2d4538232b.
- The actual earlier project snapshot's native Paper host displayed four frames and a 689-frame 540x960 30 fps reference preview in Chromium, encoded H.264/AAC with previously synthesized 22.95-second Kannada narration. Frame decode passed. A separate review capture used the archived host/engine rather than the packaged render CLI, so no new production/preflight acceptance is asserted. Only one voice, no new scene mix, limited stylized motion, repeated framing and nonphysical steam/bubbles. Human approval pending. Original reference adapter below reproduces only that known duration and visual layout; not a production plan, nor a generic prompt handler.
- For a fixed reference reproduction only: `node references/visual-library/build-kitchen-topic.mjs <new-topic.js>`. Use the matching existing 22.95-second narration timeline; the fixed shot times are not appropriate for different audio. For ordinary production do not run this reference adapter. Use an authored topic driven by the actual resolved plan.

## Reuse in every style

The useful production change is to keep **editable artwork separate from shot orchestration**. Build a scene from coherent environment, focal objects, distinct character poses and their shared action state. Use compatible reviewed source where available; bundled candidates must be examined and corrected before relying on them. Keep each candidate's identity and limitations. Do not blindly recolor Paper geometry for Whiteboard, Flat Science, Tech, Data, Kinetic Typography, X-Ray, Documentary or 3D. Each native backend retains its own topic interface, visual grammar and capability limits.

Copy selected self-contained original factory files into a project (not inside the skill), retaining exact source and rights evidence. Author a native JavaScript topic using the style's own global topic contract, and call factories through `vcSceneAssets.<exportName>(...)`. Use a scoped assembly manifest, e.g.:

```json
{
  "schema": "video-creator.scene-source",
  "version": 1,
  "assets": [{
    "path": "visual/assets/kitchen-scene.mjs",
    "export": "kitchenScene",
    "sha256": "3f95f169059b0279bfa35d65595df17a61f9fd018df2f24a872d6e2d4538232b"
  }],
  "topic": {
    "path": "visual/topic-author.js",
    "sha256": "<actual 64-character lowercase SHA-256>"
  }
}
```

Run `node scripts/assemble-topic.mjs <project> visual/scene-source.json visual/topic.js`. The assembler checks local paths, declared hashes, source size, unique export names and assembled syntax; writes a new file only, never runs source. Each asset exports a single self-contained named function; no ES imports or external runtime dependencies. It is not a sandbox: only trusted inspected original source. Record source manifest, module files, author topic and assembled topic in the existing production evidence; renderer receives the single assembled JS with no new dependency. Assemble again into a new path when source changes, and use the normal plan/preflight and preview gates. Do not bypass source/rights/registry review or retain redundant frame caches in delivery copies.

Research basis: professional layout/posing and cut-out workflows separate backgrounds, overlays, key poses and scene setup from animation and compositing (https://learn.toonboom.com/modules/layout-cleanup/topic/what-is-layout-posing ; https://learn.toonboom.com/modules/animation-workflow/topic/cut-out-animation-workflow). The original native engine already supports deterministic scene functions. No external software, art, paid tools, Blender or runtime downloads are required by this revision.

## Authored craft components and sets (vns.17)

Phase 2 adds two small original source modules, not a universal generator or fixed video template. `craft-artwork.mjs` exports `craftArtwork(kind,{id,variant,width,height,phase})` returning local SVG body, independently authored anchors and local bounds. Eleven kinds: jar (round/tall/bowl), bench, shelf, wheel (phase in turns for visible wheel marks), kiln, kettle, cup (empty or tea), stove (lit variant), sack, workshop backdrop and tea-stall backdrop. The backdrops use projected flooring, structural details, windows, and exterior depth. Materials are drawn with original contours, layered value gradients and selective texture marks. These are Paper candidates, not reviewed registry assets. Namespaces must be unique per visible instance to prevent SVG gradient collisions. No external image or filter required.

`craft-set.mjs` exports `craftSet(craftArtwork,{kind,width,height})`. Its workshop and tea-stall set layouts create project-local candidate entities and drawer functions for the shared evaluator and Paper adapter. They are static environment/object layouts (the wheel marks can rotate), not complete stories. They intentionally do not include a character, speech or sound. The actual production must independently author people, action and appropriate framing. Choose a relevant component, adapt dimensions/view and inspect actual rendered art; do not shoehorn every topic into these sets.

For an applicable Paper scene, copy the exact four self-contained modules into the project, pin them using assemble-topic.mjs, then in the topic's build(ctx) use:

```js
const A=vcSceneAssets;
const set=A.craftSet(A.craftArtwork,{
 kind:"workshop",width:720,height:720/ctx.stage.ratio
});
const spec=set.worldSpec(ctx.duration);
// Author the actual cast, poses, action tracks, and sound events here.
// Replace static support contacts when a pot is picked up or moved.
const world=A.createSceneWorld(spec,{
 duration:ctx.duration,cue:id=>ctx.cue(id),shot:id=>ctx.shot(id),
 turns:measuredSpeakerWindows
});
const built=A.paperSceneBuild(ctx,world,{
 background:set.background,drawers:set.drawers,
 shots:authoredShotConfig
});
```

Use the exact current resolved shot IDs, authored camera views and appropriate visible entity lists; match the top-level Paper topic's shots and scene IDs as documented in executable-scene.md. World units match the actual stage ratio. A prop's visible base and target surface have their own local coordinates, so scaling and placement should use those anchors instead of guessed screen percentages. For a production action, use authored tracks and bindings, and inspect the actual physical contact, perspective and occlusion. The set's static support contacts are not a substitute for dynamic character review. All nine styles may reuse semantic roles and support relationships, but only the Paper SVG artwork and adapter are supplied here. Other styles need native art/adapters.

Run `node scripts/tests/test-craft-artwork.mjs` for source determinism, unique gradient namespaces, bounded native SVG and declared support alignment. Technical/source tests do not establish visual quality. Native Chromium execution, pixel review, character integration and full video acceptance are pending. No dependency/model download, Blender or extra owner checkpoint.

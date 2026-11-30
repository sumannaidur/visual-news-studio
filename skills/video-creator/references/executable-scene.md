# Executable scene construction — Phase 1

This is the new bridge between planning and style rendering. It addresses disconnected object placement, changing identities, independently timed sounds and impossible handovers. It is not an art generator or a general physics engine. It uses existing renderer, assembly and ledger; no additional dependencies or owner test stages.

## Author the actual world before drawing

For physical scenes, identify the setting, materials, surfaces, focal subject components, character roles, view, scale and sequence of physical changes from inspected factual and visual reference material. Record source/provenance in existing research notes; reference imagery is not permission to copy it. Decide which objects support or hold others and which contacts are essential. Keep this description with existing creative decisions, not a new compulsory ledger stage. A visual plan alone is not a rendered scene.

Use the new createSceneWorld function in scripts/lib/scene-world.mjs for applicable 2D/2.5D scene placement and handovers. Author real artwork separately: each factory draws around a documented local origin and supplies independent local anchors matching its visible geometry. Do not invent a point that only matches an already evaluated contact. Build character poses using the existing rig and authored contours; use the scene evaluator for common object placement, and evaluate actual moving limb geometry from the character's pose. The module does not solve joint anatomy, depth, collision or fingers. An unsupported view/action needs a more suitable authored technique, not fake contact.

## Source and clock

Copy the general-purpose self-contained named exports createSceneWorld (scripts/lib/scene-world.mjs) and, for Paper, paperSceneBuild (references/visual-library/paper-scene.mjs) into project-local source. Author every actual drawer, background and character yourself for this project. No ready-made artwork lookup. Assemble using scripts/assemble-topic.mjs with SHA-256 pins; keep the exact sources as existing visual-production outputs. In the topic build(ctx), use ctx.duration, ctx.cue(id) and ctx.shot(id) as clock functions. Read actual narration-evidence.json in the authoring host, verify speaker_turns and speaker_turn_sample_rate, convert samples to seconds and serialize the relevant data into the project-local topic/assembled source; preserve the source hash. Paper build(ctx) has no ctx.narration property and cannot read files from browser code. Verify actual speaking windows and visible response; never silently substitute empty turns. A visible actor can have a speaker id; an offscreen narrator need not be a visual entity. Speaking windows are segment-level, not lip sync; use existing speechPerformance for approximate model-timed mouth shapes when phonemes are available, with actual rendered face review.

Scene spec v1 (author the actual project, not these example coordinates):

```js
const world=vcSceneAssets.createSceneWorld({
 version:1,
 entities:[
  {id:"shelf",asset:"shelf",anchors:{top:[0,0]},keys:[[0,[300,150,0,1]]]},
  {id:"pot",asset:"pot",depth:2,anchors:{bottom:[0,30]},keys:[[0,[300,120,0,1]]],
   bindings:[{from:0,to:{shot:"end",edge:"end"},target:"shelf",own:"bottom",anchor:"top"}]}
 ],
 contacts:[{id:"rest",a:["pot","bottom"],b:["shelf","top"],from:0,to:{shot:"end",edge:"end"},tolerance:0.5}],
 events:[]
},{duration:ctx.duration,cue:id=>ctx.cue(id),shot:id=>ctx.shot(id),turns:measuredSpeakerWindows});
```

Use actual shot ids and meaningful resolved cue IDs. Pose keys are [time,[x,y,angleDegrees,uniformScale],optional easing]; first at zero, strictly increasing, hold after last. Easing is linear/smooth/hold. Times are seconds or {cue,offset_ms} or {shot,edge:start|end,offset_ms}; use resolved anchors for speech-dependent action, not guessed timestamps. All world coordinates are common authored projected units, positive y downward. Bindings are nonoverlapping intervals: the child's independently drawn anchor follows the target anchor; child rotation and scale stay authored. Static dependency cycles and position jumps at switches are rejected. Free-track poses must match the attachment at switch/release. For a handover, explicitly animate the receiving pose/target and keep a continuous object path. No physics, automatic IK or contact solver is promised.

Use world.at(t).pose(id), anchor(id,name), entities() and speaking(speaker) in actual artwork and action evaluation. world.audit(fps) checks declared projected contacts across output frame times and boundaries; report actual sample scope and use meaningful tolerances. It does not validate pixel contacts, hand anatomy, occlusion, unsupported body joints or all-time physics. The character-performance and rendered scene review remain required. world.soundEvents(rate) produces the same authored action onset in the existing narration sample clock and optional projected position; add the actual original/licensed audio asset path and listener-relative mix values to existing Foley spec with current source SHA. It does not synthesize sound, infer events or guarantee audible realism.

## Native Paper adapter

Create paperTopic with stageLayout:'final', css:paperKit.css, and shots listing the resolved shot ids in order, with scene IDs matching config.shots[id].scene or world-<id>. In build(ctx), call vcSceneAssets.paperSceneBuild(ctx,world,config). Config contains width (default720), shots mapping each id to {entities:[ids],camera:[one native [cx,cy,zoom,ease?] view for each actual planned camera moment],scene?}, background({shot,t,state,width,height}) and optional foreground(same args) returning authored SVG. drawers maps entity asset id to a function receiving {entity,state,t,shot,width,height}, returns local SVG. It applies world translation, rotation, scale and authored depth order on a single exact-aspect native dynamic plate; camera is the existing planCamera helper. Keep background coverage and caption-safe framing at all intended camera views. Split into native layers when required; the native 64KiB dynamic markup limit remains. No automatic camera planning, parallax, transitions, subject design or material generation. Register genuine visibility cues separately when an object appears/disappears; ctx.cue resolves action times without claiming visibility checks.

For other styles reuse the semantic scene state only where their own coordinates and subject representations fit. Author their native adapter and inspect actual output. This is not a completed nine-style adapter layer or 3D world model. The shared evaluator and native Paper adapter are usable tools, not a mandatory replacement for better supported native construction; when an applicable production uses another technique, record the equivalent shared action/geometry approach. Do not use this to add more stand-alone experiments. Judge the actual film.

Phase 1 scope: executable projected scene state, handover/anchor checks, speaker windows and sound event timing; native Paper adapter. Phase 2 remains original artwork craft, environments, reusable object silhouettes and material assets. Human performance and richer multi-style adaptation remain open. Structural test: node scripts/tests/test-scene-world.mjs. No model, new package, network or Blender required. Technical checks cannot certify visual quality.

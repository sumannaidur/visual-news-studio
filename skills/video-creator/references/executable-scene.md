# Executable scene construction — Phase 1

This is the new bridge between planning and style rendering. It addresses disconnected object placement, changing identities, independently timed sounds and impossible handovers. It is not an art generator or a general physics engine. It uses existing renderer, assembly and ledger; no additional dependencies or owner test stages.

## Author the actual world before drawing

For physical scenes, identify the setting, materials, surfaces, focal subject components, character roles, view, scale and sequence of physical changes from inspected factual and visual reference material. Record source/provenance in existing research notes; reference imagery is not permission to copy it. Decide which objects support or hold others and which contacts are essential. Keep this description with existing creative decisions, not a new compulsory ledger stage. A visual plan alone is not a rendered scene.

Use the new createSceneWorld function in scripts/lib/scene-world.mjs for applicable 2D/2.5D scene placement and handovers. Author real artwork separately: each factory draws around a documented local origin and supplies independent local anchors matching its visible geometry. Do not invent a point that only matches an already evaluated contact. Build character poses using the existing rig and authored contours; use the scene evaluator for common object placement, and evaluate actual moving limb geometry from the character's pose. The module does not solve joint anatomy, depth, collision or fingers. An unsupported view/action needs a more suitable authored technique, not fake contact.

For a coherent projected physical setting, the [spatial projection helper](spatial-projection.md) can map independently authored world-space vertices and support planes into the chosen view, calculate diffuse shading and flag uncertain painter ordering. Keep the existing scene-world poses in projected 2D coordinates; do not mix coordinate systems.

## Source and clock

Use the installed native context instead of copying runtime modules into a project. `ctx.scene.world(spec)` and `ctx.scene.actions(spec)` expose shared scene state and action composition; Paper additionally exposes `ctx.sceneBuild(world,config)`. `ctx.narration` provides measured phrases, words, turns and optional speaker amplitude. Author all actual drawers, background and character geometry in the current project and assemble them with the pinned source manifest. Browser code cannot read project files. Speaker windows and audio-envelope activity are not phoneme lip-sync; inspect actual faces and playback. Legacy callers can use the pinned older package.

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

Use actual shot ids and meaningful resolved cue IDs. Pose keys are [time,[x,y,angleDegrees,uniformScale],optional easing]; first at zero, strictly increasing, hold after last. Easing is linear/smooth/hold. Times are seconds or {cue,offset_ms} or {shot,edge:start|end,offset_ms}; use resolved anchors for speech-dependent action, not guessed timestamps. All world coordinates are common authored projected units, positive y downward. Bindings are nonoverlapping intervals: the child's independently drawn anchor follows the target anchor; child rotation and scale stay authored. Active dependency cycles and position jumps at attachment switches are rejected. Reciprocal attachments are permitted only when their intervals do not create a live cycle. At each switch the engine evaluates actual left- and right-limit poses, including hold keys. Free-track poses must match the attachment at switch/release. For a handover, explicitly animate the receiving pose/target and keep a continuous object path. No physics, automatic IK or contact solver is promised.

Optional entity `properties` holds typed scene-state tracks. Each name maps to `{kind:'number'|'boolean'|'enum', keys:[[time,value,easing?],...]}`; the first key is at zero. Number tracks support smooth, linear and hold interpolation; booleans and enum strings are discrete hold-only. Use actual story-defined state values, for example the measured extent of a change or a persistent mechanism state. A key is an authored change, not a physical simulation. `world.at(t).properties(id)` returns a fresh snapshot; `entities()` supplies the same properties to the native drawer. Different shots of the same world must use this one absolute-time state rather than reset state at a cut. Use `world.at(t).pose(id)`, `anchor(id,name)`, `entities()` and `speaking(speaker)` in actual artwork and action evaluation. world.audit(fps) checks declared projected contacts across output frame times, contact boundaries, exact pose-key times and both sides of applicable discontinuities; report actual sample scope and use meaningful tolerances. It does not validate pixel contacts, hand anatomy, occlusion, unsupported body joints or all-time physics. The character-performance and rendered scene review remain required. world.soundEvents(rate) produces the same authored action onset in the existing narration sample clock and optional projected position; add the actual original/licensed audio asset path and listener-relative mix values to existing Foley spec with current source SHA. It does not synthesize sound, infer events or guarantee audible realism.


## Compose successive actions

Use the optional self-contained `compileSceneActions` export from `scripts/lib/scene-actions.mjs` when the authored scene has dependent or overlapping actions. Assemble it alongside createSceneWorld. Declare each entity's initial `pose:[x,y,angle,scale]`, independent anchors, and optional `properties:{name:{kind,value}}` instead of full keys. Declare `actions:[{id,start,end,after:[priorActionIds],effects:[{entity,pose?,properties?,easing?}]}]`. Resolve action start/end against actual seconds, narration cues or shot boundaries using the existing clock. `after` requires predecessors to finish first; it does not invent timing or move speech. Effects write authored target poses and/or existing named properties; numeric and pose channels interpolate smooth or linear to the end, discrete properties switch at the end. Independent channels may run concurrently; overlapping writes to one channel are rejected. Idle gaps retain the preceding result. This is not a library of prebuilt verbs or automated anatomical transitions.

The compiler returns `{spec,actions}`: pass `spec` to createSceneWorld with the same clock, and record the ordered intervals in current creative notes. Bindings, contacts and sound events retain the scene-world schema and can also refer to `{action:id,edge:'start'|'end',offset_ms?}`. They remain explicitly authored; no automatic grasp, release, sound generation or joint solver is inferred. A bound object's authored free pose must match its projected pose at release. Run world.audit at the intended frame rate and inspect actual rendered contours, transitions, contact and synchronized audio. The caller decides physical and factual plausibility. Do not substitute a generic move for a required human or mechanical performance. The compiler generates numeric scene state, not ready-made scene art.

Structural regression: `node scripts/tests/test-scene-actions.mjs`. No additional dependencies or generated production assets.

For independently authored contact-aware poses, atmosphere, vertical impacts and audio placement, see [integrated scene craft](scene-craft.md). Compose with the same measured clock and current project sources; native render and inspection remain mandatory.

## Native Paper adapter

Create paperTopic with stageLayout:'final', css:paperKit.css, and shots listing the resolved shot ids in order, with scene IDs matching config.shots[id].scene or world-<id>. In build(ctx), call vcSceneAssets.paperSceneBuild(ctx,world,config). Config contains width (default720), shots mapping each id to {entities:[ids],camera:[one native [cx,cy,zoom,ease?] view for each actual planned camera moment],scene?}, background({shot,t,state,width,height}) and optional foreground(same args) returning authored SVG. drawers maps entity asset id to a function receiving {entity,state,t,shot,width,height}, returns local SVG. It applies world translation, rotation, scale and authored depth order on a single exact-aspect native dynamic plate; camera is the existing planCamera helper. Keep background coverage and caption-safe framing at all intended camera views. Split into native layers when required; the native 64KiB dynamic markup limit remains. No automatic camera planning, parallax, transitions, subject design or material generation. Register genuine visibility cues separately when an object appears/disappears; ctx.cue resolves action times without claiming visibility checks.

For other styles reuse the semantic scene state only where their own coordinates and subject representations fit. Author their native adapter and inspect actual output. This is not a completed nine-style adapter layer or 3D world model. The shared evaluator and native Paper adapter are usable tools, not a mandatory replacement for better supported native construction; when an applicable production uses another technique, record the equivalent shared action/geometry approach. Do not use this to add more stand-alone experiments. Judge the actual film.

Phase 1 scope: executable projected scene state, typed persistent property tracks, time-local attachment graph, handover/anchor checks, speaker windows and sound event timing; native Paper adapter. Project-local artwork, articulated drawing across styles and richer motion remain unqualified. Human performance and richer multi-style adaptation remain open. Structural test: node scripts/tests/test-scene-world.mjs. No model, new package, network or Blender required. Technical checks cannot certify visual quality.

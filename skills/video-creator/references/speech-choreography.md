# Speech-clock choreography — production technique

Use this guide in creative planning and visual production for all styles. The shared browser motion script exposes `globalThis.vcChoreography` in Paper and the shared shot core (including native groups in Adaptive Hybrid). It supplies pure numeric helpers, not illustrations, templates, automatic rigs, a physics simulation or semantic alignment. All subject art is still independently authored for the current story. Read the applicable native style API; do not assume Paper dynamic SVG is available in other backends.

## Direct the real scene, then animate it

1. After measured narration, split speech into meaningful clauses. For each clause decide a visible starting state, actual change/relationship, result, and speech timing. Record the shot and resolved word/phrase anchors in the existing creative notes. Use the actual draft phrase index and the independent challenge procedure in creative-direction.md before completing planning; do not equate segment coverage or a cue count with visible meaning. Begin with an already recognizable subject and purposeful composition, not a blank stage awaiting reveals. For a person-centered story, design a human action in a relevant environment rather than using empty chairs or name labels as substitutes.
2. Construct the hardest real subject first: observe reference views, write characteristic contour proportions, functional parts and visible support points, then draw the actual contours. For people define head, torso and pelvis volumes, near/far shoulder and hip axes, joint positions, hands and feet; author distinct silhouettes, clothing and facial shapes at the projected size. Use the same projected floor/seat/prop anchors for all actors and their shadows. Draw contact poses before adding decorative shading.
3. Use the causal scene model established in the creative plan, then define a common absolute-time state function for the scene. Make support/attachment or other transfer events explicit; do not change a dependent quantity on approach or defer its response solely until a later label cue. Use the same state to drive related markers and geometry. If the plan leaves a critical relation unresolved, return to planning rather than inventing an incompatible implementation. Derive positions, articulated joint targets, machine parts, data quantities and result from shared events rather than independent reveal delays. Put meaningful movement at the relevant spoken action; do not advance effects before the cause. Treat cue anchors as onset, contact/intermediate change, result or annotation as appropriate, not invariably as the start of an animation. From the actual resolved timeline, ensure the approach, contact, dependent response and readable outcome fit the available shot/phrase windows. Carry state across cuts; clearly distinguish intentional explanatory time suspension from physically stationary unsupported motion. Arrange the concluding composition before the payoff ends, not on the final word's end boundary. See the resolved demonstration walk in [creative direction](creative-direction.md#walk-the-resolved-demonstration-before-artwork). Use natural anticipation, contact, recovery and readable holds where appropriate. Do not add fake motion to static evidence.
4. For environments use a coherent view, foreground/midground/background, a common light direction, actual functional objects and subject scale. Frame the relevant action prominently at phone size; use closer views when needed. Maintain identity and physical state across cuts. For abstract explanations, build the real relationship at a readable scale; avoid generic cubes, cards or decorative arrows replacing the explanation.
5. Implement the scene and inspect actual rendered entry, intermediate and result frames, then whole playback synchronized with speech. If the hardest action looks weak, repair it before multiplying shots. Keep source/plan/preview evidence current.

## Generic functions

- `phase(t,start,end,easing='smooth')`: bounded progress 0–1 with smooth or linear interpolation, in absolute seconds. Use linear for quantities that should evolve linearly.
- `state(t,start,end,from,to,easing)`: interpolate a vector of numeric channels with one shared phase. Endpoints hold. Supply your own physically justified states.
- `ledger(initial,events,t)`: cumulative scalar value and applied event IDs. Each event is `{at,delta,id}` in nondecreasing seconds. Use for booked inventory, cost accumulation or completed discrete operations. It does not enforce physical limits or validate financial facts; define those independently.
- `route(points)`: arc-length parameterized authored 2D polyline, returning `{length, at(u)}`; at returns x/y and tangent angle. Use the actual shared route for motion and background geometry. Smooth curves need sufficient authored intermediate points. This is not a navigation or physics engine.
- `joint(root,target,upper,lower,bend=1)`: two fixed link lengths, returns `{reachable,joint,end}` if feasible. Explicitly returns unreachable for degenerate or impossible targets. Draw custom contours around the resulting skeleton, never stretch limbs or treat a line skeleton as finished character art. Choose bend and body pose using observed anatomy.
- `tracks(start,end,at,{fps=15,boundaries=[]})`: samples a continuous vector function to native numeric key arrays. Explicit boundaries preserve exact key times; the result uses linear interpolation between samples. Keep vectors in the native channel order, typically [x,y,rotation,scale,opacity] for transform tracks, and use the engine's actual channel API. Do not use this continuous interpolation for discontinuous ledger events; use separate native hold keys or Paper dynamic evaluation for exact jumps. Keep track counts modest.

For persistent multi-action scenes use [executable scene construction](executable-scene.md): typed state tracks and time-local attachments preserve the same entities, object state and shared clock across camera cuts. The evaluator checks declared projected anchor continuity and active attachment cycles, not realistic physics. For multiple dependent actions, compile initial states and authored target changes using the optional action compiler described in that guide; keep all movement, contact, and audio events on the same measured clock.

## Native integration

Within build(ctx), resolve actual authored cue IDs through `ctx.cue(id)` and shot bounds through `ctx.shot(id)`. The native visibility registration requirements still apply; calling ctx.cue alone does not create a visible action. Never copy illustrative numeric times into production.

Paper permits `ctx.dynamic(id,viewBox,draw,x,y,width,layer,extra)` with draw(t) returning original SVG markup from absolute seconds. Compute common state once per draw, use it for all related contours, and keep the dynamic markup within engine limits. Other native styles use their supported motion channels, `ctx.motion.track` and native kit helpers; use sampled continuous tracks for original articulated objects, camera/position or data changes only where supported. Native data kit build/count and stroke channels remain preferable for accurately timed data and line drawing. Do not call Paper-only APIs in shared-shot styles. A style choice does not excuse missing content.

Example numerical relationship (not artwork or a topic template):

```js
const C = globalThis.vcChoreography;
const start = ctx.cue('actual-start-cue');
const end = ctx.cue('actual-end-cue');
const route = C.route([[0,0],[20,0],[20,10]]);
const positionAt = t => route.at(C.phase(t,start,end,'linear'));
// For an already-authored native object's transform track, convert the
// authored route into the actual native translation/rotation units:
const keys = C.tracks(start,end,t=>{
  const p=positionAt(t);
  return [p.x,p.y,p.angle,1,1];
});
// ctx.motion.track('actual-object-id',keys) only where supported.
```

For sharp corners add the actual route corner time as a sampling boundary; when a turn should be gradual author a rounded path and correct orientation rather than teleporting. For contact derive the reaching target from the same object/world coordinates as the prop and solve the joint. If unreachable, change the pose or staging. For an inventory event, compute visible occupied/free states and the associated counter from the same completed event, not disconnected animations. These are construction aids, not a substitute for designed artwork.

## Limits

The helpers are deterministic and lightweight, require no model downloads or paid services, and leave existing motion APIs intact. They do not automatically produce realistic human figures, facial expressions, scene art, accurate physical laws, or good film direction. Actual rendering, artistic and narration alignment acceptance require production testing. Use only verified source material and existing safety, rights and review rules.

## P02 measured causal choreography

A state action in plan/beats.json can specify `window:{start_sample,end_sample}` within its resolved beat, and `after:[actionId,...]` for state actions that must finish before it begins. Use measured narration samples, not guessed word timing. Multiple sequential changes can now share one narration beat; existing full-beat state actions remain valid. The action compiler holds previous state in idle intervals. Cross-native dependencies are validated on the same absolute clock; only local dependencies are compiled into each group.

For a numeric relationship that really is affine, an effect writing a numeric property can additionally supply `responses:[{driver,entity,property,factor,offset}]`. The driver names a numeric property in that effect's properties; the target entity must be a named action subject and its target property must be numeric. The dependent value is driver × factor + offset, using the same easing and validated starting state. Independent simultaneous writes to the dependent channel are rejected. Render both actual subject geometries from these evaluated properties, including any annotation or gauge. Do not apply an affine relationship to nonlinear physics or invent constants. Carry resulting physical properties across native groups; do not carry projected coordinates. This is an executable authoring primitive, not semantic/pixel proof or a full causal simulator.

## P02.4–P02.7: explanation continuity and measured coverage

When using `ctx.sceneBuild(compiled.world,config)`, the shared adapter now requires world-backed state-action and hold subjects in the corresponding shot entity list, and rejects their markup-only placeholders when drawn. Custom native drawing paths, human performance art and evidence still require existing native preflight and direct review. The pixel audit also checks action-specific storyboard samples for blank frames, including samples absent from the general storyboard. Blank findings remain measured diagnostics, not semantic proof.

The production claim context includes advisory `styleRoutes`: a visual job derives from action, comparison, evidence and continuity, or an authored visual_intent.visual_job (evidence, comparison, human-action, mechanism, interior, spatial, concept, typography, continuity). Explicit selected style is respected; continuity prefers the preceding carrier. This reports candidate native style groups, never silently replaces a chosen backend or downloads anything. Author the actual style plan and confirm local capability before rendering.

Causal response final values now persist into a later native group even if the original driver is not in that view, provided the dependent cast and numeric property are present. Preserve semantic identity and relevant physical state; do not copy screen geometry between styles.

The existing narration claim trace includes per-phrase overlapping beat IDs, declared claim IDs, linked sample duration and aggregate phrase coverage. A segment-level script claim may not apply to every phrase; unlinked samples are diagnostic candidates for direct inspection, not automatic factual failures. Inspect the actual rendered explanation for every meaningful clause; a linked claim or drawable element does not establish that the viewer understood it. Keep independent review intact.


For state-artwork-v1 productions, the existing measured action windows also feed the [P04 state artwork binding](subject-neutral-production.md#p04-state-artwork-binding) check. Bind actual pose and numeric/typed property changes and each causal recipient to the returned native scene. Use the same drawer or named transform in the live frame. Inspect actual before/intermediate/after action rather than treating a compiled state ledger as animation proof. No extra timing schema or review round.

## Grounded strides

For a level side view in Paper or the shared shot core, drive the actor and its feet with the same measured displacement. Use the actual drawn limb lengths and a consistent ground anchor. For example, with a hip 64 units above ground and a positive horizontal direction:

```js
const C = globalThis.vcChoreography;
const foot = C.stride(distance, {
  origin: 120, ground: 420, length: 84, lift: 12, offset: 0, stance: 0.6
});
const leg = C.joint([120 + distance, 356], foot.world, 37, 37, 1);
```

Use the returned world point before camera transforms, or local coordinates relative to the moving ground anchor. A full stride returns the same foot to contact. For the opposite foot try offset 0.5. Choose species-specific offsets and bend directions for other gaits. Mirror travel with direction −1 while keeping distance increasing. Finish a stop in a supported pose. If a target is unreachable, adjust stride length or hip height. Inspect hip and shoulder motion, foot contact, shadows and sound in the existing prototype. This helper handles flat-ground placement only.

For a four-legged walk in side view, use the same distance for the camera, terrain and pose. For example, in world units with y increasing downwards,

```js
const pose = C.quadruped(distance, {
  length:100, lift:14, span:134, rise:3, ground:210,
  fore:{height:104, upper:44, lower:51, pastern:23, angle:0.2},
  hind:{height:100, upper:44, lower:51, pastern:23, angle:0.45}
});
if (!pose.reachable) throw Error('Adjust proportions or stride before drawing');
for (const leg of pose.legs) {
  const patch = C.contactShadow(leg.end, {ground:210, cast:-0.5, falloff:8});
  // Draw all patches first, then far limbs, torso, near limbs.
}
```

Use hip and shoulder to position and tilt the torso. Each leg exposes front, far, root, joint, end and foot. The hind foot leads the same-side forefoot by a quarter cycle by default (lead). Opposite feet differ by half a cycle. Stance must cover at least half a cycle. Set rise for vertical weight transfer. Use the patch center and multiply its opacity by the material shadow strength. Cast is horizontal shift per unit lifted, falloff is the height at which opacity drops to a quarter. Match these to the light. Draw root → joint → ankle → end when using the optional third link. Set pastern to the distal link length and angle to its maximum forward tilt from vertical in radians. Without that link ankle equals end. Draw species-specific contours and paws. Use separate poses for running, slopes or turns.

### Depth and framing

In side views, set a shared camera pan and light vector toward the source. Use `C.layerView([panX,panY], {depth:2,haze:0.14,light:[1,-2]})` for each plane. Add offset to world coordinates before framing. Depth 1 follows the subject plane, larger values recede. Blend the plane against the haze colour using contrast as its opacity. Feed cast into contactShadow. For perspective changes use [spatial projection](spatial-projection.md).

For an establishing view or a motivated move to evidence, pass all essential bounds to `C.frameView(boxes, safe, {bias:[0.35,0.5],maxScale:1.2})`. Each rectangle is [left,top,right,bottom]. Exclude captions and platform controls from safe. Apply scale first and offset second. Bias positions the group within unused space. Reserve extra space in the direction of travel. Fit a whole motion envelope once to avoid zoom jitter. Inspect intermediate poses and the destination at phone size.

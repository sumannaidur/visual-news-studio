# World production (Cinematic World, RC.21)

Cinematic World builds one physical world per topic and films it with real perspective cameras. It runs three.js r170 inside the same headless Chromium the other styles use, on Chromium's CPU WebGL (SwiftShader): no GPU, no Blender, no model or image downloads, no paid service. An 8 GB laptop renders a 1080×1920 frame in roughly 0.3–1.5 s depending on the set.

The kit (`scripts/styles/cinematic-world/kit.js`, `globalThis.vcWorld`) gives you construction parts, physically based materials, lighting environments, reference-checked subjects, cameras with a shot grammar, mechanism dependency checks and a few small physics and geography models. Print the exact installed API before writing a topic:

```
node scripts/native-api.mjs cinematic-world
node scripts/native-api.mjs cinematic-world --check <topic.js>
```

## The order of work

1. **Research the subject's real form.** Collect published dimensions and authorised reference images (agency press kits, manufacturer drawings, museum records). Note what is measured and what is approximated.
2. **Build the hero subject once.** `world.subject(id, build, {units, extent, tolerance, references, approximations})`. `extent` is the expected bounding size in the subject's units; the kit compares the built geometry and fails a strict mismatch. Every placement of the subject (`set.place(id, {...})`) shares the same geometry, so the spacecraft, train or kettle in shot 9 is the one from shot 1.
3. **Put it in its environment.** `world.set(id, {units, env})` with `W.env.space / outdoor / interior / studio`. Sets have their own unit scale (metres for a kitchen, kilometres near Earth, AU for an orbit diagram) and their own light. Use real light where it is known: `W.geo.sunDir(iso)` gives the true Sun direction for a date and time; `W.assets.earth()` uses the Natural Earth coastlines.
4. **Prove the hero.** `node scripts/world-proof.mjs --topic topic.js --text "phrase|phrase" --seconds 40 --hero subject@view@t --sheet` renders front, three-quarter, side, rear, high and low views. Compare them with the references. Fix silhouette, proportions, materials and lighting now.
5. **Scout cameras.** `--scout view@t --az 0,45,90,135 --el -10,20 --size medium` renders a grid of candidate angles around the view's subject. Choose angles that say something: scale against a known object, the cause of a motion, the consequence.
6. **Model the mechanism.** See below. Then write the remaining shots and labels with `W.film(world, {labels})`.
7. **Render and review** through the normal pipeline (`preflight`, preview render, review packet, full render).

For a recognizable real-world setting, block in the environment from inspected evidence before adding the focal mechanism: actual spatial relationships, scale references, ground/supports, surrounding structures, relevant traffic or people, foreground/midground/background and coherent light. Use the existing kit's reusable parts, material and camera APIs to author project-local geometry. Compare the hero silhouette, distinguishing surroundings and an alternate view against actual references; avoid unverified exact geometry, including future infrastructure. Select a bounded action or connected-view diagnostic before expanding. CPU WebGL and a passing extent check do not imply photorealism; authentic stills or clearly labeled conceptual views can carry parts the model cannot honestly reproduce.

## P03 dimension-driven construction

Inspect the current native API: `node scripts/native-api.mjs cinematic-world --focus vcWorld.construct`. Use project-local dimensions and scene layout from research, or clearly declare illustrative dimensions. These helpers assemble real parts, not a prebuilt city, machine or vehicle. All coordinates are metres in a local Y-up frame; use a subject build once, then place it and preserve shared geometry. Do not call geometry or material constructors from per-frame callbacks.

- `construct.wall({width,height,depth,openings,material,frameMaterial?,frameWidth?,infillMaterial?,infillDepth?})`: base at Y=0, centred in X and Z; each opening is [left-from-wall-left, bottom-from-base, width, height]. True holes through the wall, not painted rectangles. Optional frame and infill are separate named parts. Omit infill for an open doorway. Adjacent openings may touch; overlapping or out-of-bounds openings are refused. Author facade details, mullions, actual doors, interior and adjoining walls as needed. Use only supported appearance and scale.
- `construct.frame({x,z,levels,column,beam,material})`: increasing authored X/Z axis lists and Y levels starting at zero, column=[width,depth], beam=[width,height]. Produces named columns and connecting beams with clear bays. This is geometric assembly, not a safe structural design or a load-bearing analysis; add authored floors, stairs and relevant elements, and never imply unverified construction dimensions.
- `construct.strip({from,to,width,depth,y,offset,material})`: straight XZ endpoints, top at y, lateral offset along local +X. Author roads, footpaths, curbs and markings with related endpoints and widths; explicitly construct curves, joins and junctions rather than assuming this creates a road network.
- `construct.wheel({radius,width,hubRadius,tireMaterial,rimMaterial,hubMaterial?})`: separate tire, rims and hubs about the local X axis. Place each wheel at the actual authored axle and animate the pivot from the movement model when rolling is needed. Author the actual vehicle or mechanism body and attachments; do not use a bare wheel as a completed vehicle.
- `construct.surface({kind,color,seed?,repeat?})`: plaster, concrete or asphalt; caller chooses six-digit hex palette, repeat and seed. Cached 256×256 baked color/normal tiles, at most 24 new surface texture combinations per browser context, no per-frame procedural noise. Share materials, choose repetition according to actual world scale, use existing metal/glass/wood/etc. materials when appropriate. This is illustrative surface detail, not a photograph or a full physically measured material.

Example of construction syntax (dimensions are illustrative only, not production artwork):

```js
const {construct:C, part, mat} = globalThis.vcWorld;
const wall = C.wall({
  width: 5, height: 3, depth: .25,
  openings: [[.7, .9, 1.2, 1.4], [3.2, 0, 1.1, 2.2]],
  material: C.surface({kind:'plaster', color:'#b7ad96', repeat:[2,1]}),
  frameMaterial: mat.paint('#5a493b')
});
// Combine with project-authored functional surroundings, view-specific
// evidence, interior and exterior parts. Do not treat wall alone as a scene.
```

Bounds on openings, geometry pieces and texture combinations are deliberate CPU-first limits. Choose a representative detailed area instead of building a whole city at equal detail. Inspect actual front, connected view and relevant interaction at the requested aspect before expanding. Retain exact subject identity and honest reconstruction limits. Character appearance and motion still use project-authored models/rigs and the existing Paper contact and performance helpers; no automatic realistic 3D human system is introduced.

## Cameras and shot grammar

Sizes are fractions of the frame's narrower side: `extreme-close`, `close`, `medium`, `medium-wide`, `wide`, `establishing`. Angles are relative to the subject's own frame (`front`, `three-quarter`, `side`, `rear`, `high`, `low`) or explicit `az`/`el` degrees.

| Camera | Use |
|---|---|
| `cam.frame({subject, size, angle})` | a composed view of a subject |
| `cam.orbit({subject, size, az:[a,b], el:[a,b]})` | reveal shape and depth during the shot |
| `cam.dolly({subject, size:[from,to]})` | push in on a detail or pull out to context |
| `cam.track({subject, offset, look})` | follow a moving subject (offsets in subject radii) |
| `cam.pov / cam.ots` | a participant's view, over-the-shoulder |
| `cam.compose({subject, background})` | subject in the foreground against a planet, building or landscape |
| `cam.path({pos, target, fov})` | a fully authored move |

A new shot should change what the viewer can see. Two shots that differ only by zoom on the same picture are one shot.

Large scenes use a floating origin (the camera is moved to the origin before each render) and a logarithmic depth buffer, so a 30 m spacecraft can sit in front of a 12,742 km Earth without flicker or jagged edges.

## Mechanisms: motion must come from the model

```js
const M = world.mechanism({
  vars: {
    t:     {kind: 'driver',  fn: s => s.t},                 // time or another input
    state: {kind: 'model',   fn: s => FLYBY.state(s.t)},   // physics, geometry or measured data
    pos:   {kind: 'derived', fn: s => s.state.pos},        // what is drawn
  },
  visual: ['pos'],
});
set.place('craft', {pos: t => M.at(t).pos});
```

The kit traces which variables each visual reads. A visual that depends only on the driver (the clock) is reported as `decorative` by `world-proof` and preflight. That is the check against "progress-bar animation": an arrow growing because time passes, not because the velocity changed. Fix the model; do not relabel the visual.

Built-in models (all checked by `tests/test-cinematic-world.mjs`):

- `physics.flyby({mu, rp, vInf, inDir, sense})`: patched-conic hyperbolic flyby (eccentricity, turn angle, Kepler time propagation, in/out velocity vectors). Speed relative to the planet is unchanged; speed relative to the Sun changes. `inDir` is an angle in radians.
- `physics.plane({...})`: embed a 2D model (a hyperbola, a lever, a pipe section) in 3D at a chosen orientation.
- `physics.longitude(body, iso)`: mean heliocentric longitude for schematic orbit diagrams (label them schematic).
- `physics.thermal`, `physics.water.boilingPointC(kPa)`.
- `geo.subsolar(iso)`, `geo.sunDir(iso)`, `geo.dir(lat, lon)`.

## Assets and licences

| Asset | Source | Licence |
|---|---|---|
| three.js r170 (`vendor/three-r170.cjs`, sha256 `f41a071c…925379c`) | threejs.org | MIT (`vendor/THREE-LICENSE.txt`) |
| Natural Earth 1:50m land (`vendor/natural-earth-land-50m.topo.json`, sha256 `619477ff…4204e0f`) | Natural Earth via world-atlas | public domain (`vendor/WORLD-ATLAS-LICENSE.txt`) |

Planets, stars, materials and textures are generated procedurally at install time. When you use authentic imagery (for example a NASA image of a planet), check its licence, keep the file and credit project-local, and record it in `research/visual-references.json`.

## Honesty rules

- Label schematic routes, enlarged spacecraft and assumed values on screen ("schematic route", "spacecraft enlarged", "illustrative model").
- Sound does not travel through vacuum; space shots get no diegetic sound.
- A passing `world-proof` run, reference extent check or mechanism check is diagnostic evidence. It does not show that a film is good; the review packet and an independent reviewer decide that.

## Historical example (not part of the installed skill)

For a worked historical API example, see the [RC.29.3 Europa Clipper demonstration](https://github.com/sumannaidur/visual-news-studio/blob/325a9e0fbf74e2de7f9529fd70d40379786c6e53/skills/video-creator/references/examples/europa-clipper-world.js). It illustrates shared world geometry and model-driven flyby motion; the close-pass shot was known to be too dark. Do not copy its subject artwork into a new production. Use the current [native style guide](styles/cinematic-world.md) and the installed native API to build original topic-specific scenes.


## P04 compiled spatial state binding

In state-artwork-v1 productions, author physical-coordinate numeric properties in the measured beat effects (e.g. hinge angle in degrees, piston travel in metres, wheel rotation in degrees). Compile with ctx.beats.compile before binding. Build and place the actual referenced subject using the normal world.subject and set.place/add. Then bind the named state entity to actual local transforms:

```js
// Example of wiring only. Dimensions, factor and motion must come from
// the actual subject and measured causal action, not these example names.
set.bindState('machine-placement', {
  entity: 'machine',
  properties: {
    hingeAngle: {part:'hinge-pivot', channel:'rotation.z'},
    displacement: {part:'slider', channel:'position.x', factor:1, offset:0}
  }
});
```

Numeric material emission can also bind a uniquely named mesh with one emissive material via `{part:'lamp-mesh',channel:'material.emissiveIntensity'}`. The placement clones its material before binding; this controls surface emission, not physical lighting of nearby objects. Use actual practical lighting where needed. For capture-v1 standalone Cinematic World non-person evidence, the cast ID must match the planned spatial placement ID; capture its actual full-source bounded scene using authoring.py native-evidence, inspect the actual clip, and pin each subject's review. Never draw a second unrelated SVG proof.

Each property maps to one unique transform axis of the placed object or a uniquely named descendant with mesh geometry. Omit part to address the placed root. Supported channels: position.x/y/z, rotation.x/y/z (degrees converted to radians), scale.x/y/z (strictly positive). Optional finite factor and offset express units/sign and origin; do not reuse one property as a fake independent driver. Mapping is applied after normal per-object updates at absolute t; keep other updates from competing for those transforms. The checked view must contain the placement, not hide it or override it with a view.onFrame update. Do not mix the same state entity with an independent 2D bound overlay. Multiple named parts on one entity can use separate numeric properties. For a 3D movement author physical axes as numeric state properties instead of relying on an ambiguous planar pose. Geometry creation and subject identity remain separate from state binding.

The counterfactual probe reads actual transform values after writing and restores them, and the same assignments drive live frames. It does not establish pixel visibility, physically valid motion, contact, actual hinge construction, or optical realism. Use existing world mechanisms and independent evidence where appropriate and inspect actual rendered movement. Do not use opacity/reveals to substitute for demolition, deformation, locomotion or other real actions.


## P06 perspective framing and scene lighting

Use the existing world, shared subject identity and actual object placement IDs. The new optional camera is:

```js
cam.fit({
  subjects: ['actor-placement','workbench'],
  frame: [.08,.08,.92,.78],
  az: [25,40], el: 16, fov: 35, padding: 1.04
})
```

The example names and rectangle are illustrative. Choose actual required subject and context IDs; do not fit the entire town to explain one object. The solver encloses the current world-space AABB corners of up to 16 placements at the actual perspective depth. frame is [left,top,right,bottom] normalized 0–1 in the output camera, including any intended clearance; the camera is solved for the actual aspect. az/el are world angles in degrees, optionally [from,to] with the existing eased shot clock; elevation stays between -89 and 89 degrees. fov is 10–100 degrees, padding 1–2. The fit uses bounded local world coordinates (absolute values up to 100,000 units); use existing cam.frame/compose/path for astronomical distances or intentional crops. For exact close-ups, film the named relevant part as an authored subject/placement or use the existing camera methods. A fit keeps all selected bounds in the frame, but may shrink the principal object if the context is too large. Compose a different shot instead of accepting a tiny hero.

Use world.framingAt(viewId, placementIds, seconds, aspect) at measured action moments to inspect actual projected normalized bounds, depth clipping and placement visibility; compare the subject's extent and negative space. It is a bounding-box proxy, not occlusion or visible-pixel measurement. world.cameraAt, world.project and framingAt prepare the same view state as rendering; keep authored onFrame callbacks deterministic and do not call these view queries recursively from onFrame. Prefer named state bindings for narrated action.

For localized lighting, optionally pass practicals in world.set options:

```js
practicals: [
  {id:'work-light', position:[-2,3,3], color:'#ffc894',
   intensity:30, distance:12}
]
```

Each set permits up to four unique Three PointLight sources with finite positions, six-digit colors, nonnegative intensity (max 10,000) and positive distance (max 10,000 scene units); inverse-square decay. Author placement and color from the actual environment and separately construct the visible light fixture if needed. These are illustrative illumination settings, not measured photometry; do not claim exact real-world lighting. Existing environment sun, hemisphere/ambient fill and reflection maps remain. No extra shadow maps for the practicals. Use shadowSubjects:['actor-placement','workbench','floor-patch'] on a view to fit the main directional shadow map around the union of named placement bounds. Do not combine shadowSubject and shadowSubjects. Keep the chosen region local, since the same 2048×2048 map covers it; spanning an entire city reduces shadow detail. Use existing per-view exposure to preserve highlights/shadows; no automatic exposure or fake lens blur. Real shadows require actual casting and receiving meshes.

Use connected viewpoints motivated by the narrative and actual action. Establishing views need recognizable surroundings; action/detail views need readable contact, change and result. Inspect portrait/landscape outputs and use caption-aware rectangles as appropriate. A technical camera fit or light source is not an artistic acceptance test.

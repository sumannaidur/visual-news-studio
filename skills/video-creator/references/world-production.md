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

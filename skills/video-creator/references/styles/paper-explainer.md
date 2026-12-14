# Style: Paper Explainer

**VQ05 — Artistic treatment is independent of the backend.** The example palettes, edge treatments, surface finishes and backdrop recipes below are optional, not mandatory artwork or universal prohibitions. Follow the [authored art direction](../creative-direction.md#vq05--artistic-appearance-and-native-backends) where useful, within this backend's capabilities. Preserve factual semantics, readable labels/captions, native timing and technical contracts.

**Original-SVG branch policy:** use the mathematical, motion, texture and rendering helpers below only as techniques. Do not use any fixed visual subject helper (including `art.figure()` and its prewritten head/body/arm artwork), copy fixtures or retrieve registered artwork for a new production. Author all character contours, faces, poses and scene geometry yourself. See [practical SVG construction](../svg-construction-method.md). Legacy helper APIs remain documented for reconstruction of earlier projects.

Paper provides original layered 2D illustration, shared-world construction, articulated character work and native camera/staging tools. Cut-paper dioramas are one possible appearance; editorial ink-and-wash, painterly vector contours, textured reportage or precise graphic illustration can use the same supported drawing operations. Select the narrative carrier by story and capability comparison, without a Paper preference. Direct complete scenes and meaningful human/object interaction rather than a blank paper stage. Carry subject landmarks, state and visual continuity into specialist Tech, Data, X-Ray, Flat Science or Documentary inserts and return to the world as needed. Shared project-local contours and generic rig/projection helpers are encouraged; do not copy finished artwork between projects.

"One clear visual job" means one focal idea, **not** a sparse picture. For cut-paper, picture a miniature set lit for a camera. For editorial illustration, construct recognizable organic contours, light and functional scenery without compulsory offset paper layers. The universal principles in [creative direction](../creative-direction.md) apply first; this file adds what is specific to paper.


**Production policy for this branch:** all topic-specific artwork is newly authored by the agent for the current project; generic mathematical, stroke, chart, geometry and rendering primitives may be used. Fixture art, fixed subject helpers, stock objects and previous-project assets are not production sources. This section takes precedence over historical examples and optional legacy techniques below.

## Editorial ink-and-wash or illustrated reportage

Use the existing shared `ctx.sceneBuild` plate/drawers and project-local SVG for organic terrain, architecture, character contours, clothes, meaningful objects and actual action. Compose deliberate thin/thick ink, subject-specific colors, restrained clipped washes or hatching and meaningful depth. Use the VQ04 contour/ribbon/profile/surface operations and existing character rigs when suitable. Do not call paper-specific edge/shadow helpers merely because the backend is Paper; authored SVG carries no requirement for paper thickness. Draw the actual environment and individual poses before layering detail. Inspect the existing bounded rendered prototype; no extra art model or review stage.

## Experimental reusable construction

The [parametric construction prototype](../parametric-construction.md) exposes a limited adult, room, box and two-hand transfer system built on the existing rig. It generates geometry from current-project parameters; do not copy the benchmark scene or use the old stock figure. The prototype is not yet production-qualified; inspect actual geometry and motion and use custom artwork when the route is unsuitable.

## Original construction procedure

Read the [practical SVG construction method](../svg-construction-method.md). Establish a single projected world and support planes. Author the focal subject's actual silhouette and visible faces from proportions and landmarks. Draw the near/far component contours and their joint or grip positions before adding cut-paper thickness. For a new human, establish the body pose, head construction, shoulder/pelvis axes, reachable limb lengths and independent hand/object contact; write original pose-specific outlines, not the built-in figure. Use paperKit's general projection, rig, IK, contact and timing functions with these independently authored contours. Do not use fixed subject silhouettes, including facade or foliage patterns as replacements for the actual architecture or plant geometry; generic geometry, edge and material operations remain useful.

Choose surface and edge treatment from the actual scene. For cut-paper choose stock, layers, cut edges and cast shadows from the scene light; for ink-and-wash use authored outline weight, clipped surface marks and intentional value transitions. Apply offsets to a coherent silhouette; don't offset separate strokes until they look disconnected. Keep the key action in a common projected coordinate system rather than assigning separate parallax speeds to interacting pieces. Show the object in context, its functional change and visible result. For close views redraw the required silhouette or parts at that view, preserving identity and physical scale. Use native planCamera and resolved cues, with actual reviewed contact before, during and after the action.

At the existing keyframe gate inspect the unlabeled subject, complete environment, anatomical silhouette, grip/support, layered edges, shadow receiving surface and contrast at intended phone size. Start with the assembled representative shot, not a set of paper pieces on a blank page. Use paper stocks and cut edges to depict the actual surfaces, architecture and objects of the chosen scene; they are not substitutes for spatial structure. Reuse the approved project's set and subject components in new views, deriving near/far contours and occlusion from the common layout. Follow the prototype-first execution order in visual-production.md before multiplying scenes. Repair geometry and perspective before paper decoration. If the action or scene is not readable, fix its source rather than adding labels or grain. Do not certify illustration quality from a rig test or correct SVG syntax alone.

## Visual DNA

| Token | Value | Use |
|---|---|---|
| Paper | `#F4EFE4` | Canvas, sheets |
| Ink | `#252A30` | Outlines, text |
| Terracotta | `#BF5942` | Attention, contrast |
| Forest | `#427361` | Explanatory accents |
| Mustard | `#DAB357` | Highlights, emphasis rings |
| Slate | `#59758D` | Secondary shapes |

These palette tokens are optional examples. Use the actual film's coherent colors, whether cool snow, earthy ink-and-wash or muted reportage; no mandatory warm base or outlines.

## Composition and depth

Retain the film's chosen artistic identity while composing each view for its visual job. A relationship-wide set can be reused through shared geometry; for an important expression, grip, small mechanism or consequence, draw the contours and surfaces visible at the chosen closer or alternate viewpoint. Do not make a tiny figure and enlarged label carry an intimate human moment. Use authored focal/context bounds with the optional scene-craft composeView helper for a stationary crop; protect the actual hand/contact or evidence and caption region. For genuine perspective changes, project the same set with worldCamera/spatial projection and draw the relevant near/far silhouettes. Keep the same materials, state and scale references across cuts. Where a fixed wide comparison is the clearest visual argument, hold it and animate the actual changing quantity or relationship rather than cutting arbitrarily.

- **Plates:** construct the authored setting, foreground, subject and backdrop as appropriate to the shot. Overscan a moving backdrop enough for the actual camera (12% is an example). Paper shadows, grain and vignettes are optional cut-paper techniques; do not apply them to other treatments unless they serve the image. Check actual camera coverage.
- **Parallax:** a camera wrapper moves the layers at different speeds (back 0.45× and 0.7×, foreground 1.2×). Labels must stay inside the clipped stage; artwork may crop.
- **Orientation:** in vertical 9:16, keep a fixed-height caption card below the stage so captions never reflow the picture.

## Art direction for paper

These are techniques, not required elements. Choose what serves the topic.

### Paper construction and material (when chosen)

- **Thickness:** for physical cut paper, a darker offset underlayer (`art.layered`) and a thin lighter edge can describe thickness. For other treatments, use the actual silhouette, functional detail, edge/value separation and selected surface treatment; a single fill can be intentional.
- **Vary the paper:** use different "stocks" for different materials: smooth card for skies, fibrous or torn-edge paper for earth and organic forms, translucent vellum (low-opacity fills with soft edges) for light, glass, water and air, and crisp folded facets (two or three tones) for hard or angular objects.
- **Hand-cut irregularity:** slightly wobbly edges (`art.sheet` `wobble`), uneven repeats (no two windows, leaves or clouds identical) and paper fibres on large flat areas (`art.fibres`).
- **Construction details** sell the diorama: tabs, folds, overlapping strips, small pins or threads that hold up floating elements, and visible layering where a hole is cut through to a plate behind.

### Light, shadow and depth

- **Pick one key light per scene** and keep it consistent: every cast shadow falls the same way, and the lit edges face the light. Change the light only for a story reason (time of day, a beam entering).
- **Show light as paper.** Beams, glows and rays can be translucent vellum strips. Light should **affect the scene**: a beam brightens the surface it hits, a glow tints nearby layers, and a dark room has a pool of light.
- **Value plan:** decide the darkest and lightest area of each frame. Put the strongest value contrast at the focal point. Use darker, larger foreground silhouettes and lighter, lower-contrast distant layers (atmospheric perspective).
- **Depth stack:** use as many depths as the shot needs, often a framing foreground silhouette, the subject, a mid-ground setting, a distant layer and the sky. Give each depth its own parallax speed and shadow strength.

### Paper craft (reference-derived, P023.1B)

Observed in professional layered cut-paper illustration (for example Owen Gildersleeve's work): the shadows, value steps and cut edges carry most of the craft. Use these where they serve the shot:

- **Soft, directional paper shadows:** darkest at the cut edge, wide and faint further out, all along one light. `paperKit.art.piece(d, {fill, lit, depth})` stacks a filter-free penumbra under `cut`. Avoid per-frame blur filters on animated pieces: Blur measured about 2.5× the render cost; the stacked penumbra costs about the same as plain cut paper.
- **Hand-cut silhouettes:** `art.deckle(points, seed, amp, step)` turns a polygon into a slightly irregular cut outline. Intricate, recognisable silhouettes (hair, beard, leaf serration, a bee's legs) beat geometric primitives. Keep the irregularity small; this is crisp cut paper, not torn paper.
- **Cut-edge core:** coloured paper shows a lighter core where it is cut. `piece` draws it by default (`core`); set `core: 0` for white or very light paper.
- **Folds:** `art.folded(base, tip, halfWidth, {fill})` gives petals, leaves, wings and paper flaps a crease, with one half lit and one shaded.
- **Vellum:** `art.vellum(d, {lines})` makes translucent tracing paper for wings, vapour, light, water spray and glass.
- **Value steps toward a focus:** professional pieces often pull the eye with nested layers that step from dark outside to bright at the core. Build it yourself, or use `art.recede(w, h, cx, cy, {colors})` for tunnels, burrows, cells or portals. A vignette made of darker paper tones around one lit subject does the same job in a constructed scene.
- **Macro framing for small processes:** when the story happens inside something small (a cell, a seed, a drop), make that thing the stage. Fill a third or more of the frame with it, let neighbours crop at the edges, and stage the change there (for example: empty cell, then a nectar drop, pale watery nectar, vapour rising off, deep amber honey, a wax cap).

### Characters

For a focal human use [practical SVG construction](../svg-construction-method.md): custom pose-specific forms, not the default appearance of a rig or tapered limb helper. Inspect the actual project pose sheet; never reuse diagnostic artwork.

- Build characters with `art.parts` as a paper puppet: head, torso, upper and lower arms, and simple eyes or brows on their own layers, so poses change on cue.
- Prefer three-quarter views that show the face at key moments. Simple cut-paper features (dot eyes, a curved mouth, raised brows) are enough to show curiosity, surprise and understanding.
- Give a returning character a new pose, expression or position each time.

### Explanatory scenes in a paper world

- Mechanisms (scattering, flows, forces, cycles) work best as **physical dioramas**: a cross-section box, a cut-away building, a magnifying-glass porthole, a tabletop experiment, a hand holding the object, or a zoomed-in world with its own floor and backdrop.
- Avoid placing waves, arrows and labels on a flat tinted background. If a chart-like comparison is essential, build it from paper objects (strips, stacks, ribbons) inside a setting.

### Using the vertical paper frame

- Tall settings suit a 9:16 stage: a sky over a skyline over a rooftop over a street, layers of soil, ocean depth, a tall machine, a vertical cross-section.
- Let light, objects or the camera travel vertically to connect the top and bottom of the frame.
- The caption card is fixed below the stage. Keep the stage's lower third meaningful (foreground, ground detail, reflections), not an empty floor.

## Paper self-review additions

- At the reveal, can you see which physical layer lifts or shifts? Use an exposed edge, a fold or consistent contact shadow to make that relationship readable.
Add these to the universal art-direction questions:

- Do the important objects have visible paper thickness and the right material?
- Is there one key light, with shadows falling consistently?
- Does light visibly touch the surfaces it reaches?
- Does any scene look like a slide or infographic on a flat background?
- Would the scene work as a photograph of a real paper diorama?

## Motion grammar

- **Reveals:** draw with directional clip reveals. Keep ambient motion small (sway, bob, drift, flicker), computed from the frame time.
- **Paper physics:** paper objects flutter, fold, unfold, pop up from a fold, slide on tabs, swing on threads and tear. Prefer these to generic fades and scales.
- **Entrances:** short slide-and-settle with a slight overshoot. Hold long enough to read.
- **Hand-animated articulation (optional, P022.2):**
  - Figure parts and hand-worked mechanisms can hold poses on twos (`vcMotion.stepped(keys, 12)`), which reads as cut paper moved by hand.
  - Heavy parts wind up and settle (`anticipate`, `settle`); attached parts follow through (a head answering an arm, a beam after a gate).
  - Keep the camera, water and light smooth, so stepped parts feel tactile rather than choppy.
- **Transitions:** carry motion through the cut. Push into a texture tile (`dissolve`), or sweep a printed sheet that previews the next setting (`sheet`). Never use a blank wipe.

## Captions and labels

- **Captions:** a cream card, ink text, 42 px semibold native-script font at line-height 1.5, a per-shot accent bar. Hold each caption through pauses. Animate captions in place only, never by translation.
- **Labels:** paper tags with a soft shadow, taking their words from the narration.
- **Fonts:** the current fonts are system fonts (*licensing review pending*). An openly licensed native-script font needs approval before distribution.

## Kit (`scripts/styles/paper-explainer/kit.js`, optional)

Reusable primitives generalized from the accepted P012/P013 work, available to topic modules as `globalThis.paperKit`. They produce markup, keyframes and object options for **your** composition. They never choose a scene, layout, object, metaphor or time, and nothing in them applies to other styles.

| Helper | Gives you | Origin |
|---|---|---|
| `art.fibres(seed, count, x, y, w, h, color?, opacity?)` | Paper-fibre hatching for flat areas | P013 `hatch` |
| `art.sheet(w, h, {seed, fill, stroke, wobble, fibreCount})` | A hand-cut paper sheet with an ink edge | P012/P013 cards, tickets, boards |
| `art.layered(cx, cy, rx, ry, {seed, fill, under, edge, depth})` | An organic cut shape over a darker offset underlayer (thickness) | P013 clouds, hills |
| `art.castShadow(filterId, w, h, {opacity, blur})` | A soft blurred shadow for a floating cut-out (use `flat: true`) | P013 aircraft shadow |
| `art.ring(w, h, {color, width, dash})` | A hand-drawn dashed emphasis ring | P013 price and fare rings |
| `art.connector(points, {dash, sag, width})` | A dashed string or explanatory link | P013 strings behind the price |
| `art.tileTexture(seed, palette, {count})` | A 1000×1600 tile texture for `dissolve` transitions | P013 tile dissolves |
| `art.parts(prefix, viewBox, {name: markup})` | Several symbols sharing one frame, so the parts of one object sit on different layers and move independently | P013 aircraft construction |
| Object option `labelStyle: 'tag' \| 'accent' \| 'plain' \| 'chip'` (+ `accent` colour); include `paperKit.css` in `topic.css` | Paper tag, tag with accent bar, bare large text, dark chip | P013 per-ID label CSS |

`paperKit.motion(ctx)` returns motion helpers. Every `at` is seconds **or a resolved-plan cue ID**; a cue ID registers the visibility check on that object (see [visual production](../visual-production.md)).

| Helper | Motion |
|---|---|
| `settle(id, at, from?, dur?)` | Slide-and-settle entrance with an eased landing |
| `label(id, at, off?)` | A tag rises into place and optionally leaves |
| `ring(id, at, off?)` | An emphasis ring drawn on left to right |
| `pulse(id, at, hold?)` | A glow swells, holds and fades |
| `draw(id, at, dur?, dir?)` | A directional draw-on for connectors and outlines |
| `planCamera(shotId, views)` | Camera keys at the plan's resolved camera moments for that shot. You give one `[cx, cy, zoom, ease?]` per moment; the plan's `intent` is never turned into values automatically |
| `when(at, id?)` | Resolves seconds or a cue ID |

Engine features that were already shared stay in `engine.js`: plates, parallax, grain, vignette, cut-out drop shadows, ambient motion, reveals, and the `dissolve` and `sheet` transitions.

## Richness helpers (optional, P018.3)

These are additions to `paperKit.art` and `paperKit.motion`. None of them is applied automatically: use them where a composition needs depth, material or atmosphere. They are based on the P018.1 reference audit (Paper Collage, Painted Story): layered torn-paper depth, crisp offset shadows, gouache and paper grain, stratified ground, sky with a sun halo, and haze between depth planes.

- **`light({dir})`:** one key light per composition, given as the direction the light travels. Shadows fall along it, and lit rims face against it.
- **`cut(d, {fill, depth, lit, texture})`:** a cut-paper layer with a crisp offset shadow along the light, the body, and a lit rim clipped to the shape. It uses no blur filter.
- **`gouache(d, {fill, id, lit})`:** volume for rounded objects. The lit side is warmer and lighter; the far side is darker.
- **`ridge`, `wave`, `strata`, `sky`, `haze`:** layered environments.
  - `ridge`: distant silhouettes.
  - `strata`: cut-paper bands for cross-sections, with pebbles.
  - `sky`: a gradient sky with a sun halo.
  - `haze`: aerial-perspective bands that push far layers back.
- **`textures(prefix)`:** baked paper, gouache and speckle patterns.
  - They are drawn once in the page by `scripts/styles/shared/texture.js` as seeded, seamlessly tiling bitmaps, not per-frame SVG filters.
  - They are deterministic: two fresh sessions produce identical data.
- **Motion helpers:**
  - `travel(shotId, views)`: continuous camera travel through a shot, so a held shot stays alive between cues.
  - `burst(ids, at)`: cut-paper particles thrown under gravity with seeded spread and spin.
  - `billow(id, at)`: smoke, ash or cloud that rises and grows.

**Example:** `scripts/tests/fixtures/rich-paper-topic.js` (a volcano in Telugu; `options.rich = false` renders the same composition without these helpers). It is an example, not a template.

**Cost:** measured on the reference laptop with 60 frames at 1080×1920, best of two runs. The rich composition took 21.7 s against 13.9 s plain, about 56 % more. The noise between runs is large (±20 %).

## Construction helpers (optional, P018.4)

Build recognizable objects from components rather than decorating basic shapes. Work in this order:
1. Silhouette.
2. Parts.
3. Structural detail: frames, sills, mortar, straps, bolts.
4. Small life: flower boxes, rope, chimney pots.

Everything shares one `light()`.

- **`masonry(x, y, w, h)`:** coursed brick or stone, with per-brick tone, chips, lit edges, coping and moss.
- **`facade(x, groundY, w, h)`:** a building with floors, framed windows with mullions, sills and lintels, optional shutters and flower boxes, a panelled door, quoins, a tiled roof and chimney pots.
- **`foliage(cx, cy, r)`:** a branching trunk and layered leaf clusters, from back to highlight.
- **`water(x, y, w, h, {id})`:** depth gradient, bank shadow and ripples.
- **`radialMorph({center:[x,y],keys})`:** closed star-shaped contour around one fixed center, with 2–128 strictly increasing absolute-second keys `{t,radii,ease?}`. Every key supplies the same 8–128 positive radii on equally spaced fixed rays, starting at screen-right and proceeding clockwise. Destination key selects `smooth` (default) or `linear`; endpoints hold. `at(t)` returns `d` (polygon path), `point(index)` and `points()` (defensive copies of the same rounded vertices). Draw the contour, its attached markers and any related geometry from one sampled state in `ctx.dynamic`; use enough rays for projected curvature. This does not interpolate arbitrary SVG paths, model forces, conserve area/volume, rotate ray identities, or simulate fluid/elastic behavior. Author scientifically justified states and timing; use schematic labels for illustrative values.
- **`flowPath([[x,y],...])`:** an authored 2–128 vertex polyline in SVG units. `d` is the static centerline path; `length` is its total arc length; `at(distance)` gives `{x,y,angle,distance}` with the tangent angle in SVG degrees (outgoing tangent at internal corners). `train(t,{start=0,speed,spacing,count})` gives a finite list of marker states with stable `index`; each enters, traverses the route at the authored positive speed in SVG units/second and exits, with no implicit looping or accumulation. `spacing` is in route units, `count` is 1–128. Use the same route for static conduit art and absolute-time moving markers in `ctx.dynamic`; draw markers pointing local +x before rotating them. Sample curved routes with authored intermediate vertices; sharp corners remain sharp. This is a schematic transport helper, not a simulation, physical speed estimator, flow-rate or particle-count model. Choose speeds/counts according to the intended explanatory relationship, label schematic depictions and review entry, intermediate positions, turns and exit.
- **`profileBands({id,surface,bands,detail=1})`:** authored cross-section with shared material boundaries and stable anchors. `surface` is 2–128 ordered `[x,y]` points (SVG coordinates, increasing x). Each of 1–12 bands supplies six-digit hex `color`, positive `thickness` (scalar or one per surface vertex), and optional `material: 'grain' | 'lamina' | 'plain'`. `detail` 0 gives silhouettes, 1 adds edge relief and clipped material marks, 2 increases marks. `render()` gives deterministic SVG with IDs scoped by the unique caller-supplied `id`; `at(x,band=0,fraction=0)` samples a position within the same geometry, and `boundaries()` returns defensive copies. Use surface anchors for objects or changing water level; do not treat the profile as a physical simulation or geologic reconstruction. Build once for static art, and use separate moving layers for changing state. No automatic placement or viewpoint selection.
- **`figure({...})`:** an articulated cut-paper character in a shared 300×640 viewBox.
  - Its parts are `body`, `head`, `arm` and `blink`, and it supplies transform origins for the shoulder and neck.
  - Opt-in `figure(...).headAt(face,{id})` returns the whole head with gaze, individual eyelid closure, brows and a simple variable mouth from `characterPerformance.at(t).face` (or compatible normalized values). It reuses the fixed head shell; caller supplies a unique lowercase SVG ID prefix per rendered head. The optional `mouthWide` channel also affects width. It does not implement teeth, phonetic accuracy, face tracking, a redesigned identity or articulated arms. Use six-digit hex hair color. Render the head inside one `ctx.dynamic` group, with the head rotation about local pivot `[156,168]`, and do not layer the legacy blink overlay over it. The original `head`, `body`, `arm` and `blink` strings remain compatible. Inspect facial readability at actual projected size.
  - Place the parts as separate objects at the same position and width, and pass `origin` for the arm and head.
  - Motion: `motion.pose(id, [[t, deg]])` and `motion.blink(id, times)`.
  - The character is posed and expressive (cap, scarf, face, blush, eyes looking ahead) but stays still in place. Parts don't follow one another, so there is no walk cycle.
- **Topic-specific parts** (a boat, gates, a machine) stay in the topic and use the same `cut`/`light` vocabulary.

**Example:** `scripts/tests/fixtures/detail-paper-topic.js`, a canal lock in English. It is an example, not a template.

**Evaluated and not used:**
- **Layered raster art** needs a source: either local image generation (no GPU here, and a new dependency) or downloaded assets.
- **Downloaded decorative art** is not a Paper production asset. For relevant authentic evidence use the [Documentary acquisition route](documentary.md#acquire-authentic-stills) and its rights checks; no routine owner approval for authorized free public acquisition.
- **Genuine 3D** belongs to the supported [Cinematic World](cinematic-world.md) route, not Paper. Legacy 3D Explainer is diagnostic-only.

## Not part of the style

Any topic's objects, metaphors, scene layouts or cue times. The P012 tree and P013 flight artwork are examples, not templates.

## Final stage coordinates (P041.3A, Paper only)

New Paper topics that size artwork to the stage should set `stageLayout: 'final'` on `paperTopic`. In this mode the engine installs its layout and topic CSS before `symbols(ctx)`; both `symbols(ctx)` and `build(ctx)` receive the same frozen `ctx.stage = {width, height, ratio}` in layout CSS pixels, as measured by the renderer (offset dimensions). `ctx.aspect` still describes the canvas, not the artwork stage. Framed mode excludes the caption card and margins; full-bleed normally matches the canvas. Layout pixels are not encoded output pixels when capture scale differs.

For a full-stage plate of width 1000 artwork units, use `const H = 1000 / ctx.stage.ratio` and viewBox `0 0 1000 H`. Convert the same artwork coordinates to placement percentages: x/1000×100 and y/H×100. For parts that must stay attached, use exact plates and compatible layer, transform and anchor choices; default cover plates scale 1.12× and parallax differs by layer. An exact plate still uses SVG slice, so match its viewBox ratio. Derive joints, eyes, soles and contact points from the constructed artwork and actual transforms, not a guessed coordinate. Inspect rendered contacts through camera and motion; the stage contract is not an automatic anchor solver.

The opt-in engine refuses stage-size changes during initialization or rendering (including caption-driven reflow) with `[stage-layout-changed]`; fix the layout or presentation and rerun from a new checkpoint. Do not rebuild SVG definitions in `build()` to compensate for late layout CSS. Render/keyframe and preflight JSON evidence records `stageGeometry` (mode, unit, width, height and ratio) for opted-in Paper topics. Legacy topics without the opt-in keep their original initialization order and have no `ctx.stage`. Do not migrate existing projects implicitly. This contract does not extend to other styles.

## Full-bleed presentation (optional, P018.2)

Set `topic.presentation = {mode: 'full-bleed', ...}` (see [rendering](../rendering.md#presentation-modes-topicpresentation)) to fill the whole frame with the paper scene, with no rounded stage and no caption panel.

- **Captions:** a cream paper strip in ink type. The spoken word gets the shot accent colour and a mustard marker stroke.
- **Hook:** large ink type on paper strips, with its key word in the accent.
- **Layout:** compose for the full frame. Keep labels clear of the hook and captions, and use `captionPosition: 'upper'` on shots whose subject sits low.

**Status:** validated on short Telugu and English fixtures only. Not yet used in a production video, and not reviewed by a person.

## Spatial layout helper (P033.1, optional)

For a physical setting with a level one-point view, `art.groundPlane({cx,horizon,focal,eyeHeight,near})` shares one ground projection across scenery, paths and object placement. Coordinates `cx` and `horizon` are SVG viewBox units; `focal` is positive in the same units, `eyeHeight` and positive depth `z` are in consistent world units. `near` defaults to 0.1 world units. It does not draw or select a setting.

- `project(x,z,h=0)` gives screen x/y and scale (screen units per world unit). Equal-height objects get smaller with distance and their bases approach the horizon.
- `polygon([[x,z],...])` returns a closed SVG ground footprint path; use for floors, paths, banks, supporting surfaces or cast shadow footprints.
- `upright(x,z,markup)` places your own upright art, drawn in world units with its base at (0,0), above the ground anchor (negative local y). Draw far objects before near ones where their silhouettes overlap. For large volumes, construct the visible faces with the shared projection rather than treating the whole object as a billboard.

Example: `const g = art.groundPlane({cx:800,horizon:320,focal:650,eyeHeight:1.7});` Then design meaningful scenery, structural faces, footpaths and placements for the actual subject. Use coherent depth, varied silhouettes and appropriate detail. Avoid uniform rows or scatter as a substitute for art direction. Use existing layers, sky, haze, foliage, masonry and piece helpers selectively; separate movable parts from static plates. This is not genuine 3D, does not perform clipping or automatic occlusion and assumes a level camera. A new viewpoint requires its own authored composition. No new dependency.

### Shared structure study (P001.1)

`art.structureStudy({camera,anchors,segments,surfaces,contacts})` is an optional geometry authoring helper on top of `art.worldCamera`. Pass named world points as `anchors: {name:[x,z,h],...}`, with common world units and lowercase hyphenated IDs. Segments are pairs of names; surfaces are ordered lists of 3–32 distinct names (caller chooses visible faces/order); contacts are `{a,b,tolerance}` pairs of explicitly authored surface anchors. Positive height is up. The helper projects every anchor using the supplied camera and provides:

- `point(name)`: projected `{x,y,scale}` for final authored contours/parts; `world(name)`: original point; `distance(a,b)`: world-space distance.
- `face(names)`: projected polygon SVG path data. Use the same names for supporting faces in neutral and finished studies.
- `contactChecks()`: declared 3D point gaps and pass/fail against author-selected tolerance in the same world units.
- `wireframe()`: deterministic neutral SVG lines, surface outlines and contact markers (green/pass, red/fail). Combine with neutral body/volume shapes before inspection; do not use as finished artwork.

This is not a body generator, automatic 3D renderer, physics engine, surface collision checker, or artistic judge. It does not infer anatomy, camera choice, legitimate tolerances, limb thickness, support, hidden surfaces or depth ordering. A named contact can pass even if visible artwork is wrong; inspect the actual neutral and finished frames. Use real shared geometry for both, not a decorative skeleton superimposed on unrelated art. Keep the world camera and anchors constant between corresponding studies.

### Grounded lighting (P033.2)

`g.shadow(x,z,{radius,height,direction,lengthPerHeight,softness,opacity,color})` returns four filter-free SVG paths on the same ground plane as `g.upright`. Radius and height are world units. Direction is the horizontal direction away from the light, [dx,dz], not the screen-space `art.light().dir`. Length equals height times lengthPerHeight; softness 0..1 controls the layered footprint edges. Color is six-digit hex. Use height:0 for contact only. Draw before the object and ensure the entire footprint stays beyond the near plane; caller handles surface clipping, obstacles, slopes and depth order. The capsule is a stylized approximation for upright objects, not a shadow of an arbitrary silhouette. For complex objects draw the actual projected footprint yourself. Do not cast a shadow through walls or off the platform.

Choose a consistent world light direction and derive appropriate screen directions for paper edges per view. Use existing gouache for curved surfaces, piece/penumbra for paper thickness, and haze for distant layers; do not confuse paper-edge offsets with world-ground shadows. Construct a recessed opening from actual jamb, sill, interior planes and visible depth; shade surfaces according to the chosen light. These are authored scene decisions, not automatic geometry. No claim of photorealistic lighting.

### Alternate horizontal viewpoints (P033.3)

`art.worldCamera({x,z,yaw,cx,horizon,focal,eyeHeight,near})` wraps the existing ground projection in a level camera transform. World x/z locate the camera; yaw is degrees clockwise from +z toward +x (90 faces +x, 180 faces -z). With x=z=yaw=0 it matches groundPlane. Supply world coordinates directly to project(x,z,h), polygon(points), upright(x,z,markup) and shadow(x,z,options); shadow direction is a world horizontal vector and rotates with the view. face([[x,z,h],...]) returns a projected closed path for an authored planar surface. depth(x,z) returns camera-forward distance for ordering. Use the same object dimensions and world light across shots.

Construct visible faces for each viewpoint, draw far surfaces before near where appropriate, and author orientation-specific upright artwork; upright remains a billboard. Points behind the near plane are rejected, not clipped. No automatic face visibility, polygon clipping, perspective texture mapping, pitch, roll, continuous camera animation or dynamic occlusion. Use existing genuine 3D for requirements exceeding this level projection. Prefer purposefully selected shots, not arbitrary rotation. Keep static plates separate from independently animated parts when motion is required.

### Time-dependent geometry (P033.4A, optional)

Use `ctx.dynamic(id, viewBox, draw, x, y, width, layer, extra)` when the actual shape changes over time. The fixed SVG viewBox has four finite numbers with positive width and height. `draw(t)` synchronously returns trusted original SVG children, at most 65,536 characters per evaluation. An empty string is allowed. Time is absolute clamped timeline seconds. Derive geometry from a pure shared state function: no wall clock, unseeded randomness, previous-frame integration, DOM reads, external requests or asynchronous work. Use existing symbols and transform tracks for static geometry. Scope SVG IDs uniquely. Topic code is trusted executable code; this is not a sanitizer or sandbox.

For example, a rope can return a path whose endpoint depends on the drum angle. Use `{plate:'exact',flat:true}` with centered position and 100% width for a full-stage viewport; ordinary objects can use their own fixed viewBox and placement. Tracks, reveals and ambient motion still apply to the outer object. Geometry is evaluated on every renderAt, including inspection and arbitrary seeks; unchanged markup avoids DOM replacement. Keep dynamic objects small and independent, not a full-world redraw. Preflight still checks outer object bounds rather than all generated inner shapes. Review actual keyframes and motion. No automatic physical simulation, camera re-projection or hierarchical rig in this slice.

### Connected components (P033.4B)

`art.rig2D(nodes)` compiles 1–128 uniquely named nodes, each `{id,parent?,offset?,pivot?,anchors?}`. Parent may be null (root); offset and pivot default to [0,0]. Anchors map names to local [x,y] coordinates. All units are SVG units, +y down, positive rotation clockwise. A node's pivot maps to its offset in its parent's local space. To connect a child, set its offset to the parent's local anchor and its pivot to the child's own contact point. Define nodes in any order. Cycles and unknown parents are rejected.

`rig.evaluate({arm:{angle:30},forearm:{angle:65}})` returns a fresh pose with `matrix(id)` (SVG affine matrix), `point(id,[x,y])`, `anchor(id,name)` and `group(id,markup)` (absolute SVG transform wrapper). Local pose overrides are angle in degrees, positive uniform scale and offset. Draw absolute groups as siblings, not nested, to avoid applying transforms twice. Use the same evaluated pose to draw rope endpoints, attached tools and other dependent geometry with `ctx.dynamic`. Derive pose from absolute time; no previous-frame state is stored. This is forward kinematics only: no inverse kinematics, collision, automatic anchor constraints, dynamics, or 3D projection. The author must choose matching local anchors and offsets, joint angles, draw order and contact timing.

### Continuous world camera (P033.4D)

`art.cameraPath({cx,horizon,focal,near?,keys,target?})` compiles up to 256 strictly increasing absolute-time keys `{t,x,z,eyeHeight,yaw?,ease?}`. Keys specify complete camera poses; yaw defaults to zero, and the destination key selects `linear` or `smooth` (default). Interpolation clamps to the first/last pose outside the key range. Author unwrapped yaw deliberately (350 to 370 crosses north; 350 to 10 rotates the long way). Optional pure `target(t)` returns a moving world [x,z] and replaces interpolated yaw with the horizontal bearing; targets closer than near are rejected. Target sampling uses requested absolute time, not clamped key time. `poseAt(t)` returns the camera pose; `at(t)` returns the existing worldCamera projection helper. Keep focal length, horizon and near fixed per path.

Inside `ctx.dynamic`, evaluate the same camera path and world state at absolute t for every moving viewpoint-dependent component. Reproject world geometry; don't scroll screen-space art and also move its world coordinates. Static screen overlays need no redraw. Perspective depth produces parallax naturally. This helper is level only: no pitch, roll, automatic clipping, visibility, collision or occlusion. The author owns near-plane handling, depth ordering, target continuity and animation cost. Do not rebuild an entire world unnecessarily; measure actual motion and memory.

### Continuous velocity through camera keys (P033.5A)

Set `interpolation:'continuous'` on cameraPath to opt into time-aware, shape-preserving cubic Hermite interpolation of x, z, eyeHeight and unwrapped yaw. Interior key slopes use a weighted harmonic mean of neighboring secants; slopes are zero at coordinate reversals and at the clamped path endpoints. This prevents coordinate overshoot and gives continuous first derivatives, not constant speed or continuous acceleration. A deliberate stop is possible with repeated positions; interior keys on a monotonic coordinate need not stop. The existing default `interpolation:'segment'` retains destination-key linear/smooth easing exactly. In continuous mode per-key ease is validated but does not select the interpolation. A target callback still overrides yaw; its continuity is the author's responsibility. Coordinate bounds do not guarantee obstacle clearance along the curved path. Sample the actual trajectory against scene geometry and review rendered motion. No renderer change or new dependencies.

### Articulated characters (P034.1)

`art.characterRig({height:640,proportions:{}})` builds a reusable 16-node front-view skeleton around a pelvis origin, with torso, neck, head and bilateral upper-arm, forearm, hand, thigh, shin and foot nodes. Anatomical left is screen-right in the neutral front view. Local +y points down; positive angles rotate clockwise. Height is a reference scale, not a promise of exact standing height. Proportions are positive fractions of that reference scale; available keys are torso, neck, head, shoulder, hip, upperArm, forearm, hand, thigh, shin, foot and ankle. `dimensions` reports local dimensions and `joints` lists node IDs.

`actor.evaluate(pose)` gives rig2D matrices, points and named anchors (elbow, wrist, grip, tip, knee, ankle, sole, toe, neck, chest, crown, eyes and pelvis centre on their respective parts). Only pelvis may translate or scale; other nodes rotate, preserving limb lengths. `actor.draw(pose,parts,order)` draws independently authored local SVG part strings in explicit back-to-front order using absolute transforms. Missing parts are allowed; the order must include all supplied parts. Prebuild detailed artwork once, then use a pure time-dependent pose inside ctx.dynamic. Define joint-centered shapes, overlap seams, distinguish near and far limbs and author the intended silhouette and facing. This is anatomy/forward kinematics, not finished character artwork, IK, walking, balance, joint limits or automatic depth sorting. Existing figure() remains unchanged.

### Two-bone inverse kinematics (P034.2)

`art.twoBoneIK({target:[x,y],lengths:[a,b],bend:1})` solves two positive-length bones in the first joint's parent axes, relative to that joint. Neutral bones point down (+y); returned `angles` are local clockwise degrees for the first and second joint. `bend` is +1 or -1 and selects the second joint's rotation sign. The result includes `endpoint`, `reachable` and `error`. Unreachable targets clamp to the nearest radial reach (including the inner radius for unequal lengths); a coincident target uses +y as a deterministic fallback. Fully folded/extended poses are singular. Do not infer anatomical limits or continuous angle values across singularities from the solver.

`actor.solve(pose,{side:'left',limb:'arm',target:[x,y],bend:1})` returns a new `pose`, stage-space `endpoint`, `reachable` and `error`. Side is left/right and limb arm/leg. Targets are wrist/ankle joint origins, not grip/sole offsets. The solver accounts for parent rotation, pelvis translation and uniform scale; it preserves other pose entries without mutating input. Chain solves can be composed sequentially. Choose wrist/foot orientation and target offsets separately when maintaining grip or sole contact; inspect actual contact and joint silhouettes. This is planar position IK, not automatic joint limits, collision, balance, foot planting, grip orientation or dynamics. Explicitly choose bend direction and reachable targets; report residual errors rather than stretching limbs.

### Steady procedural walking (P034.3)

`art.walkCycle(actor,{origin:[x,groundY],stride?,period:1.2,stance:.62,lift?,bob?,armSwing:18,direction:1,scale:1})` returns `at(t)`, speed, stride and period. Stride is travel in a complete same-foot cycle, in stage units; speed is stride/period. `at(t)` returns pose, root, phase and feet (planted flag, ankle target, actual sole, reachability and residual). Time is elapsed seconds from the authored walking origin. Alternating stance targets stay fixed in stage coordinates; smooth swing advances to the next plant, lifts above level ground, and has zero endpoint velocity. IK preserves leg lengths and counter-rotates feet to keep sole anchors level. Pelvis bob and arm counter-swing are stylized. A conservative reach envelope rejects excessive stride/lift/bob. Author artwork and facing appropriate to direction; the front-view skeleton is not an automatic side-view character. Use the same coordinates for ground and actor; do not also translate the outer object by travel. This helper is a steady cyclic gait only, not starts/stops, turning, stairs, joint limits, heel/toe roll, actual centre-of-mass balance or collision detection. Author transitions and weight-transfer poses separately; verify the actual silhouette and contact in motion.

### Oriented physical contacts (P034.4)

`actor.contact(pose,{side,limb,target:[x,y],angle,bend:1,weight:1})` targets the actual grip (arm) or sole (leg) anchor, with a requested absolute stage-space clockwise angle in degrees (0 means local +y points down). It subtracts the rotated, scaled terminal offset before IK, then counter-rotates the terminal joint. `weight` blends the free pose's anchor position and shortest angular arc toward the requested contact; zero preserves the free pose. Returns pose, endpoint, reachable, error (blended target residual), targetError (full target residual), and angleError in degrees. Sequential solves on distinct limbs can maintain two-handed contact if both targets are reachable. Derive moving targets from object rig anchors at absolute t; choose compatible bend directions and reachable paths. A blended target may become unreachable even when both end poses are reachable. This is not a joint-angle blend, automatic release scheduler or whole-body constraint solver.

`actor.attachment(pose,{side,limb:'arm',point:[0,0],angle:0})` returns an SVG affine matrix and `group(markup)` for trusted original local artwork. The specified local point maps to grip/sole, inheriting character scale and terminal rotation plus an optional relative clockwise angle. Draw the absolute group as a sibling, not inside another rig group. For a two-handed object, derive both hand targets from one independently authored object transform instead of attaching the same object twice. Contact is kinematic only: no force, weight, finger articulation, collision, anatomical angle limits or automatic body repositioning. Review the actual rendered reach/grasp/release and report residuals. Use prebuilt artwork and pure time functions in ctx.dynamic.

### Expressive performance channels (P034.5)

`art.characterPerformance({tracks,blinks,gestures})` compiles independent absolute-time scalar curves. Each track is an array of `[seconds,value,ease?]` keys, strictly increasing, with destination-key `smooth` (default) or `linear` interpolation and endpoint clamping. Face channels default to zero: `gazeX`, `gazeY`, `browLeft`, `browRight`, `smile` range -1..1; `lidLeft`, `lidRight`, `mouthOpen`, `mouthRound` range 0..1. Positive gaze points right/down in local face artwork; positive brow raises; positive smile lifts mouth corners; lid 1 means closed. These are author-facing normalized parameters, not automatic face deformation. `blinks` contains `{t,close:.06,hold:.02,open:.10,side:'both'}` events (left/right/both), merged by maximum closure with authored lid tracks. `gestures` maps torso, neck, head, left/right upper-arm, forearm or hand IDs to additive degree curves (-360..360). `at(t,basePose={})` returns `{face,pose}`; it preserves other base pose entries and applies gesture angles without mutating input. Author custom facial paths from face values, reuse fixed identity artwork, apply performance after gait and before any required contact solves. No emotion classifier, lip-sync timing, phoneme inference, automatic gaze targeting, anatomy limits or built-in face design. Inspect motion and facial readability at actual output size; keep dialogue timing for P035.

### Reusable character identity (P034.6)

`art.characterIdentity({id,height,proportions,palette,features,appearances})` wraps one characterRig and a stable authored identity. IDs and appearance/palette names are lowercase identifiers (letters/digits with optional dot/hyphen separators); palette colors are six-digit hex; features are short descriptive strings. `appearances` requires `default` and may include independently authored profile, rear or costume views. Each entry is `{build:(context,face)=>parts,order:[joint IDs...]}`. The frozen context contains id, palette, features and rig dimensions; the face input is a shallow frozen copy of the performance channels. Build returns local SVG strings keyed by joints. Prebuild static pieces in closures; dynamic face markup must be pure and use stable SVG IDs. `identity.actor` exposes the existing rig, IK and contacts; `identity.draw(pose,{appearance:'default',face})` uses the same rig for all appearances. The helper does not generate view artwork, verify that authors honor the palette, enforce visual likeness, or morph between views. Switch authored views at appropriate cuts and inspect continuity. Appearance differences are explicit source choices, not random per-frame variation.

For ordinary production on this branch, create identity geometry fresh in the current project and reuse only within that film. Do not register or check out a cross-project character. Keep performance curves, poses and scene placement separate from authored identity geometry. A passing identity helper test does not establish visual continuity; render and inspect the actual poses and views.

### Upright gait and stopping (P034.7A)

Optional `heightRatio:.97` requests a higher pelvis relative to total scaled leg length. A smooth reach-aware cap lowers the pelvis when either ankle target requires it, with a small extension margin. The default omitted option retains the original steady gait. Excessive stride/lift/bob is rejected by a conservative reach envelope. `stop:{at:2.46,duration:.6,settle:.4}` (with period 1.2) specifies the **gait-clock** endpoint, which must land in double support. Deceleration begins at `at-duration/2` in elapsed time and reaches zero speed at `at+duration/2`; gait time advances quadratically during braking. Both feet then remain fixed while the pelvis settles toward an upright reachable height and upper-body swing relaxes. `state.speed` is instantaneous nonnegative speed; `walk.speed` remains nominal. Choose the stopping position and phase deliberately, then author subsequent contact actions from the final pose. No automatic foot repositioning, acceleration from rest, force-based balance, toe roll, or arbitrary-phase stopping is provided. Render review is still required for natural movement.

### Connected limb artwork (P034.7C)

`art.limbContour([[x0,y0],[x1,y1],[x2,y2]],{widths:[w0,w1,w2],fill:'#314d50',stroke:'#292923',strokeWidth:3})` produces one closed tapered SVG path for an upper/lower limb pair. Points and full widths are in the same coordinate space. Sample shoulder/elbow/wrist or hip/knee/ankle from `actor.evaluate(pose)`; scale widths and stroke by the actor's stage scale when using stage coordinates. Rounded exterior joins and bounded interior miters avoid separate outlined joint circles. Render as an absolute sibling alongside the remaining identity parts; omit the corresponding rigid upper/lower pieces. Place hands, boots, torso, cuffs and folds with deliberate overlap and depth order. Deep folds (dot product below -.95) require authored occlusion; the helper does not guarantee non-self-intersection for thick or short bones, solve cloth physics, or automatically redesign a character. Use the reference silhouette, palette, thumb-shaped hands and face artwork in the topic's identity source. Keep the existing rig/contact/performance calculations unchanged. Evaluate actual rendered seams, likeness and contact before accepting the artwork.

### Speech-driven mouth shapes (P035.2)

`art.speechPerformance({timeline,turns?,speaker?,blendMs:25})` consumes the verified combined sample timeline and, for dialogue, the matching narration evidence `speaker_turns`. Single-speaker narration may omit both turns and speaker. Call `speech.at(t,performance.at(t,pose).face)` with absolute narration seconds; it returns a new face object overriding mouthOpen, mouthRound, mouthWide, mouthTeeth and viseme while preserving gaze, brows, lids and smile. Author mouth geometry that actually uses these channels. The coarse IPA-oriented mapping distinguishes rest, closed lips, open, wide, round, teeth and other consonants; unsupported symbols return neutral mouth with `viseme:'unknown'` and appear in `coverage.unknown`. Report unknown coverage, do not claim complete lip sync if it is missing. The inward smooth envelope stays within each timed phoneme; short phonemes may not attain full amplitude. Pauses suppress mouth motion, and other speakers remain at rest. No speech text guessing, word-only fallback, acoustic alignment, automatic face design or cross-phoneme coarticulation is provided. Model timing and approximate visemes require actual native listening and motion review. Verify timeline/audio hashes and matching narration evidence before supplying the objects; this browser helper checks structure and segment intervals, not file hashes. Rendered lip sync is still unvalidated.

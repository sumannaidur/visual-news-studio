# Style: Flat Science

**VQ05 — Artistic treatment is independent of the backend.** The example palettes, edge treatments, surface finishes and backdrop recipes below are optional, not mandatory artwork or universal prohibitions. Follow the [authored art direction](../creative-direction.md#vq05--artistic-appearance-and-native-backends) where useful, within this backend's capabilities. Preserve factual semantics, readable labels/captions, native timing and technical contracts.

**Narrative role:** explain a genuine process or material change using a motivated detail or scale transition from the narrative carrier. Keep the observed subject identity and relevant conditions; do not turn a complete real-world story into a series of isolated science plates.

Expressive flat vector science. It is a world of organic shapes, coded colour and visible mechanisms, where the viewer zooms from the everyday into the invisible and watches the process happen. It is not a textbook diagram, a slide or a recoloured paper scene. The [creative direction](../creative-direction.md) principles apply first; this file adds what is specific to Flat Science.


**Production policy for this branch:** all topic-specific artwork is newly authored by the agent for the current project; generic mathematical, stroke, chart, geometry and rendering primitives may be used. Fixture art, fixed subject helpers, stock objects and previous-project assets are not production sources. This section takes precedence over historical examples and optional legacy techniques below.

## Original construction procedure

Read the [practical SVG construction method](../svg-construction-method.md). Start with verified physical or biological structure: the subject's outside, internal organization, relative scales, actual directions of movement and the visible consequence. Write original silhouettes and internal shapes from these relationships; do not substitute the kit's generic blob or sphere for a distinctive organ, organism or mechanism. Build contours with continuous curves, intentional thickness and layered occlusion. Clarify volume with the chosen treatment: a single-step shadow is one option, with restrained outlines or textures where they improve identification. Generic particle, section and flow helpers are allowed as mathematical marks driven by the agent's own structure, not preauthored scientific subjects.

When magnifying, choose the real region of interest and map its location to the inner view; don't imply a literal size relationship that isn't supported. In a section, identify cut plane, visible wall thickness, cavities and boundaries; preserve the intact object's outline and internal orientation. Mark not-to-scale/schematic cases. Human context, where genuinely useful, requires independently authored silhouettes and physically readable gestures. Keep color meanings consistent across changes, reserve saturation for the mechanism, and avoid identical arbitrary decorative blobs.

Show the mechanism's before state, cause, intermediate flow or transformation and resulting state using the resolved action clock. Check source-backed direction, containment, relative proportions, occlusion, semantic color and the actual magnification target. Reject a visually attractive but scientifically false transformation. Repair the mechanism geometry rather than masking it with effects or explanatory text.

## Visual identity

- **Field:** a calm mint field (`#e8f3f1` → `#d7ebe8`) around a stage with rounded corners. Deep indigo (`#1f2a5a`) is the "inside" colour, seen only through the magnify lens.
- **Forms:** organic blobs and simple geometry with **one-step shading**: a darker crescent on the shadow side and a small light sheen (`art.organic`, `art.ball`). For a clean flat-vector treatment omit distracting outlines, grain, glow or shadows. Authored outlines, material marks or modeled value are permitted when they communicate actual structure without obscuring mechanisms. Depth comes from meaningful overlap, scale and value.
- **Colour coding:** each substance or role keeps one hue for the whole video (`fsKit.HUES`): water `#2f8fe0`, oxygen `#e5484d`, carbon `#6b7280`, energy `#f5b301`, life `#2bb673`, sugar `#ff8a3d`, violet `#7c5cff`, ink `#1c2540`. Colour carries meaning, so never use a coded hue for decoration.
- **Hierarchy:** the mechanism is the brightest, most saturated thing in the frame. The surroundings (tissue, field, ground) are paler versions of related hues.

## Scientific storytelling

- **Magnification:** go from the familiar object to its inside (leaf → cell → chloroplast) with the `magnify` transition. Plan the zoom point on the object, not the centre of the frame.
- **Cross-sections:** concentric organic layers (`art.section`) cut an object open; label the layers that matter.
- **Particles and molecules:** `art.particles` and `art.molecule` are symbolic and not to scale. Say so in the guardrails.
- **Flows:** `art.flow` draws a path whose dots keep marching (driven by `--draw`) for as long as the process runs.
- **Transformations:** `motion.morph` shrinks reactants as products grow, and `motion.emit` sends products out along a direction. A change of state should be visible as a change of shape and colour, at the word that names it.

## Typography and labels

Labels use the multilingual font (`--vc-font`) at weight 700–800 and are never forced to uppercase, so every script works (validated with Telugu).

| `labelStyle` | Look | Use |
|---|---|---|
| `key` | Pill with the substance's colour dot | Naming a colour-coded substance (a legend in place) |
| `tag` | Solid colour block with white text | A key stage or result |
| `title` | Large bold text in a colour | Naming the object of a shot |
| `pointer` | Underlined text | Pointing at a part |

**Captions:** a rounded card tinted with the shot's accent colour, inside a 3 px accent ring; 42 px, weight 650. The minimum height fits two lines, so the card never resizes the stage.

## Motion

- **Mechanism-driven:** things move because the process moves them: flows run, products are emitted, structures grow.
- **Entrances:** organic growth from the object's own centre with a soft overshoot (`grow`; set `origin` for full-frame symbols).
- **Camera:** gentle push-ins toward the mechanism and easing pull-backs at plan moments (`planCamera`).
- **`magnify` transition:** the camera zooms toward `x`, `y` while a white lens rim grows. After the cut, the next shot opens inside the expanding lens over the deep field. Labels must leave before the zoom (hide them at the shot end minus `lead`), or they're carried off the stage.

## Directional deformation (experimental branch)

For a solid or cellular structure under directional compression, author the real local pieces independently and use `ctx.motion.deform(id, keys)` with two independent local scale factors, combined with ordinary position tracks derived from the same state. This is a schematic geometric tool; it is not a stress solver or automatically correct buckling. Keep the actual load boundary and deformed material consistent, mark illustration on screen, and use the [compression verification contract](../action-verification.md#native-directional-deformation-authoring) with actual rendered samples. Do not confuse a uniformly shrinking full plate or static flattened shape with material deformation.

## Implementation

`scripts/styles/flat-science/` holds:
- `backend.mjs`: `createShotBackend` on the shared shot core.
- `host.html`, `science.css` and `kit.js` (`globalThis.fsKit`, which registers `magnify` and the label styles via `globalThis.vcShotStyle`).
- The topic contract: `globalThis.flatScienceTopic = {shots, symbols(ctx), css, build(ctx)}`, with `ctx.aspect` and `ctx.orientation` for portrait and landscape composition.

## Self-review additions

- Could a viewer tell the actors or states apart by silhouette or structure? Carry an identifying feature through the transformation and mark simplified geometry that could be read literally.
- Does every coded colour mean the same thing everywhere in the video?
- Is the mechanism (the moving part) the clearest thing in each shot?
- Do flows, emissions and transformations happen at the word that names them?
- Are symbolic particles and molecules marked as not to scale in the guardrails?

## Full-bleed presentation (optional, P018.6)

Selected with the preference `presentation=full-bleed` or by the topic's own `presentation`; see [rendering](../rendering.md#presentation-modes-topicpresentation). Highlighting the spoken word changes only colour, background or decoration, so the caption layout never moves.

- **Look:** Captions: a rounded navy pill. The spoken word lights up mint. Hook: heavy white type with the key word in a mint pill.
- **Composition:** The deep field fills the frame. Centre the specimen or cell, and use the magnify transition to change scale. Keep orbiting labels clear of the hook in the first shot.
- **Status:** validated on the existing fixture in full-bleed mode (keyframes and preflight). There is no production video in this mode yet.

## Not part of the style

Any topic's organisms, molecules, layouts or cue times. The P017.3 fixture (`scripts/tests/fixtures/fs-topic.js`, photosynthesis) is an example, not a template.

**Status:** P017.3. Validated on a compact synthetic Telugu fixture only: portrait and landscape, preflight, a 5.6 s preview, cue, camera and transition checks. There has been no full production and no human artistic or scientific review. Fonts are system fonts, with licensing review pending.

## Reference-derived craft (P023.3, optional)

- **Flat depth without gradients:** `art.litForm(d, color, {dir})` gives one dark crescent on the shadow side and a lit rim sliver. It uses fills only, so union shapes such as cloud puffs show no inner outlines.
- **Light as flat steps:** `art.halo` (stepped concentric discs) and `art.flare` (four-point flare) replace blurred glows. `art.starfield` provides seeded fine stars.
- **Palettes:** `PALETTES` (`space`, `ocean`, `cell`). These palettes are optional; author the film's palette if useful and preserve semantic roles across scenes.
- **Transformations:** show the change in one scene when the science is a change (a cloud collapsing into a disc, a core igniting). Use existing motion curves. Mark simplifications and scale in the plan's guardrails.

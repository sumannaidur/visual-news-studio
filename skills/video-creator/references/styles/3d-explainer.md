# Style: 3D Explainer

**Scope:** this backend is available for legacy reconstruction and explicit diagnostics. The current `subject-neutral-v1` production contract rejects it, including hybrid groups. Do not bypass the contract or substitute styles silently. Genuine 3D may be an appropriate specialist treatment in principle, but this backend is not admitted for current subject-neutral production or hybrid groups. An explicit 3D requirement must be reported as unsupported if it cannot be fulfilled; authored 2D perspective or a cutaway may serve a spatial question when that is compatible with the request.

Genuine three-dimensional explanation: real meshes in perspective, lit by a key light that casts real shadows, a camera that orbits and dollies, parts that rotate, separate into exploded views and glow when they matter. It is not isometric SVG, and it is not a video game: it is a calm product-visualisation studio for mechanisms. The [creative direction](../creative-direction.md) principles apply first; this file adds what is specific to 3D.


**Production policy for this branch:** all topic-specific artwork is newly authored by the agent for the current project; generic mathematical, stroke, chart, geometry and rendering primitives may be used. Fixture art, fixed subject helpers, stock objects and previous-project assets are not production sources. This section takes precedence over historical examples and optional legacy techniques below.

## Original construction procedure (native 3D geometry)

Read the [practical SVG construction method](../svg-construction-method.md). For true 3D use the existing WebGL2 backend rather than pretend skewed SVG is a mesh. Author the subject's actual dimensions, component topology, profiles, axes, connection points and placement in a shared 3D coordinate system. Compose the generic mesh.box/cylinder/plane/sphere/lathe/extrude/gear operations using independently determined parameters and contours; these are mathematical primitives, not completed subject models. Use actual native API constraints (for example extrude's supported outline) and do not claim arbitrary imported mesh or skinned character support. No Blender, ready-made models or external asset downloads.

Establish surface support and orientation, visible thickness, material roughness/metalness, consistent light and a camera with adequate framing. Design each important component for the actual viewpoint and physical function rather than creating a stack of unconnected primitives. Use original profiles for recognizable rounded solids and distinctive silhouette; if the existing mesh functions cannot faithfully represent a required form or a human performance, simplify only when scientifically and artistically honest or report the limitation. Do not manufacture a claim of capable 3D humans from a few cylinders.

Anchor rotation and translation to the real joint or mechanical axis; preserve dimensions and intended contacts through animation and inspection/exploded views. Use native k3d transforms, resolved planOrbit and real projected-node proxies for essential visibility. Check camera extremes for clipping, near/far order, support, connection continuity, materials and readable scale; review the actual rendered motion, not just the proxy bounds. Respect measured CPU/memory headroom, use the existing resource checks and compact mesh complexity. Preserve requested delivery settings or report the genuine blocker, never change style silently.

## Rendering approach (P017.8 decision)

- **Engine:** the kit's own compact WebGL2 renderer, with no third-party library. Chromium's WebGL2 runs on CPU through the bundled **SwiftShader**, pinned by the backend's flags (`--disable-gpu --use-angle=swiftshader --enable-unsafe-swiftshader`, recorded in the render configuration). No GPU, driver, download or paid service is needed. On the reference host, both the Microsoft Basic Render Driver and SwiftShader exposed WebGL2; SwiftShader was chosen because it ships with Chromium and behaves the same on every host.
- **Determinism:** every transform, camera and highlight is a pure function of time, so frames are checkpointable like every other style.
- **Cost (measured, i5-1145G7, 8 logical CPUs):**
  - 1080×1920 at about **0.64 s per frame**, so roughly 19 minutes for 60 s at 30 fps.
  - A **1.08 GiB** peak working set across the render's Chrome and Node processes.
  - Preflight draws every frame in 3D: about 80 s for 168 frames at 1080×1920.

## Visual identity

- **Studio:** a dark graded backdrop (top-lit gradient with vignette) and a matte floor that catches shadows. One warm key light (`light.dir`, `light.color`) with a 2048² shadow map (3×3 PCF), plus sky/ground ambient (`sky`, `ground`).
- **Materials** (`k3d.material(color, {metal, rough, emissive, opacity})`):
  - Brushed metals, matte plastics, and glass (opacity < 1, sorted, with a fresnel rim).
  - Colours are authored in sRGB and shaded in linear light.
  - Use emissive glow only for a highlighted part (`motion.highlight`).
- **Meshes** (`k3d.mesh`): `box`, `cylinder`, `plane`, `extrude` (any star-shaped outline) and `gear` (pitch radius m·z/2, so meshing pairs are dimensionally consistent). Build mechanisms from real parts, not billboards.
- **Labels and captions:** labels float over the render in the multilingual font (`title`, `spec` with an accent rule, `badge`). Captions sit in a smoked-glass card with an accent top rule, tall enough for two lines.

## Camera and motion

- **Camera:** `motion.planOrbit(shotId, startView, [views at the plan's camera moments], endView)` keys an orbit camera (`az`, `el`, `dist`, `target`, `fov`) to the plan's camera times.
  - `k3d.fitDistance(radius, fov, ctx.aspect)` frames a subject for portrait or landscape.
  - The 2D stage camera stays still; its keys only mark the plan's moments.
- **Mechanisms:**
  - `motion.mesh(z1, z2, deg/s)` spins meshing gears in opposite senses at the inverse ratio, with gear 2 offset half a tooth.
  - `motion.explode(rest, delta, t)` gives exploded-view offsets (positions or rotations).
  - `k3d.keys([[t, xyz], ...])` animates any vector.
- **Visibility and speech cues:** each 3D node can name a DOM **proxy** object. `motion.appear(proxyId, cue)` fades the node in through its proxy, so speech-cue visibility checks run on real 3D parts.
- **Preflight:** every frame, each proxy is resized to its node's projected screen bounds, so `required: true` applies `required-object-bounds` to the actual 3D geometry.
- **`dolly` transition:** the 3D camera pushes in toward its target while the frame dims, cuts, and the next shot pulls back out of the same darkness.

## Implementation

`scripts/styles/3d-explainer/` holds:
- `backend.mjs`: `createShotBackend` with the pinned SwiftShader `browserArgs`.
- `host.html`, `stage3d.css` and `kit.js` (`globalThis.k3d`, which registers the per-frame `frame` hook, `dolly` and the label styles via `globalThis.vcShotStyle`).
- The topic contract: `globalThis.explainer3dTopic = {shots, symbols(ctx), css, build(ctx)}`. Build 3D scenes with `k3d.scene(sceneId, {...})` and `k3d.node(sceneId, {...})`, using the shot's scene ID.
- The shared shot core gained an optional per-frame `frame` hook and a per-style `browserArgs` option. Other styles are unaffected.

## Self-review additions

- Does the chosen viewpoint separate the moving parts and expose the relevant fit? Check that cutaways, lighting and leaders keep the same parts identifiable through the change.
- Is it genuinely 3D: parts with depth, lit and shadowed, seen in perspective, and moving in three dimensions?
- Do mechanical relationships hold (meshing ratio, containment, axes)?
- Does every camera move have a reason (reveal, follow the mechanism, settle), timed to the plan's moments?
- Does each highlight clarify the part or relationship being discussed?
- Does framing protect the working parts and keep intentional crops clear?

## Full-bleed presentation (optional, P018.6)

Selected with the preference `presentation=full-bleed` or by the topic's own `presentation`; see [rendering](../rendering.md#presentation-modes-topicpresentation). Highlighting the spoken word changes only colour, background or decoration, so the caption layout never moves.

- **Look:** Captions: a smoked-glass card with an accent rule on top. The spoken word takes a tint of the shot accent. Hook: white type with the key word in an accent chip.
- **Composition:** The WebGL stage fills the frame. Frame the subject with `fitDistance` for the full-frame aspect. Labels float inside the text-safe area and leave before dolly pushes.
- **Status:** validated on the existing fixture in full-bleed mode (keyframes and preflight). There is no production video in this mode yet.

## Not part of the style

Any topic's machines, models, layouts or cue times. The P017.8 fixture (`scripts/tests/fixtures/3d-topic.js`, a gearbox) is an example, not a template.

**Status:** P017.8. Validated on a compact synthetic Telugu fixture only:
- Portrait and landscape layouts.
- Exploded view, meshing gears, highlights and the `dolly` transition.
- Preflight through proxies, a 5.6 s preview and a 1080×1920 measurement render.

There has been no full production and no human review. Gear teeth are a simplified (non-involute) profile. There is no anti-aliasing beyond what SwiftShader's multisampling provides, no textures and no imported models (glTF/OBJ). Fonts are system fonts, with licensing review pending.

## Modelling and materials (P023.9, optional)

- **`mesh.lathe(profile, seg, {from, to})`:** surfaces of revolution (rings, shafts, bottles, lenses, pistons). Normals are smooth around the axis and crisp at profile corners. A partial sweep is a cutaway and returns `.caps` (section faces) for a separate "cut" material. `mesh.sphere(r)`.
- **Studio reflections:** `scene.env: 0..1` adds a sky/ground gradient and softbox reflections, blurred by roughness and tinted for metals. It's off by default, so existing scenes render unchanged.
- **Coordinated physical motion:** compose with parent nodes (for example balls as children of a cage), so relative motions add correctly. Derive speeds from the physics (pure rolling, gear ratios) and declare them as `checks.ratios: [{a: t => angleA(t), b: t => angleB(t), ratio, label}]`. Preflight's `mechanism` check verifies every frame.
- **Renderer choice:** use native WebGL for explicit supported diagnostic work. Older Blender-layer procedures are not part of the current skill; use the pinned historical package only for reconstruction.

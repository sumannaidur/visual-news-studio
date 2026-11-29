# Procedural craftsmanship

Read when constructing important original artwork. This is a practical drawing method, not a style, scene template, mandatory detail count or new renderer. Work within the chosen backend. A sophisticated plan is not evidence of sophisticated artwork.

## P001 subject construction gate

This is the Visual News Studio subject-artwork evaluation procedure. Apply it to all nine styles when representing a physical person, animal, object or location; it does not turn abstract diagrams, typography or intentionally symbolic data marks into realistic scenes. Style means treatment of the subject, not permission to erase its recognizable structure. A stationary person must still look physically plausible.

### 1. Decide representation before drawing

For each focal physical subject, record in the existing creative-decisions note: its role and view, physical support or intentional airborne state, characteristic silhouette/proportions, visible functional or anatomical components, important occlusions and material/light treatment. Name the reference principle or trustworthy subject-specific factual source used when needed, without downloading or copying assets unless authorized. If the subject is instead an abstract symbol, state the abstraction and why a realistic depiction would not help the explanation. Do not classify a cabin, runway or human scene as schematic merely to excuse missing artwork.

### 2. Construct from structure rather than decoration

- **Physical object:** choose a coherent view and shared scale; block major volumes and identify visible parts that distinguish the object and explain how it works. Place components at their actual interfaces. A parked vehicle needs its visible supports/wheels and surface contact; a flying one needs a clearly motivated airborne state. Do not place a detached shape near an object and count it as an attached functional part.
- **Human or animal:** start with head/body masses, neck/shoulder or anatomical attachment, limb lengths and joint locations, weight-bearing or seated pose, and visible hands/feet where the framing permits. Develop a coherent silhouette, hair or other identifying features, face and clothing/material where legible. Occluded anatomy need not be drawn, but explain what hides it and inspect the visible boundaries. A head circle, torso blob and dots alone are not a convincing focal human in a physical scene. For Paper, inspect the selected style's figure/characterRig/characterIdentity/limbContour guidance where useful; custom original paths and a coherent static pose are also valid. Do not animate unnecessarily or require a rig for a genuinely static subject.
- **Support and projection:** establish eye level, ground, seat, table or other support before placing objects. Draw shared projected axes, believable overlap and near/far ordering. Use contact shadows where the support is visible. The shape and location of the contact matter more than adding a general drop shadow.
- **Material and scale:** distinguish major lit and shaded planes, relevant seams, contours and distinctive parts. Add purposeful detail only at the scale the audience can see. Uniform texture, outlines and extra decoration cannot repair wrong proportions or missing parts.

For example, a passenger in a cabin should read as a seated person rather than an icon pasted over a seat; a parked airliner should show the visible landing gear meeting the apron in the chosen view. These are illustrative failure cases from the evaluation, not required content or fixed templates for unrelated topics.

### P001.1 — Structure before finish

When a focal physical subject relies on a pose, support or contact in depth, do not begin with independently placed screen-space shapes. This procedure precedes the finished subject study and applies to static poses as well as moving ones.

1. Select a coherent view that makes the required relationship legible. Name the subject's physical landmarks, approximate relative dimensions, supporting planes, contact points and occluded parts. Use reference-informed proportions, not fixed universal body measurements. Choose an oblique or side view where a front view would hide the decisive relationship. The camera must actually implement that view, not just name it.
2. Define world-space joint/part anchors and the supporting furniture or surface in one coordinate system. For a seated person, define pelvis and cushion contact, hip/knee/ankle, sole/floor, shoulder/elbow/wrist, and armrest or held-object contacts where applicable. Distinguish joint centers from surface contact points; do not put the hip joint directly on the cushion just to make a check pass. Construct the seat pan and floor from the same projected geometry. For other subjects select relevant functional anchors. Inspect relative lengths and depth in world space; a planar 2D rig cannot by itself express a thigh extending toward camera.
3. Render a neutral structure study with major volumes/silhouettes, supporting planes and an optional joint/contact overlay, through the actual selected style backend at intended camera and scale. A skeleton alone is not sufficient: inspect both the neutral mass shapes and their relationship to the furniture/ground. Paper can use art.worldCamera, art.structureStudy, art.limbContour and original contours; other styles use their existing equivalent projection. Reuse the same geometry for finished art. No new software, mandatory assets, or fabricated narration evidence.
4. Review the rendered structure before adding materials or faces. Verify the intended view, visible knee/hip bend or corresponding physical structure, coherent depth, supported mass, believable proportions, and all material contacts. Record the actual image path, source identity, view, world anchor/length/contact evidence, and a concrete observed weakness. Contact distances only validate declared point pairs; they cannot prove the shapes touch, anatomy is natural, or occlusion is correct. If the silhouette still looks standing, floating, detached or wrongly projected, revise the structural geometry first. Do not mark ready because all named parts exist. Retain failed studies.
5. Build finished contours, clothing, furniture faces and details using the same geometry; anchor limbs with projected joints and scale their widths in the chosen view. Author depth order and visible faces. Preserve the approved structure; recheck it after material treatment. Compare finished artwork to the neutral study and to the previous candidate if available. Keep this step within the existing subject-study budget; if the host cannot inspect the output, stop with an unapproved diagnostic.

For a P001.1 subject-study-only test, deliver the neutral study, optional overlay, final whole frame, native crop, shared source and review note. Use a genuinely comparable cabin scene for the current benchmark; do not apply aircraft-specific constraints to unrelated subjects. A changed viewpoint is a confounder for strict A/B scoring; record it. Do not claim that a static study validates motion or physics.

### P001.2 — Test finished character artwork

For focal Paper characters, follow [organic contour construction and the independent artwork experiment](paper-character-artwork.md). Build pose-specific authored contours from the structural study; check silhouette and meaningful occlusions before material finish. A numerical contact pass, extra detail or a stock puppet is not enough. P001.2 isolates one subject instead of expanding a failed cabin scene. Other styles continue to use their own construction techniques.

### 3. Prove the subject with actual rendered artwork

Before duplicating the hero or constructing the remaining scenes, render a representative subject study through the real selected style backend at delivery aspect ratio, with its intended immediate environment and camera scale. Use the existing keyframe/diagnostic rendering path (see rendering.md) and existing verified timing if a renderer requires it; do not claim a still proves motion. Inspect both the whole frame at phone size and a crop of the same rendered subject at native available resolution. Inspect the image itself, not only source markup, geometry checks or a description. Do not fabricate observations if the host cannot see the images.

For each focal subject in that study record the exact image path, source identity/hash, frame/time, visible features, planned versus actual construction, and ready/revise/unreviewed decisions for:

1. Recognizability and proportions.
2. Visible anatomy or functional structure.
3. Support, contact, perspective and occlusion.
4. Material, light and visual hierarchy at intended scale.

A missing visible essential part, physically unsupported object, implausible focal character or materially different planned subject is revise, not ready. A deliberate and correctly labelled schematic is evaluated for its own accuracy rather than photorealism. Name the highest-impact flaw and correct the construction within the existing budget; render the affected study again. Stop if it remains defective or cannot be inspected. Do not multiply a failed subject. Apply the same checks to newly introduced focal subjects at existing keyframe review, without forcing an extra render when suitable current evidence already exists.

### 4. P001 evaluation: subject-study-only

When explicitly requested by the owner, stop at one representative subject study after the above review and any permitted correction. Keep the project separate from baseline, use the same style, framing, locale and local tools where practical, and record actual invocation and settings. A still-only request does not authorize a full film or a new dependency. If a verified timing artifact is needed, use the existing supported diagnostic path or report the prerequisite; do not fabricate production evidence. Deliver the actual frame(s), source and review notes, including failed attempts, for human comparison with the baseline. Owner judges subject craftsmanship before any subsequent production expansion. Do not infer artistic improvement from a technical pass, or use the diagnostic to complete a production ledger stage.

## 1. Construct a visible object, not its name

Start with the object's intended view, relative dimensions, characteristic silhouette and actual functional structure. For a mechanism, identify the fixed housing, moving parts, their axes, order, contacts and hidden volumes; use sourced facts or disclose simplification. For an organic subject, start with mass, gesture, branching and contours. Decide what must remain recognizable at delivery size. Sketch the silhouette and major volumes first; then build the distinctive components and joints, then surface detail. Keep important moving pieces separate from fixed art.

A camera, for example, is not a polygon with a circle: the lens barrel has depth and a mounting interface, the body has front/side/top planes, controls sit on those planes, and a film camera's optical path runs through the relevant aperture and shutter to the film plane. This is an example of reasoning, not a required camera asset. Choose a specific coherent design rather than combining incompatible mechanisms. Do not make technical claims from generic appearance.

## 2. Establish perspective before drawing parts

For a stylized physical scene, choose an eye level and projection (front, side, parallel/axonometric or perspective). Establish ground/support and vertical axes. Construct a box from shared corners, not disconnected polygons. Parallel projection keeps corresponding edges parallel; perspective sends parallel world edges toward their common vanishing point. Draw circles on the correct planes as projected ellipses; preserve their centers and orientation when constructing concentric rings. A barrel viewed obliquely needs front and rear sections connected by a side wall, with rear edges hidden where appropriate. Avoid mixing front-facing decals with oblique surfaces unless intentional.

A compact original JS point/project helper can keep construction consistent; no new dependency. SVG paths, groups and transforms are sufficient for many 2D/2.5D views. Do not claim that these provide genuine 3D; use existing WebGL when spatial geometry must actually rotate. For a new view, reuse object dimensions and relationships, and redraw visible faces/occlusion. A transformed flat symbol is not a reverse view.

## 3. Make volume and material legible

Choose the light direction first, including ambient fill. For each important object separate major lit, midtone and shadow masses. Use curved shading on rounded forms, distinct value planes on angular forms, contact shadows beneath supported objects and occlusion at seams. Cast shadows should agree with the light and supporting surface. A visible beam should change the appearance of the receiving surface; an isolated translucent triangle is not sufficient when light is part of the story.

| Material | Low-cost construction choices |
| --- | --- |
| Metal | Coherent broad reflected bands, narrow edge highlights, dark seams, selective brushed marks; distinguish matte from polished. |
| Glass | Dark/light rim, controlled translucent interior, curved reflection and background visibility where appropriate; no opaque flat blue disc unless deliberately symbolic. |
| Wood | Grain along board direction, offset joins, end grain where cut, restrained knots and wear. |
| Fabric | Folded masses, tension at attachment, soft shadow on folds, seam or hem where visible. |
| Paper | Layered cut edges, directional thickness, sparse stock texture, folds, shadows; vary treatment by underlying represented material. |
| Organic | Asymmetric contours, branch or anatomical hierarchy, varied tone and restrained texture. |

These are artistic options, not a checklist of mandatory decoration. Use SVG gradients, clipped sparse marks and layered fills; choose unique/scoped IDs for gradients and clip paths. Keep repeated geometry in symbols. Seed procedural variation and compute static texture once where supported. Avoid large animated blur/filter regions, excessive path counts, or detail too small to resolve. Measure rather than assume performance.

For Paper specifically, the existing kit exports cut, piece (stacked shadow), gouache (rounded volume), deckle, folded, vellum, light, textures, masonry, facade, foliage and parts. Read their actual signatures and style guidance before use. A uniform cut() outline on every surface is not a substitute for material or volume. Use the helpers selectively; their output cannot determine the artwork's quality.

## 4. Build a place with spatial relationships

For a setting, sketch the plan or depth arrangement and key subject placement. Decide how the place functions: entry, working surfaces, supports, storage, relevant tools, human activity where needed. Establish foreground framing, subject plane and background; use occlusion, scale changes, tonal separation and coherent perspective. Put a shadow where an object touches the surface. Let a few well-chosen details identify the location; don't scatter generic decorations to fill space. Crop naturally at frame edges. In portrait composition, use lower and upper regions purposefully rather than leaving large unused areas or filling them with repeated floor lines. Negative space is valid when it serves the focal read or captions.

For a Paper cross-section with nonhorizontal terrain or variable material thickness, use the existing style's profileBands helper where appropriate: author the actual surface and layer thicknesses, use its shared geometry for material boundaries and object anchors, and choose detail by projected size. Keep changing water or moving objects separate from the static terrain. A layered profile is a conceptual depiction unless its dimensions and material structure are sourced. For other styles use their own appropriate construction. Do not add arbitrary marks to make an empty composition look rich.

Make environment components reusable as source functions, with local placement and scene state separate. Reuse coherent world relationships between views; do not paste the same backdrop into every shot simply to preserve palette. Abstract, typography and data subjects may need no physical environment; design their visual hierarchy and relationships instead.

## 5. Turn explanation into visible action

For a mechanism, keep the recognizable shell or another identifying landmark when entering an internal view. Reveal functional parts in spatial order using cutaway, selective transparency or an exploded view with correspondence to their installed positions. Label only what needs naming. An independent schematic can be appropriate when it explains more clearly; make the abstraction explicit. Verify the actual path of force, light, liquid or movement and compare against the claim guardrails. Do not imply a moving part is animated if it is static.

For a Paper transport diagram, where the subject genuinely travels along an authored path, `flowPath` can share the conduit centerline and distance-based marker positions, including absolute-time arrival and exit. It is not a force field, fluid solver or a justification for unsupported flow rates. Use a different representation for standing fields, oscillations or waves; moving dots do not explain every mechanism.

For an authored radial deformation in Paper, `radialMorph` gives a continuous closed contour and matching vertex anchors. Keep the fixed center, state keys and attached details in the same coordinate system. Use only for star-shaped sections; it is not a fluid, elasticity or volume-conserving solver. Distinguish a schematic state change from a measured response and show the initial, intermediate and final state.

For interaction, identify contact anchors and joint pivots, then derive dependent positions or coordinated motion from a common state. Use independent parts and existing tracks where possible; do not assume the renderer has a hierarchical rig. Preview the contact phase, not just endpoints. Avoid arbitrary animation that adds no meaning.

For characters, use the [character performance gate](character-performance-review.md) to connect real visual anatomy, footwear and hands to evaluated joints. Separate pose, projection, contour geometry and occlusion; do not equate a connected path or a reachable IK target with a believable human action.

### Apply the same craft to explanatory diagrams and motion

Give a visual comparison a meaningful common scale, reference direction or baseline where its geometry implies magnitude. If a stylized depiction exaggerates the relationship, make the schematic nature clear in the artwork; avoid measurement-like brackets or counts that imply unsupported ratios. Reuse a consistent projection or scale for comparisons, not an attractive but misleading shape. For an explanatory reveal, check that the first visible state, intermediate change and result carry the intended inference; texture, labels and motion alone cannot substitute for the relationship.

Stage the subject and camera as one composition over time. Identify the focal read at entry, mid-action and exit, and use foreground/background detail to support it. A sparse region can serve anticipation or comparison, but a lone strip or tiny figure held without meaningful development deserves reconsideration. Inspect the actual transition into the next authored scene if the transition matters; a tile or dissolve that resembles unrelated decoration should be replaced with a simpler intentional cut or a motivated material transition if that better serves the story.

## 6. Develop the hero before multiplying shots

After the sequence sketch, prioritize the hardest or most visible hero object and its environment. Construct a representative frame with real detail, inspect at phone size and at close scale, and compare what is actually visible against the intended art direction. Check projected forms, depth, materials, functional parts, composition and space reserved for text. If the hero looks like a placeholder, spend the available correction on the structural cause before duplicating the style across the sequence. Do not spend the entire budget on polishing an isolated prop if other shots remain unreviewed. Use the existing keyframe/preview gates; this is a prioritization method, not a new mandatory render cycle.

Record specific evidence: what visible features establish identity and setting, where the light is visible, what changes and what is missing. A successful geometry check, path count, number of props, or lengthy creative note is not artistic acceptance. If the budget is exhausted, preserve source and report the weakness instead of calling it finished. Keep the project-specific functions editable for later reuse; shared library promotion and automatic cleanup remain future phases.

## Observed construction lessons (P042)

Use the following narrowly scoped findings when the subject requires the corresponding technique; the original CI and decision records distinguish validated geometry from unreviewed artistic quality. These are development findings, not an automatically installed lesson registry or a prescribed scene template.

| Context | Observed evidence | Apply with care |
| --- | --- | --- |
| Cross-section and moving water | P042.1B: material details change rendered pixels; common terrain geometry and sampled water exposure remain coherent. | Author the terrain profile and use its anchors. The sample environment was sparse; add subject-relevant construction and context, not arbitrary texture. |
| Transport along a route | P042.2A: rendered markers follow a bend and exit without accumulation. | Use shared route coordinates only for actual transport, not standing fields or unsupported physical rates. |
| Radial state change | P042.2B: four rendered boundary markers stay attached at sampled states. | Use authored shape keys and consistent anchors; no physical or volume-conservation guarantee. |
| World/camera construction | P042.3A: 48-frame courtyard diagnostic with coherent roof/gutter/tank and changing perspective; sampled views still sparse. | Build a shared world and choose meaningful viewpoint, foreground and material detail. Reusing the same scene does not by itself establish cinematic storytelling. |
| Character expression | P042.4A: regression passed for opt-in expressive head; artistic face review not yet recorded. | Coordinate facial and head pose; custom anatomy and gestures remain separate. Do not infer natural performance from pixel changes. |

Do not treat the synthetic examples as finished production artwork, automatically promote them to shared source, or force any helper into an unrelated topic. A new production must demonstrate the actual visible causal argument and review the complete sequence. Capture reusable lessons only after actual inspection under the evidence rules in [contextual learning](learning.md).

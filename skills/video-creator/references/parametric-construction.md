# Parameterized Paper construction — P0 experimental benchmark

The approved construction distinction: reusable geometry-generation code is allowed; copying finished illustrations, fixed stock figures and benchmark artwork into new productions is not. This prototype supplements, not replaces, the existing V5 pipeline and review gates.

## Implemented

The Paper backend loads and hashes `construction.js` after the existing kit and shared motion code. `globalThis.paperConstruction` exposes:

- `person({height,build,face,skin,hair,shirt,trousers,shoes,hairstyle,proportions})`: illustrative near-front adult generated from existing fixed-length characterRig and parameterized contours. Six-digit hex colors; hair short/swept/cropped. Returns rig, body(pose), hands(pose), draw(pose). Not a generalized human renderer or photorealistic anatomy.
- `interior({width,height,floorY,vanishing,wall,floor,trim,window})`: configurable wall/floor shell, perspective floor lines and optional window. Author the actual setting, furniture, equipment and lighting for the topic.
- `boxProp({width,height,wood,edge})`: illustrative rigid rectangular container with two local grip anchors and draw(position).
- `transfer({actor,prop,root,ground,from,to,clearance,times})`: deterministic two-hand transfer with fixed foot supports, lateral weight shift and shared prop state; `times` contains strictly increasing absolute seconds reach, grasp, lift, travel, place, release, resolved from actual narration cues. From/to are prop-center coordinates; supply correctly drawn support surfaces at center + half height and inspect clearance and occlusion. Returns at(t), draw(t), and grasp/set-down event times. Reject unreachable grips or feet; do not stretch limbs. This is authored choreography, not a physical load simulation or full verb compiler. The event records are not yet wired to the mixer.

Use the supported Paper dynamic SVG object for the drawn state. Use `ctx.cue(id)` to obtain time without forcing appearance; no new cue schema is introduced. For a task outside the supported rig/view, retain existing custom construction. Do not use this benchmark fixture as production artwork.

## Test and acceptance

`node scripts/tests/test-parametric-construction.mjs` runs the numeric fixture. Add `--browser` to exercise native Paper capture where Chromium is available. The synthetic six-second fixture exercises reach, lift, traverse, set-down and release without changing visibility. It uses synthetic cue times, not actual speech or narration. Compare rendered poses before expanding the library. Numerical contact accuracy does not establish anatomy, weight, occlusion, attractive artwork, native narration sync or artistic improvement.

Next: improve the drawn character, grasp, viewpoint and staging against actual frames; add more supported action/pose generators, automatic storyboard capture, measured scene-state checks and a real narration benchmark. Do not migrate the other renderers until this slice demonstrates visible benefit. Existing production gate and V5 version remain unchanged.

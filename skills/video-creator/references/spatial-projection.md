# Reusable spatial projection — authored geometry only

Use `createSpatialProjection` from `scripts/lib/spatial-projection.mjs` when a physical setting or manufactured object needs consistent projection, surface ordering and directional light. Assemble its named export with the existing project-local source assembler. Author actual dimensions, vertices, surface materials, visible contours and functional details for the current topic. Do not treat the helper as a stock object library, a replacement for native WebGL, or a human/physics renderer.

## Coordinates and API

Use one world frame with x right, y up and forward chosen by eye/target. The camera basis is forward=normalize(target-eye), right=normalize(up cross forward), vertical=forward cross right. Configure `{width,height,eye,target,up?,mode?,fov?,orthoHeight?,near?,light?,ambient?}`. Width and height are actual viewBox dimensions, fov is vertical degrees (perspective), orthoHeight is the visible world height (orthographic), near is positive world distance, light is the direction **towards** the light source, ambient is 0–1. Screen y points down. Keep world units consistent across subjects, support surfaces and light calculations; project a new view from the same authored geometry rather than distort existing artwork.

- `project([x,y,z])` returns `{x,y,depth,scale}`, or null behind the near plane. Scale is projected units per world unit along the camera plane; it is not a general mapping of arbitrary 3D directions.
- `polygon(vertices,{cull:false})` accepts ordered convex planar surfaces (3–64 vertices). Winding defines the outward normal. Near-plane clipping is applied before perspective division; invisible or edge-on faces return null. Results include screen points, normal, front-facing flag, average/min/max depth, screen bounds and a diffuse directional-light coefficient with ambient fill. Author material-specific fill, edge, highlights and textures yourself.
- `orderFaces([{id,points,cull?},...])` gives far-to-near average-depth order for at most 256 authored faces. Ambiguous pairs are conservative bounding-box overlap plus depth-interval overlap warnings. These are not pixel occlusion or exact intersections. Split surfaces, author correct layer order or use a suitable native depth-buffer renderer when ambiguity matters. Do not suppress the warnings as proof of occlusion correctness.
- `shadow(point,{point,normal})` intersects the ray opposite the configured light with a declared support plane; null means parallel or no forward intersection. Project those world points through the same camera. This is geometric directional projection only: no self-shadow, other blockers, penumbra, indirect lighting or physically based materials.

Use projected coordinates as inputs to original topic-specific SVG contours or surface paths. Do not assign 3D coordinates directly to the existing scene-world projected 2D pose/anchor schema. For moving geometry derive the vertices at the actual absolute narration time, then project; adapt to the native style's supported channels. In Paper dynamic SVG, compute once per scene state, keep markup within 64 KiB and avoid excessive faces per frame. Other styles require their own supported authored mapping. Do not call the helper a new visual style. For current 2D subject-neutral production, split surfaces, author the correct near/far layers or choose an alternate authored view/cut when painter ordering cannot serve the explanation; the legacy 3D Explainer remains excluded. For genuine 3D scenes use the admitted [Cinematic World](world-production.md) route and its own contract.

## Review

Inspect the actual authored silhouette, support placement, contact, apparent scale, lighting direction, overlaps, caption safety and coherent camera changes at delivery aspect. No numeric check certifies attractive artwork, real-world dimensions or convincing physics. Numeric regression: `node scripts/tests/test-spatial-projection.mjs`. No new dependencies, assets, network requests or video files.

## Assembled world checks

Use `projectAssembly({parts,contacts,ratios})` on the existing projection object for important perspective/depth-changing physical scenes. Each part is `{id,origin:[x,y,z],yaw:degrees,points:{landmark:[x,y,z]}}`; origin and local points use the same reference-backed world units; yaw rotates around world up. No per-part screen scale is allowed by this API. Points must be the actual authored geometry/landmarks, not fabricated proxies. Define contacts as `{id,a:[part,point],b:[part,point],tolerance}` (distinct parts, world units), and ratios as `{id,a:[[part,point],[part,point]],b:[[part,point],[part,point]],min,max}` (independently justified dimension interval). Use distinct independently derived support and subject anchors. The result contains `world`, `screen` (projected point or null behind near plane), `checks` and `passed`. Reject failed required checks and correct geometry. A scene with no applicable contact or ratio must not invent one; explain the actual scope in existing notes.

Example of a generic supported body (illustrative units only, not a reusable finished asset):

```js
const camera = createSpatialProjection({width:720,height:1280,eye:[0,2,-5],target:[0,1,4]});
const a = camera.projectAssembly({
 parts:[
  {id:'support',origin:[0,0,4],points:{left:[-1,0,0],right:[1,0,0]}},
  {id:'subject',origin:[0,0,4],points:{footL:[-1,0,0],footR:[1,0,0],edgeL:[-1.5,1,0],edgeR:[1.5,1,0]}}
 ],
 contacts:[{id:'left',a:['support','left'],b:['subject','footL'],tolerance:0.01},
           {id:'right',a:['support','right'],b:['subject','footR'],tolerance:0.01}],
 ratios:[{id:'width',a:[['subject','edgeL'],['subject','edgeR']],b:[['support','left'],['support','right']],min:1.4,max:1.6}]
});
if(!a.passed) throw Error('assembled geometry mismatch');
// Use a.screen and a.world for actual SVG contours, surfaces and placement.
```

For a moving subject, derive origin/yaw and relevant local contours at the current absolute scene time, then project the complete assembly with the same camera. Support landmarks may be computed from the actual support geometry at that position. Use the existing polygon/orderFaces APIs with returned world vertices for visible faces. Inspect the entire rendered shot, start/mid/end and contact changes, including the closing scene. This is a bounded authoring and numeric diagnostic tool: it does not automatically analyze pixels, infer correct dimensions, solve collisions, certify contact during unsampled time, or force arbitrary custom native code to consume its outputs. No new renderer or dependency.

## Optional planar world

For connected rigid parts, pin both projection and `scripts/lib/physical-world.mjs` in the project assembly. Pass createSpatialProjection as the second argument of createPhysicalWorld. Use stable IDs, local vertices, convex ordered face indices, #RRGGBB colours and optional origin, yaw and parent. Construct once and call world.svg(camera, poses) with poses from the compiled state. Check projected faces and support landmarks via frame. Inspect alternate views. Resolve ambiguous overlaps explicitly. For full 3D use [world production](world-production.md).

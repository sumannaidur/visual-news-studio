# Cinematic World

**VQ05 — Artistic treatment is independent of the backend.** The example palettes, edge treatments, surface finishes and backdrop recipes below are optional, not mandatory artwork or universal prohibitions. Follow the [authored art direction](../creative-direction.md#vq05--artistic-appearance-and-native-backends) where useful, within this backend's capabilities. Preserve factual semantics, readable labels/captions, native timing and technical contracts.

**Visual job:** a believable physical world with depth, scale, real light and real camera viewpoints. Spacecraft and planets, trains and stations, aircraft on an apron, a kitchen with a pressure cooker, a water wheel, a machine and its housing.

**Backend:** `scripts/styles/cinematic-world/backend.mjs`, topic global `worldTopic`, shot core shared with Tech Explainer (timing, captions, transitions, preflight). Full-bleed presentation. Rendering is CPU WebGL (SwiftShader); no GPU is needed.

**Use it when** space, scale, viewpoint or a physical mechanism is the point of the scene. **Combine it** through Adaptive Hybrid with whichever actual supported native group serves the human situation, sourced data, documentary evidence, hidden mechanism or quoted line. Do not map human situations automatically to Paper. Keep subject identity, scale, light direction and state the same across those cuts.

**Do not use it** for abstract ideas with no physical form, or to dress a chart in 3D.

**Authoring:** read [world production](../world-production.md), including [dimension-driven construction](../world-production.md#p03-dimension-driven-construction) for physical walls, supports, surfaces and wheel parts. Minimum topic:

```js
(() => {
  const W = globalThis.vcWorld, {part, mat, cam} = W;
  globalThis.worldTopic = {
    presentation: {mode: 'full-bleed'},
    shots: [{id: 'intro', scene: 'intro', phrases: [0, 0], transition: {type: 'dip'}}, {id: 'detail', scene: 'detail', phrases: [1, 1]}],
    css: W.css, symbols: () => '',
    build(ctx) {
      const world = W.create(ctx);
      world.subject('cart', () => { /* parts from part.* and mat.* */ }, {units: 'm', extent: [2, .75, 1.2], references: [/* ... */]});
      const lab = world.set('lab', {units: 'm', env: W.env.studio({})});
      lab.place('cart', {id: 'cart1'});
      world.view('intro', {set: 'lab', camera: cam.frame({subject: 'cart1', size: 'wide', angle: 'three-quarter'}), shadowSubject: 'cart1'});
      world.view('detail', {set: 'lab', camera: cam.dolly({subject: 'cart1', size: ['medium', 'close']}), shadowSubject: 'cart1'});
      return W.film(world, {labels: {}});
    },
  };
})();
```

The view id is the shot id. The last shot has no transition.

**Validation status:** RC.21 development. Kit, camera, mechanism and review tests pass and `world-proof` acceptance frames exist; no complete narrated production has been reviewed by a person yet.

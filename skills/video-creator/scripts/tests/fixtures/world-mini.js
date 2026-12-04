// RC.21 test fixture: a tiny Cinematic World with one subject built once, two views with different cameras,
// one mechanism whose visual depends on the model, and one deliberately decorative mechanism.
(() => {
  const W = globalThis.vcWorld, {part, mat, cam} = W;
  globalThis.worldTopic = {
    presentation: {mode: 'full-bleed'},
    shots: [
      {id: 'front', scene: 'front', phrases: [0, 0], transition: {type: 'dip'}},
      {id: 'high', scene: 'high', phrases: [1, 1]},
    ],
    css: W.css, symbols: () => '',
    build(ctx) {
      const world = W.create(ctx);
      world.subject('cart', () => {
        const g = part.group();
        g.add(part.box(2, .6, 1, mat.paint('#c0392b'), [0, .5, 0]));
        for (const x of [-.7, .7]) for (const z of [-.55, .55]) g.add(part.cyl(.25, .25, .12, mat.rubber(), [x, .25, z], [90, 0, 0], 24));
        return g;
      }, {units: 'm', extent: [2, 0.75, 1.22], tolerance: .15, references: [{title: 'fixture', facts: '2 m long cart'}]});
      const lab = world.set('lab', {units: 'm', env: W.env.studio({})});
      const M = world.mechanism({vars: {t: {kind: 'driver', fn: s => s.t}, x: {kind: 'model', fn: s => Math.min(3, s.t * .5)}, pos: {kind: 'derived', fn: s => [s.x - 1.5, 0, 0]}}, visual: ['pos']});
      world.mechanism({vars: {t: {kind: 'driver', fn: s => s.t}, spin: {kind: 'derived', fn: s => s.t * 2}}, visual: ['spin']});
      lab.place('cart', {id: 'cart1', pos: t => M.at(t).pos});
      world.view('front', {set: 'lab', camera: cam.frame({subject: 'cart1', size: 'medium', angle: 'front'}), shadowSubject: 'cart1'});
      world.view('high', {set: 'lab', camera: cam.frame({subject: 'cart1', size: 'wide', az: 40, el: 55}), shadowSubject: 'cart1'});
      return W.film(world, {labels: {}});
    },
  };
})();

// P014.7A generic test topic driven by a resolved creative plan: no speech-cue timestamps are written here.
// Shot boundaries come from the plan (shots list only ids, scenes and looks); every reveal is tied to a plan cue id.
(() => {
  const {sym} = globalThis.paperShotArt;
  const shape = (id, fill, d) => sym(id, '0 0 200 200', `<path d="${d}" fill="${fill}" stroke="#252A30" stroke-width="6"/>`);
  let firstStage;
  function assertLayout(ctx) {
    const el = document.querySelector('.story-stage');
    if (!ctx.stage || !Object.isFrozen(ctx.stage) || ctx.stage.width !== el.offsetWidth || ctx.stage.height !== el.offsetHeight ||
        ctx.stage.ratio !== el.offsetWidth / el.offsetHeight || getComputedStyle(document.querySelector('.story-title')).display !== 'none')
      throw new Error('expected final Paper stage geometry before artwork');
    if (ctx.presentation === 'framed' && !(ctx.stage.width < ctx.aspect.width && ctx.stage.height < ctx.aspect.height))
      throw new Error('framed stage must exclude margins and caption');
    if (ctx.presentation === 'full-bleed' && (ctx.stage.width !== ctx.aspect.width || ctx.stage.height !== ctx.aspect.height))
      throw new Error('full-bleed stage must match canvas');
  }
  globalThis.paperTopic = {
    stageLayout: 'final',
    shots: [{id: 'open', scene: 'field'}, {id: 'close', scene: 'pond'}],
    symbols(ctx) {
      assertLayout(ctx);
      firstStage = ctx.stage;
      const h = 1000 / ctx.stage.ratio;
      const vb = `0 0 1000 ${h}`;
      // Rings extend outside the placed silhouettes, so alignment can be seen in the keys.
      // The ring is qualitative visual evidence, not an automatic attachment-distance test.
      return sym('pt-bg-a', vb, `<rect width="1000" height="${h}" fill="#e9dfc8"/><circle cx="350" cy="${h*.35}" r="175" fill="none" stroke="#56418a" stroke-width="5" stroke-dasharray="12 8"/>`) +
      sym('pt-bg-b', vb, `<rect width="1000" height="${h}" fill="#cfe0dc"/><circle cx="500" cy="${h*.5}" r="195" fill="none" stroke="#56418a" stroke-width="5" stroke-dasharray="12 8"/>`) +
      shape('pt-sun', '#DAB357', 'M100 20a80 80 0 1 0 1 0Z') +
      shape('pt-leaf', '#427361', 'M20 180C40 60 120 20 180 20 180 80 140 160 20 180Z') +
      shape('pt-drop', '#59758D', 'M100 10C140 80 170 120 170 140a70 60 0 0 1-140 0C30 120 60 80 100 10Z');
    },
    build(ctx) {
      assertLayout(ctx);
      if (firstStage !== ctx.stage) throw new Error('stage facts changed between symbols and build');
      const {P, plate, motion} = ctx;
      const {key, show, speechCue} = motion;
      const scenes = {
        field: {locale: 'und', objects: [plate('field-bg', 'pt-bg-a', 3, 'exact'), P('sun', 'pt-sun', 35, 35, 30, 3), P('leaf', 'pt-leaf', 65, 60, 30, 3)]},
        pond: {locale: 'und', objects: [plate('pond-bg', 'pt-bg-b', 3, 'exact'), P('drop', 'pt-drop', 50, 50, 34, 3)]},
      };
      // The agent's own animation choices; only the moments come from speech.
      show('sun', speechCue('sun-in'), [0, .05, -8, .7, 0], .35);
      show('leaf', speechCue('leaf-in'), [.05, 0, 10, .8, 0], .4);
      show('drop', speechCue('drop-in'), [0, -.08, 0, .6, 0], .3);
      const cameras = Object.fromEntries(ctx.shots.map(s => [s.id, [key(s.start, [0, 0, 1.05]), key(s.end, [0, -.02, 1.06], 'out')]]));
      return {scenes, cameras};
    },
  };
})();

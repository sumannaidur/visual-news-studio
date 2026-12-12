// Paper native scene entry point; dynamic SVG art is supported.
globalThis.paperScenes = globalThis.paperScenes || {};
function renderPaperScene(id) {
  return vcRenderSceneView(id, paperScenes, true);
}

// Tech-derived native scene entry point; preserve symbol-based rendering.
globalThis.techScenes = globalThis.techScenes || {};
function renderTechScene(id) {
  return vcRenderSceneView(id, techScenes, false);
}

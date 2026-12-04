// Cinematic World rendering backend (RC.21): one physical world per topic, filmed by real perspective cameras.
// three.js r170 (vendored, MIT) renders through Chromium's CPU SwiftShader, so no GPU, driver, Blender or download is
// needed at render time. The shared shot core (Tech Explainer engine) still provides timing, speech cues, captions,
// plans, transitions and preflight inspection; this style draws the world in its per-frame hook.
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createShotBackend } from '../tech-explainer/backend.mjs';

const dir = dirname(fileURLToPath(import.meta.url));
export const VENDOR = {three: join(dir, 'vendor/three-r170.cjs'), land: join(dir, 'vendor/natural-earth-land-50m.topo.json')};
// Evaluated after the kit and before the topic: three.js as a global and the Natural Earth land topology.
export async function worldPrelude() {
  const three = await readFile(VENDOR.three, 'utf8'), land = await readFile(VENDOR.land, 'utf8');
  return `(function(){ var exports = {}; ${three}\n; globalThis.THREE = exports; })();
    globalThis.vcWorldData = {land: ${land}};`;
}
export const backend = createShotBackend({name: 'cinematic-world', dir, host: 'host.html', kit: 'kit.js', styleFiles: ['world.css'], topicGlobal: 'worldTopic',
  label: 'Cinematic World', prepare: worldPrelude, extraSources: [VENDOR.three, VENDOR.land], installTimeoutMs: 240000,
  browserArgs: ['--disable-gpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});

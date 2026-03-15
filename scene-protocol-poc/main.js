import { SceneEngine } from './scene-engine.js';
import { registry } from './registry.js';

async function init() {
  const response = await fetch('./scene.json');
  if (!response.ok) throw new Error(`Failed to load scene.json: ${response.status}`);
  const sceneData = await response.json();

  const canvas = document.getElementById('scene');
  const engine = new SceneEngine(canvas, registry);

  engine.load(sceneData);
}

init().catch(err => console.error('Scene failed to load:', err));

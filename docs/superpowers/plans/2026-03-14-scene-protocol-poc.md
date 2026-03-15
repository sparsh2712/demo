# Scene Protocol POC Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a working POC that takes a hardcoded JSON scene description (chemistry litmus test) and renders it as an animated Canvas + GSAP visualization in the browser.

**Architecture:** A scene engine parses JSON, validates it, instantiates components from a flat registry, builds a GSAP timeline from the sequence, and runs a `requestAnimationFrame` draw loop. Components draw themselves on Canvas 2D at `(0, 0)` — the engine handles position/opacity transforms.

**Tech Stack:** HTML Canvas 2D API, GSAP (CDN), Vanilla JS (ES modules), `npx serve` for local dev.

**Spec:** `docs/superpowers/specs/2026-03-14-scene-protocol-poc-design.md`

---

## File Structure

```
scene-protocol-poc/
  index.html              — HTML page with canvas element, loads GSAP from CDN, imports main.js
  main.js                 — entry point: fetches scene.json, creates engine, starts animation
  scene-engine.js         — SceneEngine class: parse, validate, instantiate, build timeline, draw loop
  color-utils.js          — hexToRgb() and rgbToHex() helpers
  registry.js             — flat hashmap mapping component names to classes
  components/
    beaker.js             — BeakerComponent: trapezoidal beaker with liquid fill
    litmus-strip.js       — LitmusStripComponent: narrow rectangle with color
    scale.js              — ScaleComponent: vertical pH scale with tick marks and highlight
  scene.json              — the litmus test scene data (hardcoded)
```

---

## Chunk 1: Project Scaffolding + Color Utils + Scene Engine Core

### Task 1: Project scaffolding

**Files:**
- Create: `scene-protocol-poc/index.html`
- Create: `scene-protocol-poc/scene.json`

- [ ] **Step 1: Create project directory**

Run: `mkdir -p scene-protocol-poc/components`

- [ ] **Step 2: Create index.html**

Create `scene-protocol-poc/index.html`:

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Scene Protocol POC</title>
  <style>
    body { margin: 0; background: #1a1a2e; display: flex; justify-content: center; align-items: center; height: 100vh; }
    canvas { border: 1px solid #333; }
  </style>
</head>
<body>
  <canvas id="scene" width="800" height="500"></canvas>
  <script src="https://cdn.jsdelivr.net/npm/gsap@3/dist/gsap.min.js"></script>
  <script type="module" src="main.js"></script>
</body>
</html>
```

- [ ] **Step 3: Create scene.json**

Create `scene-protocol-poc/scene.json`:

```json
{
  "objects": [
    {
      "id": "beaker",
      "component": "chemistry.beaker",
      "position": [300, 250],
      "opacity": 1.0,
      "props": {
        "fill": 0.7,
        "liquid_color": "#e8e8ff"
      }
    },
    {
      "id": "paper",
      "component": "chemistry.litmus_strip",
      "position": [300, 50],
      "opacity": 1.0,
      "props": {
        "color": "#d4a574"
      }
    },
    {
      "id": "ph_scale",
      "component": "common.scale",
      "position": [550, 250],
      "opacity": 0,
      "props": {
        "min": 0,
        "max": 14,
        "label": "pH",
        "highlight": null
      }
    }
  ],
  "sequence": [
    {"action": "move", "target": "paper", "to": [300, 280], "t": 0, "duration": 1.2, "easing": "ease-in"},
    {"action": "set", "target": "paper", "prop": "color", "to": "#ff2222", "t": 1.2, "duration": 1.5, "easing": "linear"},
    {"action": "set", "target": "beaker", "prop": "liquid_color", "to": "#ffcccc", "t": 1.2, "duration": 1.5, "easing": "linear"},
    {"action": "set", "target": "ph_scale", "prop": "opacity", "to": 1.0, "t": 2.5, "duration": 0.5, "easing": "ease-in"},
    {"action": "set", "target": "ph_scale", "prop": "highlight", "to": 2, "t": 3.0, "duration": 0.5, "easing": "ease-out"}
  ],
  "camera": [
    {"t": 0, "position": [400, 250], "zoom": 1.0, "duration": 0}
  ]
}
```

- [ ] **Step 4: Verify files exist**

Run: `ls -R scene-protocol-poc/`
Expected: `index.html`, `scene.json`, `components/` directory

- [ ] **Step 5: Commit**

```bash
git add scene-protocol-poc/index.html scene-protocol-poc/scene.json
git commit -m "scaffold: project structure with index.html and scene.json"
```

---

### Task 2: Color utilities

**Files:**
- Create: `scene-protocol-poc/color-utils.js`

- [ ] **Step 1: Create color-utils.js**

Create `scene-protocol-poc/color-utils.js`:

```js
const HEX_PATTERN = /^#[0-9a-fA-F]{6}$/;

export function isHexColor(value) {
  return typeof value === 'string' && HEX_PATTERN.test(value);
}

export function hexToRgb(hex) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return { r, g, b };
}

export function rgbToHex(r, g, b) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return '#' + [clamp(r), clamp(g), clamp(b)]
    .map(v => v.toString(16).padStart(2, '0'))
    .join('');
}
```

- [ ] **Step 2: Verify the module loads**

Open browser dev console at `index.html`, try:
```js
import('./color-utils.js').then(m => console.log(m.hexToRgb('#ff2222')))
```
Expected: `{r: 255, g: 34, b: 34}`

- [ ] **Step 3: Commit**

```bash
git add scene-protocol-poc/color-utils.js
git commit -m "feat: add color utility functions (hexToRgb, rgbToHex, isHexColor)"
```

---

### Task 3: Scene engine — parse, validate, instantiate

**Files:**
- Create: `scene-protocol-poc/scene-engine.js`

This task builds the SceneEngine class with parse, validate, and instantiate. Timeline and draw loop come in the next task.

- [ ] **Step 1: Create scene-engine.js with core structure**

Create `scene-protocol-poc/scene-engine.js`:

```js
import { isHexColor, hexToRgb, rgbToHex } from './color-utils.js';

const EASING_MAP = {
  'linear': 'none',
  'ease-in': 'power2.in',
  'ease-out': 'power2.out',
  'ease-in-out': 'power2.inOut'
};

const VALID_EASINGS = new Set(Object.keys(EASING_MAP));
const UNIVERSAL_PROPS = new Set(['opacity']);

export class SceneEngine {
  constructor(canvas, registry) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.registry = registry;
    this.instances = [];      // array of { id, component, position, opacity, props }
    this.instanceMap = {};    // id -> instance (for quick lookup by sequence actions)
    this.timeline = null;
  }

  load(sceneData) {
    this._validate(sceneData);
    this._instantiate(sceneData.objects);
    this._buildTimeline(sceneData.sequence);
    this._startDrawLoop();
  }

  _validate(data) {
    // Check top-level structure
    if (!data.objects || !Array.isArray(data.objects)) {
      throw new Error('Scene must have an "objects" array');
    }
    if (!data.sequence || !Array.isArray(data.sequence)) {
      throw new Error('Scene must have a "sequence" array');
    }

    // Check unique IDs
    const ids = new Set();
    for (const obj of data.objects) {
      if (ids.has(obj.id)) throw new Error(`Duplicate object id: "${obj.id}"`);
      ids.add(obj.id);

      // Check component exists in registry
      if (!this.registry[obj.component]) {
        throw new Error(`Unknown component: "${obj.component}"`);
      }
    }

    // Check sequence targets and easings
    for (const action of data.sequence) {
      if (!ids.has(action.target)) {
        throw new Error(`Sequence action targets unknown object: "${action.target}"`);
      }
      if (action.easing && !VALID_EASINGS.has(action.easing)) {
        throw new Error(`Invalid easing: "${action.easing}". Must be one of: ${[...VALID_EASINGS].join(', ')}`);
      }
    }
  }

  _instantiate(objects) {
    for (const obj of objects) {
      const ComponentClass = this.registry[obj.component];

      // Convert hex color props to {r, g, b} before passing to component
      const props = {};
      for (const [key, value] of Object.entries(obj.props || {})) {
        props[key] = isHexColor(value) ? hexToRgb(value) : value;
      }

      const instance = new ComponentClass(props);
      instance.id = obj.id;
      instance.position = { x: obj.position[0], y: obj.position[1] };
      instance.opacity = obj.opacity ?? 1.0;

      this.instances.push(instance);
      this.instanceMap[obj.id] = instance;
    }
  }

  _buildTimeline(sequence) {
    // Task 4
  }

  _startDrawLoop() {
    // Task 4
  }
}
```

- [ ] **Step 2: Verify it loads without errors**

Temporarily add to `index.html` before the module script:
```html
<script type="module">
  import { SceneEngine } from './scene-engine.js';
  console.log('SceneEngine loaded:', typeof SceneEngine);
</script>
```
Expected: `SceneEngine loaded: function` in console.
Remove the temporary script after verifying.

- [ ] **Step 3: Commit**

```bash
git add scene-protocol-poc/scene-engine.js
git commit -m "feat: scene engine with parse, validate, and instantiate"
```

---

### Task 4: Scene engine — timeline and draw loop

**Files:**
- Modify: `scene-protocol-poc/scene-engine.js`

- [ ] **Step 1: Implement _buildTimeline**

Replace the `_buildTimeline` method in `scene-engine.js`:

```js
  // gsap is loaded as a global from the CDN script in index.html
  _buildTimeline(sequence) {
    this.timeline = gsap.timeline();

    for (const action of sequence) {
      const instance = this.instanceMap[action.target];
      const ease = EASING_MAP[action.easing] || 'none';
      const duration = action.duration;

      if (action.action === 'move') {
        this.timeline.to(
          instance.position,
          { x: action.to[0], y: action.to[1], duration, ease },
          action.t
        );
      } else if (action.action === 'set') {
        const prop = action.prop;

        // Universal prop (opacity)
        if (UNIVERSAL_PROPS.has(prop)) {
          this.timeline.to(instance, { [prop]: action.to, duration, ease }, action.t);
        }
        // Color prop — tween {r, g, b} object
        else if (isHexColor(action.to)) {
          const targetRgb = hexToRgb(action.to);
          this.timeline.to(
            instance.props[prop],
            { r: targetRgb.r, g: targetRgb.g, b: targetRgb.b, duration, ease },
            action.t
          );
        }
        // Null current value — snap, no interpolation
        else if (instance.props[prop] === null) {
          this.timeline.set(instance.props, { [prop]: action.to }, action.t);
        }
        // Numeric prop
        else {
          this.timeline.to(
            instance.props,
            { [prop]: action.to, duration, ease },
            action.t
          );
        }
      }
    }
  }
```

Note: The last argument to `.to()` and `.set()` is the GSAP position parameter — it places the tween at an absolute time on the timeline. `action.t` maps directly to when the tween starts.

- [ ] **Step 2: Implement _startDrawLoop**

Replace the `_startDrawLoop` method in `scene-engine.js`:

```js
  _startDrawLoop() {
    const draw = () => {
      const { ctx, canvas } = this;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (const instance of this.instances) {
        ctx.save();
        ctx.translate(instance.position.x, instance.position.y);
        ctx.globalAlpha = instance.opacity;
        instance.draw(ctx);
        ctx.restore();
      }

      requestAnimationFrame(draw);
    };

    draw();
  }
```

- [ ] **Step 3: Verify no syntax errors**

Run: `npx serve scene-protocol-poc` and open in browser.
Expected: No console errors. Blank canvas (no components registered yet).

- [ ] **Step 4: Commit**

```bash
git add scene-protocol-poc/scene-engine.js
git commit -m "feat: scene engine timeline builder and draw loop"
```

---

## Chunk 2: Components, Registry, and Wiring

### Task 5: BeakerComponent

**Files:**
- Create: `scene-protocol-poc/components/beaker.js`

- [ ] **Step 1: Create beaker.js**

Create `scene-protocol-poc/components/beaker.js`:

```js
import { rgbToHex } from '../color-utils.js';

export class BeakerComponent {
  constructor(props) {
    this.props = props;
  }

  draw(ctx) {
    const width = 120;
    const height = 160;
    const rimWidth = 140;
    const x = -width / 2;
    const y = -height / 2;

    // Liquid fill
    const liquidHeight = height * this.props.fill;
    const liquidY = y + height - liquidHeight;
    const { r, g, b } = this.props.liquid_color;
    ctx.fillStyle = rgbToHex(r, g, b);

    // Liquid shape (trapezoid matching beaker walls)
    const liquidTopWidth = width + (rimWidth - width) * (liquidHeight / height);
    const liquidX = -liquidTopWidth / 2;
    ctx.beginPath();
    ctx.moveTo(liquidX, liquidY);
    ctx.lineTo(-width / 2, y + height);
    ctx.lineTo(width / 2, y + height);
    ctx.lineTo(-liquidX, liquidY);
    ctx.closePath();
    ctx.fill();

    // Beaker outline (trapezoid — wider at top)
    ctx.strokeStyle = '#aaaacc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-rimWidth / 2, y);           // top-left
    ctx.lineTo(-width / 2, y + height);     // bottom-left
    ctx.lineTo(width / 2, y + height);      // bottom-right
    ctx.lineTo(rimWidth / 2, y);            // top-right
    ctx.stroke();

    // Rim
    ctx.beginPath();
    ctx.moveTo(-rimWidth / 2 - 10, y);
    ctx.lineTo(-rimWidth / 2, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(rimWidth / 2, y);
    ctx.lineTo(rimWidth / 2 + 10, y);
    ctx.stroke();
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add scene-protocol-poc/components/beaker.js
git commit -m "feat: BeakerComponent with liquid fill and trapezoidal outline"
```

---

### Task 6: LitmusStripComponent

**Files:**
- Create: `scene-protocol-poc/components/litmus-strip.js`

- [ ] **Step 1: Create litmus-strip.js**

Create `scene-protocol-poc/components/litmus-strip.js`:

```js
import { rgbToHex } from '../color-utils.js';

export class LitmusStripComponent {
  constructor(props) {
    this.props = props;
  }

  draw(ctx) {
    const width = 12;
    const height = 80;
    const x = -width / 2;
    const y = -height / 2;

    const { r, g, b } = this.props.color;
    ctx.fillStyle = rgbToHex(r, g, b);
    ctx.fillRect(x, y, width, height);

    // Subtle border
    ctx.strokeStyle = '#888888';
    ctx.lineWidth = 0.5;
    ctx.strokeRect(x, y, width, height);
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add scene-protocol-poc/components/litmus-strip.js
git commit -m "feat: LitmusStripComponent with color prop"
```

---

### Task 7: ScaleComponent

**Files:**
- Create: `scene-protocol-poc/components/scale.js`

- [ ] **Step 1: Create scale.js**

Create `scene-protocol-poc/components/scale.js`:

```js
export class ScaleComponent {
  constructor(props) {
    this.props = props;
  }

  draw(ctx) {
    const { min, max, label, highlight } = this.props;
    const totalHeight = 200;
    const x = 0;
    const topY = -totalHeight / 2;
    const range = max - min;

    // Label
    ctx.fillStyle = '#cccccc';
    ctx.font = '14px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, x, topY - 10);

    // Vertical line
    ctx.strokeStyle = '#888888';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, topY);
    ctx.lineTo(x, topY + totalHeight);
    ctx.stroke();

    // Tick marks and labels
    ctx.font = '10px monospace';
    ctx.textAlign = 'left';
    for (let i = min; i <= max; i++) {
      const frac = (i - min) / range;
      const tickY = topY + totalHeight - (frac * totalHeight);
      const tickWidth = (i % 7 === 0) ? 8 : 4;

      ctx.strokeStyle = '#888888';
      ctx.beginPath();
      ctx.moveTo(x - tickWidth, tickY);
      ctx.lineTo(x + tickWidth, tickY);
      ctx.stroke();

      // Label every 2 values
      if (i % 2 === 0) {
        ctx.fillStyle = '#aaaaaa';
        ctx.fillText(String(i), x + 12, tickY + 3);
      }
    }

    // Highlight indicator
    if (highlight !== null && highlight !== undefined) {
      const highlightFrac = (highlight - min) / range;
      const highlightY = topY + totalHeight - (highlightFrac * totalHeight);

      ctx.fillStyle = '#ff4444';
      ctx.beginPath();
      ctx.arc(x - 14, highlightY, 5, 0, Math.PI * 2);
      ctx.fill();

      // Highlight label
      ctx.fillStyle = '#ff4444';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(String(Math.round(highlight)), x - 22, highlightY + 4);
    }
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add scene-protocol-poc/components/scale.js
git commit -m "feat: ScaleComponent with tick marks and highlight indicator"
```

---

### Task 8: Registry

**Files:**
- Create: `scene-protocol-poc/registry.js`

- [ ] **Step 1: Create registry.js**

Create `scene-protocol-poc/registry.js`:

```js
import { BeakerComponent } from './components/beaker.js';
import { LitmusStripComponent } from './components/litmus-strip.js';
import { ScaleComponent } from './components/scale.js';

export const registry = {
  'chemistry.beaker': BeakerComponent,
  'chemistry.litmus_strip': LitmusStripComponent,
  'common.scale': ScaleComponent
};
```

- [ ] **Step 2: Commit**

```bash
git add scene-protocol-poc/registry.js
git commit -m "feat: component registry mapping names to classes"
```

---

### Task 9: Main entry point — wire everything together

**Files:**
- Create: `scene-protocol-poc/main.js`

- [ ] **Step 1: Create main.js**

Create `scene-protocol-poc/main.js`:

```js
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
```

- [ ] **Step 2: Start dev server and test**

Run: `npx serve scene-protocol-poc`

Open the URL in a browser. Expected:
1. Beaker appears at center-left with light blue liquid
2. Litmus paper starts above, moves down into the beaker over 1.2s
3. Paper turns red and liquid turns pink over 1.5s (starting at 1.2s)
4. pH scale fades in on the right at 2.5s
5. Red dot appears at pH 2 on the scale at 3.0s

- [ ] **Step 3: Debug and fix any rendering issues**

Common issues to watch for:
- Color interpolation: verify `rgbToHex` produces valid CSS colors during tween.
- Draw order: beaker should draw behind the litmus paper.
- GSAP timeline: verify actions fire at the correct absolute times.

- [ ] **Step 4: Commit**

```bash
git add scene-protocol-poc/main.js
git commit -m "feat: main entry point, full litmus test demo working"
```

---

### Task 10: Final verification

- [ ] **Step 1: Verify parameterization works**

Edit `scene.json`: change `"liquid_color": "#e8e8ff"` to `"liquid_color": "#aaffaa"` (green). Reload browser. Liquid should start green and tween to pink.

Change `"highlight": null` target `"to"` from `2` to `10`. Reload. Highlight dot should appear at pH 10.

Revert changes after verification.

- [ ] **Step 2: Verify success criteria from spec**

1. Opening the page renders the litmus test scene ✓
2. Animation plays automatically ✓
3. Changing scene.json changes the animation ✓
4. Adding a new component = implement class + add to registry hashmap ✓

- [ ] **Step 3: Final commit**

```bash
git add -A scene-protocol-poc/
git commit -m "poc: scene protocol litmus test demo complete"
```

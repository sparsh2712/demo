# Scene Protocol POC — Design Spec

## Problem

Real-time personalized education needs visual content that adapts to each student's conversation. Video generation is too slow. The alternative: a composable animation system where an LLM emits a structured scene description and the frontend renders it instantly.

## Goal

Build a proof-of-concept that takes a hardcoded scene protocol JSON (a chemistry litmus test) and renders it as a smooth, professional-looking animation in the browser using Canvas + GSAP.

**This POC proves:** the scene protocol format works, a scene engine can parse and render it, and components are composable and parameterizable.

## Non-Goals (for POC)

- LLM integration — input is hardcoded JSON, not LLM output
- User interactivity — passive viewing only, student watches the animation
- Multiple renderers / routing — everything renders on one Canvas
- PixiJS / Three.js — plain Canvas 2D API only
- Production visual quality — clean and recognizable, not photorealistic
- Scale, rotate, spawn, destroy actions — not needed for this demo

## Architecture

```
Hardcoded JSON --> Scene Engine --> Component Registry + GSAP + Canvas --> Animation plays
```

### Three layers:

1. **Scene Protocol (JSON)** — declarative description of what to show and what happens
2. **Scene Engine** — parses JSON, validates, instantiates components, builds GSAP timeline, runs draw loop
3. **Component Registry + Rendering** — hashmap of component classes, each draws itself on Canvas

## Scene Protocol Format

### Top-level structure

```json
{
  "objects": [],
  "sequence": [],
  "camera": []
}
```

- `objects` — what's in the scene (flat list, no nesting)
- `sequence` — what happens, in order (flat timeline with absolute timestamps)
- `camera` — viewport position and zoom

### Object schema

```json
{
  "id": "string — unique identifier, referenced by sequence actions",
  "component": "string — lookup key in registry, e.g. chemistry.beaker",
  "position": [x, y],
  "opacity": 1.0,
  "props": {
    "...component-specific properties"
  }
}
```

Universal props (`position`, `opacity`) live at the top level. Component-specific props live inside `props`. The scene engine handles universal props. The component handles `props`.

### Sequence action schema

Every action has: `action`, `target`, `t` (start time in seconds), `duration`, and `easing`.

Two action types:

**`move`** — animates an object's position from current to `to`.
```json
{"action": "move", "target": "paper", "to": [300, 280], "t": 0, "duration": 1.2, "easing": "ease-in"}
```

**`set`** — animates any property (universal or component-specific) from current value to `to`.
```json
{"action": "set", "target": "paper", "prop": "color", "to": "#ff2222", "t": 1.2, "duration": 1.5, "easing": "linear"}
```

`move` exists separately from `set` because it operates on `[x, y]` position and visually moves the object across the canvas. `set` handles everything else — opacity, colors, numeric props.

Actions at the same `t` run in parallel.

### Camera schema

```json
{"t": 0, "position": [400, 250], "zoom": 1.0, "duration": 0}
```

Static camera for the POC.

### Full litmus test scene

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

## Scene Engine Design

### Responsibilities

1. **Parse** — read the JSON, extract objects, sequence, camera
2. **Validate** — check object IDs are unique, action targets reference existing object IDs, component names exist in registry
3. **Instantiate** — for each object, look up component class in registry, create instance with position, opacity, and props
4. **Build timeline** — for each sequence action, create a GSAP tween:
   - `move` → `gsap.to(object, { x, y, duration, ease, delay: t })`
   - `set` with color prop → tween RGB values, component re-renders with interpolated color
   - `set` with numeric prop → `gsap.to(object.props, { [prop]: value, duration, ease, delay: t })`
   - `set` on `opacity` → `gsap.to(object, { opacity, duration, ease, delay: t })`
5. **Draw loop** — `requestAnimationFrame` loop that clears canvas and calls each component's `draw(ctx)` method every frame

### Easing mapping

Scene protocol easing values map to GSAP easing:
- `"linear"` → `"none"`
- `"ease-in"` → `"power2.in"`
- `"ease-out"` → `"power2.out"`
- `"ease-in-out"` → `"power2.inOut"`

### Color interpolation

Colors in the protocol are hex strings (`"#ff2222"`). For GSAP to tween colors, the scene engine converts hex to `{r, g, b}` objects, tweens numerically, and the component reads the current RGB values when drawing.

## Component Registry Design

### Registry structure

A flat hashmap:

```js
const registry = {
  "chemistry.beaker": BeakerComponent,
  "chemistry.litmus_strip": LitmusStripComponent,
  "common.scale": ScaleComponent
}
```

### Component interface

Every component implements:

```
class Component {
  constructor(props)    — receives component-specific props, stores them
  draw(ctx)             — draws itself on the Canvas 2D context at current position/opacity
}
```

The component reads its own `position`, `opacity`, and `props` when drawing. GSAP mutates these values directly between frames. The draw loop calls `draw(ctx)` every frame, so the component always renders its current state.

### Component: chemistry.beaker

**Props:** `fill` (0-1 liquid level), `liquid_color` (hex/rgb)

**Draws:** A trapezoidal beaker outline (stroke) with a filled rectangle inside representing liquid. Liquid height = beaker height * fill. Liquid color = liquid_color.

### Component: chemistry.litmus_strip

**Props:** `color` (hex/rgb)

**Draws:** A narrow vertical rectangle filled with the current color. Represents litmus paper.

### Component: common.scale

**Props:** `min`, `max`, `label`, `highlight` (number or null)

**Draws:** A vertical scale with tick marks from min to max, a label at the top, and an optional highlighted value (filled circle or arrow at the highlight position).

## File Structure

```
scene-protocol-poc/
  index.html          — single HTML file, loads GSAP from CDN
  scene-engine.js     — parse, validate, build timeline, draw loop
  components/
    beaker.js         — BeakerComponent
    litmus-strip.js   — LitmusStripComponent
    scale.js          — ScaleComponent
  registry.js         — component registry hashmap
  scene.json          — the litmus test scene data
```

## Tech Stack

- **HTML Canvas 2D API** — drawing
- **GSAP** (loaded from CDN) — animation tweening and timeline
- **Vanilla JS** (ES modules) — no framework, no build step
- **Local dev server** (e.g. `npx serve`) — to serve ES modules

## Success Criteria

1. Opening the page renders the litmus test scene
2. Animation plays automatically: paper dips into beaker, colors change, pH scale appears and highlights pH 2
3. The scene is driven entirely by the JSON — changing values in scene.json changes the animation
4. Adding a new component to the registry is straightforward (implement the interface, add to hashmap)

## Future (Post-POC)

- Swap Canvas for PixiJS for better rendering performance
- Add more action types (scale, rotate, spawn, destroy)
- LLM integration — structured output emitting scene protocol
- Component library expansion across subjects
- DAG-based curriculum traversal
- Conversational UI with voice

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

**`set` prop routing:** The engine checks if `prop` matches a universal property name (`opacity`). If so, it tweens on the object directly. Otherwise, it tweens on `object.props`.

**`to` field typing:** For `move`, `to` is an `[x, y]` array. For `set`, `to` is a scalar (number or hex color string).

**Non-interpolatable values:** If the current value of a prop is `null`, the property snaps to the target value at time `t` with no interpolation. Duration is ignored.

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
2. **Validate** — check object IDs are unique, action targets reference existing object IDs, component names exist in registry, easing values are one of the four supported values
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

Colors in the protocol are hex strings (`"#ff2222"`). At instantiation time, the engine converts all color-valued props from hex strings to `{r, g, b}` objects. Components always receive `{r, g, b}` objects, never hex strings. GSAP tweens the `r`, `g`, `b` values numerically. A shared `rgbToHex(r, g, b)` utility converts back to a CSS color string for `ctx.fillStyle`.

**Color detection:** The engine identifies color props by checking if the value is a string matching the hex pattern (`/^#[0-9a-fA-F]{6}$/`). All other string values are treated as non-animatable and snap to the target value.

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
  constructor(props)    — receives component-specific props, stores them as this.props
  draw(ctx)             — draws itself at (0, 0) on the Canvas 2D context
}
```

The engine sets `this.position` and `this.opacity` on the instance after construction. GSAP mutates `position`, `opacity`, and `props` values directly between frames.

**Draw loop behavior:** Before calling `draw(ctx)`, the engine applies transforms: `ctx.save()`, `ctx.translate(position[0], position[1])`, `ctx.globalAlpha = opacity`. The component draws relative to `(0, 0)`. After `draw(ctx)`, the engine calls `ctx.restore()`. This means components are position-agnostic — they don't need to know where they are.

**Draw order:** Objects are drawn in array order from the `objects` list (first = back, last = front). The litmus paper draws on top of the beaker so it visually dips into it.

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

## Canvas

Canvas is fixed at 800x500 pixels. Camera position `[400, 250]` is the center of the canvas. After the animation timeline completes, the draw loop continues to hold the final frame.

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

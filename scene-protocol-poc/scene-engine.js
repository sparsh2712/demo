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
    this.instances = [];
    this.instanceMap = {};
    this.timeline = null;
  }

  load(sceneData) {
    this._validate(sceneData);
    this._instantiate(sceneData.objects);
    this._buildTimeline(sceneData.sequence);
    this._startDrawLoop();
  }

  _validate(data) {
    if (!data.objects || !Array.isArray(data.objects)) {
      throw new Error('Scene must have an "objects" array');
    }
    if (!data.sequence || !Array.isArray(data.sequence)) {
      throw new Error('Scene must have a "sequence" array');
    }

    const ids = new Set();
    for (const obj of data.objects) {
      if (ids.has(obj.id)) throw new Error(`Duplicate object id: "${obj.id}"`);
      ids.add(obj.id);

      if (!this.registry[obj.component]) {
        throw new Error(`Unknown component: "${obj.component}"`);
      }
    }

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
}

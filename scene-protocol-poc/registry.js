import { BeakerComponent } from './components/beaker.js';
import { LitmusStripComponent } from './components/litmus-strip.js';
import { ScaleComponent } from './components/scale.js';

export const registry = {
  'chemistry.beaker': BeakerComponent,
  'chemistry.litmus_strip': LitmusStripComponent,
  'common.scale': ScaleComponent
};

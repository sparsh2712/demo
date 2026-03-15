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

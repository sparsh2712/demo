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

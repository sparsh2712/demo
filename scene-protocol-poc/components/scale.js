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

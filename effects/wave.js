Visualizer.registerEffect({
  id: 'wave', name: 'Sóng',
  controls: Visualizer.colorControls('#7c5cff', '#00e1ff'),
  draw(g, a, P) {
    const col = Visualizer.colorFn(P, a);
    g.shadowBlur = 20; g.lineJoin = 'round';
    for (let k = 0; k < 3; k++) {
      g.strokeStyle = g.shadowColor = col(k / 2); g.lineWidth = 4 - k; g.beginPath();
      for (let x = 0; x <= a.W; x += 4) {
        const i = Math.floor(x / a.W * 1024);
        const y = a.H / 2 + (a.D[i] - 128) / 128 * a.H * .3 * a.I * (1 - k * .25) + Math.sin(x * .01 + a.T * 2 + k) * 10 * a.mid * a.I * k;
        x ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.stroke();
    }
  }
});

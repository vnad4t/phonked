Visualizer.registerEffect({
  id: 'circle', name: 'Vòng tròn',
  controls: Visualizer.colorControls('#7c5cff', '#00e1ff'),
  draw(g, a, P) {
    const col = Visualizer.colorFn(P, a);
    const cx = a.W / 2, cy = a.H / 2 + 10, r = Math.min(a.W, a.H) * .2 * (1 + a.bass * .3 * a.I), n = 140;
    g.lineCap = 'round'; g.lineWidth = 4; g.shadowBlur = 12;
    for (let i = 0; i < n; i++) {
      const j = i < n / 2 ? i : n - 1 - i, v = a.F[Math.floor(j / (n / 2) * 220) + 2] / 255;
      const len = 8 + v * Math.min(a.W, a.H) * .28 * a.I, ang = i / n * Math.PI * 2 + a.T * .2;
      g.strokeStyle = g.shadowColor = col(j / (n / 2));
      g.beginPath(); g.moveTo(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r);
      g.lineTo(cx + Math.cos(ang) * (r + len), cy + Math.sin(ang) * (r + len)); g.stroke();
    }
    g.lineWidth = 3 + a.bass * 8 * a.I; g.strokeStyle = col(.5);
    g.beginPath(); g.arc(cx, cy, r - 8, 0, 7); g.stroke();
  }
});

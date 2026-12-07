/* Thanh phổ: chọn kiểu màu riêng cho từng clip (gradient, một màu, cầu vồng, đổi màu theo thời gian) */
Visualizer.registerEffect({
  id: 'bars', name: 'Thanh phổ',
  controls: [
    ...Visualizer.colorControls('#7c5cff', '#00e1ff'),
    { key: 'n', label: 'Số thanh', type: 'range', min: 16, max: 160, step: 1, value: 72 },
    { key: 'h', label: 'Chiều cao (%)', type: 'range', min: 20, max: 100, step: 1, value: 55 },
    { key: 'gap', label: 'Khoảng hở (px)', type: 'range', min: 0, max: 12, step: 1, value: 4 },
    { key: 'glow', label: 'Phát sáng', type: 'check', value: true }
  ],
  draw(g, a, P) {
    const n = P.n | 0, bw = a.W / n, col = Visualizer.colorFn(P, a); g.shadowBlur = P.glow ? 14 : 0;
    for (let i = 0; i < n; i++) {
      const v = a.F[Math.floor(Math.pow(i / n, 1.5) * 380) + 2] / 255, h = Math.max(4, v * a.H * (P.h / 100) * a.I);
      g.fillStyle = g.shadowColor = col(i / n);
      g.fillRect(i * bw + P.gap / 2, a.H - h - 40, bw - P.gap, h);
    }
  }
});

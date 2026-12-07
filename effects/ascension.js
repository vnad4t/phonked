/* Particle Ascension: hạt sáng bay lên, mật độ theo bass, tốc độ theo mid. Có bảng chỉnh màu riêng. */
(() => {
  const hx = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
  Visualizer.registerEffect({
    id: 'ascension', name: 'Particle Ascension',
    controls: [
      { key: 'auto', label: 'Màu theo ảnh', type: 'check', value: true },
      { key: 'c1', label: 'Màu 1', type: 'color', value: '#ffb347' },
      { key: 'c2', label: 'Màu 2', type: 'color', value: '#ff3d81' },
      { key: 'rate', label: 'Mật độ', type: 'range', min: 1, max: 20, step: 1, value: 8 },
      { key: 'speed', label: 'Tốc độ bay', type: 'range', min: .5, max: 6, step: .1, value: 2 },
      { key: 'size', label: 'Kích thước', type: 'range', min: 1, max: 12, step: .5, value: 4 },
      { key: 'sway', label: 'Đung đưa', type: 'range', min: 0, max: 3, step: .1, value: 1 },
      { key: 'glow', label: 'Phát sáng', type: 'check', value: true }
    ],
    init(a) { a.state.p = []; },
    draw(g, a, P) {
      const p = a.state.p, A = hx(P.auto && a.pal ? a.pal[0] : P.c1), B = hx(P.auto && a.pal ? a.pal[1] : P.c2);
      const n = Math.round(P.rate * (.3 + a.bass * 2 * a.I)) + (a.beat > .5 ? P.rate * 3 : 0);
      for (let i = 0; i < n && p.length < 1500; i++)
        p.push({ x: Math.random() * a.W, y: a.H + 10, v: (.5 + Math.random()) * P.speed, ph: Math.random() * 6.28, r: (.4 + Math.random()) * P.size, t: Math.random(), l: 1 });
      g.globalCompositeOperation = 'lighter';
      for (let i = p.length - 1; i >= 0; i--) {
        const q = p[i];
        q.y -= q.v * (1 + a.mid * a.I * 1.5); q.x += Math.sin(a.T * 1.5 + q.ph) * P.sway; q.l -= .0025 * P.speed;
        if (q.l <= 0 || q.y < -20) { p[i] = p[p.length - 1]; p.pop(); continue; }
        const al = Math.min(1, q.l * 2) * (.65 + .35 * Math.sin(a.T * 5 + q.ph * 3)), r = q.r * (1 + a.hi * a.I);
        g.fillStyle = `rgb(${A.map((x, k) => x + (B[k] - x) * q.t | 0)})`;
        if (P.glow) { g.globalAlpha = al * .22; g.beginPath(); g.arc(q.x, q.y, r * 3, 0, 7); g.fill(); }
        g.globalAlpha = al * .5; g.fillRect(q.x - r * .3, q.y, r * .6, q.v * 7);
        g.globalAlpha = al; g.beginPath(); g.arc(q.x, q.y, r, 0, 7); g.fill();
      }
    }
  });
})();

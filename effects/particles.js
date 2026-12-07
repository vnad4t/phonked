Visualizer.registerEffect({
  id: 'particles', name: 'Hạt',
  init(a) { a.state.p = []; },
  draw(g, a) {
    let p = a.state.p;
    const n = Math.floor(a.bass * 8 * a.I) + (a.beat > .5 ? 20 : 0);
    for (let i = 0; i < n && p.length < 900; i++) {
      const ang = Math.random() * 7, sp = 2 + Math.random() * 6 * (1 + a.bass * a.I);
      p.push({ x: a.W / 2, y: a.H / 2, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, l: 1, t: Math.random() });
    }
    g.shadowBlur = 10; p = a.state.p = p.filter(q => q.l > 0);
    for (const q of p) {
      q.x += q.vx; q.y += q.vy; q.vx *= .99; q.vy *= .99; q.l -= .011;
      g.globalAlpha = Math.max(q.l, 0); g.fillStyle = g.shadowColor = a.mix(q.t);
      g.beginPath(); g.arc(q.x, q.y, 2 + q.l * 4, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
    const r = 40 + a.bass * 120 * a.I, gr = g.createRadialGradient(a.W / 2, a.H / 2, 0, a.W / 2, a.H / 2, r);
    gr.addColorStop(0, a.mix(0)); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(a.W / 2, a.H / 2, r, 0, 7); g.fill();
  }
});

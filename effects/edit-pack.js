/* Gói "Edit kiểu Phonk": khung ảnh giữa + nền mờ, zoom blur, RGB glitch, tông màu + vignette + flash.
   Các hiệu ứng này xử lý lại những gì đã vẽ phía dưới (ảnh/video V1), nên đặt chúng trên hàng FX. */
(() => {
  const snap = (g, a) => {
    const s = g.canvas, c = a.state.c || (a.state.c = document.createElement('canvas'));
    if (c.width !== s.width || c.height !== s.height) { c.width = s.width; c.height = s.height; }
    const x = c.getContext('2d'); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.drawImage(s, 0, 0); return c;
  };
  function card(g, a, P) {
    const c = snap(g, a), W = a.W, H = a.H, M = Math.min(W, H), z = 1.35 + a.bass * .1 * a.I;
    g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    g.save(); g.filter = `blur(${P.blur * (a.S || 1)}px) brightness(${1 - P.dark}) saturate(1.4)`;
    g.translate(W / 2, H / 2); g.scale(z, z); g.translate(-W / 2, -H / 2); g.drawImage(c, 0, 0, W, H); g.restore();
    const S = M * P.size / 100 * (1 + a.beat * P.punch * a.I), sh = a.beat * 6 * a.I;
    const x = W / 2 - S / 2 + (Math.random() - .5) * sh, y = H / 2 - S / 2 + (Math.random() - .5) * sh;
    g.save(); const gc = P.auto && a.pal ? a.pal[0] : P.glow; g.shadowColor = gc; g.shadowBlur = 30 + a.bass * 60 * a.I;
    const q = a.S || 1; g.drawImage(c, (W - M) / 2 * q, (H - M) / 2 * q, M * q, M * q, x, y, S, S); g.restore();
    g.strokeStyle = gc; g.lineWidth = Math.max(2, S / 150); g.strokeRect(x, y, S, S);
  }
  function zoom(g, a, P) {
    const k = P.always ? Math.max(a.beat, a.bass * .5) : a.beat; if (k < .04) return;
    const c = snap(g, a), n = P.zSteps | 0; g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < n; i++) {
      const s = 1 + i / n * P.zAmt * .25 * k * a.I; g.globalAlpha = 1 / (i + 1);
      g.save(); g.translate(a.W / 2, a.H / 2); g.scale(s, s); g.translate(-a.W / 2, -a.H / 2); g.drawImage(c, 0, 0, a.W, a.H); g.restore();
    }
    g.globalAlpha = 1;
  }
  function rgb(g, a, P) {
    const k = P.always ? Math.max(a.beat, .2) : a.beat; if (k < .05) return;
    const c = snap(g, a), W = a.W, H = a.H, d = P.rgbAmt * k * a.I, q = a.S || 1, t = a.state.t || (a.state.t = document.createElement('canvas'));
    if (t.width !== c.width || t.height !== c.height) { t.width = c.width; t.height = c.height; }
    const x = t.getContext('2d');
    g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'lighter';
    [['#f00', -d], ['#0f0', 0], ['#00f', d]].forEach(([cl, dx]) => {
      x.globalCompositeOperation = 'source-over'; x.drawImage(c, 0, 0);
      x.globalCompositeOperation = 'multiply'; x.fillStyle = cl; x.fillRect(0, 0, t.width, t.height);
      g.drawImage(t, dx, dx * .2, W, H);
    });
    g.globalCompositeOperation = 'source-over';
    if (P.slice) for (let i = 0; i < 5; i++) { const y = Math.random() * H, h = 6 + Math.random() * 40; g.drawImage(c, 0, y * q, c.width, h * q, (Math.random() - .5) * d * 3, y, W, h); }
  }
  function grade(g, a, P) {
    const W = a.W, H = a.H;
    if (P.tamt > 0) {
      g.globalAlpha = P.tamt; g.fillStyle = P.auto && a.pal ? a.pal[0] : P.tint; g.globalCompositeOperation = 'overlay'; g.fillRect(0, 0, W, H);
      g.globalAlpha = P.tamt * .15; g.globalCompositeOperation = 'screen'; g.fillRect(0, 0, W, H);
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    }
    if (P.vig > 0) {
      const r = Math.hypot(W, H) / 2, gr = g.createRadialGradient(W / 2, H / 2, r * .25, W / 2, H / 2, r);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, `rgba(0,0,0,${P.vig})`); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    }
    if (P.flash > 0 && a.beat > .02) { g.fillStyle = `rgba(255,255,255,${Math.min(1, a.beat * P.flash * a.I * .5)})`; g.fillRect(0, 0, W, H); }
  }
  const rg = (key, label, min, max, step, value) => ({ key, label, type: 'range', min, max, step, value });
  const CARD = [rg('size', 'Cỡ khung ảnh (%)', 20, 90, 1, 46), rg('blur', 'Độ mờ nền', 0, 40, 1, 16), rg('dark', 'Độ tối nền', 0, .9, .05, .55),
    { key: 'glow', label: 'Màu viền sáng', type: 'color', value: '#ff2a2a' }, rg('punch', 'Zoom khung theo nhịp', 0, .3, .01, .08)];
  const ZOOM = [rg('zAmt', 'Zoom blur: độ mạnh', 0, 1.5, .05, .6), rg('zSteps', 'Zoom blur: số lớp', 4, 16, 1, 8)];
  const RGB = [rg('rgbAmt', 'RGB: độ tách (px)', 0, 60, 1, 14), { key: 'slice', label: 'Cắt dải ngang (glitch)', type: 'check', value: true }];
  const GRADE = [{ key: 'tint', label: 'Màu tông', type: 'color', value: '#ff1a1a' }, rg('tamt', 'Độ đậm tông', 0, 1, .05, .35), rg('vig', 'Vignette', 0, 1, .05, .7), rg('flash', 'Flash theo nhịp', 0, 1, .05, .4)];
  const ALWAYS = [{ key: 'always', label: 'Luôn bật (không chờ nhịp)', type: 'check', value: false }];
  const AUTO = { key: 'auto', label: 'Màu theo ảnh (viền khung, tông màu)', type: 'check', value: true };
  const on = (key, label) => ({ key, label, type: 'check', value: true });
  const reg = (id, name, controls, draw) => Visualizer.registerEffect({ id, name, noTransform: true, controls, draw });

  reg('phonk', 'Phonk Edit (trọn bộ)', [AUTO, on('onCard', 'Bật: khung ảnh giữa + nền mờ'), ...CARD, on('onZoom', 'Bật: zoom blur'), ...ZOOM, on('onRgb', 'Bật: RGB glitch'), ...RGB, on('onGrade', 'Bật: tông màu + vignette'), ...GRADE, ...ALWAYS],
    (g, a, P) => { if (P.onCard) card(g, a, P); if (P.onZoom) zoom(g, a, P); if (P.onRgb) rgb(g, a, P); if (P.onGrade) grade(g, a, P); });
  reg('phonkcard', 'Phonk Card (ảnh giữa + nền mờ)', [...CARD, AUTO], card);
  reg('zoomblur', 'Zoom Blur (mờ xoáy tâm)', [...ZOOM, ...ALWAYS], zoom);
  reg('rgbglitch', 'RGB Glitch (tách màu)', [...RGB, ...ALWAYS], rgb);
  reg('grade', 'Tông màu + Vignette + Flash', [...GRADE, AUTO], grade);
})();

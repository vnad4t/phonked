/* Chuyển cảnh kiểu Phonk. Mỗi chuyển cảnh là một clip trên hàng TRANS: chạy trong đúng khoảng clip,
   a.u = tiến độ 0..1, điểm cắt nằm ở u = 0.5 (đỉnh của hiệu ứng). Xử lý lại khung hình đã vẽ phía dưới. */
(() => {
  const R = Math.random, K = u => Math.sin(Math.PI * u);
  const snap = (g, a) => {
    const s = g.canvas, c = a.state.c || (a.state.c = document.createElement('canvas'));
    if (c.width !== s.width || c.height !== s.height) { c.width = s.width; c.height = s.height; }
    const x = c.getContext('2d'); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.drawImage(s, 0, 0); return c;
  };
  const rg = (key, label, min, max, step, value) => ({ key, label, type: 'range', min, max, step, value });
  const col = (value, label = 'Màu') => ({ key: 'col', label, type: 'color', value });
  const sel = (key, label, options, value) => ({ key, label, type: 'select', options, value });
  const reg = (id, name, controls, draw) => Visualizer.registerEffect({ id: 'tr-' + id, name, transition: true, noTransform: true, controls, draw });
  const black = (g, a) => { g.fillStyle = '#000'; g.fillRect(0, 0, a.W, a.H); };
  // vẽ lại khung với phóng to/xoay; nhiều "ghost" để tạo mờ chuyển động
  const scaled = (g, a, c, s, rot, ghosts) => {
    for (let i = 0; i < ghosts; i++) {
      const f = ghosts > 1 ? 1 - i / ghosts : 1, z = 1 + (s - 1) * f; g.globalAlpha = 1 / (i + 1);
      g.save(); g.translate(a.W / 2, a.H / 2); g.rotate(rot * f); g.scale(z, z); g.translate(-a.W / 2, -a.H / 2); g.drawImage(c, 0, 0, a.W, a.H); g.restore();
    }
    g.globalAlpha = 1;
  };
  const flash = (g, a, P) => { g.globalAlpha = Math.min(1, Math.pow(K(a.u), P.pw)) * (P.mul ?? 1); g.fillStyle = P.col; g.fillRect(0, 0, a.W, a.H); };
  const zoomIn = (g, a, P) => { const c = snap(g, a); black(g, a); scaled(g, a, c, 1 + K(a.u) * P.amt, 0, P.blur | 0); };
  const rgbFn = (g, a, P) => {
    const c = snap(g, a), W = a.W, H = a.H, d = P.amt * K(a.u), q = a.S || 1, t = a.state.t || (a.state.t = document.createElement('canvas'));
    if (t.width !== c.width || t.height !== c.height) { t.width = c.width; t.height = c.height; }
    const x = t.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'lighter';
    [['#f00', -d], ['#0f0', 0], ['#00f', d]].forEach(([cl, dx]) => {
      x.globalCompositeOperation = 'source-over'; x.drawImage(c, 0, 0); x.globalCompositeOperation = 'multiply'; x.fillStyle = cl; x.fillRect(0, 0, t.width, t.height); g.drawImage(t, dx, dx * .2, W, H);
    });
    g.globalCompositeOperation = 'source-over';
    if (P.slice) for (let i = 0; i < 5; i++) { const y = R() * H, h = 6 + R() * 40; g.drawImage(c, 0, y * q, c.width, h * q, (R() - .5) * d * 3, y, W, h); }
  };

  reg('flash', 'Flash (chớp sáng)', [col('#ffffff'), rg('pw', 'Độ gắt', .3,4, .1, 1.5)], flash);
  reg('dip', 'Chớp đen (Dip to Black)', [col('#000000'), rg('pw', 'Độ gắt', .3, 4, .1, 1)], flash);
  reg('zoomin', 'Zoom Punch In', [rg('amt', 'Độ zoom', 0, 2, .05, .6), rg('blur', 'Mờ chuyển động', 1, 10, 1, 6)], zoomIn);
  reg('zoomout', 'Zoom Punch Out', [rg('amt', 'Độ thu', 0, 1.5, .05, .5), rg('blur', 'Mờ chuyển động', 1, 10, 1, 6)],
    (g, a, P) => { const c = snap(g, a); black(g, a); scaled(g, a, c, 1 - K(a.u) * P.amt * .6, 0, P.blur | 0); });
  reg('spin', 'Spin Zoom (xoay)', [rg('deg', 'Góc xoay (°)', 0, 360, 5, 90), rg('amt', 'Độ zoom', 0, 2, .05, .4), sel('dir', 'Chiều', ['Phải', 'Trái'], 'Phải')],
    (g, a, P) => { const c = snap(g, a); black(g, a); scaled(g, a, c, 1 + K(a.u) * P.amt, K(a.u) * P.deg * Math.PI / 180 * (P.dir === 'Trái' ? -1 : 1), 6); });
  reg('whip', 'Whip Pan (vút)', [sel('dir', 'Hướng', ['Trái', 'Phải', 'Lên', 'Xuống'], 'Trái'), rg('amt', 'Độ trượt', .2, 1.5, .05, 1)],
    (g, a, P) => {
      const c = snap(g, a), u = a.u, p = u < .5 ? -Math.pow(u * 2, 2) : Math.pow(1 - (u - .5) * 2, 2);
      const v = { Trái: [-1, 0], Phải: [1, 0], Lên: [0, -1], Xuống: [0, 1] }[P.dir], L = v[0] ? a.W : a.H; black(g, a);
      for (let i = 0; i < 8; i++) {
        const o = (p + (i / 8 - .5) * Math.abs(p) * .25) * L * P.amt, x = v[0] ? ((o * v[0] % a.W) + a.W) % a.W : 0, y = v[1] ? ((o * v[1] % a.H) + a.H) % a.H : 0;
        g.globalAlpha = 1 / (i + 1);
        for (let k = 0; k < 2; k++) g.drawImage(c, x - (v[0] ? k * a.W : 0), y - (v[1] ? k * a.H : 0), a.W, a.H);
      }
      g.globalAlpha = 1;
    });
  reg('shake', 'Camera Shake (rung)', [rg('amt', 'Độ rung (px)', 0, 120, 1, 40)],
    (g, a, P) => { const c = snap(g, a), k = K(a.u) * P.amt; black(g, a); g.save(); g.translate(a.W / 2 + (R() - .5) * k * 2, a.H / 2 + (R() - .5) * k * 2); g.rotate((R() - .5) * k * .002); g.drawImage(c, -a.W / 2, -a.H / 2, a.W, a.H); g.restore(); });
  reg('rgb', 'RGB Split Glitch', [rg('amt', 'Độ tách (px)', 0, 100, 1, 30), { key: 'slice', label: 'Cắt dải ngang', type: 'check', value: true }], rgbFn);
  reg('slices', 'Glitch Slices (cắt dải)', [rg('n', 'Số dải', 2, 40, 1, 14), rg('amt', 'Độ lệch (px)', 0, 300, 5, 120)],
    (g, a, P) => { const c = snap(g, a), k = K(a.u), q = a.S || 1; for (let i = 0; i < P.n; i++) { const y = R() * a.H, h = 8 + R() * a.H * .08; g.drawImage(c, 0, y * q, c.width, h * q, (R() - .5) * P.amt * k * 2, y, a.W, h); } });
  reg('strobe', 'Strobe (nhấp nháy)', [col('#ffffff'), rg('n', 'Số nhịp nháy', 2, 24, 1, 8)],
    (g, a, P) => { if (Math.floor(a.u * P.n) % 2) return; g.globalAlpha = Math.min(1, K(a.u) * 1.4); g.fillStyle = P.col; g.fillRect(0, 0, a.W, a.H); });
  reg('pixel', 'Pixelate (vỡ ô)', [rg('amt', 'Cỡ ô tối đa', 2, 80, 1, 30)],
    (g, a, P) => {
      const c = snap(g, a), px = Math.max(1, Math.round(1 + K(a.u) * P.amt)); if (px < 2) return;
      const t = a.state.t || (a.state.t = document.createElement('canvas')); t.width = Math.ceil(a.W / px); t.height = Math.ceil(a.H / px);
      t.getContext('2d').drawImage(c, 0, 0, t.width, t.height); g.imageSmoothingEnabled = false; g.drawImage(t, 0, 0, t.width, t.height, 0, 0, t.width * px, t.height * px); g.imageSmoothingEnabled = true;
    });
  reg('wave', 'Wave Distort (sóng)', [rg('amt', 'Biên độ (px)', 0, 200, 1, 60)],
    (g, a, P) => { const c = snap(g, a), k = K(a.u), q = a.S || 1; for (let y = 0; y < a.H; y += 4) g.drawImage(c, 0, y * q, c.width, 4 * q, Math.sin(y * .02 + a.T * 14) * P.amt * k, y, a.W, 4); });
  reg('invert', 'Invert Flicker (đảo màu)', [rg('n', 'Số nhịp nháy', 2, 24, 1, 8)],
    (g, a, P) => { if (K(a.u) < .15 || Math.floor(a.u * P.n) % 2) return; g.globalCompositeOperation = 'difference'; g.fillStyle = '#fff'; g.fillRect(0, 0, a.W, a.H); });
  reg('shutter', 'Shutter (màn trập)', [col('#000000'), sel('dir', 'Hướng', ['Ngang', 'Dọc'], 'Ngang')],
    (g, a, P) => {
      const k = Math.pow(K(a.u), .6); g.fillStyle = P.col;
      if (P.dir === 'Ngang') { const h = k * a.H / 2; g.fillRect(0, 0, a.W, h); g.fillRect(0, a.H - h, a.W, h); }
      else { const w = k * a.W / 2; g.fillRect(0, 0, w, a.H); g.fillRect(a.W - w, 0, w, a.H); }
    });
  reg('iris', 'Iris Close (vòng tròn)', [col('#000000')],
    (g, a, P) => { const r = (1 - Math.pow(K(a.u), .7)) * Math.hypot(a.W, a.H) / 2; g.fillStyle = P.col; g.beginPath(); g.rect(0, 0, a.W, a.H); g.arc(a.W / 2, a.H / 2, Math.max(0, r), 0, Math.PI * 2, true); g.fill('evenodd'); });
  reg('speed', 'Speed Lines (đường tốc độ)', [col('#ffffff'), rg('n', 'Số đường', 10, 200, 5, 70)],
    (g, a, P) => {
      const k = K(a.u), cx = a.W / 2, cy = a.H / 2, r2 = Math.hypot(a.W, a.H); g.strokeStyle = P.col; g.lineCap = 'round';
      for (let i = 0; i < P.n; i++) { const an = R() * 6.283, r1 = r2 * (.15 + R() * .25); g.globalAlpha = Math.min(1, k * (.4 + R() * .6)); g.lineWidth = 1 + R() * 4; g.beginPath(); g.moveTo(cx + Math.cos(an) * r1, cy + Math.sin(an) * r1); g.lineTo(cx + Math.cos(an) * r2, cy + Math.sin(an) * r2); g.stroke(); }
    });
  reg('impact', 'Phonk Impact (zoom + RGB + flash)', [rg('zoom', 'Zoom', 0, 1.5, .05, .5), rg('rgb', 'RGB tách (px)', 0, 80, 1, 30), rg('fl', 'Flash', 0, 1, .05, .5)],
    (g, a, P) => { zoomIn(g, a, { amt: P.zoom, blur: 6 }); rgbFn(g, a, { amt: P.rgb, slice: true }); flash(g, a, { col: '#ffffff', pw: 3, mul: P.fl }); });
})();

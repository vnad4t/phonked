/* 6 mẫu INTRO tái tạo bằng Canvas (không phải video/ảnh cố định): mọi thứ vẽ lại theo thời gian + dữ liệu beat của bài hát đầu tiên.
   Lưu ý: file dự án gốc Panzoid (.pz) không truy cập được, đây là các mẫu tự thiết kế theo phong cách intro năng lượng / 3D-text.
   scene(g, S, K): g = ctx, S = { W, H, u (giây x tốc độ), r (phản ứng nhạc 0..1: zoom, shake, flash, glow, part, text, cam), col, ba (độ đậm nền), ps }. Chỉ dùng hàm của u => tua / xuất đều đúng. */
(() => {
  const K = Visualizer.introKit, { rgba, rnd } = K, T = Math.PI * 2;
  const L = (text, font, size, x, y, color) => ({ text, font, size, x, y, color });
  Visualizer.registerIntro({
    id: 1, name: 'Neon Shockwave', desc: 'Sóng xung kích neon lan ra theo kick',
    defaults: { layers: [L('YOUR NAME', 'Bebas Neue', 170, 50, 46, '#ffffff'), L('OFFICIAL INTRO', 'Oswald', 54, 50, 66, '#ff2a6d')], col: { text: '#ffffff', bg: '#05020d', light: '#ff2a6d', fx: '#00e5ff' }, enter: 'Phóng to' },
    scene(g, S) {
      const { W, H, u, r, col } = S, cx = W / 2, cy = H / 2; let gr = g.createRadialGradient(cx, cy, 0, cx, cy, W * .75);
      gr.addColorStop(0, rgba(col.light, .3 + .35 * r.glow)); gr.addColorStop(.6, rgba(col.light, .06)); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      g.save(); g.translate(cx, cy);
      for (let a = 0; a < 24; a++) { const ang = a / 24 * T + u * .15, l = W * (.35 + .25 * rnd(a)) * (1 + r.zoom * .3); g.strokeStyle = rgba(col.fx, .1 + .15 * rnd(a + 9)); g.lineWidth = 1.5; g.beginPath(); g.moveTo(Math.cos(ang) * 90, Math.sin(ang) * 90); g.lineTo(Math.cos(ang) * l, Math.sin(ang) * l); g.stroke(); }
      for (let k = 0; k < 5; k++) { const age = (((u * .9 - k * .55) % 2.75) + 2.75) % 2.75, p = age / 2.2; if (p > 1) continue; g.lineWidth = (1 - p) * 16 + 2; g.strokeStyle = rgba(k % 2 ? col.fx : col.light, (1 - p) * .85); g.beginPath(); g.arc(0, 0, 40 + p * W * .5 * (1 + r.zoom * .15), 0, T); g.stroke(); }
      if (r.flash > .02) { g.lineWidth = 6 + 14 * r.flash; g.strokeStyle = rgba('#ffffff', .5 * r.flash); g.beginPath(); g.arc(0, 0, H * (.28 + .15 * r.flash), 0, T); g.stroke(); }
      g.restore(); K.dots(g, S, 70, { col: col.fx, size: 3, mode: 'radial' });
    }
  });
  Visualizer.registerIntro({
    id: 2, name: 'Cyber Grid', desc: 'Lưới neon + mặt trời synthwave nhún theo bass',
    defaults: { layers: [L('YOUR NAME', 'Audiowide', 130, 50, 33, '#ffffff'), L('SYNTHWAVE INTRO', 'Orbitron', 40, 50, 48, '#00e5ff')], col: { text: '#ffffff', bg: '#0a0420', light: '#ff2a9d', fx: '#00e5ff' }, enter: 'Từng chữ bay lên' },
    scene(g, S) {
      const { W, H, u, r, col } = S, hz = H * .56; let gr = g.createLinearGradient(0, 0, 0, hz);
      gr.addColorStop(0, rgba(col.bg, S.ba)); gr.addColorStop(1, rgba(col.light, .55 * S.ba)); g.fillStyle = gr; g.fillRect(0, 0, W, hz);
      const sr = H * (.2 + .03 * r.glow + .04 * r.zoom); g.save(); g.beginPath(); g.rect(0, 0, W, hz); g.clip();
      gr = g.createLinearGradient(0, hz - sr * 2, 0, hz); gr.addColorStop(0, col.fx); gr.addColorStop(1, col.light); g.fillStyle = gr; g.beginPath(); g.arc(W / 2, hz, sr * 1.15, 0, T); g.fill();
      g.fillStyle = col.bg; for (let i = 0; i < 7; i++) g.fillRect(0, hz - sr * (.15 + i * .26), W, 2 + i * 2.2); g.restore();
      g.fillStyle = col.bg; g.fillRect(0, hz, W, H - hz); g.strokeStyle = rgba(col.light, .55 + .4 * r.glow); g.lineWidth = 2; g.shadowColor = col.light; g.shadowBlur = (8 + 16 * r.glow) * S.ps;
      for (let i = 0; i < 16; i++) { const z = (i / 16 + u * .12) % 1, y = hz + Math.pow(z, 2.2) * (H - hz); g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      for (let i = -14; i <= 14; i++) { g.beginPath(); g.moveTo(W / 2 + i * 12, hz); g.lineTo(W / 2 + i * W * .16, H); g.stroke(); }
      g.shadowBlur = 0; K.dots(g, S, 40, { col: col.fx, size: 2, mode: 'float' });
    }
  });
  Visualizer.registerIntro({
    id: 3, name: 'Lightning Storm', desc: 'Sét đánh trúng nhịp, mưa và mây bão',
    defaults: { layers: [L('YOUR NAME', 'Anton', 200, 50, 46, '#ffffff'), L('STORM INTRO', 'Saira Condensed', 60, 50, 66, '#9fd0ff')], col: { text: '#ffffff', bg: '#060912', light: '#7aa8ff', fx: '#bfe0ff' }, enter: 'Nảy (Pop)' },
    scene(g, S) {
      const { W, H, u, r, col } = S;
      for (let i = 0; i < 9; i++) { const x = ((rnd(i) * 1.4 - .2 + u * .02 * (1 + rnd(i + 4))) % 1.4) * W, y = H * (.05 + .35 * rnd(i + 2)), rad = W * (.2 + .2 * rnd(i + 7)), gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, rgba('#2a3350', .65)); gr.addColorStop(1, 'rgba(10,14,30,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
      const ph = (u * 1.6) % 1, fl = Math.max(r.flash, ph < .18 ? 1 - ph / .18 : 0), seed = Math.floor(u * 1.6) * 13.7;
      if (fl > .08) {
        for (let b = 0; b < 2; b++) { let x = W * (.25 + .5 * rnd(seed + b)), y = 0; g.beginPath(); g.moveTo(x, y); while (y < H * .8) { y += H * (.04 + .05 * rnd(seed + y + b)); x += (rnd(seed + y * 3 + b) - .5) * W * .09; g.lineTo(x, y); } g.lineWidth = 2.5 + 5 * fl; g.strokeStyle = rgba('#ffffff', fl); g.shadowColor = col.light; g.shadowBlur = 30 * S.ps; g.stroke(); }
        g.shadowBlur = 0; g.fillStyle = rgba(col.light, .22 * fl); g.fillRect(0, 0, W, H);
      }
      for (let i = 0; i < 90; i++) { const x = rnd(i) * W, p = (rnd(i + 5) + u * (.9 + rnd(i + 8))) % 1, y = p * H * 1.1 - H * .05; g.strokeStyle = rgba(col.fx, .25); g.lineWidth = 1.3; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 8, y + 22); g.stroke(); }
    }
  });
  Visualizer.registerIntro({
    id: 4, name: 'Glitch Strike', desc: 'Nhiễu hình, tách màu RGB, khối dữ liệu giật theo beat', rgb: true,
    defaults: { layers: [L('YOUR NAME', 'Rubik Glitch', 170, 50, 46, '#ffffff'), L('GLITCH INTRO', 'Chakra Petch', 50, 50, 66, '#00ffa6')], col: { text: '#ffffff', bg: '#030303', light: '#ff2a4d', fx: '#00e5ff' }, enter: 'Glitch' },
    scene(g, S) {
      const { W, H, u, r, col } = S; g.fillStyle = rgba(col.fx, .08); for (let y = 0; y < H; y += 6) g.fillRect(0, y, W, 2);
      const n = 10 + Math.floor(r.shake * 12);
      for (let i = 0; i < n; i++) { const tt = Math.floor(u * 8 + i * 3.1), y = rnd(tt + i) * H, h = 6 + rnd(tt + i + 50) * 60, x = (rnd(tt + i + 90) - .3) * W, w = rnd(tt + i + 120) * W * .5; if (rnd(tt * .3 + i) > .45 - r.shake * .4) { g.fillStyle = rgba(i % 2 ? col.light : col.fx, .22 + .4 * r.shake); g.fillRect(x, y, w, h); } }
      for (let i = 0; i < 4; i++) { g.fillStyle = rgba(col.fx, .12); g.fillRect(W * (.1 + .25 * i + .02 * Math.sin(u * 3 + i)), 0, 3, H); }
      g.fillStyle = rgba('#ffffff', .05 + .1 * r.flash); g.fillRect(0, ((u * .35) % 1) * H, W, H * .06); K.dots(g, S, 50, { col: col.light, size: 2.4, mode: 'down' });
    }
  });
  Visualizer.registerIntro({
    id: 5, name: 'Cosmic Burst', desc: 'Bay xuyên vũ trụ, sao kéo vệt tăng tốc theo nhạc',
    defaults: { layers: [L('YOUR NAME', 'Orbitron', 140, 50, 46, '#ffffff'), L('COSMIC INTRO', 'Michroma', 40, 50, 64, '#9d7bff')], col: { text: '#ffffff', bg: '#02030a', light: '#7a5cff', fx: '#00c8ff' }, enter: 'Phóng to' },
    scene(g, S) {
      const { W, H, u, r, col } = S, cx = W / 2, cy = H / 2;
      for (let i = 0; i < 3; i++) { const x = cx + Math.cos(u * .2 + i * 2.1) * W * .22, y = cy + Math.sin(u * .17 + i * 1.7) * H * .2, rad = W * (.28 + .06 * r.glow), gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, rgba(i % 2 ? col.light : col.fx, .32 + .25 * r.glow)); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
      for (let i = 0; i < 170; i++) { const a = rnd(i) * T, z = (rnd(i + 3) + u * .22) % 1, d = Math.pow(z, 2.1) * W * .75 * (1 + r.zoom * .2), len = d * (.05 + .22 * (1 + r.part)) * z; g.strokeStyle = rgba(i % 5 ? '#ffffff' : col.fx, Math.min(1, z * 1.2)); g.lineWidth = .8 + z * 2.2; g.beginPath(); g.moveTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d * .62); g.lineTo(cx + Math.cos(a) * (d + len), cy + Math.sin(a) * (d + len) * .62); g.stroke(); }
      const fr = H * (.18 + .3 * r.flash), gr = g.createRadialGradient(cx, cy, 0, cx, cy, fr); gr.addColorStop(0, rgba('#ffffff', .5 * r.flash + .1)); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    }
  });
  Visualizer.registerIntro({
    id: 6, name: 'Fire Ember', desc: 'Lửa và tàn lửa bay lên, chữ gradient nóng', grad: true,
    defaults: { layers: [L('YOUR NAME', 'Black Ops One', 150, 50, 46, '#ff3b1d'), L('FIRE INTRO', 'Oswald', 52, 50, 66, '#ffd27a')], col: { text: '#ff3b1d', bg: '#0a0201', light: '#ff4a1a', fx: '#ffb347' }, enter: 'Từng chữ phóng to' },
    scene(g, S) {
      const { W, H, u, r, col } = S; let gr = g.createLinearGradient(0, H, 0, 0); gr.addColorStop(0, rgba(col.light, .6 + .3 * r.glow)); gr.addColorStop(.5, rgba(col.fx, .18)); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 14; i++) { const x = (i + .5) / 14 * W, hh = H * (.28 + .22 * rnd(i) + .12 * Math.sin(u * 3 + i * 1.7) + .2 * r.glow); gr = g.createRadialGradient(x, H, 0, x, H, hh); gr.addColorStop(0, rgba('#ffd27a', .85)); gr.addColorStop(.35, rgba(col.light, .5)); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.ellipse(x, H, W / 9, hh, 0, Math.PI, T); g.fill(); }
      K.dots(g, S, 90, { col: col.fx, size: 3.2, mode: 'up', sway: 40 });
    }
  });
})();

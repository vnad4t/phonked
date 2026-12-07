/* Gói hạt: Floating, Dust, Glowing, Sparkle, Bokeh - cùng một bộ máy, mỗi loại có màu/số lượng/kích thước/tốc độ riêng */
(() => {
  const hx = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
  const col = (A, B, t) => { t = Math.round(t * 7) / 7; return A.map((x, i) => x + (B[i] - x) * t | 0).join(','); };
  const cache = {}, R = Math.random;
  function sprite(key, rgb, paint) {
    const k = key + rgb; if (cache[k]) return cache[k];
    if (Object.keys(cache).length > 200) for (const x in cache) delete cache[x];
    const c = document.createElement('canvas'); c.width = c.height = 128; paint(c.getContext('2d'), rgb); return cache[k] = c;
  }
  const glow = rgb => sprite('g', rgb, (x, c) => { const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, `rgba(${c},1)`); gr.addColorStop(.25, `rgba(${c},.55)`); gr.addColorStop(1, `rgba(${c},0)`); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); });
  const bokeh = rgb => sprite('b', rgb, (x, c) => { x.fillStyle = `rgba(${c},.3)`; x.beginPath(); x.arc(64, 64, 60, 0, 7); x.fill(); x.strokeStyle = `rgba(${c},.8)`; x.lineWidth = 5; x.beginPath(); x.arc(64, 64, 58, 0, 7); x.stroke(); });
  const wrap = (q, a, m) => { if (q.x < -m) q.x = a.W + m; if (q.x > a.W + m) q.x = -m; if (q.y < -m) q.y = a.H + m; if (q.y > a.H + m) q.y = -m; };
  const alpha = v => Math.max(0, Math.min(1, v));

  function reg(id, name, cfg) {
    Visualizer.registerEffect({
      id, name,
      controls: [
        { key: 'auto', label: 'Màu theo ảnh', type: 'check', value: true },
        { key: 'c1', label: 'Màu 1', type: 'color', value: cfg.c1 },
        { key: 'c2', label: 'Màu 2', type: 'color', value: cfg.c2 },
        { key: 'n', label: 'Số lượng', type: 'range', min: 5, max: cfg.nmax, step: 1, value: cfg.n },
        { key: 'size', label: 'Kích thước', type: 'range', min: 1, max: 20, step: .5, value: cfg.size },
        { key: 'speed', label: 'Tốc độ', type: 'range', min: .1, max: 5, step: .1, value: cfg.speed }
      ],
      init(a) { a.state.p = []; },
      draw(g, a, P) {
        const p = a.state.p, A = hx(P.auto && a.pal ? a.pal[0] : P.c1), B = hx(P.auto && a.pal ? a.pal[1] : P.c2), N = Math.round(cfg.target ? cfg.target(a, P) : P.n), first = !p.length;
        while (p.length < N) p.push(cfg.spawn(a, P, first));
        if (!cfg.dies && p.length > N) p.length = N;
        g.globalCompositeOperation = 'lighter';
        for (let i = p.length - 1; i >= 0; i--) {
          const q = p[i];
          if (cfg.step(q, a, P) === false) { if (p.length <= N) p[i] = cfg.spawn(a, P, false); else { p[i] = p[p.length - 1]; p.pop(); } continue; }
          cfg.draw(g, q, a, P, col(A, B, q.t));
        }
        g.globalAlpha = 1;
      }
    });
  }

  reg('floating', 'Floating Particles', {
    c1: '#8fd3ff', c2: '#ffffff', n: 60, nmax: 300, size: 4, speed: 1,
    spawn: (a, P) => ({ x: R() * a.W, y: R() * a.H, vx: R() - .5, vy: R() - .5, r: (.5 + R()) * P.size, t: R(), ph: R() * 6.28 }),
    step(q, a, P) { q.x += q.vx * P.speed + Math.sin(a.T + q.ph) * .4 * P.speed; q.y += q.vy * P.speed + Math.cos(a.T * .8 + q.ph) * .4 * P.speed; wrap(q, a, 50); },
    draw(g, q, a, P, c) { const s = q.r * 5 * (1 + a.bass * a.I * .6); g.globalAlpha = alpha(.35 + .35 * Math.sin(a.T * 2 + q.ph)); g.drawImage(glow(c), q.x - s, q.y - s, 2 * s, 2 * s); }
  });

  reg('dust', 'Dust Particles', {
    c1: '#ffe7c2', c2: '#ffffff', n: 220, nmax: 800, size: 2, speed: 1,
    spawn: (a, P) => ({ x: R() * a.W, y: R() * a.H, vx: (R() - .5) * .3, vy: (R() - .5) * .3, r: (.4 + R()) * P.size * .5, t: R(), ph: R() * 6.28 }),
    step(q, a, P) {
      q.vx += (R() - .5) * .04 + (a.beat > .5 ? (R() - .5) * 1.5 : 0); q.vy += (R() - .5) * .04 - .002; q.vx *= .97; q.vy *= .97;
      q.x += q.vx * P.speed; q.y += q.vy * P.speed; wrap(q, a, 5);
    },
    draw(g, q, a, P, c) { g.globalAlpha = alpha((.2 + .5 * Math.abs(Math.sin(a.T * 1.7 + q.ph))) * (1 + a.hi * a.I)); g.fillStyle = `rgb(${c})`; g.beginPath(); g.arc(q.x, q.y, q.r, 0, 7); g.fill(); }
  });

  reg('glowing', 'Glowing Particles', {
    c1: '#ff3b30', c2: '#ff9a3c', n: 45, nmax: 200, size: 5, speed: 1, dies: true,
    spawn: (a, P, init) => ({ x: R() * a.W, y: R() * a.H, vx: (R() - .5) * .4, vy: -(.2 + R() * .6), r: (.5 + R()) * P.size, t: R(), ph: R() * 6.28, u: init ? R() : 0, life: 300 + R() * 400 }),
    step(q, a, P) { q.u += 1 / q.life; if (q.u >= 1) return false; q.x += q.vx * P.speed + Math.sin(a.T + q.ph) * .3; q.y += q.vy * P.speed * (1 + a.mid * a.I); },
    draw(g, q, a, P, c) { const s = q.r * 7 * (1 + a.bass * a.I * .9); g.globalAlpha = alpha(Math.sin(Math.PI * q.u) * (.6 + a.beat * .4)); g.drawImage(glow(c), q.x - s, q.y - s, 2 * s, 2 * s); }
  });

  reg('sparkle', 'Sparkle Effect', {
    c1: '#ffffff', c2: '#ffe08a', n: 25, nmax: 120, size: 8, speed: 1, dies: true,
    target: (a, P) => P.n * (.4 + a.hi * 2.5 * a.I + a.beat * 2),
    spawn: (a, P, init) => ({ x: R() * a.W, y: R() * a.H, r: (.5 + R()) * P.size, rot: R() * 3.14, t: R(), u: init ? R() : 0, life: 40 + R() * 60 }),
    step(q, a, P) { q.u += 1 / q.life; if (q.u >= 1) return false; q.rot += .01 * P.speed; },
    draw(g, q, a, P, c) {
      const e = Math.sin(Math.PI * q.u), s = q.r * e * (1 + a.bass * a.I) * 1.5;
      g.save(); g.translate(q.x, q.y); g.rotate(q.rot);
      g.globalAlpha = alpha(e * .5); g.drawImage(glow(c), -s * 2, -s * 2, s * 4, s * 4);
      g.globalAlpha = alpha(e); g.fillStyle = `rgb(${c})`; g.beginPath(); g.moveTo(0, -s * 2);
      g.quadraticCurveTo(s * .15, -s * .15, s * 2, 0); g.quadraticCurveTo(s * .15, s * .15, 0, s * 2);
      g.quadraticCurveTo(-s * .15, s * .15, -s * 2, 0); g.quadraticCurveTo(-s * .15, -s * .15, 0, -s * 2); g.fill(); g.restore();
    }
  });

  reg('bokeh', 'Bokeh Particles', {
    c1: '#ff5fa2', c2: '#5fd0ff', n: 22, nmax: 80, size: 10, speed: .6,
    spawn: (a, P) => ({ x: R() * a.W, y: R() * a.H, vx: (R() - .5) * .5, vy: (R() - .5) * .5, r: (.5 + R()) * P.size * 4, t: R(), ph: R() * 6.28 }),
    step(q, a, P) { q.x += q.vx * P.speed; q.y += q.vy * P.speed; wrap(q, a, q.r); },
    draw(g, q, a, P, c) { const s = q.r * (1 + a.bass * a.I * .25); g.globalAlpha = alpha((.25 + .25 * Math.sin(a.T + q.ph)) * (1 + a.bass * a.I)); g.drawImage(bokeh(c), q.x - s, q.y - s, 2 * s, 2 * s); }
  });
})();

/* Music Visualizer Studio - lõi: timeline, âm thanh, hiệu ứng bật/tắt, xuất WebM */
(() => {
const $ = id => document.getElementById(id);
const JOB = /[?&]job=1/.test(location.search);   // đang chạy trong khung ẩn chỉ để dựng/xuất file
const cv = $('cv'), g = cv.getContext('2d'); let W = 1280, H = 720; cv.width = W; cv.height = H;
const RATIOS = { '16:9': [1280, 720], '9:16': [720, 1280], '1:1': [900, 900], '4:5': [720, 900] };
const TR = [{k:'t',n:'TRANS'},{k:'x',n:'TXT'},{k:'f',n:'FX2'},{k:'f',n:'FX1'},{k:'v',n:'V3'},{k:'v',n:'V2'},{k:'v',n:'V1'},{k:'a',n:'A1'},{k:'a',n:'A2'}]; // V1 nằm dưới cùng
const DEF = {x:0,y:0,scale:1,rot:0,opacity:1,fade:0,brightness:1,contrast:1,saturate:1,hue:0,blur:0,gray:0,sepia:0,vol:1,fit:'cover',blend:'source-over',flip:false,above:false};
const FIELDS = [['x','X',-1280,1280,1],['y','Y',-1280,1280,1],['scale','Phóng to',.1,4,.01],['rot','Xoay',-180,180,1],['opacity','Độ mờ',0,1,.01],['fade','Mờ dần vào/ra (s)',0,3,.1],['brightness','Độ sáng',0,2,.01],['contrast','Tương phản',0,2,.01],['saturate','Bão hòa',0,3,.01],['hue','Sắc độ',-180,180,1],['blur','Làm mờ',0,20,.5],['gray','Đen trắng',0,1,.01],['sepia','Sepia',0,1,.01],['vol','Âm lượng clip',0,1,.01]];
const BLENDS = ['source-over','screen','lighter','overlay','multiply','soft-light'];
const GUT = 76;
const DEFKEYS = { play: 'Space', split: 'S', del: 'Delete', undo: 'Ctrl+Z', redo: 'Ctrl+Shift+Z', export: 'Ctrl+E', home: 'Home', back: 'ArrowLeft', fwd: 'ArrowRight', zin: '=', zout: '-', magnet: 'M', snap: 'N', link: 'L', hide: 'H', mute: 'U', fit: 'F', text: 'T', selall: 'Ctrl+A', selnone: 'Escape', copy: 'Ctrl+C', cut: 'Ctrl+X', dup: 'Ctrl+D', save: 'Ctrl+S', projects: 'Ctrl+O', match: '' };
const DEFSET = { keys: {}, name: 'visualizer-{date}', ask: false, sens: 1, smooth: .78, beat: .55, magnet: true, snap: true, link: true, fit: true, autosave: true, autoMatch: true, autoTitle: true, tsName: 'Timestamps' };
const MAIN = 6; let snapX = null; const TS = TR.map(() => ({ hide: false, mute: false })); // trạng thái ẩn/tắt tiếng theo hàng // MAIN = chỉ số hàng V1 (đường chính)
let set = (() => { try { return { ...DEFSET, ...JSON.parse(localStorage.getItem('viz-set') || '{}') }; } catch (e) { return { ...DEFSET }; } })();
const keys = () => ({ ...DEFKEYS, ...set.keys });
const saveSet = () => { try { localStorage.setItem('viz-set', JSON.stringify(set)); } catch (e) {} };
const pool = new Map(), selSet = new Set(); let hist = [], hi = -1, dirH = null, capturing = false, curRatio = '16:9', wt, mm = false, dragging = false, clipBuf = null, curProj = null, dirty = false, loadingProj = false, autoT = 0, mseq = 0, guardT = 0, gseq = 0;
let ac, an, bus, gain, dest, rec = null, recording = false;
let SC = 1, offline = JOB, exporting = false, abortX = false;   // SC: hệ số độ phân giải khi xuất (1 = xem trước)
{ const d = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'shadowBlur');   // shadowBlur không co giãn theo transform -> tự nhân SC
  Object.defineProperty(g, 'shadowBlur', { configurable: true, get() { return d.get.call(this) / SC; }, set(v) { d.set.call(this, v * SC); } }); }
let clips = [], sel = null, t = 0, playing = false, last = 0, pps = 60, uid = 1, avgB = 0, lastBeat = 0;

/* ---- API cho hiệu ứng: draw(g, a, params) ---- */
const api = {
  W, H, F: new Uint8Array(1024), D: new Uint8Array(2048),
  bass: 0, mid: 0, hi: 0, beat: 0, T: 0, I: 1, u: 0, S: 1, state: {}, pal: ['#7c5cff', '#00e1ff', '#7c5cff'], palC: null,
  mixPal(v) {   // dải màu lấy từ ảnh đang hiển thị (3 màu chủ đạo)
    const P = api.palC; if (!P) return $('c1').value;
    const q = v < .5 ? [P[0], P[1], v * 2] : [P[1], P[2], (v - .5) * 2]; return `rgb(${q[0].map((x, i) => x + (q[1][i] - x) * q[2] | 0)})`;
  },
  mix(v) {
    if ($('rb').checked) return `hsl(${(v * 300 + api.T * 40) % 360},90%,60%)`;
    if ($('imgc').checked && api.palC) return api.mixPal(v);
    const a = rgb($('c1').value), b = rgb($('c2').value);
    return `rgb(${a.map((x, i) => x + (b[i] - x) * v | 0)})`;
  },
  rgb1: () => rgb($('c1').value),
  avg(a, b) { let s = 0; for (let i = a; i < b; i++) s += api.F[i]; return s / (b - a) / 255; }
};
function rgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }
const fmt = s => isFinite(s) ? Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0') : '0:00';
const total = () => Math.max(1, ...clips.map(c => c.start + c.dur));

/* ---- Hiệu ứng: bật/tắt độc lập ---- */
const effects = [];
function renderModes() {
  $('modes').innerHTML = ''; $('trmodes').innerHTML = '';
  effects.forEach(ef => {
    const box = ef.transition ? $('trmodes') : $('modes');
    const b = document.createElement('button'); b.className = 'alt'; b.textContent = ef.name; b.draggable = true;
    b.title = 'Bấm để thêm vào timeline, hoặc kéo thả vào timeline';
    b.onclick = () => addFx(ef.id);
    b.ondragstart = e => e.dataTransfer.setData('text/fx', ef.id);
    box.appendChild(b);
  });
}
function ctrlHTML(ct, v) {
  if (ct.type === 'select') return `<label><span>${ct.label}</span><select data-pk="${ct.key}">${ct.options.map(o => `<option${o === v ? ' selected' : ''}>${o}</option>`).join('')}</select></label>`;
  const ty = ct.type === 'check' ? 'checkbox' : ct.type;
  const at = ct.type === 'range' ? `min="${ct.min}" max="${ct.max}" step="${ct.step || 1}" value="${v}"` : ct.type === 'check' ? (v ? 'checked' : '') : `value="${v}"`;
  return `<label><span>${ct.label}</span><input data-pk="${ct.key}" type="${ty}" ${at}></label>`;
}
function makeFx(ef, o) {
  const c = { id: uid++, type: 'fx', fx: ef.id, tr: !!ef.transition, name: ef.name, start: 0, dur: 5, off: 0, track: 0, p: { scale: 1, x: 0, y: 0, on: true, sens: 1, blend: 'source-over' }, params: { ...ef.defaults }, st: {}, hidden: false, muted: false, ...o };
  api.state = c.st; ef.init && ef.init(api); pool.set(c.id, c); return c;
}
function addFx(id, at, row) {
  const ef = effects.find(e => e.id === id); if (!ef) return;
  let c;
  if (ef.transition) {   // chuyển cảnh: dài 0.6s, tự hít vào điểm cắt gần nhất của đường chính (V1) và đặt điểm cắt ở giữa
    const d = ef.dur || .6; let m = at ?? t;
    const cuts = clips.filter(x => x.track === MAIN).flatMap(x => [x.start, x.start + x.dur]).filter(v => v > .01);
    const near = cuts.reduce((bst, v) => Math.abs(v - m) < Math.abs(bst - m) ? v : bst, Infinity);
    if (isFinite(near) && Math.abs(near - m) < .75) m = near;
    c = makeFx(ef, { start: Math.max(0, m - d / 2), dur: d });
  } else { const s0 = Math.max(0, at ?? t); c = makeFx(ef, { start: s0, dur: Math.max(5, total() - s0) }); }
  c.track = place(c, row); clips.push(c); select(c); commit();
}
window.Visualizer = {
  api,
  /* Bộ điều khiển màu dùng chung cho các hiệu ứng: ...Visualizer.colorControls('#hex1','#hex2') + Visualizer.colorFn(P, a)(t) */
  colorControls: (c1 = '#7c5cff', c2 = '#00e1ff') => [
    { key: 'cmode', label: 'Kiểu màu', type: 'select', options: ['Theo màu ảnh', 'Gradient 2 màu', 'Một màu', 'Cầu vồng', 'Đổi màu theo thời gian', 'Màu chung (tab Màu)'], value: 'Theo màu ảnh' },
    { key: 'c1', label: 'Màu 1', type: 'color', value: c1 }, { key: 'c2', label: 'Màu 2', type: 'color', value: c2 },
    { key: 'cspeed', label: 'Tốc độ đổi màu', type: 'range', min: .1, max: 5, step: .1, value: 1 }
  ],
  colorFn(P, a) {
    const A = rgb(P.c1), B = rgb(P.c2);
    switch (P.cmode) {
      case 'Theo màu ảnh': return v => a.mixPal(v);
      case 'Một màu': return () => P.c1;
      case 'Cầu vồng': return v => `hsl(${v * 300 % 360},90%,60%)`;
      case 'Đổi màu theo thời gian': return v => `hsl(${(a.T * 40 * P.cspeed + v * 120) % 360},90%,60%)`;
      case 'Màu chung (tab Màu)': return v => a.mix(v);
      default: return v => `rgb(${A.map((x, i) => x + (B[i] - x) * v | 0)})`;
    }
  },
  registerEffect(ef) {
    if (!ef || typeof ef.draw !== 'function') { console.error('Hiệu ứng cần có hàm draw(g, a, params)'); return; }
    ef.id = ef.id || ef.name; ef.defaults = {}; (ef.controls || []).forEach(c => ef.defaults[c.key] = c.value);
    const i = effects.findIndex(x => x.id === ef.id); i >= 0 ? effects[i] = ef : effects.push(ef);
    renderModes(); $('st').textContent = 'Đã nạp hiệu ứng: ' + ef.name;
  }
};
$('fx').onchange = e => {
  for (const f of e.target.files) {
    pluginFiles.push(f); const s = document.createElement('script'); s.src = URL.createObjectURL(f);
    s.onerror = () => $('st').textContent = 'Không nạp được ' + f.name; document.body.appendChild(s);
  }
  e.target.value = '';
};

/* ---- Âm thanh ---- */
function initAudio() {
  if (ac) return;
  ac = new (window.AudioContext || window.webkitAudioContext)();
  bus = ac.createGain(); an = ac.createAnalyser(); an.fftSize = 2048; an.smoothingTimeConstant = set.smooth;
  gain = ac.createGain(); gain.gain.value = mm ? 0 : +$('vol').value; dest = ac.createMediaStreamDestination();
  bus.connect(an); an.connect(gain); gain.connect(ac.destination); an.connect(dest);
}
$('vol').oninput = () => applyMaster();

/* ---- Clip ---- */
function makeClip(type, url, name, o) {
  const c = { id: uid++, type, url, name, start: 0, dur: 5, off: 0, track: 0, p: { ...DEF }, hidden: false, muted: false, gid: (type === 'image' || type === 'audio') ? 'g' + (++gseq) + Date.now().toString(36) : undefined, ...o };
  if (type === 'image') { c.el = new Image(); c.el.src = url; }
  else {
    const el = c.el = document.createElement(type === 'audio' ? 'audio' : 'video');
    el.src = url; el.preload = 'auto'; el.playsInline = true; initAudio();
    c.gn = ac.createGain(); ac.createMediaElementSource(el).connect(c.gn); c.gn.connect(bus);
  }
  pool.set(c.id, c); return c;
}
function place(c, row) {
  const k = c.type === 'audio' ? 'a' : c.type === 'fx' ? (c.tr ? 't' : 'f') : c.type === 'text' ? 'x' : c.type === 'intro' ? 'i' : 'v';
  if (row != null && row >= 0 && TR[row]) return row;
  const order = { t: [0], x: [1], f: [3, 2], v: [6, 5, 4], a: [7, 8], i: [5, 4] }[k];
  return order.find(i => !clips.some(o => o.track === i && o.start < c.start + c.dur && o.start + o.dur > c.start)) ?? order[0];
}
/* Thêm nhiều file cùng lúc: ảnh/video nối tiếp thành MỘT hàng ngang, nhạc nối tiếp thành MỘT hàng ngang */
const nameKey = n => n.replace(/\.[^.]+$/, '').normalize('NFC').toLowerCase().replace(/[\s_\-.]+/g, ' ').trim();
async function addFiles(files, at, row) {
  const items = [];
  for (const f of files) {
    const type = ['image', 'video', 'audio'].find(k => f.type.startsWith(k)); if (!type) continue;
    const c = makeClip(type, URL.createObjectURL(f), f.name);
    if (type !== 'image') { await new Promise(r => { c.el.onloadedmetadata = r; c.el.onerror = r; }); c.dur = c.srcDur = c.el.duration || 5; }
    items.push(c);
  }
  if (!items.length) return;
  const lm = linkMap(), imgs = items.filter(c => c.type === 'image'), auds = items.filter(c => c.type === 'audio'), first = items[0].type === 'audio' ? 'a' : 'v'; let matched = 0;
  const hasPair = set.autoMatch && imgs.some(i => auds.some(a => nameKey(a.name) === nameKey(i.name))), base0 = hasPair && set.magnet && at == null ? mainEnd() : null;
  for (const kind of ['a', 'v']) {   // nhạc xếp trước để ảnh cùng tên bám theo vị trí + độ dài của bài hát
    const grp = items.filter(c => (c.type === 'audio') === (kind === 'a')); if (!grp.length) continue;
    const order = kind === 'v' ? [6, 5, 4] : [7, 8], onRow = row != null && row >= 0 && TR[row] && kind === first; let pos = Math.max(0, base0 ?? at ?? t);
    if (kind === 'v' && !onRow && set.magnet && at == null) pos = base0 ?? mainEnd();
    const pairs = new Map();
    if (kind === 'v' && set.autoMatch) grp.forEach(c => { if (c.type !== 'image') return; const a = clips.find(x => x.type === 'audio' && nameKey(x.name) === nameKey(c.name)); if (a) pairs.set(c, a); });
    pairs.forEach((a, c) => { c.dur = a.dur; c.start = a.start; matched++; });
    if (pairs.size) pos = Math.max(pos, ...[...pairs.keys()].map(c => c.start + c.dur));   // ảnh chưa có nhạc cùng tên nối tiếp phía sau
    grp.filter(c => !pairs.has(c)).forEach(c => { c.start = pos; pos += c.dur; });
    let track;
    if (onRow) track = row;
    else if (kind === 'v' && set.magnet && at == null) track = MAIN;
    else track = order.find(i => grp.every(c => !clips.some(o => o.track === i && o.start < c.start + c.dur && o.start + o.dur > c.start))) ?? order[0];
    grp.forEach(c => { c.track = track; clips.push(c); });
  }
  if (set.autoMatch && auds.length) clips.forEach(c => {   // ảnh đã có sẵn trên timeline cùng tên với bài hát mới thêm
    if (c.type !== 'image' || items.includes(c)) return; const a = auds.find(x => nameKey(x.name) === nameKey(c.name)); if (a) { c.dur = a.dur; c.start = a.start; matched++; }
  });
  packMain(); applyLinks(lm);
  let titled = 0; if (set.autoTitle) items.filter(c => c.type === 'image').forEach(im => { clips.push(addSongTitle(im)); titled++; });
  select(items[items.length - 1]); commit();
  if (items.length > 1 || matched || titled) $('st').textContent = `Đã thêm ${items.length} file thành một hàng ngang` + (matched ? `, khớp độ dài ${matched} ảnh với bài hát cùng tên` : '') + (titled ? `, tự thêm ${titled} tên bài hát.` : '.');
}
function matchByName() {   // ảnh cùng tên với bài hát: độ dài + vị trí ảnh = bài hát
  const auds = clips.filter(c => c.type === 'audio'), lm = linkMap(); let n = 0;
  clips.filter(c => c.type === 'image').forEach(c => { const a = auds.find(x => nameKey(x.name) === nameKey(c.name)); if (a) { c.dur = a.dur; c.start = a.start; n++; } });
  if (n) { packMain(); applyLinks(lm); renderTL(); sync(true); commit(); }
  $('st').textContent = n ? `Đã khớp độ dài ${n} ảnh với bài hát cùng tên.` : 'Không có ảnh nào trùng tên với bài hát (ví dụ song1.jpg và song1.mp3).';
}
const addFile = (f, at, row) => addFiles([f], at, row);
$('f').onchange = async e => { await addFiles([...e.target.files]); e.target.value = ''; };
/* Sao chép / cắt / dán / nhân đôi clip */
function copyClip() {
  const L = clips.filter(c => selSet.has(c)); if (!L.length) return; const m0 = Math.min(...L.map(c => c.start));
  clipBuf = L.map(c => JSON.parse(JSON.stringify({ type: c.type, url: c.url, name: c.name, dur: c.dur, off: c.off, srcDur: c.srcDur, track: c.track, fx: c.fx, p: c.p, params: c.params, tx: c.tx, it: c.it, hidden: c.hidden, muted: c.muted, rel: c.start - m0 })));
  $('st').textContent = L.length > 1 ? `Đã sao chép ${L.length} clip` : 'Đã sao chép: ' + L[0].name;
}
function pasteClip(at) {
  if (!clipBuf || !clipBuf.length) { $('st').textContent = 'Chưa có clip nào được sao chép.'; return; }
  const lm = linkMap(), made = [], items = clipBuf.map(d0 => JSON.parse(JSON.stringify(d0)));
  // dán đúng hàng của clip gốc; nếu chỗ đó đã có clip thì dời sang phải để nằm nối tiếp trong cùng một hàng
  let s0 = Math.max(0, at ?? t);
  for (let it = 0; it < 100; it++) {
    let moved = false;
    for (const d of items) for (const o of clips) {
      if (o.track === d.track && o.start < s0 + d.rel + d.dur - 1e-6 && o.start + o.dur > s0 + d.rel + 1e-6) { s0 = Math.max(s0, o.start + o.dur - d.rel); moved = true; }
    }
    if (!moved) break;
  }
  for (const d of items) {
    const st = s0 + d.rel; let c;
    if (d.type === 'fx') {
      const ef = effects.find(e => e.id === d.fx); if (!ef) continue;
      c = makeFx(ef, { start: st, dur: d.dur, p: d.p, params: d.params, hidden: d.hidden, muted: d.muted });
    } else if (d.type === 'text') c = makeText({ start: st, dur: d.dur, p: d.p, tx: d.tx, hidden: d.hidden });
    else if (d.type === 'intro') c = makeIntro({ start: st, dur: d.dur, off: d.off, p: d.p, it: d.it, hidden: d.hidden });
    else c = makeClip(d.type, d.url, d.name, { start: st, dur: d.dur, off: d.off, srcDur: d.srcDur, p: d.p, hidden: d.hidden, muted: d.muted });
    c.track = d.track; clips.push(c); made.push(c);
  }
  if (!made.length) return;
  packMain(); applyLinks(lm); setSel(made); t = Math.max(...made.map(c => c.start + c.dur)); sync(true); commit();
}
const cutClip = () => { if (selSet.size) { copyClip(); del(); } };
const dupClip = () => { if (selSet.size) { const e = Math.max(...[...selSet].map(c => c.start + c.dur)); copyClip(); pasteClip(e); } };
function split() {
  const c = sel && t > sel.start + .1 && t < sel.start + sel.dur - .1 ? sel : null; if (!c) return;
  const o = { start: t, dur: c.start + c.dur - t, off: c.off + (t - c.start), track: c.track, srcDur: c.srcDur, p: { ...c.p }, hidden: c.hidden, muted: c.muted };
  const n = c.type === 'fx' ? makeFx(effects.find(e => e.id === c.fx), { ...o, params: { ...c.params } }) : c.type === 'text' ? makeText({ ...o, tx: { ...c.tx } }) : c.type === 'intro' ? makeIntro({ ...o, it: cloneO(c.it) }) : makeClip(c.type, c.url, c.name, o);
  c.dur = t - c.start; clips.push(n); select(n); commit();
}
function del() {
  if (!selSet.size) return;
  [...selSet].forEach(v => { v.el && v.el.pause && v.el.pause(); v.gn && v.gn.disconnect(); });
  const lm = linkMap(); const gone = new Set([...selSet].filter(v => v.gid).map(v => v.gid)); clips = clips.filter(x => !selSet.has(x) && !(x.of && gone.has(x.of))); selSet.clear(); sel = null;
  packMain(); applyLinks(lm); renderInsp(); renderTL(); sync(true); commit();
}
$('split').onclick = split; $('del').onclick = del;
function select(c) { selSet.clear(); if (c) selSet.add(c); sel = c; renderInsp(); renderTL(); }
/* Chọn nhiều clip (bôi đen): Ctrl+A, Ctrl/Shift + bấm, kéo khung chọn trên vùng trống, hoặc ô "Chọn nhanh" */
function setSel(list, primary, quiet) {
  selSet.clear(); list.forEach(c => c && selSet.add(c));
  sel = primary && selSet.has(primary) ? primary : [...selSet].pop() || null;
  if (quiet) { renderTL(); return; }
  renderInsp(); renderTL(); if (selSet.size > 1) $('st').textContent = `Đã chọn ${selSet.size} clip`;
}
/* Ẩn đoạn / tắt tiếng */
const isHid = c => c.type === 'fx' ? !c.p.on : !!c.hidden;
const silent = c => c.muted || TS[c.track].mute;
function updSel() {
  const L = [...selSet], H_ = L.filter(c => c.type !== 'audio'), M_ = L.filter(c => c.type === 'audio' || c.type === 'video');
  $('hid').disabled = !H_.length; $('mut').disabled = !M_.length;
  $('hid').classList.toggle('on', !!H_.length && isHid(H_[0])); $('mut').classList.toggle('on', !!M_.length && !!M_[0].muted);
}
function toggleHide() {
  const L = [...selSet].filter(c => c.type !== 'audio'); if (!L.length) return; const nv = !isHid(L[0]);
  L.forEach(c => { if (c.type === 'fx') c.p.on = !nv; else c.hidden = nv; }); commit(); renderInsp(); renderTL();
}
function toggleMute() {
  const L = [...selSet].filter(c => c.type === 'audio' || c.type === 'video'); if (!L.length) return; const nv = !L[0].muted;
  L.forEach(c => { c.muted = nv; }); sync(false); commit(); renderInsp(); renderTL();
}
function applyMaster() { if (gain) gain.gain.value = mm ? 0 : +$('vol').value; $('mm').textContent = mm ? '🔇' : '🔊'; }
/* Nam châm đường chính: xếp liền các clip trên V1 (dc = clip đang kéo, xếp theo vị trí con trỏ) */
function packMain(dc) {
  if (!set.magnet) return;
  const key = a => (a === dc ? a._want : a.start) + a.dur / 2;
  let pos = 0; clips.filter(c => c.track === MAIN).sort((a, b) => key(a) - key(b)).forEach(c => { c.start = pos; pos += c.dur; });
}
const mainEnd = () => Math.max(0, ...clips.filter(x => x.track === MAIN).map(x => x.start + x.dur));
/* Liên kết: clip ở hàng khác bắt đầu trong khoảng của một clip V1 sẽ đi cùng clip đó */
function linkMap() {
  const m = new Map(); if (!set.link) return m; const used = new Set();
  for (const p of clips.filter(c => c.track === MAIN)) {
    const ch = clips.filter(c => c.track !== MAIN && !used.has(c) && !c.of && c.start >= p.start - 1e-6 && c.start < p.start + p.dur - 1e-6).map(c => ({ c, o: c.start - p.start }));
    ch.forEach(x => used.add(x.c)); m.set(p, ch);
  }
  return m;
}
function applyLinks(m) {
  for (const [p, ch] of m) if (clips.includes(p)) ch.forEach(({ c, o }) => { if (clips.includes(c)) c.start = Math.max(0, p.start + o); });
}
/* Tự động căn chỉnh: hít vào 0, playhead, mép các clip khác */
function snapV(v, self, noT) {
  const thr = 8 / pps, pts = [0]; let best = null, bd = thr;
  if (!noT) pts.push(t);
  clips.forEach(c => { if (c !== self) pts.push(c.start, c.start + c.dur); });
  for (const p of pts) { const d = Math.abs(p - v); if (d < bd) { bd = d; best = p; } }
  snapX = best; return best;
}
function showSnap() { const e = $('snap'); e.style.display = snapX == null ? 'none' : 'block'; if (snapX != null) e.style.left = X(snapX) + 'px'; }
const snap = () => JSON.stringify(clips.map(({ id, type, url, name, start, dur, off, track, srcDur, fx, p, params, tx, hidden, muted, gid, of, ls, ld, it }) => ({ id, type, url, name, start, dur, off, track, srcDur, fx, p, params, tx, hidden, muted, gid, of, ls, ld, it })));
function commit() {
  syncTitles(); const x = snap(); if (x === hist[hi]) return;
  hist = hist.slice(0, hi + 1); hist.push(x); if (hist.length > 100) hist.shift(); hi = hist.length - 1; updUndo(); markDirty();
}
function restore(x) {
  const arr = JSON.parse(x), ids = new Set(arr.map(o => o.id));
  clips.forEach(c => { if (!ids.has(c.id)) { c.el && c.el.pause && c.el.pause(); c.gn && c.gn.disconnect(); } });
  clips = arr.map(o => { const c = pool.get(o.id); Object.assign(c, o); c.gn && c.gn.connect(bus); return c; });
  [...selSet].forEach(c => { if (!clips.includes(c)) selSet.delete(c); }); if (!clips.includes(sel)) sel = [...selSet].pop() || null;
  renderInsp(); renderTL(); sync(true);
}
function undo() { if (hi > 0) { restore(hist[--hi]); updUndo(); markDirty(); } }
function redo() { if (hi < hist.length - 1) { restore(hist[++hi]); updUndo(); markDirty(); } }
function updUndo() { $('undo').disabled = hi <= 0; $('redo').disabled = hi >= hist.length - 1; }

/* ---- Phát / đồng bộ ---- */
function sync(seek) {
  for (const c of clips) {
    if (c.type === 'image' || c.type === 'fx' || c.type === 'text' || c.type === 'intro') continue;
    const on = t >= c.start && t < c.start + c.dur, want = c.off + t - c.start;
    c.gn.gain.value = silent(c) ? 0 : c.p.vol;
    if (on) {
      if (seek || Math.abs(c.el.currentTime - want) > .3) c.el.currentTime = want;
      if (playing && c.el.paused) c.el.play().catch(() => {});
      if (!playing && !c.el.paused) c.el.pause();
    } else if (!c.el.paused) c.el.pause();
  }
}
function play() { if (!clips.length) return; initAudio(); ac.resume(); if (t >= total() - .05) t = 0; playing = true; $('pp').textContent = 'Pause'; sync(true); }
function pause() { playing = false; $('pp').textContent = 'Play'; sync(false); }
$('pp').onclick = () => playing ? pause() : play();
addEventListener('keydown', e => {
  if (capturing) return;
  const cb = comboOf(e); if (!cb || (e.target.matches('input[type=text],input[type=number],textarea') && cb !== keys().save)) return;
  if (e.target.matches('input[type=range],select') && !cb.startsWith('Ctrl')) return;
  if (document.querySelector('dialog[open]')) return;
  const ks = keys(), id = Object.keys(ACTIONS).find(k => ks[k] === cb) ?? (cb === 'Ctrl+Y' ? 'redo' : null);
  if (id) { e.preventDefault(); ACTIONS[id][1](); }
});

/* ---- Timeline ---- */
const X = s => GUT + s * pps;
/* Zoom timeline: thang logarit 0.3-300 px/giây; chế độ "Vừa khung" tự co giãn theo độ dài dự án */
const pFromV = v => .3 * Math.pow(1000, v / 100), vFromP = p => 100 * Math.log(p / .3) / Math.log(1000);
function applyFit() {
  const w = $('tl').clientWidth - GUT - 16; if (w <= 0) return;
  pps = Math.max(.3, Math.min(300, w / (Math.max(total(), 10) * 1.04))); $('zoom').value = vFromP(pps);
}
function centerPlayhead() { const tl = $('tl'); tl.scrollLeft = Math.max(0, X(t) - tl.clientWidth / 2); }
function renderTL() {
  if (set.fit && !dragging) applyFit();
  const T = set.fit ? Math.max(total(), 10) * 1.04 : Math.max(total() + 5, 30);
  const step = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1200, 1800, 3600].find(v => v * pps >= 70) || 3600;
  $('tlin').style.width = X(T) + 'px';
  let h = ''; for (let s = 0; s <= T; s += step) h += `<i style="left:${X(s)}px">${fmt(s)}</i>`;
  $('ruler').innerHTML = h;
  const rows = $('rows'); rows.innerHTML = '';
  TR.forEach((tr, i) => {
    const r = document.createElement('div'); r.className = 'trk ' + tr.k; r.innerHTML = `<div class="gut"><b>${tr.n}${i === MAIN && set.magnet ? ' 🧲' : ''}</b><span><button data-t="hide" class="${TS[i].hide ? 'off' : ''}" title="Ẩn/hiện hình, chữ, hiệu ứng trên hàng này">${TS[i].hide ? '🙈' : '👁'}</button><button data-t="mute" class="${TS[i].mute ? 'off' : ''}" title="Tắt/bật tiếng trên hàng này">${TS[i].mute ? '🔇' : '🔊'}</button></span></div>`;
    r.querySelectorAll('.gut button').forEach(b => b.onclick = () => { TS[i][b.dataset.t] = !TS[i][b.dataset.t]; sync(false); renderTL(); });
    const ends = [], list = clips.filter(c => c.track === i).sort((a, b) => a.start - b.start);
    list.forEach(c => { let l = ends.findIndex(e => e <= c.start + 1e-6); if (l < 0) l = ends.length; ends[l] = c.start + c.dur; r.appendChild(clipEl(c, l)); });
    r.style.height = Math.max(1, ends.length) * 40 + 'px'; rows.appendChild(r);
  });
  phPos();
}
function clipEl(c, lane = 0) {
  const d = document.createElement('div'); d._clip = c; d.className = 'clip ' + c.type + (c.tr ? ' trc' : '') + (selSet.has(c) ? ' sel' : '') + (isHid(c) || TS[c.track].hide ? ' hid' : '');
  d.style.left = X(c.start) + 'px'; d.style.top = 4 + lane * 40 + 'px'; d.style.width = Math.max(10, c.dur * pps) + 'px';
  if (c.type === 'image') d.style.backgroundImage = `url(${c.url})`;
  d.innerHTML = `<span>${c.muted || TS[c.track].mute ? '🔇 ' : ''}${isHid(c) || TS[c.track].hide ? '🙈 ' : ''}${c.name}</span><u class="hl"></u><u class="hr"></u>`;
  d.onpointerdown = e => dragStart(e, c, e.target.className === 'hl' ? 'L' : e.target.className === 'hr' ? 'R' : 'M');
  return d;
}
function rowAt(y) {
  return [...$('rows').children].findIndex(r => { const b = r.getBoundingClientRect(); return y >= b.top && y <= b.bottom; });
}
function dragStart(e, c, m) {
  e.preventDefault(); const nowMs = performance.now();
  if (c.type === 'intro' && lastDown.c === c && nowMs - lastDown.t < 420 && !(e.ctrlKey || e.metaKey || e.shiftKey)) { lastDown = { c: null, t: 0 }; select(c); openIntroStudio(c); return; }   // nhấn đúp = mở INTRO STUDIO
  lastDown = { c, t: nowMs }; dragging = true;
  const multi = e.ctrlKey || e.metaKey || e.shiftKey;
  if (multi && m === 'M') {   // Ctrl/Shift + bấm: thêm / bớt clip khỏi vùng chọn
    if (selSet.has(c) && selSet.size > 1) { selSet.delete(c); if (sel === c) sel = [...selSet].pop() || null; } else { selSet.add(c); sel = c; }
    dragging = false; renderInsp(); renderTL(); return;
  }
  if (!selSet.has(c)) select(c); else { sel = c; renderInsp(); renderTL(); }
  const group = [...selSet], gs0 = group.map(x => x.start), gt0 = group.map(x => x.track), r0 = rowAt(e.clientY); let moved = false;
  const x0 = e.clientX, s0 = c.start, d0 = c.dur, o0 = c.off, tr0 = c.track, lm = linkMap();
  for (const [p, ch] of lm) lm.set(p, ch.filter(x => !selSet.has(x.c)));
  if (m !== 'M') lm.delete(c);
  const mv = ev => {
    if (!moved) { if (Math.hypot(ev.clientX - x0, ev.clientY - e.clientY) < 4) return; moved = true; }
    const dx = (ev.clientX - x0) / pps, mx = c.srcDur ? c.srcDur - o0 : 1e9; snapX = null;
    const free = set.snap && !(set.magnet && c.track === MAIN);
    if (m === 'M') {
      let ns = Math.max(0, Math.round((s0 + dx) * 20) / 20);
      if (free) { const a = snapV(ns, c); if (a != null) ns = a; else { const b = snapV(ns + c.dur, c); if (b != null) ns = b - c.dur; } }
      let delta = ns - s0; if (group.length > 1) delta = Math.max(delta, -Math.min(...gs0));
      group.forEach((x, k) => { x.start = Math.max(0, gs0[k] + delta); }); c._want = c.start;
      const ri = rowAt(ev.clientY); if (ri >= 0 && r0 >= 0) group.forEach((x, k) => { x.track = Math.max(0, Math.min(TR.length - 1, gt0[k] + ri - r0)); });
    } else if (m === 'R') {
      let nd = Math.max(.2, Math.min(d0 + dx, mx)); const a = free ? snapV(s0 + nd, c) : null;
      if (a != null) nd = Math.max(.2, Math.min(a - s0, mx)); c.dur = nd;
    } else {
      const lo = Math.max(-s0, c.srcDur ? -o0 : -1e9);
      let ds = Math.min(Math.max(lo, dx), d0 - .2); const a = free ? snapV(s0 + ds, c) : null;
      if (a != null) ds = Math.min(Math.max(lo, a - s0), d0 - .2);
      c.start = s0 + ds; c.dur = d0 - ds; if (c.srcDur) c.off = o0 + ds;
    }
    syncTitles(); packMain(m === 'M' && group.length === 1 ? c : null);
    if (m === 'M' && set.magnet && group.length > 1 && group.some(x => x.track === MAIN)) {   // nam châm ghim V1: các clip khác di chuyển đúng bằng mức V1 thực sự dịch
      const eff = c.start - s0; group.forEach((x, k) => { if (x.track !== MAIN) x.start = Math.max(0, gs0[k] + eff); });
    }
    applyLinks(lm); showSnap(); renderTL();
  };
  const up = () => {
    removeEventListener('pointermove', mv); removeEventListener('pointerup', up);
    if (!moved && group.length > 1) select(c);
    dragging = false; snapX = null; showSnap(); packMain(); applyLinks(lm); renderTL(); sync(true); commit();
  };
  addEventListener('pointermove', mv); addEventListener('pointerup', up);
}
function phPos() { $('ph').style.left = X(t) + 'px'; }
function seekDown(e) {
  const mv = ev => {
    t = Math.max(0, (ev.clientX - $('tlin').getBoundingClientRect().left - GUT) / pps); snapX = null;
    if (set.snap) { const a = snapV(t, null, true); if (a != null) t = a; }
    showSnap(); sync(true); phPos();
  };
  mv(e); addEventListener('pointermove', mv);
  addEventListener('pointerup', () => { removeEventListener('pointermove', mv); snapX = null; showSnap(); }, { once: true });
}
$('ruler').onpointerdown = seekDown;
$('rows').onpointerdown = e => {   // kéo trên vùng trống = khung chọn (bôi đen); bấm nhẹ = bỏ chọn + dời playhead
  if (!e.target.classList.contains('trk')) return;
  const add = e.shiftKey || e.ctrlKey || e.metaKey, r0 = $('tlin').getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY, base = add ? [...selSet] : [], mq = $('marq'); let on = false;
  const mv = ev => {
    if (!on) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return; on = true; }
    const x1 = Math.min(x0, ev.clientX), x2 = Math.max(x0, ev.clientX), y1 = Math.min(y0, ev.clientY), y2 = Math.max(y0, ev.clientY);
    mq.style.cssText = `display:block;left:${x1 - r0.left}px;top:${y1 - r0.top}px;width:${x2 - x1}px;height:${y2 - y1}px`;
    const hit = [...document.querySelectorAll('.clip')].filter(el => { const b = el.getBoundingClientRect(); return b.right > x1 && b.left < x2 && b.bottom > y1 && b.top < y2; }).map(el => el._clip);
    setSel([...base, ...hit], null, true);
  };
  const up = () => {
    removeEventListener('pointermove', mv); removeEventListener('pointerup', up); mq.style.display = 'none';
    if (on) { setSel([...selSet]); return; }
    if (!add) setSel([]);
    t = Math.max(0, (x0 - r0.left - GUT) / pps); snapX = null; if (set.snap) { const a2 = snapV(t, null, true); if (a2 != null) t = a2; } showSnap(); snapX = null; showSnap(); sync(true); phPos();
  };
  addEventListener('pointermove', mv); addEventListener('pointerup', up);
};
$('zoom').oninput = e => { set.fit = false; saveSet(); pps = pFromV(+e.target.value); updTg(); centerPlayhead(); };
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', async e => {
  e.preventDefault();
  const r = $('tlin').getBoundingClientRect();
  const inTl = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  const at = inTl ? Math.max(0, (e.clientX - r.left - GUT) / pps) : undefined, row = inTl ? rowAt(e.clientY) : -1;
  const tid = e.dataTransfer.getData('text/tx');
  if (tid) { addText(tid, at, row >= 0 ? row : undefined); return; }
  const fid = e.dataTransfer.getData('text/fx');
  if (fid) { addFx(fid, at, row >= 0 ? row : undefined); return; }
  await addFiles([...e.dataTransfer.files], at, row >= 0 ? row : undefined);
});

/* ---- Chỉnh sửa clip (inspector + trực tiếp trên preview) ---- */
function renderInsp() {
  updSel();
  $('msel').textContent = selSet.size > 1 ? `Đã chọn ${selSet.size} clip: chỉnh sửa áp dụng cho các clip cùng loại. Kéo để dời cả nhóm, Delete để xóa.` : '';
  const box = $('insp'); box.onclick = null;
  if (!sel) { box.innerHTML = '<span class="mu">Chọn một clip trên timeline để chỉnh sửa.</span>'; return; }
  const c = sel, p = c.p, vis = c.type !== 'audio';
  if (c.type === 'text') return renderTextInsp(box, c);
  if (c.type === 'intro') return renderIntroInsp(box, c);
  if (c.type === 'fx') {
    const ef = effects.find(e => e.id === c.fx) || {};
    let h = `<b>✦ ${c.name}</b><label><input type="checkbox" data-k="on"> Bật</label>`;
    if (!ef.noTransform) FIELDS.filter(f => ['x', 'y', 'scale'].includes(f[0])).forEach(([k, l, mn, mx, st]) =>
      h += `<label><span>${k === 'scale' ? 'Kích thước' : l}</span><input type="range" data-k="${k}" min="${mn}" max="${mx}" step="${st}"><output></output></label>`);
    if (!ef.transition) h += '<label><span>Độ nhạy nhạc</span><input type="range" data-k="sens" min="0.2" max="3" step="0.05"><output></output></label>';
    if (!ef.noTransform) h += `<label><span>Trộn</span><select data-k="blend">${BLENDS.map(b => `<option>${b}</option>`).join('')}</select></label>`;
    (ef.controls || []).forEach(ct => h += ctrlHTML(ct, c.params[ct.key]));
    box.innerHTML = h; numify(box); syncInsp();
    box.oninput = e => {
      const el = e.target, v = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value;
      if (el.dataset.pk) { c.params[el.dataset.pk] = v; selSet.forEach(o => { if (o !== c && o.type === 'fx' && o.fx === c.fx) o.params[el.dataset.pk] = v; }); } else if (el.dataset.k) { p[el.dataset.k] = v; syncInsp(); selSet.forEach(o => { if (o !== c && o.type === 'fx') o.p[el.dataset.k] = v; }); }
    };
    return;
  }
  let h = `<b>${c.name}</b>`;
  FIELDS.forEach(([k, l, mn, mx, st]) => {
    if ((c.type === 'audio' && k !== 'vol') || (c.type === 'image' && k === 'vol')) return;
    h += `<label><span>${l}</span><input type="range" data-k="${k}" min="${mn}" max="${mx}" step="${st}"><output></output></label>`;
  });
  if (vis) h += `<label><span>Khung</span><select data-k="fit"><option>cover</option><option>contain</option></select></label>
    <label>Trộn <select data-k="blend">${BLENDS.map(b => `<option>${b}</option>`).join('')}</select></label>
    <label><input type="checkbox" data-k="flip"> Lật</label><label><input type="checkbox" data-k="above"> Phủ trên hiệu ứng</label>`;
  box.innerHTML = h + '<button class="alt" id="rst">Đặt lại</button>'; numify(box); syncInsp();
  box.oninput = e => {
    const k = e.target.dataset.k; if (!k) return;
    p[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'range' ? +e.target.value : e.target.value; syncInsp();
    selSet.forEach(o => { if (o !== c && o.type === c.type && o.p) o.p[k] = p[k]; });
  };
  $('rst').onclick = () => { Object.assign(p, DEF); syncInsp(); commit(); };
}
function syncInsp() {
  if (!sel) return;
  $('insp').querySelectorAll('[data-k]').forEach(el => {
    const v = sel.p[el.dataset.k];
    el.type === 'checkbox' ? el.checked = v : el.value = v;
    if (el.type === 'range' && el._num && document.activeElement !== el._num) el._num.value = +(+v).toFixed(3);
  });
}
let drag = null;
cv.onpointerdown = e => { if (sel && sel.type !== 'audio') { drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, on: false }; cv.setPointerCapture(e.pointerId); } };
cv.onpointermove = e => {
  if (!drag) return; const k = W / cv.clientWidth;
  if (!drag.on) { if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 5) return; drag.on = true; drag.x = e.clientX; drag.y = e.clientY; return; }
  sel.p.x += (e.clientX - drag.x) * k; sel.p.y += (e.clientY - drag.y) * k; drag.x = e.clientX; drag.y = e.clientY; syncInsp();
};
cv.onpointerup = () => { if (drag && drag.on) commit(); drag = null; };
cv.onwheel = e => {
  if (!sel || sel.type === 'audio') return; e.preventDefault();
  sel.p.scale = Math.max(.1, Math.min(4, sel.p.scale * (e.deltaY < 0 ? 1.05 : .95))); syncInsp(); clearTimeout(wt); wt = setTimeout(commit, 400);
};

/* ---- Vẽ ---- */
function drawClip(c) {
  const el = c.el, p = c.p, w = el.videoWidth || el.naturalWidth, h = el.videoHeight || el.naturalHeight; if (!w) return;
  const s = (p.fit === 'cover' ? Math.max : Math.min)(W / w, H / h) * p.scale;
  let a = p.opacity; if (p.fade > 0) a *= Math.max(0, Math.min(1, (t - c.start) / p.fade, (c.start + c.dur - t) / p.fade));
  const fl = [p.brightness != 1 && `brightness(${p.brightness})`, p.contrast != 1 && `contrast(${p.contrast})`, p.saturate != 1 && `saturate(${p.saturate})`,
    p.hue != 0 && `hue-rotate(${p.hue}deg)`, p.blur > 0 && `blur(${p.blur * SC}px)`, p.gray > 0 && `grayscale(${p.gray})`, p.sepia > 0 && `sepia(${p.sepia})`].filter(Boolean).join(' ');
  g.save(); g.globalAlpha = a; g.globalCompositeOperation = p.blend; g.filter = fl || 'none';
  g.translate(W / 2 + p.x, H / 2 + p.y); g.rotate(p.rot * Math.PI / 180); g.scale(p.flip ? -1 : 1, 1);
  g.drawImage(el, -w * s / 2, -h * s / 2, w * s, h * s);
  if (c === sel && !recording) { g.filter = 'none'; g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.strokeStyle = '#7c5cff'; g.lineWidth = 3; g.setLineDash([10, 8]); g.strokeRect(-w * s / 2, -h * s / 2, w * s, h * s); }
  g.restore();
}
function drawScene() {
  const I = api.I; g.setTransform(SC, 0, 0, SC, 0, 0); api.S = SC;
  g.fillStyle = '#05050a'; g.fillRect(0, 0, W, H);
  const vis = clips.filter(c => (c.type === 'image' || c.type === 'video') && !c.hidden && !TS[c.track].hide && t >= c.start && t < c.start + c.dur).sort((a, b) => b.track - a.track);
  const baseTop = vis.filter(c => !c.p.above).pop(), tgt = (baseTop && palOf(baseTop)) || [rgb($('c1').value), rgb($('c2').value), rgb($('c1').value)];
  if (!api.palC) api.palC = tgt.map(c => c.slice()); else api.palC.forEach((c, i) => { for (let k = 0; k < 3; k++) c[k] += (tgt[i][k] - c[k]) * .12; });
  api.pal = api.palC.map(hex);
  if ((api._pf = (api._pf || 0) + 1) % 8 === 0) { const bar = $('palbar'); if (bar) [...bar.children].forEach((e, i) => { e.style.background = api.pal[i]; }); }
  g.save();
  if ($('react').checked) {
    const sh = api.beat * 8 * I; g.translate(W / 2 + (Math.random() - .5) * sh, H / 2 + (Math.random() - .5) * sh);
    const s = 1 + api.bass * .05 * I; g.scale(s, s); g.translate(-W / 2, -H / 2);
  }
  pfTransform();   // Beat Zoom / Camera Shake / Rotation: cộng thêm vào cùng nhóm biến đổi với "Nền zoom/rung"
  if (!vis.some(c => !c.p.above)) {
    const gr = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, H);
    gr.addColorStop(0, `rgba(${api.rgb1()},${.25 + api.bass * .3 * I})`); gr.addColorStop(1, '#05050a'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  }
  vis.filter(c => !c.p.above).forEach(drawClip);
  g.restore();
  pfPost();   // Glow / Radial Zoom Blur / RGB Split / Glitch (xử lý ảnh nền đã vẽ xong)
  for (const c of clips.filter(c => c.type === 'fx' && !c.tr && c.p.on && !TS[c.track].hide && t >= c.start && t < c.start + c.dur).sort((a, b) => b.track - a.track)) {
    const ef = effects.find(e => e.id === c.fx); if (!ef) continue;
    api.state = c.st; g.save(); g.shadowBlur = 0;
    const I0 = api.I; api.I = I0 * (c.p.sens ?? 1); g.globalCompositeOperation = c.p.blend || 'source-over';
    if (!ef.noTransform) { g.translate(W / 2 + c.p.x, H / 2 + c.p.y); g.scale(c.p.scale, c.p.scale); g.translate(-W / 2, -H / 2); }
    try { ef.draw(g, api, c.params); } catch (e) { $('st').textContent = `Lỗi hiệu ứng "${ef.name}": ${e.message}`; }
    api.I = I0; g.restore();
  }
  vis.filter(c => c.p.above).forEach(drawClip);
  for (const c of clips.filter(c => c.type === 'text' && !c.hidden && !TS[c.track].hide && t >= c.start && t < c.start + c.dur)) drawText(c);
  for (const c of clips.filter(c => c.type === 'intro' && !c.hidden && !TS[c.track].hide && t >= c.start && t < c.start + c.dur).sort((a, b) => b.track - a.track)) drawIntroClip(c);   // intro đè lên hình ảnh video
  for (const c of clips.filter(c => c.type === 'fx' && c.tr && c.p.on && !TS[c.track].hide && t >= c.start && t < c.start + c.dur)) {
    const ef = effects.find(e => e.id === c.fx); if (!ef) continue;
    api.u = (t - c.start) / c.dur; api.state = c.st; g.save(); g.shadowBlur = 0;
    try { ef.draw(g, api, c.params); } catch (e) { $('st').textContent = `Lỗi chuyển cảnh "${ef.name}": ${e.message}`; }
    g.restore();
  }
  pfFlash();
  g.fillStyle = `rgba(255,255,255,${api.beat * .12 * I})`; g.fillRect(0, 0, W, H);
  const tt = $('ttl').value;
  if (tt) { const m = Math.min(W, H); g.font = `700 ${m * .06}px system-ui,sans-serif`; g.textAlign = 'center'; g.fillStyle = '#fff'; g.shadowColor = '#000'; g.shadowBlur = 12; g.fillText(tt, W / 2, m * .1); g.shadowBlur = 0; }
}
function metrics(dt = 1 / 60) {   // từ phổ api.F -> bass / mid / hi / nhịp
  if (set.sens !== 1) for (let i = 0; i < 1024; i++) api.F[i] = Math.min(255, api.F[i] * set.sens);
  const rb = api.avg(0, 10);
  api.bass = api.bass * .6 + rb * .4; api.mid = api.mid * .6 + api.avg(10, 100) * .4; api.hi = api.hi * .6 + api.avg(100, 400) * .4;
  if (rb > set.beat && rb > avgB * 1.25 && api.T - lastBeat > .2) { api.beat = 1; lastBeat = api.T; }
  avgB = avgB * .95 + rb * .05; api.beat *= .9;
  pfUpdate(dt);
}
function loop(ts) {
  requestAnimationFrame(loop);
  if (offline) return;   // đang dựng từng khung hình để xuất: không vẽ theo thời gian thực
  const dt = Math.min(.1, (ts - last) / 1000); last = ts;
  if (playing) {
    t += dt;
    if (t >= total()) { t = total(); pause(); if (recording && rec && rec.state !== 'inactive') rec.stop(); } else sync(false);
    const tl = $('tl'); if (X(t) > tl.scrollLeft + tl.clientWidth - 30) tl.scrollLeft = X(t) - 80;
  }
  $('tm').textContent = fmt(t) + ' / ' + fmt(total()); phPos();
  api.T = ts / 1000; api.I = $('int').value / 100;
  if (an) { an.getByteFrequencyData(api.F); an.getByteTimeDomainData(api.D); } else { api.F.fill(0); api.D.fill(128); }
  metrics(dt);
  drawScene();
}
requestAnimationFrame(loop);

/* ---- Xuất MP4 / MP3 / WebM ----
   Việc dựng chạy NỀN trong một khung ẩn (iframe) của chính app: trang chính vẫn dùng bình thường để làm dự án tiếp,
   và vì dựng theo từng khung hình (không phụ thuộc requestAnimationFrame / setTimeout) nên chuyển tab cũng không bị chậm. */
const xopts = () => ({ fmt: $('xfmt').value, q: $('xq').value, fps: +$('xfps').value, mult: +$('xmult').value, ab: +$('xab').value, ts: $('xts').checked, tsms: $('xtsms').checked });
const vbr = o => ({ 720: 5, 1080: 10, 1440: 18, 2160: 40 }[o.q]) * 1e6 * (o.fps > 45 ? 1.5 : 1) * o.mult;
function outSize(q) {   // q = cạnh ngắn của khung (720 / 1080 / 1440 / 2160), giữ đúng tỷ lệ khung đang chọn
  const sz = +q, ra = W / H; let w, h;
  if (W >= H) { h = sz; w = Math.round(sz * ra); } else { w = sz; h = Math.round(sz / ra); }
  return [w + w % 2, h + h % 2];
}
function xinfo() {
  const o = xopts(), dur = total(); $('xvid').style.display = o.fmt === 'mp3' ? 'none' : '';
  if (o.fmt === 'mp3') { $('xinfo').textContent = `MP3 ${o.ab} kbps · ≈ ${(o.ab * 1000 * dur / 8 / 1e6).toFixed(1)} MB`; return; }
  const [w, h] = outSize(o.q), mb = (vbr(o) + o.ab * 1000) * dur / 8 / 1e6;
  $('xinfo').textContent = `${w}×${h} @${o.fps}fps · video ≈ ${(vbr(o) / 1e6).toFixed(0)} Mbps · file ≈ ${mb.toFixed(0)} MB` + (o.fmt === 'webm' ? ' · ghi thời gian thực, máy yếu có thể giật ở 2K/4K' : '');
}
['xfmt', 'xq', 'xfps', 'xmult', 'xab'].forEach(id => $(id).onchange = xinfo);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const yc = new MessageChannel(), yq = []; yc.port1.onmessage = () => { const f = yq.shift(); if (f) f(); };
const yieldNow = () => new Promise(r => { yq.push(r); yc.port2.postMessage(0); });   // nhường luồng, không bị trình duyệt hạn chế như setTimeout khi tab ở nền
const waitQ = enc => new Promise(r => enc.addEventListener('dequeue', r, { once: true }));
function rep(v, m) { if (JOB) parent.postMessage({ type: 'progress', v, m }, '*'); }
const prog = v => rep(v), msg = m => rep(undefined, m);
/* Trộn toàn bộ âm thanh (nhạc + tiếng video) thành một track, nhanh hơn thời gian thực */
async function mixAudio(rate, dur) {
  const oc = new OfflineAudioContext(2, Math.max(1, Math.ceil(dur * rate)), rate), cache = new Map();
  for (const c of clips) {
    if ((c.type !== 'audio' && c.type !== 'video') || silent(c)) continue;
    let buf = cache.get(c.url);
    if (buf === undefined) { try { buf = await oc.decodeAudioData(await (await fetch(c.url)).arrayBuffer()); } catch (e) { buf = null; } cache.set(c.url, buf); }
    if (!buf) continue;
    const s = oc.createBufferSource(), gn = oc.createGain(); s.buffer = buf; gn.gain.value = c.p.vol; s.connect(gn); gn.connect(oc.destination);
    s.start(c.start, Math.min(c.off, Math.max(0, buf.duration - .01)), c.dur);
  }
  return oc.startRendering();
}
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { let x = re[i]; re[i] = re[j]; re[j] = x; x = im[i]; im[i] = im[j]; im[j] = x; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const a = i + k, b = a + len / 2, tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr; re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr; } }
  }
}
const FN = 2048, WIN = Float32Array.from({ length: FN }, (_, i) => .42 - .5 * Math.cos(2 * Math.PI * i / FN) + .08 * Math.cos(4 * Math.PI * i / FN)), PM = new Float32Array(FN / 2);
function specAt(buf, tt) {   // phổ + dạng sóng tại thời điểm tt, mô phỏng AnalyserNode để hiệu ứng phản ứng đúng nhạc khi dựng offline
  const L = buf.getChannelData(0), Rr = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L, st = Math.floor(tt * buf.sampleRate) - FN, re = new Float32Array(FN), im = new Float32Array(FN);
  for (let i = 0; i < FN; i++) { const k = st + i, v = k >= 0 && k < L.length ? (L[k] + Rr[k]) / 2 : 0; re[i] = v * WIN[i]; api.D[i] = Math.max(0, Math.min(255, 128 + v * 128)); }
  fft(re, im);
  for (let k = 0; k < FN / 2; k++) { PM[k] = set.smooth * PM[k] + (1 - set.smooth) * Math.hypot(re[k], im[k]) / FN; api.F[k] = Math.max(0, Math.min(255, Math.round(255 * (20 * Math.log10(PM[k] + 1e-12) + 100) / 70))); }
}
async function seekVideos(fps) {
  const jobs_ = [];
  for (const c of clips) {
    if (c.type !== 'video' || t < c.start || t >= c.start + c.dur) continue;
    const want = c.off + t - c.start; if (Math.abs(c.el.currentTime - want) <= .5 / fps && !c.el.seeking) continue;
    jobs_.push(new Promise(res => { const done = () => { c.el.removeEventListener('seeked', done); res(); }; c.el.addEventListener('seeked', done); c.el.currentTime = want; setTimeout(done, 4000); }));
  }
  await Promise.all(jobs_);
}
function resetFx() {
  clips.filter(c => c.type === 'fx').forEach(c => { c.st = {}; api.state = c.st; const ef = effects.find(e => e.id === c.fx); ef && ef.init && ef.init(api); });
  api.bass = api.mid = api.hi = api.beat = 0; avgB = 0; lastBeat = -1; PM.fill(0); api.palC = null; Object.assign(pfS, { bass: 0, mid: 0, high: 0, kick: 0, snare: 0, flash: 0, avgB: 0, avgH: 0, tk: -9, ts: -9, now: 0 });
}
async function prepare() {   // đợi font, ảnh, video sẵn sàng rồi mới dựng khung hình đầu tiên
  const fl = clips.filter(c => c.type === 'text').map(c => document.fonts.load(`${c.tx.bold ? 700 : 400} 40px "${c.tx.font}"`).catch(() => {}));
  const im = clips.filter(c => c.type === 'image').map(c => c.el.decode ? c.el.decode().catch(() => {}) : Promise.resolve());
  const vd = clips.filter(c => c.type === 'video' && c.el.readyState < 1).map(c => new Promise(r => { c.el.addEventListener('loadedmetadata', r, { once: true }); c.el.addEventListener('error', r, { once: true }); setTimeout(r, 8000); }));
  const ia = clips.filter(c => c.type === 'intro').map(c => { const so = songOf(c), A = so && analysisFor(so); return A ? A.p : null; }).filter(Boolean);   // phân tích beat bài hát đầu cho intro
  await Promise.all([...fl, ...im, ...vd, ...ia]); try { await document.fonts.ready; } catch (e) {}
}
async function exportMp3(o, dur) {
  if (!window.lamejs) throw new Error('Thiếu thư viện MP3 (libs/lame.min.js).');
  msg('Đang trộn âm thanh…'); const buf = await mixAudio(44100, dur), L = buf.getChannelData(0), Rr = buf.getChannelData(1);
  const enc = new lamejs.Mp3Encoder(2, 44100, o.ab), out = [], N = 1152;
  const i16 = a => { const x = new Int16Array(a.length); for (let i = 0; i < a.length; i++) x[i] = Math.max(-32768, Math.min(32767, a[i] * 32768)); return x; };
  for (let i = 0; i < L.length; i += N) {
    if (abortX) throw new Error('cancel');
    const d = enc.encodeBuffer(i16(L.subarray(i, i + N)), i16(Rr.subarray(i, i + N))); if (d.length) out.push(new Uint8Array(d));
    if ((i / N) % 300 === 0) { prog(i / L.length); msg(`Đang mã hóa MP3… ${Math.round(i / L.length * 100)}%`); await yieldNow(); }
  }
  const d = enc.flush(); if (d.length) out.push(new Uint8Array(d));
  return new Blob(out, { type: 'audio/mpeg' });
}
async function exportVideo(o, dur) {   // MP4 (H.264 + AAC) hoặc WebM (VP9 + Opus), dựng từng khung hình bằng WebCodecs
  const webm = o.fmt === 'webm', M = webm ? window.WebMMuxer : window.Mp4Muxer;
  if (!window.VideoEncoder || !M) throw new Error('Trình duyệt chưa hỗ trợ WebCodecs (dùng Chrome / Edge bản mới).');
  const [tw, th] = outSize(o.q), fps = o.fps, frames = Math.max(1, Math.ceil(dur * fps)), bitrate = Math.round(vbr(o));
  const vc = webm ? [['V_VP9', 'vp09.00.51.08'], ['V_VP9', 'vp09.00.41.08'], ['V_VP8', 'vp8']] : [['avc', 'avc1.640034'], ['avc', 'avc1.640033'], ['avc', 'avc1.640032'], ['avc', 'avc1.64002A'], ['avc', 'avc1.640028'], ['vp9', 'vp09.00.51.08']];
  const ac_ = webm ? [['A_OPUS', 'opus']] : [['aac', 'mp4a.40.2'], ['opus', 'opus']];
  let cfg = null, vname;
  for (const [n, codec] of vc) { try { const r = await VideoEncoder.isConfigSupported({ codec, width: tw, height: th, bitrate, framerate: fps }); if (r.supported) { cfg = r.config; vname = n; break; } } catch (e) {} }
  if (!cfg) throw new Error(`Trình duyệt không mã hóa được ${tw}×${th}. Hãy thử chất lượng thấp hơn.`);
  let acfg = null, aname;
  if (window.AudioEncoder) for (const [n, codec] of ac_) { try { const r = await AudioEncoder.isConfigSupported({ codec, sampleRate: 48000, numberOfChannels: 2, bitrate: o.ab * 1000 }); if (r.supported) { acfg = r.config; aname = n; break; } } catch (e) {} }
  msg('Đang chuẩn bị…'); await prepare(); msg('Đang trộn âm thanh…'); const mix = await mixAudio(48000, dur);
  const sink = await makeSink(M, webm ? 'webm' : 'mp4'); sinkAbort = sink.abort;
  const opt = { target: sink.target, video: { codec: vname, width: tw, height: th, frameRate: fps }, ...(acfg ? { audio: { codec: aname, numberOfChannels: 2, sampleRate: 48000 } } : {}) };
  if (!webm) opt.fastStart = sink.disk ? false : 'in-memory';   // ghi ra đĩa thì để moov ở cuối file, không cần giữ cả file trong RAM
  const muxer = new M.Muxer(opt); let err = null;
  if (acfg) {
    const aenc = new AudioEncoder({ output: (ch, meta) => muxer.addAudioChunk(ch, meta), error: e => { err = e; } }); aenc.configure(acfg);
    const L = mix.getChannelData(0), Rr = mix.getChannelData(1), CH = 4096;
    for (let i = 0; i < L.length; i += CH) {
      if (abortX) throw new Error('cancel'); if (err) throw err;
      const n = Math.min(CH, L.length - i), d = new Float32Array(n * 2); d.set(L.subarray(i, i + n), 0); d.set(Rr.subarray(i, i + n), n);
      const ad = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(i / 48000 * 1e6), data: d });
      aenc.encode(ad); ad.close(); while (aenc.encodeQueueSize > 24) await waitQ(aenc);
    }
    await aenc.flush(); aenc.close();
  }
  const venc = new VideoEncoder({ output: (ch, meta) => muxer.addVideoChunk(ch, meta), error: e => { err = e; } }); venc.configure(cfg);
  pfSR = 48000; SC = tw / W; api.S = SC; cv.width = tw; cv.height = th; resetFx(); api.I = $('int').value / 100;
  for (let i = 0; i < frames; i++) {
    if (abortX) throw new Error('cancel'); if (err) throw err;
    t = Math.min(i / fps, dur - 1e-6); api.T = i / fps; await seekVideos(fps); specAt(mix, t); metrics(1 / fps); drawScene();
    const vf = new VideoFrame(cv, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) });
    venc.encode(vf, { keyFrame: i % (fps * 2) === 0 }); vf.close();
    while (venc.encodeQueueSize > 6) await waitQ(venc);
    if (i % 2 === 0) { prog(i / frames); msg(`Đang dựng khung hình ${i + 1}/${frames} (${tw}×${th})…`); await yieldNow(); }
  }
  await venc.flush(); venc.close(); muxer.finalize();
  const out = await sink.finish(); sinkAbort = null; return out;
}
/* Nơi nhận file video: ưu tiên ghi thẳng ra đĩa (OPFS) để video dài không bị "Array buffer allocation failed"; không có thì giữ trong RAM như cũ */
let sinkAbort = null;
const TMP = 'viz-export-';
async function makeSink(M, ext) {
  const type = ext === 'webm' ? 'video/webm' : 'video/mp4';
  try {
    if (navigator.storage && navigator.storage.getDirectory && window.FileSystemWritableFileStream && M.FileSystemWritableFileStreamTarget) {
      const root = await navigator.storage.getDirectory();
      for await (const [n] of root.entries()) if (n.startsWith(TMP)) await root.removeEntry(n).catch(() => {});   // dọn file tạm sót lại từ lần xuất lỗi trước
      const name = TMP + Date.now() + '.' + ext, fh = await root.getFileHandle(name, { create: true }), ws = await fh.createWritable();
      return {
        disk: true, target: new M.FileSystemWritableFileStreamTarget(ws),
        finish: async () => { await ws.close(); const f = await fh.getFile(); return { blob: f, tmp: name }; },
        abort: async () => { try { await ws.abort(); } catch (e) {} try { await root.removeEntry(name); } catch (e) {} }
      };
    }
  } catch (e) { console.warn('Không ghi được ra đĩa, dùng RAM:', e); }
  const target = new M.ArrayBufferTarget();
  return { disk: false, target, finish: async () => ({ blob: new Blob([target.buffer], { type }) }), abort: async () => {} };
}
async function dropTmp(name) { try { if (name) await (await navigator.storage.getDirectory()).removeEntry(name); } catch (e) {} }
const XT = { mp4: ['video/mp4', '.mp4'], mp3: ['audio/mpeg', '.mp3'], webm: ['video/webm', '.webm'] };
async function pickTarget(f) {   // phải gọi ngay khi bấm nút (cần thao tác người dùng)
  try {
    if (set.ask && window.showSaveFilePicker) return await showSaveFilePicker({ suggestedName: fname() + XT[f][1], types: [{ description: f.toUpperCase(), accept: { [XT[f][0]]: [XT[f][1]] } }] });
    if (dirH && (await dirH.queryPermission({ mode: 'readwrite' })) !== 'granted') await dirH.requestPermission({ mode: 'readwrite' });
  } catch (e) { if (e.name === 'AbortError') return 'abort'; }
  return null;
}
/* --- Trong khung ẩn: nhận dự án + file từ trang chính, dựng, trả file về --- */
async function runJobFrame(m) {
  exporting = true; recording = true; abortX = false;
  try {
    for (const f of m.fonts || []) { try { const ff = new FontFace(f.name, await f.file.arrayBuffer()); await ff.load(); document.fonts.add(ff); } catch (e) {} }
    for (const f of m.plugins || []) await new Promise(res => { const s_ = document.createElement('script'); s_.src = URL.createObjectURL(f); s_.onload = s_.onerror = res; document.body.appendChild(s_); });
    const urls = {}; for (const k in m.media) { const u = URL.createObjectURL(m.media[k]); urls[k] = u; urlMeta.set(u, k); }
    applyProject(m.data, urls);
    const run = () => ({ mp4: exportVideo, webm: exportVideo, mp3: exportMp3 }[m.opts.fmt])(m.opts, total());
    const res = await (navigator.locks ? navigator.locks.request('viz-export-' + Date.now(), run) : run());   // giữ khóa để trình duyệt không "đóng băng" tab ở nền
    const blob = res instanceof Blob ? res : res.blob, tmp = res instanceof Blob ? null : res.tmp;
    parent.postMessage({ type: 'done', blob, tmp, ext: m.opts.fmt }, '*');
  } catch (e) { if (sinkAbort) { await sinkAbort(); sinkAbort = null; } parent.postMessage({ type: 'error', message: e.name === 'RangeError' || /allocation failed/i.test(e.message) ? 'Hết bộ nhớ khi xuất (' + e.message + '). Hãy thử chất lượng/độ phân giải thấp hơn, hoặc chia dự án thành nhiều phần.' : e.message }, '*'); }
}
/* --- Trang chính: hàng chờ xuất --- */
const jobs = [], pluginFiles = [], fontFilesLoaded = []; let jobBusy = false, jobSeq = 0;
function renderJobs() {
  const box = $('jobs'); box.style.display = jobs.length ? '' : 'none'; box.innerHTML = '';
  jobs.forEach(j => {
    const d = document.createElement('div'); d.className = 'job ' + j.state;
    d.innerHTML = `<div class="jt"><b>${esc(j.name)}</b><button class="alt" title="${j.state === 'run' || j.state === 'wait' ? 'Hủy xuất' : 'Đóng'}">✕</button></div><progress max="1" value="${j.v}"></progress><small class="mu">${esc(j.msg)}</small>`;
    d.querySelector('button').onclick = () => {
      if (j.state === 'run') { j.cancel && j.cancel(); return; }
      if (j.state === 'wait') j.state = 'cancel'; jobs.splice(jobs.indexOf(j), 1); renderJobs();
    };
    box.appendChild(d);
  });
}
async function enqueue(o, target, target2) {
  const data = projectData(), media = {};
  for (const u of new Set(clips.filter(c => c.url).map(c => c.url))) media[mkey(u)] = await (await fetch(u)).blob();   // chụp lại dự án ngay lúc này: sửa tiếp không ảnh hưởng file đang xuất
  const tsText = o.ts ? buildTimestamps(o.tsms) : null, first = o.ts ? songEntries()[0] : null;
  jobs.push({ id: ++jobSeq, o, target, target2, ts: tsText, tsName: tsFname(), tsWarn: first && first.start > .5 ? ' Lưu ý: mốc đầu tiên không phải 0:00 (YouTube cần bắt đầu từ 0:00).' : '', data, media, name: fname() + XT[o.fmt][1], v: 0, msg: 'Đang chờ đến lượt…', state: 'wait', plugins: pluginFiles.slice(), fonts: fontFilesLoaded.slice() });
  renderJobs(); pumpJobs();
}
async function pumpJobs() {
  if (jobBusy) return; const j = jobs.find(x => x.state === 'wait'); if (!j) return;
  jobBusy = true; j.state = 'run'; j.msg = 'Đang khởi động…'; renderJobs(); await runJob(j); jobBusy = false; renderJobs(); pumpJobs();
}
function runJob(j) {
  return new Promise(res => {
    const fr = document.createElement('iframe'), u = new URL(location.href); u.hash = ''; u.searchParams.set('job', '1');
    fr.style.cssText = 'position:fixed;left:-9999px;top:0;width:1280px;height:720px;border:0;visibility:hidden'; fr.src = u.toString();
    let ready = false; const boot = setTimeout(() => { if (!ready) fail('Không khởi tạo được tiến trình xuất nền.'); }, 20000);
    const finish = () => { clearTimeout(boot); removeEventListener('message', on); fr.remove(); j.cancel = null; j.data = j.media = null; renderJobs(); res(); };
    const fail = m => { j.state = m === 'cancel' ? 'cancel' : 'err'; j.msg = m === 'cancel' ? 'Đã hủy xuất.' : 'Lỗi: ' + m; finish(); };
    const on = async e => {
      if (e.source !== fr.contentWindow) return; const m = e.data || {};
      if (m.type === 'ready') { ready = true; fr.contentWindow.postMessage({ type: 'job', data: j.data, media: j.media, opts: j.o, plugins: j.plugins, fonts: j.fonts }, '*'); }
      else if (m.type === 'progress') { if (m.v !== undefined) j.v = m.v; if (m.m) j.msg = m.m; renderJobs(); }
      else if (m.type === 'done') {
        j.msg = 'Đang lưu file…'; j.v = 1; renderJobs(); let savedToDisk = false;
        try {
          savedToDisk = await saveBlob(m.blob, j.target, m.ext, j.name); j.state = 'done'; j.msg = 'Đã xong: ' + j.name;
          if (j.o.ts) { if (j.ts) { await saveBlob(new Blob([j.ts], { type: 'text/plain;charset=utf-8' }), j.target2, 'txt', j.tsName); j.msg += ' + ' + j.tsName + (j.tsWarn || ''); } else j.msg += ' (không có bài hát để ghi timestamps)'; }
        } catch (err) { j.state = 'err'; j.msg = 'Không lưu được: ' + err.message; }
        if (savedToDisk) await dropTmp(m.tmp);   // xóa file tạm trong bộ nhớ trình duyệt; nếu tải qua trình duyệt thì lần xuất sau sẽ tự dọn
        finish();
      } else if (m.type === 'error') fail(m.message);
    };
    addEventListener('message', on); j.cancel = () => { try { fr.contentWindow.postMessage({ type: 'cancel' }, '*'); } catch (e) {} };
    document.body.appendChild(fr);
  });
}
$('ex').onclick = () => {
  if (!clips.length) { $('st').textContent = 'Hãy thêm ít nhất một file vào timeline.'; return; }
  const can = { mp4: !!(window.VideoEncoder && window.Mp4Muxer), webm: !!(window.VideoEncoder && window.WebMMuxer), mp3: !!window.lamejs };
  ['mp4', 'webm', 'mp3'].forEach(k => { $('xfmt').querySelector(`[value=${k}]`).disabled = !can[k]; });
  if (!can[$('xfmt').value]) $('xfmt').value = ['mp4', 'webm', 'mp3'].find(k => can[k]) || 'mp3';
  $('xmsg').textContent = can.mp4 ? '' : 'Trình duyệt này chưa hỗ trợ WebCodecs nên không xuất được video (dùng Chrome / Edge bản mới). Vẫn có thể xuất MP3.';
  xinfo(); $('xdlg').showModal();
};
$('xgo').onclick = async () => {
  const o = xopts(), target = await pickTarget(o.fmt); if (target === 'abort') return;
  let target2 = null; if (o.ts && set.ask && window.showSaveFilePicker) { try { target2 = await showSaveFilePicker({ suggestedName: tsFname(), types: [{ description: 'Text', accept: { 'text/plain': ['.txt'] } }] }); } catch (e) { if (e.name === 'AbortError') return; } }
  $('xdlg').close(); $('st').textContent = 'Đã thêm vào hàng chờ xuất (góc dưới bên trái). Bạn có thể tiếp tục làm việc.';
  enqueue(o, target, target2).catch(e => { $('st').textContent = 'Không thêm được vào hàng chờ xuất: ' + e.message; });
};
$('xclose').onclick = () => $('xdlg').close();
/* ---- Khung hình + tab ---- */
function setRatio(k) {
  if (recording) return;
  [W, H] = RATIOS[k]; curRatio = k; cv.width = W; cv.height = H; api.W = W; api.H = H;
  clips.filter(c => c.type === 'fx').forEach(c => { c.st = {}; api.state = c.st; const ef = effects.find(e => e.id === c.fx); ef && ef.init && ef.init(api); });
  fit();
  document.querySelectorAll('[data-r]').forEach(b => b.classList.toggle('on', b.dataset.r === k)); markDirty();
}
function fit() {
  const b = cv.parentElement.getBoundingClientRect(), k = Math.min((b.width - 28) / W, (b.height - 12) / H);
  if (k > 0) { cv.style.width = W * k + 'px'; cv.style.height = H * k + 'px'; }
}
new ResizeObserver(fit).observe(cv.parentElement); addEventListener('resize', fit); fit();
document.querySelectorAll('[data-r]').forEach(b => b.onclick = () => setRatio(b.dataset.r));
document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => {
  document.querySelectorAll('[data-tab]').forEach(x => x.classList.toggle('on', x === b));
  document.querySelectorAll('.tabp').forEach(p => p.hidden = p.id !== 'tab-' + b.dataset.tab);
});
/* ---- Tên bài hát (lấy từ tên file ảnh) hiện dưới dạng chữ trên video ---- */
const songTitle = n => n.replace(/\.[^.]+$/, '').replace(/_+/g, ' ').replace(/\s+/g, ' ').trim();
function addSongTitle(im) {
  const m = Math.min(W, H), text = songTitle(im.name); let size = Math.round(m * .085);
  size = Math.max(28, Math.min(size, Math.floor(W * .9 / (Math.max(8, text.length) * .56))));
  const tx = { ...TXDEF, text, font: 'Be Vietnam Pro', bold: true, size, color: '#ffffff', sw: Math.max(3, Math.round(m * .007)), sc: '#000000', glow: 0 };
  const c = makeText({ start: im.start, dur: im.dur, tx, of: im.gid, ls: im.start, ld: im.dur, p: { ...DEF, y: Math.round(H * .34) } }); c.track = 1; return c;
}
function syncTitles() {   // tên bài hát luôn bám theo ảnh: dời ảnh / đổi độ dài ảnh thì tên bài hát đi theo (giữ nguyên chỉnh tay của bạn)
  const byG = new Map(clips.filter(c => c.gid).map(c => [c.gid, c]));
  clips.forEach(tc => {
    if (tc.type !== 'text' || !tc.of) return; const im = byG.get(tc.of); if (!im) return;
    if (tc.ls === undefined) { tc.ls = im.start; tc.ld = im.dur; return; }
    const ds = im.start - tc.ls, dd = im.dur - tc.ld;
    if (Math.abs(ds) > 1e-6) tc.start += ds; if (Math.abs(dd) > 1e-6) tc.dur = Math.max(.2, tc.dur + dd);
    tc.ls = im.start; tc.ld = im.dur;
  });
}
function addTitlesForImages() {
  let n = 0; clips.filter(c => c.type === 'image' && !clips.some(x => x.type === 'text' && x.of === c.gid)).forEach(im => { clips.push(addSongTitle(im)); n++; });
  if (n) { renderTL(); commit(); } $('st').textContent = n ? `Đã thêm ${n} tên bài hát từ tên file ảnh.` : 'Ảnh nào cũng đã có tên bài hát.';
}
function removeAllTitles() {
  const n = clips.filter(c => c.of).length; if (!n) { $('st').textContent = 'Không có tên bài hát nào để xóa.'; return; }
  clips = clips.filter(c => !c.of); selSet.clear(); sel = null; renderInsp(); renderTL(); commit(); $('st').textContent = `Đã xóa ${n} tên bài hát.`;
}
/* ---- Timestamps.txt: tên bài hát + thời điểm bắt đầu (lấy đúng từ vị trí clip trên timeline) ---- */
function songEntries() {
  const imgs = clips.filter(c => c.type === 'image'), out = [], auds = clips.filter(c => c.type === 'audio' && !silent(c)).sort((a, b) => a.start - b.start); let prev = null;
  const tOf = im => im && clips.find(c => c.type === 'text' && c.of === im.gid);
  for (const a of auds) {
    if (prev && prev.url === a.url && Math.abs(a.start - (prev.start + prev.dur)) < .05 && Math.abs(a.off - (prev.off + prev.dur)) < .05) { prev = a; continue; }   // bài hát bị cắt đôi: chỉ ghi một lần
    prev = a; const im = imgs.find(i => nameKey(i.name) === nameKey(a.name)), tt = tOf(im);
    out.push({ start: a.start, name: ((tt && tt.tx.text) || songTitle(a.name)).replace(/\s*\n\s*/g, ' ').trim() });
  }
  clips.filter(c => c.type === 'text' && c.of).forEach(tc => {   // ảnh có tên bài hát nhưng không có file nhạc cùng tên
    const im = imgs.find(i => i.gid === tc.of); if (!im || auds.some(a => nameKey(a.name) === nameKey(im.name))) return;
    out.push({ start: im.start, name: tc.tx.text.replace(/\s*\n\s*/g, ' ').trim() });
  });
  return out.filter(e => e.name).sort((x, y) => x.start - y.start);
}
function fmtTs(sec, ms) {
  const v = ms ? Math.round(sec * 1000) / 1000 : Math.round(sec), h = Math.floor(v / 3600), m = Math.floor(v % 3600 / 60), s = v % 60, p2 = n => String(n).padStart(2, '0');
  const ss = ms ? p2(Math.floor(s)) + '.' + String(Math.round((s % 1) * 1000)).padStart(3, '0') : p2(s);
  return h ? `${h}:${p2(m)}:${ss}` : `${m}:${ss}`;
}
const buildTimestamps = ms => { const e = songEntries(); return e.length ? e.map(x => `${fmtTs(x.start, ms)} ${x.name}`).join('\n') + '\n' : ''; };
const tsFname = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return ((set.tsName || 'Timestamps').replace('{date}', `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`).replace('{time}', p(d.getHours()) + p(d.getMinutes())).replace('{ratio}', curRatio.replace(':', 'x')).replace(/[\\/:*?"<>|]/g, '_')) + '.txt'; };
/* ---- PHONK / FUNK EFFECTS: hiệu ứng toàn video, phản ứng theo 3 dải tần của AnalyserNode hiện có ----
   Bass 20-150 Hz điều khiển Beat Zoom / Camera Shake / Radial Blur; Mid 150-2000 Hz điều khiển Rotation / Glitch; High 2000-12000 Hz điều khiển Flash / Glow.
   Dùng chung vòng lặp requestAnimationFrame và AudioContext sẵn có (không tạo thêm). Tắt công tắc = không vẽ gì thêm = hình về nguyên trạng. */
const PFDEF = {
  zoom: { on: false, v: 50 }, shake: { on: false, v: 50, mode: 'Vừa' }, rgb: { on: false, v: 50 }, radial: { on: false, v: 50 },
  flash: { on: false, v: 50, dur: 120 }, glitch: { on: false, v: 50 }, rot: { on: false, v: 40, spd: 1 }, glow: { on: false, v: 50, br: 60 }
};
const PFINFO = [
  { k: 'zoom', name: 'Beat Zoom', desc: 'Phóng to / thu nhỏ theo nhịp Bass', vl: 'Cường độ zoom' },
  { k: 'shake', name: 'Camera Shake', desc: 'Rung hình theo Bass + Kick', vl: 'Cường độ rung', mode: true },
  { k: 'rgb', name: 'RGB Split', desc: 'Tách viền đỏ / xanh lá / xanh dương khi nhạc đập mạnh', vl: 'Độ tách màu' },
  { k: 'radial', name: 'Radial Zoom Blur', desc: 'Nhòe tỏa tâm, mạnh dần theo Bass', vl: 'Cường độ blur' },
  { k: 'flash', name: 'Flash', desc: 'Lóe sáng trắng theo Kick + Snare', vl: 'Độ sáng', extra: [{ key: 'dur', label: 'Thời gian flash (ms)', min: 40, max: 400, step: 10 }] },
  { k: 'glitch', name: 'Glitch', desc: 'Nhiễu, giật, méo hình theo Mid', vl: 'Cường độ glitch' },
  { k: 'rot', name: 'Rotation', desc: 'Xoay hình nhẹ theo nhịp Mid', vl: 'Góc xoay', extra: [{ key: 'spd', label: 'Tốc độ xoay', min: .2, max: 3, step: .1 }] },
  { k: 'glow', name: 'Glow', desc: 'Phát sáng xung quanh hình theo High', vl: 'Cường độ glow', extra: [{ key: 'br', label: 'Độ sáng', min: 0, max: 100, step: 1 }] }
];
const SHAKE_MODES = { 'Nhẹ': .4, 'Vừa': 1, 'Mạnh': 1.9 };
const cloneO = o => JSON.parse(JSON.stringify(o));
const mergePF = src => { const o = cloneO(PFDEF); if (src) for (const k in o) if (src[k]) Object.assign(o[k], src[k]); return o; };
let pf = mergePF(set.pf), pfSR = 0;
const pfS = { bass: 0, mid: 0, high: 0, kick: 0, snare: 0, flash: 0, avgB: 0, avgH: 0, tk: -9, ts: -9, now: 0, fr: 0 };
function pfUpdate(dt) {   // phân tích 3 dải tần + làm mượt + bắt nhịp Kick / Snare
  const bh = (pfSR || (ac ? ac.sampleRate : 48000)) / 2048, F = api.F, S = pfS;
  const band = (a, b) => { const i0 = Math.max(1, Math.round(a / bh)), i1 = Math.min(1023, Math.max(i0 + 1, Math.round(b / bh))); let sum = 0; for (let i = i0; i < i1; i++) sum += F[i]; return sum / (i1 - i0) / 255; };
  const raw = [band(20, 150), band(150, 2000), band(2000, 12000)], loud = raw[0] * .5 + raw[1] * .3 + raw[2] * .2; S.now += dt;
  const gate = (x, gt) => loud < .06 ? 0 : cl((x - gt) / (.9 - gt));   // cổng: âm thanh nhỏ thì không kích hoạt
  const lv = [gate(raw[0], .32), gate(raw[1], .28), gate(raw[2], .22)], sm = (c, tg) => c + (tg - c) * (1 - Math.exp(-dt / (tg > c ? .03 : .15)));
  S.bass = sm(S.bass, lv[0]); S.mid = sm(S.mid, lv[1]); S.high = sm(S.high, lv[2]);
  const sn = Math.max(lv[1] * .8, lv[2]);
  if (lv[0] > .25 && lv[0] > S.avgB * 1.35 + .05 && S.now - S.tk > .11) { S.kick = 1; S.flash = 1; S.tk = S.now; }
  if (sn > .25 && sn > S.avgH * 1.35 + .05 && S.now - S.ts > .11) { S.snare = 1; S.flash = 1; S.ts = S.now; }
  S.avgB += (lv[0] - S.avgB) * (1 - Math.exp(-dt / .35)); S.avgH += (sn - S.avgH) * (1 - Math.exp(-dt / .35));
  S.kick = Math.max(0, S.kick - dt / .16); S.snare = Math.max(0, S.snare - dt / .14); S.flash = Math.max(0, S.flash - dt * 1000 / Math.max(30, pf.flash.dur));
  if (!JOB && ++S.fr % 4 === 0) { const m = [S.bass, S.mid, S.high]; ['pfmB', 'pfmM', 'pfmH'].forEach((id, i) => { const e = $(id); if (e) e.style.width = Math.round(m[i] * 100) + '%'; }); }
}
const nz = (k) => Math.sin(api.T * (90 + k * 17) + k * 1.7) * .6 + Math.sin(api.T * (140 + k * 11) + k * 3.1) * .4;   // nhiễu mượt ~15-25 Hz cho camera shake
function pfTransform() {   // Beat Zoom + Camera Shake + Rotation gộp thành MỘT phép biến đổi quanh tâm khung
  const P = pf, S = pfS; if (!(P.zoom.on || P.shake.on || P.rot.on)) return;
  let sc = 1, dx = 0, dy = 0, rot = 0;
  if (P.zoom.on) sc *= 1 + P.zoom.v / 100 * .2 * cl(S.bass * .65 + S.kick * .5);
  if (P.shake.on) {
    const m = SHAKE_MODES[P.shake.mode] || 1, e = cl(S.bass * .5 + S.kick * .8), a = P.shake.v / 100 * .035 * W * m * e;
    dx = nz(1) * a; dy = nz(2) * a * .8; rot += nz(3) * .006 * m * e * P.shake.v / 100; sc *= 1 + 2.2 * Math.max(Math.abs(dx) / W, Math.abs(dy) / H);
  }
  if (P.rot.on) {
    const ang = P.rot.v / 100 * 10 * Math.PI / 180 * Math.sin(api.T * P.rot.spd * 2.2) * cl(S.mid * .85 + S.snare * .15); rot += ang;   // chỉ xoay khi có năng lượng Mid; im lặng = đứng yên
    sc *= Math.cos(Math.abs(ang)) + Math.sin(Math.abs(ang)) * Math.max(W / H, H / W);   // phóng nhẹ để không lộ góc đen
  }
  g.translate(W / 2 + dx, H / 2 + dy); g.rotate(rot); g.scale(sc, sc); g.translate(-W / 2, -H / 2);
}
const pfTmp = document.createElement('canvas'), pfCh = document.createElement('canvas'), pfSm = document.createElement('canvas');
function pfSnap() { if (pfTmp.width !== cv.width || pfTmp.height !== cv.height) { pfTmp.width = cv.width; pfTmp.height = cv.height; } const x = pfTmp.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.drawImage(cv, 0, 0); return pfTmp; }
function pfPost() {
  const P = pf, S = pfS; if (!(P.glow.on || P.radial.on || P.rgb.on || P.glitch.on)) return;
  g.save(); g.shadowBlur = 0; g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  if (P.glow.on && S.high > .03) {   // bloom: ảnh thu nhỏ + làm mờ rồi cộng sáng chồng lên
    const c = pfSnap(), sw = Math.max(64, Math.round(cv.width / 4)), sh = Math.max(36, Math.round(cv.height / 4)); pfSm.width = sw; pfSm.height = sh;
    const x = pfSm.getContext('2d'); x.filter = `blur(${3 * SC}px)`; x.drawImage(c, 0, 0, sw, sh); x.filter = 'none';
    const k = P.glow.v / 100 * (.25 + .75 * S.high) * (.4 + P.glow.br / 100 * 1.2) * 1.6;
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = Math.min(1, k); g.drawImage(pfSm, 0, 0, W, H);
    if (k > 1) { g.globalAlpha = Math.min(1, k - 1); g.drawImage(pfSm, 0, 0, W, H); }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }
  if (P.radial.on && S.bass > .03) {
    const c = pfSnap(), n = 8, amt = P.radial.v / 100 * .16 * S.bass;
    for (let i = 0; i < n; i++) { const z = 1 + amt * i / n; g.globalAlpha = 1 / (i + 1); g.save(); g.translate(W / 2, H / 2); g.scale(z, z); g.translate(-W / 2, -H / 2); g.drawImage(c, 0, 0, W, H); g.restore(); }
    g.globalAlpha = 1;
  }
  if (P.rgb.on) {
    const e = cl(Math.max(S.kick, S.snare) * .9 + S.high * .25);
    if (e > .03) {
      const c = pfSnap(), d = P.rgb.v / 100 * .022 * W * e; if (pfCh.width !== c.width || pfCh.height !== c.height) { pfCh.width = c.width; pfCh.height = c.height; }
      const x = pfCh.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'lighter';
      [['#f00', -d, -d * .25], ['#0f0', 0, 0], ['#00f', d, d * .25]].forEach(([col, ox, oy]) => {
        x.globalCompositeOperation = 'source-over'; x.drawImage(c, 0, 0); x.globalCompositeOperation = 'multiply'; x.fillStyle = col; x.fillRect(0, 0, pfCh.width, pfCh.height); g.drawImage(pfCh, ox, oy, W, H);
      });
      g.globalCompositeOperation = 'source-over';
    }
  }
  if (P.glitch.on) {
    const e = cl(S.mid * .8 + S.snare * .5);
    if (e > .12) {
      const c = pfSnap(), q = cv.width / W, n = 3 + Math.floor(e * 9), amp = P.glitch.v / 100 * .07 * W * e;
      for (let i = 0; i < n; i++) { const y = Math.random() * H, h = 6 + Math.random() * H * .07; g.drawImage(c, 0, y * q, c.width, h * q, (Math.random() - .5) * 2 * amp, y, W, h); }
      if (e > .55 && Math.random() < .4) { g.globalAlpha = .25; g.fillStyle = Math.random() < .5 ? '#ff0040' : '#00e5ff'; g.fillRect(0, Math.random() * H, W, 4 + Math.random() * 18); g.globalAlpha = 1; }
    }
  }
  g.restore();
}
function pfFlash() {   // lóe trắng phủ toàn khung, mờ dần trong khoảng "Thời gian flash"
  if (!pf.flash.on || pfS.flash < .01) return;
  g.fillStyle = `rgba(255,255,255,${Math.min(1, pfS.flash * pf.flash.v / 100 * .9)})`; g.fillRect(0, 0, W, H);
}
function renderPF() {
  const box = $('pfbox'); if (!box) return;
  box.innerHTML = PFINFO.map(it => {
    const P = pf[it.k];
    return `<div class="pfc${P.on ? ' on' : ''}" data-pf="${it.k}">
      <div class="pfh"><label class="sw"><input type="checkbox" data-f="on" ${P.on ? 'checked' : ''}><i></i></label>
        <div class="pft"><b>${it.name}</b><small class="mu">${it.desc}</small></div><button class="alt pfr" title="Khôi phục thông số mặc định">↺ Reset</button></div>
      <label><span>${it.vl}</span><input type="range" data-f="v" min="0" max="100" step="1" value="${P.v}"></label>
      ${it.mode ? `<div class="seg">${Object.keys(SHAKE_MODES).map(m => `<button class="alt${P.mode === m ? ' on' : ''}" data-m="${m}">${m}</button>`).join('')}</div>` : ''}
      ${(it.extra || []).map(e => `<label><span>${e.label}</span><input type="range" data-f="${e.key}" min="${e.min}" max="${e.max}" step="${e.step}" value="${P[e.key]}"></label>`).join('')}
    </div>`;
  }).join('');
  numify(box);
}
function savePF() { set.pf = pf; saveSet(); markDirty(); }
$('pfbox').addEventListener('input', e => {
  const el = e.target, card = el.closest('.pfc'); if (!card || !el.dataset.f) return;
  const k = card.dataset.pf; pf[k][el.dataset.f] = el.type === 'checkbox' ? el.checked : +el.value;
  if (el.dataset.f === 'on') card.classList.toggle('on', el.checked); savePF();
});
$('pfbox').addEventListener('click', e => {
  const card = e.target.closest('.pfc'); if (!card) return; const k = card.dataset.pf;
  if (e.target.closest('.pfr')) { const d = PFDEF[k]; for (const f in d) if (f !== 'on') pf[k][f] = d[f]; renderPF(); savePF(); }
  else if (e.target.dataset.m) { pf[k].mode = e.target.dataset.m; card.querySelectorAll('[data-m]').forEach(b => b.classList.toggle('on', b === e.target)); savePF(); }
});
$('pfoff').onclick = () => { for (const k in pf) pf[k].on = false; renderPF(); savePF(); };
$('pfrst').onclick = () => { const on = {}; for (const k in pf) on[k] = pf[k].on; pf = mergePF(); for (const k in pf) pf[k].on = on[k]; renderPF(); savePF(); };

/* ---- Màu theo ảnh: lấy 3 màu chủ đạo của ảnh/khung video đang hiển thị ---- */
const hex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
function vivid(c) {   // đẩy màu lấy từ ảnh lên đủ rực và sáng để dùng cho hiệu ứng
  const [r, g_, b] = c.map(v => v / 255), mx = Math.max(r, g_, b), mn = Math.min(r, g_, b), d = mx - mn; let h = 0, l = (mx + mn) / 2, s = d ? (l > .5 ? d / (2 - mx - mn) : d / (mx + mn)) : 0;
  if (d) h = mx === r ? ((g_ - b) / d + (g_ < b ? 6 : 0)) : mx === g_ ? (b - r) / d + 2 : (r - g_) / d + 4;
  h /= 6; s = Math.max(s, .65); l = Math.max(.5, Math.min(.62, l));
  const q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q, f = t_ => { t_ = (t_ + 1) % 1; return t_ < 1 / 6 ? p + (q - p) * 6 * t_ : t_ < .5 ? q : t_ < 2 / 3 ? p + (q - p) * (2 / 3 - t_) * 6 : p; };
  return [f(h + 1 / 3), f(h), f(h - 1 / 3)].map(v => v * 255);
}
const palCv = document.createElement('canvas'); palCv.width = palCv.height = 48; const palG = palCv.getContext('2d', { willReadFrequently: true });
function extractPalette(el) {
  palG.drawImage(el, 0, 0, 48, 48); const d = palG.getImageData(0, 0, 48, 48).data, bins = Array.from({ length: 24 }, () => ({ w: 0, r: 0, g: 0, b: 0 }));
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g_ = d[i + 1], b = d[i + 2], mx = Math.max(r, g_, b), mn = Math.min(r, g_, b), v = mx / 255, s = mx ? (mx - mn) / mx : 0; if (v < .2 || s < .15) continue;
    const dd = mx - mn, h = mx === r ? ((g_ - b) / dd + 6) % 6 : mx === g_ ? (b - r) / dd + 2 : (r - g_) / dd + 4, B = bins[Math.floor(h * 4) % 24], w = s * v; B.w += w; B.r += r * w; B.g += g_ * w; B.b += b * w;
  }
  const picks = [];
  for (const b of bins.map((x, i) => ({ ...x, i })).filter(x => x.w > 0).sort((a, b) => b.w - a.w)) {
    if (picks.every(p => Math.min(Math.abs(p.i - b.i), 24 - Math.abs(p.i - b.i)) >= 3)) picks.push(b); if (picks.length === 3) break;
  }
  if (!picks.length) return [[255, 255, 255], [190, 190, 190], [120, 120, 120]];   // ảnh đen trắng / xám
  const cols = picks.map(p => vivid([p.r / p.w, p.g / p.w, p.b / p.w]));
  while (cols.length < 3) cols.push(cols[cols.length - 1].map(v => Math.min(255, v + 55)));
  return cols;
}
function palOf(c) {
  const el = c.el; if (!el || !(el.videoWidth || el.naturalWidth)) return null;
  if (c.type === 'image') { if (!c._pal) c._pal = extractPalette(el); return c._pal; }
  if (c._pal === undefined || Math.abs(t - (c._palT ?? -9)) > 1) { c._pal = extractPalette(el); c._palT = t; }
  return c._pal;
}
/* ---- Văn bản ---- */
const FONTS = ["Bebas Neue", "Anton", "Oswald", "Teko", "Staatliches", "Russo One", "Black Ops One", "Archivo Black", "Rubik Glitch", "Rubik Mono One", "Rubik Wet Paint", "Rubik Spray Paint", "Rubik Distressed", "Rubik Microbe", "Orbitron", "Audiowide", "Bungee", "Bungee Inline", "Monoton", "Press Start 2P", "Permanent Marker", "Rock Salt", "Special Elite", "Creepster", "Nosifer", "Metal Mania", "Pirata One", "UnifrakturCook", "New Rocker", "Eater", "Butcherman", "Faster One", "Righteous", "Saira Condensed", "Barlow Condensed", "Bowlby One", "Changa One", "Lilita One", "Passion One", "Bangers", "Chakra Petch", "Michroma", "Syncopate", "Major Mono Display", "Gruppo", "Londrina Solid", "Do Hyeon", "Black Han Sans", "Zen Dots", "Tourney", "Be Vietnam Pro"];
const TXDEF = { text: 'PHONK', font: 'Bebas Neue', size: 140, bold: false, italic: false, upper: false, color: '#ffffff', grad: false, color2: '#ff2a2a', sw: 0, sc: '#000000', glow: 0, gc: '#ff2a2a', align: 'Giữa', ls: 0, lh: 1.1, bg: false, bgc: '#000000', bga: .6, pad: 24, rad: 12, in: 'Không', out: 'Không', loop: 'Không', inD: .6, outD: .6, spd: 1, auto: false };
const PRESETS = [
  { id: 'p-red', name: 'Phonk Đỏ', tx: { text: 'PHONK', font: 'Bebas Neue', size: 180, sw: 8, sc: '#ff1a1a', glow: 35, gc: '#ff1a1a' } },
  { id: 'p-goth', name: 'Gothic', tx: { text: 'Memento', font: 'UnifrakturCook', size: 150, bold: true, glow: 25, gc: '#ffffff' } },
  { id: 'p-glitch', name: 'Glitch', tx: { text: 'GLITCH', font: 'Rubik Glitch', size: 150, color: '#00e5ff', glow: 25, gc: '#ff00aa' } },
  { id: 'p-neon', name: 'Neon', tx: { text: 'NEON', font: 'Audiowide', size: 140, glow: 45, gc: '#00ffd5' } },
  { id: 'p-graf', name: 'Graffiti', tx: { text: 'Drift', font: 'Permanent Marker', size: 150, color: '#ffd400', sw: 6, sc: '#000000' } },
  { id: 'p-horror', name: 'Kinh dị', tx: { text: 'NIGHTMARE', font: 'Creepster', size: 140, color: '#ff1a1a', glow: 20, gc: '#800000' } },
  { id: 'p-chrome', name: 'Chrome', tx: { text: 'CHROME', font: 'Anton', size: 170, grad: true, color2: '#8a8a8a', sw: 3, sc: '#111111' } },
  { id: 'p-pixel', name: 'Retro Pixel', tx: { text: 'PLAYER 1', font: 'Press Start 2P', size: 90, color: '#ff2a2a', sw: 5, sc: '#ffffff' } },
  { id: 'p-wave', name: 'Orbitron Hồng', tx: { text: 'DRIFT PHONK', font: 'Orbitron', size: 110, bold: true, color: '#ff2a6d', glow: 25, gc: '#ff2a6d' } },
  { id: 'p-music', name: 'Quân sự', tx: { text: 'BASS', font: 'Black Ops One', size: 170, sw: 4, sc: '#ff1a1a' } }
];
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = q => 1 - Math.pow(1 - q, 3);
const backOut = q => 1 + 2.70158 * Math.pow(q - 1, 3) + 1.70158 * Math.pow(q - 1, 2);
const elastic = q => q <= 0 ? 0 : q >= 1 ? 1 : Math.pow(2, -10 * q) * Math.sin((q * 10 - .75) * 2.0944) + 1;
const bounce = q => { const n = 7.5625, d = 2.75; if (q < 1 / d) return n * q * q; if (q < 2 / d) return n * (q -= 1.5 / d) * q + .75; if (q < 2.5 / d) return n * (q -= 2.25 / d) * q + .9375; return n * (q -= 2.625 / d) * q + .984375; };
const stg = (q, gl, sp = .6) => cl((q - gl.k / Math.max(1, gl.N) * sp) / (1 - sp));
/* Hiệu ứng Vào / Ra (q: 0 = ẩn → 1 = hiện đủ; hiệu ứng Ra dùng cùng bảng với q chạy ngược) */
const AN = {
  'Mờ dần': (m, q) => { m.al *= q; },
  'Trượt trái': (m, q, gl, F) => { m.bdx -= (1 - ease(q)) * F * 3; m.al *= q; },
  'Trượt phải': (m, q, gl, F) => { m.bdx += (1 - ease(q)) * F * 3; m.al *= q; },
  'Trượt lên': (m, q, gl, F) => { m.bdy += (1 - ease(q)) * F * 1.5; m.al *= q; },
  'Trượt xuống': (m, q, gl, F) => { m.bdy -= (1 - ease(q)) * F * 1.5; m.al *= q; },
  'Phóng to': (m, q) => { const s = .15 + .85 * ease(q); m.bsx *= s; m.bsy *= s; m.al *= q; },
  'Thu nhỏ': (m, q) => { const s = 1 + (1 - ease(q)) * 1.5; m.bsx *= s; m.bsy *= s; m.al *= q; },
  'Nảy (Pop)': (m, q) => { const s = backOut(q); m.bsx *= s; m.bsy *= s; m.al *= Math.min(1, q * 4); },
  'Đàn hồi': (m, q) => { const s = elastic(q); m.bsx *= s; m.bsy *= s; m.al *= Math.min(1, q * 4); },
  'Xoay vào': (m, q) => { m.brot -= (1 - ease(q)) * Math.PI * 2; const s = .3 + .7 * ease(q); m.bsx *= s; m.bsy *= s; m.al *= q; },
  'Lật (Flip)': (m, q) => { m.bsy *= Math.max(.02, Math.cos((1 - ease(q)) * Math.PI / 2)); m.al *= Math.min(1, q * 3); },
  'Nhòe (Blur)': (m, q, gl, F) => { m.bl += (1 - q) * F * .3; m.al *= q; },
  'Glitch': (m, q) => { m.gl += 1 - q; m.al *= q > .15 ? 1 : .4; m.bdx += (Math.random() - .5) * (1 - q) * 40; },
  'Rung vào': (m, q) => { m.bdx += Math.sin(q * 70) * (1 - q) * 40; m.al *= Math.min(1, q * 3); },
  'Dẻo (Jelly)': (m, q) => { const w = Math.sin(q * 22) * (1 - q) * .35; m.bsx *= 1 + w; m.bsy *= 1 - w; m.al *= Math.min(1, q * 4); },
  'Giãn chữ': (m, q, gl) => { m.dx += gl.x * (1 - ease(q)) * 1.2; m.al *= q; },
  'Máy đánh chữ': (m, q, gl) => { if (gl.k >= Math.ceil(q * gl.N - 1e-6)) m.al = 0; },
  'Quét phải': (m, q, gl) => { m.al *= cl((q * 1.4 - gl.rel) * 6); },
  'Quét trái': (m, q, gl) => { m.al *= cl((q * 1.4 - (1 - gl.rel)) * 6); },
  'Từng chữ bay lên': (m, q, gl, F) => { const s = stg(q, gl); m.dy += (1 - ease(s)) * F * .9; m.al *= s; },
  'Từng chữ rơi': (m, q, gl, F) => { const s = stg(q, gl); m.dy -= (1 - bounce(s)) * F * 1.6; m.al *= Math.min(1, s * 5); },
  'Từng chữ phóng to': (m, q, gl) => { const s = stg(q, gl), z = backOut(s); m.sx *= z; m.sy *= z; m.al *= Math.min(1, s * 4); },
  'Từng chữ xoay': (m, q, gl) => { const s = stg(q, gl); m.rot += (1 - ease(s)) * Math.PI; m.sx *= ease(s); m.sy *= ease(s); m.al *= s; }
};
/* Hiệu ứng Lặp (chạy liên tục, T = giây * tốc độ) */
const LP = {
  'Nhịp tim': m => { const s = 1 + .15 * Math.pow(Math.max(0, Math.sin(api.T * 7.5)), 6); m.bsx *= s; m.bsy *= s; },
  'Rung': (m, T) => { m.bdx += Math.sin(T * 53) * 8; m.bdy += Math.cos(T * 47) * 8; },
  'Lắc': (m, T) => { m.brot += Math.sin(T * 4) * .15; },
  'Sóng chữ': (m, T, gl, F) => { m.dy += Math.sin(T * 5 + gl.k * .6) * F * .15; },
  'Bồng bềnh': (m, T, gl, F) => { m.bdy += Math.sin(T * 2) * F * .12; },
  'Nhấp nháy': (m, T) => { if (Math.sin(T * 16) < -.2) m.al *= .15; },
  'Nhấp nháy neon': (m, T, gl) => { if (Math.sin(T * 9 + gl.k * 1.7) + Math.sin(T * 23 + gl.k) < -.9) m.al *= .25; },
  'Cầu vồng': (m, T, gl) => { m.hue = (T * 120 + gl.k * 18) % 360; },
  'Nhiễu (Glitch)': (m, T) => { if (Math.sin(T * 7) > .55 || Math.sin(T * 13.7) > .8) { m.gl += .8; m.bdx += (Math.random() - .5) * 30; } },
  'Xoay': (m, T) => { m.brot += T * 1.6; },
  'Dẻo': (m, T) => { const w = Math.sin(T * 6) * .12; m.bsx *= 1 + w; m.bsy *= 1 - w; },
  'Nảy': (m, T, gl, F) => { m.dy -= Math.abs(Math.sin(T * 5 + gl.k * .5)) * F * .25; },
  'Thở (zoom)': (m, T) => { const s = 1 + .08 * Math.sin(T * 2.5); m.bsx *= s; m.bsy *= s; },
  'Theo nhạc (Beat)': m => { const s = 1 + api.bass * .35 * api.I + api.beat * .15; m.bsx *= s; m.bsy *= s; },
  'Rung theo nhạc': m => { const k = api.beat * api.I * 30; m.bdx += (Math.random() - .5) * k; m.bdy += (Math.random() - .5) * k; },
  'Chữ nổi theo nhạc': (m, T, gl, F) => { m.dy -= api.F[(gl.k * 6 + 4) % 200] / 255 * F * .4 * api.I; }
};
const fontSeen = {};
const txName = x => (x.text || '').replace(/\s+/g, ' ').trim().slice(0, 28) || 'Văn bản';
function fontReady(f, bold) { const k = f + (bold ? 'b' : ''); if (!fontSeen[k]) { fontSeen[k] = 1; document.fonts.load(`${bold ? 700 : 400} 40px "${f}"`).catch(() => {}); } }
function makeText(o) {
  const c = { id: uid++, type: 'text', name: 'Văn bản', start: 0, dur: 3, off: 0, track: 1, p: { ...DEF }, tx: { ...TXDEF }, hidden: false, muted: false, ...o };
  c.name = txName(c.tx); pool.set(c.id, c); return c;
}
function addText(pid, at, row) {
  const pr = PRESETS.find(x => x.id === pid), c = makeText({ start: Math.max(0, at ?? t), tx: { ...TXDEF, ...(pr ? pr.tx : {}) } });
  c.track = place(c, row); clips.push(c); select(c); commit();
}
function drawText(c) {
  const tx = c.tx, p = c.p, F = tx.size; let str = tx.text || ''; if (tx.upper) str = str.toUpperCase();
  fontReady(tx.font, tx.bold);
  g.save(); g.globalAlpha = p.opacity; g.globalCompositeOperation = p.blend; g.filter = 'none';
  g.translate(W / 2 + p.x, H / 2 + p.y); g.rotate(p.rot * Math.PI / 180); g.scale(p.scale, p.scale);
  g.font = `${tx.italic ? 'italic ' : ''}${tx.bold ? 700 : 400} ${F}px "${tx.font}", "Be Vietnam Pro", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const rows = str.split('\n').map(ln => { const ch = [...ln], ws = ch.map(x => g.measureText(x).width + tx.ls); return { ch, ws, w: ws.reduce((a, b) => a + b, 0) - tx.ls }; });
  const maxW = Math.max(1, ...rows.map(r => r.w)), lh = F * tx.lh, totalH = rows.length * lh, gls = []; let k = 0;
  rows.forEach((r, li) => {
    let x = tx.align === 'Trái' ? -maxW / 2 : tx.align === 'Phải' ? maxW / 2 - r.w : -r.w / 2;
    r.ch.forEach((ch, ci) => { gls.push({ ch, k: k++, x: x + (r.ws[ci] - tx.ls) / 2, y: (li - (rows.length - 1) / 2) * lh }); x += r.ws[ci]; });
  });
  const N = gls.length, el = t - c.start, remain = c.start + c.dur - t, inD = Math.min(tx.inD, c.dur / 2), outD = Math.min(tx.outD, c.dur / 2);
  const qi = tx.in !== 'Không' && inD > 0 ? cl(el / inD) : 1, qo = tx.out !== 'Không' && outD > 0 ? cl(remain / outD) : 1, T = el * tx.spd;
  const ms = gls.map(gl => {
    gl.N = N; gl.rel = (gl.x + maxW / 2) / maxW;
    const m = { bdx: 0, bdy: 0, bsx: 1, bsy: 1, brot: 0, dx: 0, dy: 0, sx: 1, sy: 1, rot: 0, al: 1, bl: 0, gl: 0, hue: null };
    if (qi < 1 && AN[tx.in]) AN[tx.in](m, qi, gl, F);
    if (qo < 1 && AN[tx.out]) AN[tx.out](m, qo, gl, F);
    if (LP[tx.loop]) LP[tx.loop](m, T, gl, F);
    return m;
  });
  if (tx.bg && N) {
    const m0 = ms[0], al = Math.max(...ms.map(m => m.al));
    g.save(); g.translate(m0.bdx, m0.bdy); g.rotate(m0.brot); g.scale(m0.bsx, m0.bsy); g.globalAlpha = p.opacity * al * tx.bga; g.fillStyle = tx.bgc; g.beginPath();
    g.roundRect ? g.roundRect(-maxW / 2 - tx.pad, -totalH / 2 - tx.pad / 2, maxW + tx.pad * 2, totalH + tx.pad, tx.rad) : g.rect(-maxW / 2 - tx.pad, -totalH / 2 - tx.pad / 2, maxW + tx.pad * 2, totalH + tx.pad);
    g.fill(); g.restore();
  }
  const pc = tx.auto ? api.pal : null; let grad = pc ? pc[0] : tx.color; if (tx.grad) { grad = g.createLinearGradient(0, -F / 2, 0, F / 2); grad.addColorStop(0, pc ? pc[0] : tx.color); grad.addColorStop(1, pc ? pc[1] : tx.color2); }
  gls.forEach((gl, i) => {
    const m = ms[i]; if (m.al <= .004 || gl.ch === ' ') return;
    g.save(); g.globalAlpha = p.opacity * Math.min(1, m.al); g.translate(m.bdx, m.bdy); g.rotate(m.brot); g.scale(m.bsx, m.bsy);
    g.translate(gl.x + m.dx, gl.y + m.dy); g.rotate(m.rot); g.scale(m.sx, m.sy);
    if (m.bl > .5) g.filter = `blur(${m.bl * SC}px)`;
    if (m.gl > .02) { const o = m.gl * F * .06; g.fillStyle = 'rgba(255,0,70,.85)'; g.fillText(gl.ch, -o, 0); g.fillStyle = 'rgba(0,230,255,.85)'; g.fillText(gl.ch, o, 0); }
    if (tx.glow > 0) { g.shadowColor = pc ? pc[1] : tx.gc; g.shadowBlur = tx.glow; }
    if (tx.sw > 0) { g.lineJoin = 'round'; g.miterLimit = 2; g.lineWidth = tx.sw * 2; g.strokeStyle = tx.sc; g.strokeText(gl.ch, 0, 0); }
    g.fillStyle = m.hue != null ? `hsl(${m.hue},90%,60%)` : grad; g.fillText(gl.ch, 0, 0); g.restore();
  });
  if (c === sel && !recording) { g.globalAlpha = 1; g.strokeStyle = '#7c5cff'; g.lineWidth = 3; g.setLineDash([10, 8]); g.strokeRect(-maxW / 2 - 12, -totalH / 2 - 12, maxW + 24, totalH + 24); }
  g.restore();
}
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const tR = (k, l, mn, mx, st, v) => `<label><span>${l}</span><input type="range" data-tx="${k}" min="${mn}" max="${mx}" step="${st}" value="${v}"></label>`;
const tC = (k, l, v) => `<label><span>${l}</span><input type="color" data-tx="${k}" value="${v}"></label>`;
const tK = (k, l, v) => `<label><input type="checkbox" data-tx="${k}" ${v ? 'checked' : ''}> ${l}</label>`;
const tS = (k, l, o, v) => `<label><span>${l}</span><select data-tx="${k}">${o.map(x => `<option${x === v ? ' selected' : ''}>${x}</option>`).join('')}</select></label>`;
function renderTextInsp(box, c) {
  const x = c.tx, p = c.p, ins = ['Không', ...Object.keys(AN)], lps = ['Không', ...Object.keys(LP)];
  let h = `<b>✎ Văn bản</b><textarea data-tx="text" rows="3">${esc(x.text)}</textarea>
    <div class="fontlist">${FONTS.map(f => `<button data-font="${f}" class="${f === x.font ? 'on' : ''}" style="font-family:'${f}',sans-serif">${f}</button>`).join('')}</div>`
    + tR('size', 'Cỡ chữ', 20, 500, 1, x.size) + tS('align', 'Căn lề', ['Trái', 'Giữa', 'Phải'], x.align) + tR('ls', 'Giãn chữ', -20, 80, 1, x.ls) + tR('lh', 'Giãn dòng', .7, 2.5, .05, x.lh)
    + tK('bold', 'In đậm', x.bold) + tK('italic', 'In nghiêng', x.italic) + tK('upper', 'VIẾT HOA', x.upper)
    + tK('auto', 'Màu chữ + phát sáng lấy theo ảnh', x.auto) + tC('color', 'Màu chữ', x.color) + tK('grad', 'Chữ dải màu (từ trên xuống)', x.grad) + tC('color2', 'Màu dải thứ 2', x.color2)
    + tR('sw', 'Viền: độ dày', 0, 40, 1, x.sw) + tC('sc', 'Viền: màu', x.sc)
    + tR('glow', 'Phát sáng: độ lan', 0, 100, 1, x.glow) + tC('gc', 'Phát sáng: màu', x.gc)
    + tK('bg', 'Nền sau chữ', x.bg) + tC('bgc', 'Nền: màu', x.bgc) + tR('bga', 'Nền: độ đậm', 0, 1, .05, x.bga) + tR('pad', 'Nền: lề', 0, 100, 1, x.pad) + tR('rad', 'Nền: bo góc', 0, 60, 1, x.rad)
    + '<b>Hiệu ứng động</b><button class="alt" id="noanim">Tắt hết hiệu ứng động</button>' + tS('in', 'Vào', ins, x.in) + tR('inD', 'Vào: thời lượng (s)', .1, 3, .05, x.inD) + tS('out', 'Ra', ins, x.out) + tR('outD', 'Ra: thời lượng (s)', .1, 3, .05, x.outD)
    + tS('loop', 'Lặp', lps, x.loop) + tR('spd', 'Lặp: tốc độ', .2, 4, .05, x.spd)
    + '<b>Vị trí</b>' + FIELDS.filter(f => ['x', 'y', 'scale', 'rot', 'opacity'].includes(f[0])).map(([k, l, mn, mx, st]) => `<label><span>${l}</span><input type="range" data-k="${k}" min="${mn}" max="${mx}" step="${st}"></label>`).join('')
    + `<label><span>Trộn</span><select data-k="blend">${BLENDS.map(b => `<option>${b}</option>`).join('')}</select></label>`;
  box.innerHTML = h; numify(box); syncInsp();
  $('noanim').onclick = () => { x.in = x.out = x.loop = 'Không'; renderInsp(); commit(); };
  box.oninput = e => {
    const el = e.target, v = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value;
    if (el.dataset.tx) { x[el.dataset.tx] = v; if (el.dataset.tx !== 'text') selSet.forEach(o => { if (o !== c && o.type === 'text') o.tx[el.dataset.tx] = v; }); if (el.dataset.tx === 'text') { c.name = txName(x); const lab = document.querySelector('.clip.sel span'); if (lab) lab.textContent = c.name; } }
    else if (el.dataset.k) { p[el.dataset.k] = v; syncInsp(); selSet.forEach(o => { if (o !== c && o.type === 'text') o.p[el.dataset.k] = v; }); }
  };
  box.onclick = e => {
    const f = e.target.dataset && e.target.dataset.font; if (!f) return;
    x.font = f; selSet.forEach(o => { if (o.type === 'text') o.tx.font = f; }); fontReady(f, x.bold); box.querySelectorAll('[data-font]').forEach(b => b.classList.toggle('on', b.dataset.font === f)); commit();
  };
}
function renderPresets() {
  const box = $('txpresets'); box.innerHTML = '';
  PRESETS.forEach(pr => {
    const b = document.createElement('button'); b.className = 'alt'; b.textContent = pr.name; b.draggable = true; fontReady(pr.tx.font);
    b.style.fontFamily = `"${pr.tx.font}", sans-serif`; b.onclick = () => addText(pr.id); b.ondragstart = e => e.dataTransfer.setData('text/tx', pr.id); box.appendChild(b);
  });
}
$('addtx').onclick = () => addText();
$('fontf').onchange = async e => {
  for (const f of e.target.files) {
    const name = f.name.replace(/\.[^.]+$/, '');
    try { const ff = new FontFace(name, await f.arrayBuffer()); await ff.load(); document.fonts.add(ff); fontFilesLoaded.push({ name, file: f }); if (!FONTS.includes(name)) FONTS.unshift(name); $('st').textContent = 'Đã nạp font: ' + name; }
    catch (err) { $('st').textContent = 'Không nạp được font ' + f.name; }
  }
  e.target.value = ''; if (sel && sel.type === 'text') renderInsp();
};

/* ---- Dự án: lưu / mở / nhân bản / xóa (IndexedDB trong trình duyệt, lưu cả file ảnh, nhạc, video) ---- */
const rq = q => new Promise((res, rej) => { q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
const txDone = x => new Promise((res, rej) => { x.oncomplete = res; x.onerror = x.onabort = () => rej(x.error); });
let _pdb; const PDB = () => _pdb || (_pdb = new Promise((res, rej) => {
  const o = indexedDB.open('vizprojects', 1);
  o.onupgradeneeded = () => { o.result.createObjectStore('projects', { keyPath: 'id' }); o.result.createObjectStore('media'); };
  o.onsuccess = () => res(o.result); o.onerror = () => rej(o.error);
}));
const urlMeta = new Map(), mkey = u => { if (!urlMeta.has(u)) urlMeta.set(u, 'u' + (++mseq) + Date.now().toString(36)); return urlMeta.get(u); };
const mrange = id => IDBKeyRange.bound(id + '|', id + '|\uffff'), newId = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
function markDirty() { if (loadingProj || JOB) return; dirty = true; updProjUI(); clearTimeout(autoT); if (set.autosave && clips.length && !exporting) autoT = setTimeout(() => saveProject(true).catch(() => {}), 2500); }
function updProjUI() { $('pdirty').textContent = dirty && clips.length ? '● chưa lưu' : curProj ? '✓ đã lưu' : ''; }
function thumb() { const c = document.createElement('canvas'); c.width = 320; c.height = Math.round(320 * H / W); c.getContext('2d').drawImage(cv, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .65); }
let saveQ = Promise.resolve();
const saveProject = quiet => (saveQ = saveQ.catch(() => {}).then(() => doSave(quiet)));   // xếp hàng để hai lần lưu không chạy chồng nhau
const projectData = () => JSON.parse(JSON.stringify({ v: 1, ratio: curRatio, ttl: $('ttl').value, ts: TS, pf,
  col: { c1: $('c1').value, c2: $('c2').value, rb: $('rb').checked, imgc: $('imgc').checked, int: $('int').value, react: $('react').checked },
  clips: clips.map(c => ({ type: c.type, name: c.name, start: c.start, dur: c.dur, off: c.off, track: c.track, srcDur: c.srcDur, fx: c.fx, p: c.p, params: c.params, tx: c.tx, it: c.it, hidden: c.hidden, muted: c.muted, gid: c.gid, of: c.of, ls: c.ls, ld: c.ld, mk: c.url ? mkey(c.url) : null })) }));
function applyProject(d, urls) {   // dựng timeline từ dữ liệu dự án (dùng cho mở dự án và cho tiến trình xuất nền)
  setRatio(d.ratio || '16:9'); $('ttl').value = d.ttl || '';
  if (d.pf) { pf = mergePF(d.pf); renderPF(); }
  if (d.col) { $('c1').value = d.col.c1; $('c2').value = d.col.c2; $('rb').checked = d.col.rb; if (d.col.imgc !== undefined) $('imgc').checked = d.col.imgc; $('int').value = d.col.int; $('react').checked = d.col.react; if ($('int')._num) $('int')._num.value = d.col.int; }
  TS.forEach(x => { x.hide = false; x.mute = false; }); (d.ts || []).forEach((x, i) => { if (TS[i]) Object.assign(TS[i], x); });
  for (const c of d.clips) {
    const base = { start: c.start, dur: c.dur, off: c.off, track: c.track, srcDur: c.srcDur, p: c.p, hidden: c.hidden, muted: c.muted }; let n;
    if (c.gid) base.gid = c.gid;
    if (c.type === 'fx') { const ef = effects.find(e => e.id === c.fx); if (!ef) continue; n = makeFx(ef, { ...base, params: c.params }); }
    else if (c.type === 'text') n = makeText({ ...base, tx: c.tx, of: c.of, ls: c.ls, ld: c.ld });
    else if (c.type === 'intro') n = makeIntro({ ...base, it: c.it });
    else { if (!urls[c.mk]) continue; n = makeClip(c.type, urls[c.mk], c.name, base); }
    clips.push(n);
  }
}
async function doSave(quiet) {
  if (!clips.length && !curProj) { $('st').textContent = 'Dự án đang trống, hãy thêm clip trước khi lưu.'; return; }
  const db = await PDB(), id = curProj ? curProj.id : newId(), name = $('pname').value.trim() || 'Dự án không tên';
  const urls = [...new Set(clips.filter(c => c.url).map(c => c.url))], need = new Set(urls.map(u => id + '|' + mkey(u)));
  const mr = db.transaction('media').objectStore('media'), keys = await rq(mr.getAllKeys(mrange(id))), vals = await rq(mr.getAll(mrange(id)));
  const have = new Map(keys.map((k, i) => [k, vals[i].blob.size])), fresh = []; let size = 0;
  for (const u of urls) {   // đọc blob trước khi mở transaction ghi
    const k = id + '|' + mkey(u);
    if (have.has(k)) size += have.get(k); else { const c = clips.find(x => x.url === u), b = await (await fetch(u)).blob(); fresh.push([k, { blob: b, name: c.name, type: c.type }]); size += b.size; }
  }
  const data = projectData();
  const x = db.transaction(['media', 'projects'], 'readwrite'), ms = x.objectStore('media'), created = curProj ? curProj.created : Date.now();
  fresh.forEach(([k, v]) => ms.put(v, k)); have.forEach((_, k) => { if (!need.has(k)) ms.delete(k); });
  x.objectStore('projects').put({ id, name, created, updated: Date.now(), dur: total(), n: clips.length, ratio: curRatio, thumb: thumb(), size, data });
  await txDone(x);
  curProj = { id, name, created }; dirty = false; updProjUI(); try { localStorage.setItem('viz-last', id); } catch (e) {}
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}
  $('st').textContent = (quiet ? 'Đã tự động lưu ' : 'Đã lưu dự án "' + name + '" ') + new Date().toLocaleTimeString('vi-VN');
}
function disposeAll() {
  clips.forEach(c => { c.el && c.el.pause && c.el.pause(); c.gn && c.gn.disconnect(); });
  new Set(clips.map(c => c.url).filter(Boolean)).forEach(u => URL.revokeObjectURL(u));
  clips = []; pool.clear(); selSet.clear(); sel = null; hist = []; hi = -1; t = 0; clipBuf = null;
}
async function loadProject(id) {
  const db = await PDB(), rec = await rq(db.transaction('projects').objectStore('projects').get(id)); if (!rec) return;
  loadingProj = true; clearTimeout(autoT); pause(); disposeAll();
  const d = rec.data, urls = {}, ms = db.transaction('media').objectStore('media'), keys = await rq(ms.getAllKeys(mrange(id))), vals = await rq(ms.getAll(mrange(id)));
  keys.forEach((k, i) => { const mk = k.slice(id.length + 1), u = URL.createObjectURL(vals[i].blob); urls[mk] = u; urlMeta.set(u, mk); });
  applyProject(d, urls);
  curProj = { id, name: rec.name, created: rec.created }; $('pname').value = rec.name; try { localStorage.setItem('viz-last', id); } catch (e) {}
  loadingProj = false; commit(); clearTimeout(autoT); dirty = false; updProjUI();
  renderInsp(); renderTL(); sync(true); $('st').textContent = 'Đã mở dự án "' + rec.name + '"';
}
function newProject() {
  loadingProj = true; clearTimeout(autoT); pause(); disposeAll(); curProj = null; try { localStorage.removeItem('viz-last'); } catch (e) {} $('pname').value = 'Dự án mới'; $('ttl').value = '';
  TS.forEach(x => { x.hide = false; x.mute = false; }); loadingProj = false; commit(); dirty = false; updProjUI(); renderInsp(); renderTL(); $('st').textContent = 'Đã tạo dự án mới.';
}
const guard = fn => {   // chưa lưu thì phải bấm lần 2 trong 5 giây
  if (!(dirty && clips.length) || Date.now() < guardT) { guardT = 0; return fn(); }
  guardT = Date.now() + 5000; $('pmsg').textContent = 'Dự án hiện tại có thay đổi chưa lưu. Bấm lại trong 5 giây để bỏ thay đổi và tiếp tục, hoặc bấm "Lưu dự án hiện tại" trước.';
};
async function delProject(id) {
  const db = await PDB(), x = db.transaction(['media', 'projects'], 'readwrite'); x.objectStore('media').delete(mrange(id)); x.objectStore('projects').delete(id); await txDone(x);
  if (curProj && curProj.id === id) { curProj = null; dirty = true; updProjUI(); try { localStorage.removeItem('viz-last'); } catch (e) {} }
}
async function dupProject(id) {
  const db = await PDB(), rec = await rq(db.transaction('projects').objectStore('projects').get(id)), nid = newId(), ms = db.transaction('media').objectStore('media');
  const keys = await rq(ms.getAllKeys(mrange(id))), vals = await rq(ms.getAll(mrange(id))), x = db.transaction(['media', 'projects'], 'readwrite');
  keys.forEach((k, i) => x.objectStore('media').put(vals[i], nid + k.slice(id.length)));
  x.objectStore('projects').put({ ...rec, id: nid, name: rec.name + ' (bản sao)', created: Date.now(), updated: Date.now() }); await txDone(x);
}
const escA = v => esc(v).replace(/"/g, '&quot;');
function arm(btn, fn) { if (btn.dataset.armed) { fn(); return; } btn.dataset.armed = 1; const o = btn.textContent; btn.textContent = 'Bấm lần nữa để xóa'; btn.classList.add('armed'); setTimeout(() => { delete btn.dataset.armed; btn.textContent = o; btn.classList.remove('armed'); }, 3000); }
async function renderProjects() {
  const db = await PDB(), all = await rq(db.transaction('projects').objectStore('projects').getAll()), box = $('plistbox'); all.sort((a, b) => b.updated - a.updated);
  box.innerHTML = all.length ? '' : '<p class="mu">Chưa có dự án nào được lưu. Bấm "Lưu dự án hiện tại" để lưu.</p>'; $('pdelall').style.display = all.length ? '' : 'none';
  for (const p of all) {
    const d = document.createElement('div'); d.className = 'pcard' + (curProj && curProj.id === p.id ? ' cur' : '');
    d.innerHTML = `<img src="${p.thumb}" alt=""><div><input class="pn" value="${escA(p.name)}"><div class="mu">${fmt(p.dur)} · ${p.n} clip · ${(p.size / 1048576).toFixed(1)} MB · ${p.ratio}<br>Cập nhật: ${new Date(p.updated).toLocaleString('vi-VN')}</div>
      <div class="btns"><button data-a="open">Mở</button><button class="alt" data-a="dup">Nhân bản</button><button class="alt danger" data-a="del">Xóa</button></div></div>`;
    d.querySelector('.pn').onchange = async e => {
      const x = db.transaction('projects', 'readwrite'), st = x.objectStore('projects'), rec = await rq(st.get(p.id)); rec.name = e.target.value.trim() || rec.name; st.put(rec); await txDone(x);
      if (curProj && curProj.id === p.id) { curProj.name = rec.name; $('pname').value = rec.name; }
    };
    d.querySelectorAll('button').forEach(b => b.onclick = () => {
      if (b.dataset.a === 'open') guard(async () => { await loadProject(p.id); $('pdlg').close(); });
      else if (b.dataset.a === 'dup') dupProject(p.id).then(renderProjects);
      else arm(b, async () => { await delProject(p.id); renderProjects(); });
    });
    box.appendChild(d);
  }
  try { const e = await navigator.storage.estimate(); $('pstore').textContent = `Đang dùng ${(e.usage / 1048576).toFixed(0)} MB / ${(e.quota / 1073741824).toFixed(1)} GB`; } catch (e) {}
}
function openProjects() { $('pmsg').textContent = ''; renderProjects(); $('pdlg').showModal(); }
$('psave').onclick = () => saveProject().catch(e => { $('st').textContent = 'Không lưu được: ' + e.message; });
$('psave2').onclick = () => saveProject().then(renderProjects).catch(e => { $('pmsg').textContent = 'Không lưu được: ' + e.message; });
$('plist').onclick = openProjects; $('pclose').onclick = () => $('pdlg').close();
$('pnew').onclick = () => guard(() => { newProject(); renderProjects(); });
$('pdelall').onclick = function () { arm(this, async () => { const db = await PDB(), x = db.transaction(['media', 'projects'], 'readwrite'); x.objectStore('media').clear(); x.objectStore('projects').clear(); await txDone(x); curProj = null; try { localStorage.removeItem('viz-last'); } catch (e) {} dirty = clips.length > 0; updProjUI(); renderProjects(); }); };
['c1', 'c2', 'rb', 'int', 'react', 'ttl'].forEach(id => $(id).addEventListener('input', markDirty));
$('pname').addEventListener('input', markDirty);
addEventListener('beforeunload', e => { if (jobs.some(j => j.state === 'run' || j.state === 'wait')) { e.preventDefault(); e.returnValue = ''; return; } if (dirty && clips.length) { if (set.autosave) saveProject(true).catch(() => {}); else { e.preventDefault(); e.returnValue = ''; } } });
document.addEventListener('visibilitychange', () => { if (document.hidden && dirty && clips.length && set.autosave && !exporting) saveProject(true).catch(() => {}); });
setInterval(() => { if (dirty && clips.length && set.autosave && !exporting && !loadingProj) saveProject(true).catch(() => {}); }, 30000);
async function autoRestore() {   // mở lại dự án gần nhất khi vào app
  if (JOB || !set.autosave || clips.length) return; let id; try { id = localStorage.getItem('viz-last'); } catch (e) {} if (!id) return;
  try { await loadProject(id); if (curProj) $('st').textContent = 'Đã mở lại dự án gần nhất: "' + curProj.name + '"'; } catch (e) { console.error(e); }
}

/* ---- INTRO STUDIO: intro dựng bằng code, chèn lên đầu hình ảnh của bài hát đầu tiên, đồng bộ beat bằng CHÍNH audio của bài đó ---- */
const INTROS = [], ibuf = document.createElement('canvas'), ZERO = { bass: 0, kick: 0, snare: 0, treble: 0, loud: 0, beat: 0 };
let iTouched = false, lastDown = { c: null, t: 0 }, iDraft = null, iEdit = null, iRaf = 0, iPlay = true, iLt = 0, iLast = 0, iAud = null, iSel = 0;
const rgba = (h, a) => { const n = parseInt(String(h).slice(1), 16); return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${a})`; };
const rndI = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
Visualizer.registerIntro = tpl => { const i = INTROS.findIndex(x => x.id === tpl.id); if (i >= 0) INTROS[i] = tpl; else INTROS.push(tpl); };
Visualizer.introKit = {
  cl, ease, rgba, rnd: rndI,
  dots(g, S, n, o) {   // hạt: vị trí chỉ phụ thuộc u (không giật khi tua), nhạc làm hạt to / sáng / bung ra
    const { W, H, u, r } = S, T = Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const a = rndI(i * 3 + 1), b = rndI(i * 3 + 2), c = rndI(i * 3 + 3), ph = (a + u * (.05 + c * .1)) % 1; let x, y;
      if (o.mode === 'radial') { const ang = b * T, d = (ph * .6 + r.part * .05 + r.flash * .04) * W; x = W / 2 + Math.cos(ang) * d; y = H / 2 + Math.sin(ang) * d; }
      else if (o.mode === 'down') { x = b * W + Math.sin(u + i) * 18; y = ph * H; }
      else { x = b * W + Math.sin(u * 1.3 + i) * (o.sway || 25); y = H - ph * H * 1.1 - r.part * 30 * c; }
      g.globalAlpha = Math.min(1, Math.sin(ph * Math.PI) * (.45 + r.part * .9)); g.fillStyle = o.col; g.beginPath(); g.arc(x, y, (o.size || 3) * (.5 + c) * (1 + r.part * 1.2), 0, T); g.fill();
    }
    g.globalAlpha = 1;
  }
};
const IRX = [['zoom', 'Zoom theo beat'], ['shake', 'Rung theo beat'], ['flash', 'Ánh sáng nhấp nháy theo beat'], ['glow', 'Phát sáng theo bass'], ['part', 'Hạt chuyển động theo nhạc'], ['text', 'Chữ chuyển động theo nhịp'], ['cam', 'Camera theo cường độ âm thanh']];
const IRX_DEF = { zoom: { on: true, sens: 1, int: 60 }, shake: { on: true, sens: 1, int: 40 }, flash: { on: true, sens: 1, int: 50 }, glow: { on: true, sens: 1, int: 70 }, part: { on: true, sens: 1, int: 70 }, text: { on: true, sens: 1, int: 60 }, cam: { on: true, sens: 1, int: 50 } };
const ITRANS = ['Mờ dần', 'Zoom ra', 'Quét ngang', 'Flash trắng', 'Glitch', 'Không'];
function introDefaults(id) {
  const tp = INTROS.find(x => x.id === id) || INTROS[0], d = tp.defaults;
  return { tpl: tp.id, dur: 6, speed: 1, bgOp: 1, layers: cloneO(d.layers), col: { ...d.col }, amt: { zoom: 40, rot: 15, shake: 10, glow: 50 }, enter: d.enter || 'Phóng to', trans: { type: 'Mờ dần', dur: .7 }, rx: cloneO(IRX_DEF), song: '' };
}
function makeIntro(o) {
  const it = o.it || introDefaults(1), c = { id: uid++, type: 'intro', name: 'INTRO · ' + ((INTROS.find(x => x.id === it.tpl) || INTROS[0] || {}).name || ''), start: 0, dur: it.dur, off: 0, track: 5, p: { ...DEF }, hidden: false, muted: false, ...o, it };
  pool.set(c.id, c); return c;
}
/* --- Phân tích beat từ file nhạc của bài hát đầu tiên (Bass, Kick, Snare, Treble, cường độ, nhịp, beat mạnh) --- */
const IA = new Map();
const firstSong = () => clips.filter(c => c.type === 'audio').sort((a, b) => a.start - b.start)[0] || null;
const songOf = c => clips.find(x => x.type === 'audio' && x.gid && x.gid === c.it.song) || firstSong();
function analysisFor(song) {
  if (!song) return null; const key = song.url + '|' + song.off; let A = IA.get(key); if (A) return A;
  A = { state: 'loading' }; IA.set(key, A);
  A.p = analyzeSong(song).then(res => { Object.assign(A, res); A.state = 'ready'; }).catch(e => { console.error(e); A.state = 'err'; });
  return A;
}
async function analyzeSong(song) {
  const LIM = 75, buf = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await (await fetch(song.url)).arrayBuffer());
  const sr = buf.sampleRate, L = buf.getChannelData(0), Rr = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L, rate = 60, hop = sr / rate, s0 = Math.floor(song.off * sr);
  const n = Math.max(3, Math.floor(Math.min(LIM, buf.duration - song.off) * rate)), bh = sr / FN, bi = (a, b) => [Math.max(1, Math.round(a / bh)), Math.min(FN / 2 - 1, Math.round(b / bh))];
  const bB = bi(20, 150), bS1 = bi(180, 2500), bS2 = bi(2500, 9000), bT = bi(4000, 14000), re = new Float32Array(FN), im = new Float32Array(FN), mag = new Float32Array(FN / 2);
  const bass = new Float32Array(n), sn = new Float32Array(n), tr = new Float32Array(n), ld = new Float32Array(n);
  const lv = x => Math.max(0, Math.min(1, (20 * Math.log10(x / FN + 1e-12) + 100) / 70)), mean = (rg) => { let sum = 0; for (let k = rg[0]; k < rg[1]; k++) sum += mag[k]; return sum / Math.max(1, rg[1] - rg[0]); };
  for (let i = 0; i < n; i++) {
    const st = s0 + Math.floor(i * hop) - FN / 2; let e = 0;
    for (let k = 0; k < FN; k++) { const j = st + k, v = j >= 0 && j < L.length ? (L[j] + Rr[j]) / 2 : 0; re[k] = v * WIN[k]; im[k] = 0; e += v * v; }
    fft(re, im); for (let k = 0; k < FN / 2; k++) mag[k] = lv(Math.hypot(re[k], im[k]));
    bass[i] = mean(bB); sn[i] = mean(bS1) * .7 + mean(bS2) * .3; tr[i] = mean(bT); ld[i] = Math.max(0, Math.min(1, (20 * Math.log10(Math.sqrt(e / FN) + 1e-9) + 55) / 45));
    if (i % 200 === 199) await yieldNow();
  }
  const pct = (a, q) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))];
  const norm = a => { const lo = pct(a, .1), hi = Math.max(lo + .05, pct(a, .98)); return a.map(v => Math.max(0, Math.min(1, (v - lo) / (hi - lo)))); };
  const pulses = (v, tau, gap) => {   // onset theo spectral flux -> đỉnh rồi tắt dần
    const fl = new Float32Array(n), env = new Float32Array(n), peaks = []; let last = -9;
    for (let i = 0; i < n; i++) { let a = 0, c = 0; for (let k = Math.max(0, i - 8); k < i; k++) { a += v[k]; c++; } fl[i] = Math.max(0, v[i] - (c ? a / c : 0)); }
    const p95 = Math.max(.02, pct(fl, .95));
    for (let i = 0; i < n - 1; i++) if (fl[i] > .45 * p95 && (!i || fl[i] >= fl[i - 1]) && fl[i] >= fl[i + 1] && (i - last) / rate > gap) { peaks.push({ i, s: Math.min(1, fl[i] / p95) }); last = i; }
    peaks.forEach(({ i, s }) => { for (let k = i; k < Math.min(n, i + rate); k++) env[k] = Math.max(env[k], s * Math.exp(-(k - i) / rate / tau)); });
    return { env, peaks };
  };
  const KK = pulses(bass, .12, .22), SS = pulses(sn, .1, .14), beat = new Float32Array(n); for (let i = 0; i < n; i++) beat[i] = Math.max(KK.env[i], SS.env[i] * .85);
  const strong = [...KK.peaks, ...SS.peaks].filter(p => p.s >= .75).map(p => p.i / rate).sort((a, b) => a - b).filter((x, i, arr) => !i || x - arr[i - 1] > .08);
  return { rate, n, bass: norm(bass), treble: norm(tr), loud: norm(ld), kick: KK.env, snare: SS.env, beat, strong, kicks: KK.peaks.length, snares: SS.peaks.length };
}
function featAt(A, tl) {   // đặc trưng âm thanh tại giây tl (tính từ điểm bắt đầu phát của bài hát)
  if (!A || A.state !== 'ready' || tl < 0) return ZERO; const x = tl * A.rate, i = Math.floor(x), fr = x - i; if (i >= A.n - 1) return ZERO;
  const q = a => a[i] + (a[i + 1] - a[i]) * fr; return { bass: q(A.bass), kick: q(A.kick), snare: q(A.snare), treble: q(A.treble), loud: q(A.loud), beat: q(A.beat) };
}
function introFeat(c) {   // dùng đúng vị trí audio đang phát (khi đang phát), còn lại theo thời gian timeline: tua / tạm dừng / xuất đều khớp
  const song = songOf(c), A = song && analysisFor(song); if (!A) return ZERO; let tl = t - song.start;
  if (playing && !offline && song.el && !song.el.paused && t >= song.start && t < song.start + song.dur) tl = song.el.currentTime - song.off;
  return featAt(A, tl);
}
/* --- Vẽ intro --- */
function introText(g, Lr, S, it, li) {
  const { W, H, u, r } = S, k = W / 1280, F = Lr.size * k, tx = Lr.text || ''; if (!tx) return; fontReady(Lr.font, true);
  g.save(); g.font = `700 ${F}px "${Lr.font}", "Be Vietnam Pro", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  let ch = [...tx], ws = ch.map(x => g.measureText(x).width), w = ws.reduce((a, b) => a + b, 0);
  if (w > W * .88) { const fz = F * W * .88 / w; g.font = `700 ${fz}px "${Lr.font}", "Be Vietnam Pro", sans-serif`; ws = ch.map(x => g.measureText(x).width); w = ws.reduce((a, b) => a + b, 0); }   // tự thu nhỏ để chữ không tràn khung
  const q = cl((u - .15 - li * .3) / .8), pulse = 1 + r.text * .2, N = ch.length, glow = (it.amt.glow / 100 * .5 + r.glow) * 60 * k * S.ps; let x = -w / 2;
  ch.forEach((c_, i) => {
    const m = { bdx: 0, bdy: 0, bsx: 1, bsy: 1, brot: 0, dx: 0, dy: 0, sx: 1, sy: 1, rot: 0, al: 1, bl: 0, gl: 0 }, gl = { k: i, N, x: x + ws[i] / 2, rel: (x + ws[i] / 2 + w / 2) / w };
    if (q < 1 && AN[it.enter]) AN[it.enter](m, q, gl, F);
    if (m.al > .004) {
      g.save(); g.globalAlpha = Math.min(1, m.al); g.translate(Lr.x / 100 * W + m.bdx, Lr.y / 100 * H + m.bdy - r.text * F * .07); g.rotate(m.brot); g.scale(m.bsx * pulse, m.bsy * pulse); g.translate(gl.x + m.dx, m.dy); g.rotate(m.rot); g.scale(m.sx, m.sy);
      if (m.bl > .5) g.filter = `blur(${m.bl * S.ps}px)`;
      if (S.tpl.rgb || m.gl > .02) { const o = (r.shake * .05 + m.gl * .06 + (S.tpl.rgb ? .012 : 0)) * F; g.fillStyle = 'rgba(255,0,70,.8)'; g.fillText(c_, -o, 0); g.fillStyle = 'rgba(0,230,255,.8)'; g.fillText(c_, o, 0); }
      g.shadowColor = S.col.light; g.shadowBlur = glow; g.lineJoin = 'round'; g.lineWidth = F * .045; g.strokeStyle = rgba(S.col.light, .85); g.strokeText(c_, 0, 0);
      if (S.tpl.grad) { const gr = g.createLinearGradient(0, -F / 2, 0, F / 2); gr.addColorStop(0, '#fff2b0'); gr.addColorStop(.5, '#ffb347'); gr.addColorStop(1, Lr.color); g.fillStyle = gr; } else g.fillStyle = Lr.color;
      g.fillText(c_, 0, 0); g.restore();
    }
    x += ws[i];
  });
  g.restore();
}
function renderIntro(ctx, W, H, ps, it, lt, remain, f) {
  const tpl = INTROS.find(x => x.id === it.tpl) || INTROS[0]; if (!tpl) return;
  const bw = Math.max(2, Math.round(W * ps)), bh = Math.max(2, Math.round(H * ps)); if (ibuf.width !== bw || ibuf.height !== bh) { ibuf.width = bw; ibuf.height = bh; }
  const g2 = ibuf.getContext('2d'), u = lt * it.speed, R = it.rx, vv = (k, x) => R[k].on ? cl(x * R[k].sens) * R[k].int / 100 : 0;
  const r = { zoom: vv('zoom', f.beat), shake: vv('shake', f.kick), flash: vv('flash', f.beat * .9 + f.snare * .3), glow: vv('glow', f.bass), part: vv('part', f.loud * .6 + f.treble * .4), text: vv('text', f.beat * .7 + f.bass * .3), cam: vv('cam', f.loud) };
  const S = { W, H, u, r, f, col: it.col, amt: it.amt, ba: it.bgOp, ps, tpl };
  g2.setTransform(1, 0, 0, 1, 0, 0); g2.clearRect(0, 0, bw, bh); g2.setTransform(ps, 0, 0, ps, 0, 0); g2.globalAlpha = 1; g2.globalCompositeOperation = 'source-over'; g2.filter = 'none'; g2.shadowBlur = 0;
  const A = it.amt, prog = cl(lt / Math.max(.5, it.dur)), nz_ = k => Math.sin(u * (60 + k * 13) + k) * .6 + Math.sin(u * (97 + k * 7) + k * 2) * .4;
  const sh = (A.shake / 100 * .006 + r.shake * .028) * W, sc = 1 + A.zoom / 100 * .22 * prog + r.zoom * .1 + r.cam * .05, rot = A.rot / 100 * .09 * Math.sin(u * .7) + r.cam * .025 * Math.sin(u * 2.1);
  g2.save(); g2.translate(W / 2 + nz_(1) * sh, H / 2 + nz_(2) * sh * .8); g2.rotate(rot); g2.scale(sc, sc); g2.translate(-W / 2, -H / 2);
  g2.globalAlpha = it.bgOp; g2.fillStyle = it.col.bg; g2.fillRect(-W * .3, -H * .3, W * 1.6, H * 1.6); g2.globalAlpha = 1;
  tpl.scene(g2, S, Visualizer.introKit); it.layers.forEach((Lr, i) => introText(g2, Lr, S, it, i)); g2.restore();
  if (r.flash > .02) { g2.globalCompositeOperation = 'lighter'; g2.fillStyle = rgba(it.col.light, .34 * r.flash); g2.fillRect(0, 0, W, H); g2.globalCompositeOperation = 'source-over'; }
  const tr = it.trans, k = tr.type === 'Không' ? 1 : cl(remain / Math.max(.05, tr.dur)), a0 = ctx.globalAlpha;   // k: 1 = còn nguyên, 0 = biến mất
  ctx.save();
  if (k >= 1) ctx.drawImage(ibuf, 0, 0, W, H);
  else if (tr.type === 'Mờ dần') { ctx.globalAlpha = a0 * k; ctx.drawImage(ibuf, 0, 0, W, H); }
  else if (tr.type === 'Zoom ra') { const z = 1 + (1 - k) * .7; ctx.globalAlpha = a0 * k; ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.translate(-W / 2, -H / 2); ctx.drawImage(ibuf, 0, 0, W, H); }
  else if (tr.type === 'Quét ngang') { ctx.beginPath(); ctx.rect(0, 0, W * k, H); ctx.clip(); ctx.drawImage(ibuf, 0, 0, W, H); ctx.restore(); ctx.save(); ctx.fillStyle = rgba(it.col.light, .9); ctx.fillRect(W * k - 3, 0, 6, H); }
  else if (tr.type === 'Flash trắng') { ctx.globalAlpha = a0 * k; ctx.drawImage(ibuf, 0, 0, W, H); ctx.globalAlpha = a0 * Math.sin(Math.PI * (1 - k)) * .9; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); }
  else { ctx.globalAlpha = a0 * Math.sqrt(k); for (let i = 0; i < 16; i++) { const y = rndI(i * 7 + Math.floor((1 - k) * 12)) * H, h = H / 16 * 1.6, dx = (rndI(i + 40 + Math.floor((1 - k) * 12)) - .5) * W * .25 * (1 - k); ctx.drawImage(ibuf, 0, y * ps, bw, h * ps, dx, y, W, h); } }
  ctx.restore();
}
function drawIntroClip(c) {
  const lt = Math.max(0, t - c.start) + (c.off || 0), remain = c.start + c.dur - t;
  g.save(); g.globalAlpha = c.p.opacity; g.globalCompositeOperation = c.p.blend; renderIntro(g, W, H, SC, c.it, lt, remain, introFeat(c)); g.restore();
  if (c === sel && !recording) { g.save(); g.strokeStyle = '#7c5cff'; g.lineWidth = 3; g.setLineDash([10, 8]); g.strokeRect(0, 0, W, H); g.restore(); }
}
function renderIntroInsp(box, c) {
  const it = c.it, song = songOf(c);
  box.innerHTML = `<b>🎬 ${esc(c.name)}</b><small class="mu">Bám bài hát: ${song ? esc(song.name) : '(chưa có bài hát)'} · tốc độ ${it.speed}x · ${c.dur.toFixed(1)} s</small>
    <button id="iopen">Mở INTRO STUDIO (nhấn đúp vào clip)</button>
    <label><span>Độ mờ</span><input type="range" data-k="opacity" min="0" max="1" step="0.01"></label>`;
  numify(box); syncInsp(); $('iopen').onclick = () => openIntroStudio(c);
  box.oninput = e => { const k = e.target.dataset.k; if (k) { c.p[k] = +e.target.value; syncInsp(); } };
}
/* --- INTRO STUDIO: giao diện chỉnh sửa + xem trước trực tiếp --- */
const getP = (o, p) => p.split('.').reduce((a, k) => a[k], o), setP = (o, p, v) => { const ks = p.split('.'), l = ks.pop(); ks.reduce((a, k) => a[k], o)[l] = v; };
const iR = (p, l, mn, mx, st, v) => `<label><span>${l}</span><input type="range" data-p="${p}" min="${mn}" max="${mx}" step="${st}" value="${v}"></label>`;
const iC = (p, l, v) => `<label><span>${l}</span><input type="color" data-p="${p}" value="${v}"></label>`;
const iS = (p, l, o, v) => `<label><span>${l}</span><select data-p="${p}">${o.map(x => `<option${x === v ? ' selected' : ''}>${x}</option>`).join('')}</select></label>`;
function iPlacement(dur) {
  if (iEdit) return { start: iEdit.start, song: songOf(iEdit), dur: iEdit.dur, track: iEdit.track };
  const song = firstSong(), vs = clips.filter(c => c.type === 'image' || c.type === 'video');
  if (!song) { const f0 = vs.sort((a, b) => a.start - b.start)[0]; return { start: f0 ? f0.start : 0, song: null, dur: dur ?? 6, track: 5 }; }
  const V = vs.reduce((b, c) => (!b || Math.abs(c.start - song.start) < Math.abs(b.start - song.start) ? c : b), null), start = V && Math.abs(V.start - song.start) <= 1 ? V.start : song.start;
  const d = Math.max(.5, Math.min(dur ?? 6, song.start + song.dur - start)), track = [5, 4].find(i => !clips.some(o => o.track === i && o.type !== 'audio' && o.start < start + d && o.start + o.dur > start)) ?? 5;
  return { start, song, dur: d, track };
}
function renderIntroUI() {
  const d = iDraft, ly = d.layers, L1 = ly[iSel] || null, box = $('ictl'), keep = $('ikeep') ? $('ikeep').checked : true;
  box.innerHTML = `<h4>1. Chọn mẫu intro</h4>
    <div class="icards">${INTROS.map(tp => `<button class="icard${tp.id === d.tpl ? ' on' : ''}" data-tpl="${tp.id}"><canvas width="192" height="${Math.round(192 * H / W)}"></canvas><b>${tp.name}</b><small>${tp.desc}</small></button>`).join('')}</div>
    <label class="chk"><input type="checkbox" id="ikeep" ${keep ? 'checked' : ''}> Đổi mẫu nhưng giữ chữ + màu của tôi</label>
    <h4>2. Nội dung chữ (từng lớp)</h4>
    <div class="ilayers">${ly.map((l, i) => `<button class="alt ilay${i === iSel ? ' on' : ''}" data-i="${i}">${esc((l.text || '(trống)').slice(0, 14))}</button>`).join('')}<button class="alt" id="iladd">+ Thêm lớp</button><button class="alt danger" id="ildel">Xóa lớp</button></div>
    ${L1 ? `<label><span>Nội dung</span><input type="text" data-l="text" value="${escA(L1.text)}"></label>
    <label><span>Font</span><select data-l="font">${FONTS.map(f => `<option${f === L1.font ? ' selected' : ''}>${f}</option>`).join('')}</select></label>
    ${['size|Cỡ chữ|10|400|1', 'x|Vị trí ngang (%)|0|100|1', 'y|Vị trí dọc (%)|0|100|1'].map(s_ => { const [k, l, a, b, st] = s_.split('|'); return `<label><span>${l}</span><input type="range" data-l="${k}" min="${a}" max="${b}" step="${st}" value="${L1[k]}"></label>`; }).join('')}
    <label><span>Màu chữ</span><input type="color" data-l="color" value="${L1.color}"></label>` : '<p class="mu">Chưa có lớp chữ nào. Bấm "+ Thêm lớp".</p>'}
    ${iS('enter', 'Kiểu chữ xuất hiện', Object.keys(AN), d.enter)}
    <h4>3. Màu sắc</h4>${iC('col.text', 'Màu chữ mặc định (lớp mới)', d.col.text)}${iC('col.bg', 'Màu nền', d.col.bg)}${iC('col.light', 'Màu ánh sáng / phát sáng', d.col.light)}${iC('col.fx', 'Màu hiệu ứng', d.col.fx)}${iR('bgOp', 'Độ đậm nền (0 = thấy video phía sau)', 0, 1, .05, d.bgOp)}
    <h4>4. Chuyển động & thời lượng</h4>${iR('speed', 'Tốc độ chuyển động (x)', .1, 3, .1, d.speed)}${iR('dur', 'Thời lượng intro (giây)', 1, 30, .5, d.dur)}
    ${iR('amt.zoom', 'Zoom (đẩy vào dần)', 0, 100, 1, d.amt.zoom)}${iR('amt.rot', 'Xoay', 0, 100, 1, d.amt.rot)}${iR('amt.shake', 'Rung', 0, 100, 1, d.amt.shake)}${iR('amt.glow', 'Phát sáng', 0, 100, 1, d.amt.glow)}
    ${iS('trans.type', 'Chuyển cảnh khi kết thúc', ITRANS, d.trans.type)}${iR('trans.dur', 'Thời gian chuyển cảnh (s)', .1, 3, .05, d.trans.dur)}
    <h4>5. AUDIO REACTIVE <small class="mu">(dùng audio của bài hát đầu tiên)</small></h4>
    <div class="mu" id="iinfo"></div>
    ${IRX.map(([k, name]) => `<div class="irx"><label class="sw2"><input type="checkbox" data-p="rx.${k}.on" ${d.rx[k].on ? 'checked' : ''}><b>${name}</b></label>${iR(`rx.${k}.sens`, 'Độ nhạy', .2, 3, .1, d.rx[k].sens)}${iR(`rx.${k}.int`, 'Cường độ', 0, 100, 1, d.rx[k].int)}</div>`).join('')}`;
  numify(box);
  box.querySelectorAll('.icard').forEach(b => { const tp = INTROS.find(x => x.id === +b.dataset.tpl), cvs = b.querySelector('canvas'), cx = cvs.getContext('2d'); cx.fillStyle = '#000'; cx.fillRect(0, 0, cvs.width, cvs.height); cx.setTransform(cvs.width / W, 0, 0, cvs.width / W, 0, 0); renderIntro(cx, W, H, cvs.width / W, introDefaults(tp.id), 2.4, 5, ZERO); });
  iInfo();
}
function iInfo() {
  const el = $('iinfo'); if (!el) return; const pl = iPlacement(iDraft.dur), A = pl.song && analysisFor(pl.song);
  if (!pl.song) { el.textContent = 'Chưa có bài hát nào trên Timeline: thêm nhạc để intro phản ứng theo beat (đang xem trước với nhịp mẫu 120 BPM).'; return; }
  const st = !A ? '' : A.state === 'loading' ? 'Đang phân tích bài hát…' : A.state === 'err' ? 'Không phân tích được file nhạc.' : `Kick ${A.kicks}, Snare ${A.snares} trong ${(A.n / A.rate).toFixed(0)} s đầu · beat mạnh: ${A.strong.slice(0, 8).map(x => x.toFixed(2) + 's').join(', ')}${A.strong.length > 8 ? '…' : ''}`;
  el.textContent = `Bài hát đầu: "${pl.song.name}" · ${st}`;
}
function introLoop(ts) {
  iRaf = requestAnimationFrame(introLoop); const dt = Math.min(.1, (ts - iLast) / 1000); iLast = ts;
  const d = iDraft, dur = Math.max(.5, d.dur); if (iPlay) { iLt += dt; if (iLt >= dur) { iLt = 0; syncAud(true); } } else if (iLt > dur) iLt = dur;
  const pl = iPlacement(d.dur), A = pl.song && analysisFor(pl.song); let f = ZERO;
  if (A) f = featAt(A, pl.start - pl.song.start + iLt);
  else { const ph = (iLt % .5) / .5, k = Math.exp(-6 * ph), sn_ = Math.exp(-8 * ((iLt + .25) % .5) / .5); f = { bass: k, kick: k, snare: sn_, treble: .3 + .3 * sn_, loud: .5 + .3 * k, beat: Math.max(k, sn_ * .85) }; }
  const cvp = $('icv'), pc = cvp.getContext('2d'), ps = cvp.width / W; pc.setTransform(1, 0, 0, 1, 0, 0);
  for (let y = 0; y < cvp.height; y += 16) for (let x = 0; x < cvp.width; x += 16) { pc.fillStyle = ((x + y) / 16) % 2 ? '#3a3a3a' : '#2b2b2b'; pc.fillRect(x, y, 16, 16); }
  pc.setTransform(ps, 0, 0, ps, 0, 0); renderIntro(pc, W, H, ps, d, iLt + (iEdit ? iEdit.off : 0), dur - iLt, f);
  $('iseek').max = dur; if (iPlay) $('iseek').value = iLt; $('itime').textContent = `${iLt.toFixed(1)} / ${dur.toFixed(1)} s`;
  [['bass', 'mB'], ['kick', 'mK'], ['snare', 'mS'], ['treble', 'mT'], ['loud', 'mL'], ['beat', 'mBt']].forEach(([k, id]) => { $('i' + id).style.width = Math.round(cl(f[k]) * 100) + '%'; });
  drawBeatStrip(A, pl, dur); if (A && A.state === 'ready' && ($('iinfo').dataset.s !== A.state)) { $('iinfo').dataset.s = A.state; iInfo(); }
}
function drawBeatStrip(A, pl, dur) {
  const cb = $('ibeat'), x = cb.getContext('2d'), w = cb.width, h = cb.height, off = pl.song ? pl.start - pl.song.start : 0; x.clearRect(0, 0, w, h); x.fillStyle = '#18181c'; x.fillRect(0, 0, w, h);
  if (A && A.state === 'ready') {
    x.strokeStyle = '#25d9cd'; x.lineWidth = 1.5; x.beginPath();
    for (let px = 0; px < w; px++) { const i = Math.floor((off + px / w * dur) * A.rate); if (i < 0 || i >= A.n) continue; const y = h - 4 - A.bass[i] * (h - 10); px ? x.lineTo(px, y) : x.moveTo(px, y); } x.stroke();
    for (let px = 0; px < w; px++) { const i = Math.floor((off + px / w * dur) * A.rate); if (i < 0 || i >= A.n) continue; if (A.snare[i] > .6) { x.fillStyle = 'rgba(255,170,60,.5)'; x.fillRect(px, 0, 1, h * .5); } if (A.kick[i] > .6) { x.fillStyle = 'rgba(255,77,141,.5)'; x.fillRect(px, h * .5, 1, h * .5); } }
    A.strong.forEach(ts_ => { const px = (ts_ - off) / dur * w; if (px >= 0 && px <= w) { x.fillStyle = '#fff'; x.beginPath(); x.arc(px, 6, 3, 0, 7); x.fill(); } });
  }
  x.fillStyle = '#fff'; x.fillRect(iLt / dur * w, 0, 2, h);
}
function syncAud(force) {
  const on = $('isnd').checked, pl = iPlacement(iDraft.dur), song = pl.song;
  if (!on || !song || !iPlay) { if (iAud) iAud.pause(); return; }
  if (!iAud) iAud = new Audio(song.url); const target = song.off + (pl.start - song.start) + iLt;
  if (force || Math.abs(iAud.currentTime - target) > .25) iAud.currentTime = target; if (iAud.paused) iAud.play().catch(() => {});
}
function openIntroStudio(c) {
  if (!INTROS.length) { $('st').textContent = 'Chưa nạp được các mẫu intro (effects/intros.js).'; return; }
  iEdit = c || null; iDraft = c ? cloneO(c.it) : introDefaults(1); if (c) iDraft.dur = c.dur; iSel = 0; iLt = 0; iPlay = true; iTouched = !!c;
  const song = c ? songOf(c) : firstSong(); if (song) analysisFor(song); $('isnd').checked = false;
  const cvp = $('icv'); cvp.width = 640; cvp.height = Math.round(640 * H / W);
  $('iapply').textContent = c ? 'LƯU THAY ĐỔI' : 'ÁP DỤNG INTRO'; $('imode').textContent = c ? 'Đang sửa clip intro trên Timeline' : 'Tạo intro mới → chèn vào đầu hình ảnh của bài hát đầu tiên';
  $('iplay').textContent = 'Pause'; renderIntroUI(); if (!$('idlg').open) $('idlg').showModal(); iLast = performance.now(); cancelAnimationFrame(iRaf); iRaf = requestAnimationFrame(introLoop);
}
function closeIntro() { cancelAnimationFrame(iRaf); iRaf = 0; if (iAud) { iAud.pause(); iAud = null; } if ($('idlg').open) $('idlg').close(); }
function applyIntro() {
  const d = cloneO(iDraft);
  if (iEdit) { iEdit.it = d; iEdit.dur = Math.max(.5, d.dur); iEdit.name = 'INTRO · ' + (INTROS.find(x => x.id === d.tpl) || {}).name; commit(); renderTL(); renderInsp(); closeIntro(); $('st').textContent = 'Đã lưu: intro trên Timeline đã được cập nhật.'; return; }
  const pl = iPlacement(d.dur); d.dur = pl.dur; d.song = pl.song ? pl.song.gid : '';
  const c = makeIntro({ start: pl.start, dur: pl.dur, track: pl.track, it: d }); clips.push(c); select(c); commit(); closeIntro();
  $('st').textContent = pl.song ? `Đã chèn intro vào đầu hình ảnh của bài "${pl.song.name}" (${fmt(pl.start)}, hàng ${TR[pl.track].n}). Nhấn đúp vào clip để chỉnh lại.` : 'Đã chèn intro (chưa có bài hát nên chưa có beat sync). Thêm nhạc rồi mở lại intro để đồng bộ.';
}
$('ictl').addEventListener('input', e => {
  const el = e.target, v = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value;
  if (el.id !== 'ikeep') iTouched = true;
  if (el.dataset.p) { setP(iDraft, el.dataset.p, v); if (el.dataset.p === 'dur') syncAud(true); }
  else if (el.dataset.l && iDraft.layers[iSel]) { iDraft.layers[iSel][el.dataset.l] = el.type === 'range' ? +el.value : v; if (el.dataset.l === 'text') { const b = $('ictl').querySelector('.ilay.on'); if (b) b.textContent = (v || '(trống)').slice(0, 14); } }
});
$('ictl').addEventListener('click', e => {
  const cd = e.target.closest('.icard'), lb = e.target.closest('.ilay');
  if (cd) {
    const id = +cd.dataset.tpl; if ($('ikeep').checked && iTouched) iDraft.tpl = id; else { const nd = introDefaults(id); nd.dur = iDraft.dur; nd.song = iDraft.song; nd.rx = iDraft.rx; nd.speed = iDraft.speed; iDraft = nd; iSel = 0; } renderIntroUI();
  } else if (lb) { iSel = +lb.dataset.i; renderIntroUI(); }
  else if (e.target.id === 'iladd') { iTouched = true; iDraft.layers.push({ text: 'TEXT', font: 'Oswald', size: 70, x: 50, y: 50, color: iDraft.col.text }); iSel = iDraft.layers.length - 1; renderIntroUI(); }
  else if (e.target.id === 'ildel') { iTouched = true; if (iDraft.layers.length) { iDraft.layers.splice(iSel, 1); iSel = Math.max(0, iSel - 1); renderIntroUI(); } }
});
$('iclose').onclick = closeIntro; $('iapply').onclick = applyIntro; $('introb').onclick = () => openIntroStudio();
$('idlg').addEventListener('cancel', e => { e.preventDefault(); closeIntro(); });
$('iplay').onclick = () => { iPlay = !iPlay; $('iplay').textContent = iPlay ? 'Pause' : 'Play'; syncAud(true); };
$('iseek').oninput = e => { iLt = +e.target.value; iPlay = false; $('iplay').textContent = 'Play'; syncAud(false); };
$('isnd').onchange = () => { if (!$('isnd').checked && iAud) { iAud.pause(); iAud = null; } else syncAud(true); };

/* ---- Lưu file, phím tắt, cài đặt ---- */
function fname() {
  const d = new Date(), p = n => String(n).padStart(2, '0');
  return (set.name || 'visualizer').replace('{date}', `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`).replace('{time}', p(d.getHours()) + p(d.getMinutes())).replace('{ratio}', curRatio.replace(':', 'x')).replace(/[\\/:*?"<>|]/g, '_');
}
async function saveBlob(blob, target, ext = 'webm', nameArg) {
  const name = nameArg || fname() + '.' + ext;
  try {
    if (!target && dirH && (await dirH.queryPermission({ mode: 'readwrite' })) === 'granted') target = await dirH.getFileHandle(name, { create: true });
    if (target) { const w = await target.createWritable(); await w.write(blob); await w.close(); $('st').textContent = 'Đã lưu: ' + (target.name || name); return true; }
  } catch (e) { console.error(e); }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  $('st').textContent = 'Đã xuất xong, file được tải xuống thư mục Tải xuống của trình duyệt: ' + name;
  return false;   // tải qua trình duyệt: file tạm vẫn đang được đọc, chưa xóa được
}
const idb = (m, v) => new Promise((res, rej) => {
  const o = indexedDB.open('vizstudio', 1);
  o.onupgradeneeded = () => o.result.createObjectStore('kv');
  o.onsuccess = () => { const st = o.result.transaction('kv', 'readwrite').objectStore('kv'), q = m === 'get' ? st.get('dir') : m === 'set' ? st.put(v, 'dir') : st.delete('dir'); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); };
  o.onerror = () => rej(o.error);
});
idb('get').then(h => { if (h) dirH = h; }).catch(() => {});
const dirLabel = () => $('dirn').textContent = dirH ? '📁 ' + dirH.name : 'Chưa chọn (dùng thư mục Tải xuống của trình duyệt)';
function zoomBy(d) { set.fit = false; saveSet(); pps = Math.max(.3, Math.min(300, pps * (d > 0 ? 1.25 : .8))); $('zoom').value = vFromP(pps); updTg(); centerPlayhead(); }
const ACTIONS = {
  play: ['Phát / Dừng', () => $('pp').click()], split: ['Cắt clip', split], del: ['Xóa clip', del],
  undo: ['Hoàn tác', undo], redo: ['Làm lại', redo], export: ['Xuất video', () => $('ex').click()],
  home: ['Về đầu', () => { t = 0; sync(true); }], back: ['Lùi 1 giây', () => { t = Math.max(0, t - 1); sync(true); }],
  fwd: ['Tiến 1 giây', () => { t = Math.min(total(), t + 1); sync(true); }], zin: ['Zoom timeline +', () => zoomBy(10)], zout: ['Zoom timeline −', () => zoomBy(-10)],
  magnet: ['Nam châm đường chính', () => $('tg-magnet').click()], snap: ['Tự động căn chỉnh', () => $('tg-snap').click()], link: ['Bật/tắt liên kết', () => $('tg-link').click()],
  hide: ['Ẩn/hiện clip', toggleHide], mute: ['Tắt/bật tiếng clip', toggleMute],
  fit: ['Vừa khung timeline', () => $('tg-fit').click()],
  text: ['Thêm văn bản', () => addText()], match: ['Khớp ảnh với nhạc cùng tên', () => matchByName()], save: ['Lưu dự án', () => saveProject().catch(console.error)], projects: ['Mở danh sách dự án', () => openProjects()], selall: ['Chọn tất cả clip (bôi đen)', () => setSel(clips.slice())], selnone: ['Bỏ chọn', () => setSel([])], copy: ['Sao chép clip', copyClip], cut: ['Cắt rời (Cut) clip', cutClip], dup: ['Nhân đôi clip', dupClip]
};
function comboOf(e) {
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return '';
  const k = e.code === 'Space' ? 'Space' : e.key.length === 1 ? e.key.toUpperCase() : e.key;
  return [(e.ctrlKey || e.metaKey) && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', k].filter(Boolean).join('+');
}
function labels() {
  const ks = keys(); $('split').textContent = `Cắt (${ks.split || '—'})`; $('del').textContent = `Xóa (${ks.del || '—'})`;
  $('undo').title = `Hoàn tác (${ks.undo})`; $('redo').title = `Làm lại (${ks.redo})`; $('ex').title = `Xuất (${ks.export})`;
  $('hid').textContent = `👁 Ẩn (${ks.hide || '—'})`; $('mut').textContent = `🔇 Tắt tiếng (${ks.mute || '—'})`; $('tg-fit').textContent = `⤢ Vừa khung (${ks.fit || '—'})`;
  $('cp').title = `Sao chép (${ks.copy || '—'})`; $('ps').title = 'Dán tại playhead (Ctrl+V)';
  $('tg-fit').title = 'Tự co giãn timeline vừa khít độ dài dự án (kéo thanh Zoom sẽ chuyển sang zoom tay)';
  $('tg-magnet').title = `Nam châm đường chính (${ks.magnet}): clip trên V1 tự dính liền nhau, không để khoảng trống`;
  $('tg-snap').title = `Tự động căn chỉnh (${ks.snap}): hít vào playhead, đầu/cuối clip khác khi kéo`;
  $('tg-link').title = `Liên kết (${ks.link}): clip ở hàng khác nằm trên một clip V1 sẽ di chuyển cùng clip đó`;
}
function renderKeys() {
  const box = $('keys'), ks = keys(); box.innerHTML = '';
  Object.entries(ACTIONS).forEach(([id, [label]]) => {
    const row = document.createElement('div'); row.className = 'krow'; row.innerHTML = `<span>${label}</span>`;
    const b = document.createElement('button'); b.className = 'alt key'; b.textContent = ks[id] || '—';
    b.onclick = () => {
      capturing = true; b.textContent = 'Nhấn phím… (Esc: hủy)';
      const h = ev => {
        ev.preventDefault(); ev.stopPropagation(); const cb = comboOf(ev); if (!cb) return;
        removeEventListener('keydown', h, true); capturing = false;
        if (ev.key !== 'Escape') { for (const k in ks) if (ks[k] === cb && k !== id) set.keys[k] = ''; set.keys[id] = cb; saveSet(); }
        renderKeys(); labels();
      };
      addEventListener('keydown', h, true);
    };
    row.append(b); box.append(row);
  });
}
$('setb').onclick = () => {
  renderKeys(); dirLabel(); $('fname').value = set.name; $('ask').checked = set.ask; $('autosave').checked = set.autosave; $('automatch').checked = set.autoMatch; $('tsname').value = set.tsName; $('sens').value = set.sens; $('smooth').value = set.smooth; $('beatt').value = set.beat;
  $('fsnote').textContent = window.showDirectoryPicker ? '' : 'Trình duyệt này không hỗ trợ chọn thư mục: file sẽ lưu vào thư mục Tải xuống mặc định.';
  $('dlg').querySelectorAll('input[type=range]').forEach(x => x._num && (x._num.value = +(+x.value).toFixed(3)));
  $('dlg').showModal();
};
$('dclose').onclick = () => $('dlg').close();
$('fname').oninput = e => { set.name = e.target.value; saveSet(); };
$('ask').onchange = e => { set.ask = e.target.checked; saveSet(); };
$('autosave').onchange = e => { set.autosave = e.target.checked; saveSet(); };
$('automatch').onchange = e => { set.autoMatch = e.target.checked; saveSet(); };
$('mtc').onclick = matchByName; $('tadd').onclick = addTitlesForImages; $('tdel').onclick = removeAllTitles;
$('autotitle').checked = set.autoTitle; $('autotitle').onchange = e => { set.autoTitle = e.target.checked; saveSet(); };
$('tsname').oninput = e => { set.tsName = e.target.value; saveSet(); };
$('sens').oninput = e => { set.sens = +e.target.value; saveSet(); };
$('smooth').oninput = e => { set.smooth = +e.target.value; an && (an.smoothingTimeConstant = set.smooth); saveSet(); };
$('beatt').oninput = e => { set.beat = +e.target.value; saveSet(); };
$('pick').onclick = async () => {
  if (!window.showDirectoryPicker) { $('fsnote').textContent = 'Trình duyệt không hỗ trợ chọn thư mục (dùng Chrome/Edge).'; return; }
  try { dirH = await showDirectoryPicker({ mode: 'readwrite' }); $('fsnote').textContent = ''; try { await idb('set', dirH); } catch (e) {} }
  catch (e) { if (e.name !== 'AbortError') $('fsnote').textContent = 'Không chọn được thư mục trong khung này (' + e.name + '). Hãy mở trang ở tab riêng hoặc dùng bản chạy trên máy.'; }
  dirLabel();
};
$('unpick').onclick = async () => { dirH = null; try { await idb('del'); } catch (e) {} dirLabel(); };
$('kreset').onclick = () => { set.keys = {}; saveSet(); renderKeys(); labels(); };
$('undo').onclick = undo; $('redo').onclick = redo;
$('insp').addEventListener('change', () => { commit(); renderTL(); });
$('selkind').onchange = e => {
  const v = e.target.value; e.target.selectedIndex = 0;
  const f = { all: () => true, img_audio: c => c.type === 'image' || c.type === 'audio', image: c => c.type === 'image', audio: c => c.type === 'audio', video: c => c.type === 'video', text: c => c.type === 'text', fx: c => c.type === 'fx' }[v];
  if (v === 'none') setSel([]); else if (f) setSel(clips.filter(f));
};
$('cp').onclick = copyClip; $('ps').onclick = () => pasteClip();
addEventListener('paste', e => {   // Ctrl+V: dán file ảnh/video/nhạc từ bộ nhớ tạm, hoặc dán clip đã sao chép
  if (e.target.matches('input[type=text],input[type=number],textarea')) return;
  const files = [...(e.clipboardData ? e.clipboardData.files : [])].filter(f => /^(image|video|audio)/.test(f.type));
  if (files.length) { e.preventDefault(); addFiles(files); } else if (clipBuf) { e.preventDefault(); pasteClip(); }
});
$('hid').onclick = toggleHide; $('mut').onclick = toggleMute; $('mm').onclick = () => { mm = !mm; applyMaster(); };
const tgs = { magnet: 'tg-magnet', snap: 'tg-snap', link: 'tg-link', fit: 'tg-fit' };
function updTg() { for (const k in tgs) $(tgs[k]).classList.toggle('on', !!set[k]); renderTL(); }
for (const k in tgs) $(tgs[k]).onclick = () => {
  set[k] = !set[k]; saveSet();
  if (k === 'magnet' && set.magnet) { const lm = linkMap(); packMain(); applyLinks(lm); sync(true); commit(); }
  updTg();
};
/* Ô số bên cạnh mỗi thanh trượt: bấm vào và gõ giá trị chính xác */
function numify(root) {
  root.querySelectorAll('input[type=range]').forEach(r => {
    if (r._num) return;
    const o = r.nextElementSibling; if (o && o.tagName === 'OUTPUT') o.remove();
    const n = document.createElement('input'); n.type = 'number'; n.className = 'num'; n.min = r.min; n.max = r.max; n.step = r.step || 'any'; n.value = +(+r.value).toFixed(3);
    n.oninput = () => {
      if (n.value === '' || isNaN(+n.value)) return;
      r.value = Math.max(+r.min, Math.min(+r.max, +n.value)); r.dispatchEvent(new Event('input', { bubbles: true }));
    };
    n.onchange = () => { n.value = +(+r.value).toFixed(3); };
    r.addEventListener('input', () => { if (document.activeElement !== n) n.value = +(+r.value).toFixed(3); });
    r.after(n); r._num = n;
  });
}
numify($('tab-col')); numify($('dlg'));
new ResizeObserver(() => { if (set.fit && !dragging) renderTL(); }).observe($('tl'));
renderPF(); renderPresets(); renderInsp(); renderTL(); commit(); labels(); updTg(); autoRestore();
if (JOB) {   // khung ẩn: báo sẵn sàng rồi chờ lệnh từ trang chính
  addEventListener('message', e => { const m = e.data || {}; if (m.type === 'job') runJobFrame(m); else if (m.type === 'cancel') abortX = true; });
  parent.postMessage({ type: 'ready' }, '*');
}
})();

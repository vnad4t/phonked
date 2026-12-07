/* Service worker: dùng được khi không có mạng sau lần mở đầu tiên. Đổi VERSION khi bạn cập nhật app. */
const VERSION = 'viz-v10', FONTS = 'viz-fonts';
const SHELL = ["./", "index.html", "style.css", "app.js", "manifest.webmanifest", "libs/mp4-muxer.js", "libs/lame.min.js", "libs/webm-muxer.js", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png", "effects/ascension.js", "effects/bars.js", "effects/blur.js", "effects/circle.js", "effects/custom-example.js", "effects/edit-pack.js", "effects/particles-pack.js", "effects/particles.js", "effects/transitions.js", "effects/intros.js", "effects/wave.js"];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && k !== FONTS).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET') return;
  if (u.hostname.startsWith('fonts.g')) {   // Google Fonts: lưu lại để lần sau có chữ đẹp cả khi offline
    e.respondWith(caches.open(FONTS).then(async c => { const hit = await c.match(r); const net = fetch(r).then(x => { if (x.ok || x.type === 'opaque') c.put(r, x.clone()); return x; }).catch(() => hit); return hit || net; }));
    return;
  }
  if (u.origin === location.origin) e.respondWith(caches.open(VERSION).then(async c => {   // file của app: dùng bản đã lưu, đồng thời cập nhật ngầm
    const hit = await c.match(r, { ignoreSearch: true }), net = fetch(r).then(x => { if (x.ok) c.put(r, x.clone()); return x; }).catch(() => hit);
    return hit || net;
  }));
});

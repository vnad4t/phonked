/* Làm mờ: làm mờ mọi thứ nằm DƯỚI nó (nền, video, hiệu ứng trước). Dùng làm nền mờ / chuyển cảnh mờ. */
Visualizer.registerEffect({
  id: 'blur', name: 'Làm mờ', noTransform: true,
  controls: [
    { key: 'amt', label: 'Độ mờ (px)', type: 'range', min: 1, max: 60, step: 1, value: 12 },
    { key: 'react', label: 'Mờ theo bass', type: 'check', value: true }
  ],
  draw(g, a, P) {
    const src = g.canvas, c = a.state.c || (a.state.c = document.createElement('canvas'));
    if (c.width !== src.width || c.height !== src.height) { c.width = src.width; c.height = src.height; }
    const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); x.drawImage(src, 0, 0);
    const px = P.amt * (P.react ? .4 + a.bass * 1.2 * a.I : 1), m = px * 1.5;
    g.fillStyle = '#000'; g.fillRect(0, 0, a.W, a.H);
    g.filter = `blur(${px * (a.S || 1)}px)`; g.drawImage(c, -m, -m, a.W + 2 * m, a.H + 2 * m);
  }
});

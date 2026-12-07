/* ===== MẪU HIỆU ỨNG TỰ VIẾT - copy file này, đổi id/name/draw rồi nạp =====
   a.W, a.H     : kích thước canvas (1280x720)
   a.F[0..1023] : phổ tần số (0-255, thấp -> cao)     a.D : dạng sóng (0-255)
   a.bass/mid/hi: 0..1      a.beat: 1 khi có nhịp, giảm dần      a.T: giây
   a.I          : độ mạnh (thanh trượt)                a.mix(t): màu theo bảng màu (t 0..1)
   a.state      : object lưu dữ liệu riêng (reset mỗi khi chọn hiệu ứng, xem init)
   Dùng ctx g như canvas 2D bình thường.
*/
Visualizer.registerEffect({
  id: 'neon-grid', name: 'Lưới neon (mẫu)',
  draw(g, a) {
    const cols = 32, rows = 18, sx = a.W / cols, sy = a.H / rows;
    g.shadowBlur = 10;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const v = a.F[Math.floor((x / cols) * 200) + 2] / 255;
      const r = 2 + v * 10 * a.I * (1 - Math.abs(y - rows / 2) / rows) + a.beat * 3;
      g.fillStyle = g.shadowColor = a.mix(x / cols);
      g.beginPath(); g.arc(x * sx + sx / 2, y * sy + sy / 2, r, 0, 7); g.fill();
    }
  }
});

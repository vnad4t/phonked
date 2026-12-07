# Đưa Music Visualizer Studio ra thành app

## Cách 1: PWA (nhanh nhất, miễn phí, chạy cả khi không có mạng)
Đã làm sẵn trong thư mục: `manifest.webmanifest`, `sw.js`, `icons/`, nút "⬇ Cài app".
1. Đưa **cả thư mục** này lên một chỗ chạy HTTPS (chọn 1):
   - **Netlify Drop**: vào app.netlify.com/drop, kéo thả thư mục vào.
   - **GitHub Pages**: đẩy thư mục lên GitHub, Settings > Pages > chọn nhánh main.
   - **Vercel / Cloudflare Pages**: tạo project từ thư mục.
2. Mở link bằng Chrome hoặc Edge. Bấm nút **⬇ Cài app** ở thanh trên, hoặc biểu tượng cài đặt trên thanh địa chỉ.
3. App có icon riêng, mở trong cửa sổ riêng, dùng offline sau lần mở đầu tiên.
- Muốn thử trên máy: chạy `python -m http.server 8000` trong thư mục rồi mở http://localhost:8000
- Cập nhật app: sửa file rồi đổi `VERSION` trong `sw.js` (ví dụ `viz-v2`).

## Cách 2: Ứng dụng desktop (.exe / .dmg / .AppImage) bằng Electron
Đã làm sẵn `package.json` và `electron-main.js`. Cần cài Node.js (nodejs.org).
```
npm install
npm start          # chạy thử như một app
npm run dist       # đóng gói; file cài đặt nằm trong thư mục dist/
```
- Windows ra file `.exe` cài đặt, macOS ra `.dmg`, Linux ra `.AppImage`. Mỗi hệ điều hành nên đóng gói trên chính hệ điều hành đó.
- Electron dùng Chromium đi kèm nên xuất MP4 (H.264), chọn thư mục lưu hoạt động giống Chrome. Cửa sổ thu nhỏ cũng không làm xuất video chậm lại.
- Muốn app có font đẹp khi không có mạng: tải các font về thư mục `fonts/` rồi khai báo `@font-face` trong `style.css`.

## Điện thoại / máy tính bảng
Giao diện này thiết kế cho máy tính (nhiều bảng, dùng chuột và phím tắt), và xuất MP4 4K cần nhiều RAM. Nên dùng bản PWA trên máy tính bảng lớn; bản app điện thoại (Capacitor) cần thiết kế lại giao diện cảm ứng.

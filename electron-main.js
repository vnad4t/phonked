/* Vỏ Electron: chạy web này như ứng dụng desktop (Windows / macOS / Linux) bằng Chromium đi kèm,
   nên WebCodecs (xuất MP4 H.264), File System Access (chọn thư mục lưu) hoạt động như trên Chrome. */
const { app, BrowserWindow, Menu, session } = require('electron');
const path = require('path');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
function createWindow() {
  const win = new BrowserWindow({
    width: 1500, height: 940, minWidth: 1000, minHeight: 700, backgroundColor: '#0e0e11', title: 'Music Visualizer Studio',
    icon: path.join(__dirname, 'icons', 'icon-512.png'),
    webPreferences: { backgroundThrottling: false, contextIsolation: true, nodeIntegration: false }   // backgroundThrottling:false: xuất video không bị chậm khi thu nhỏ cửa sổ
  });
  if (process.platform !== 'darwin') Menu.setApplicationMenu(null);
  win.loadFile('index.html');
}
app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => cb(true));
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

import { app, BrowserWindow, shell } from 'electron';
import { join } from 'node:path';
import { registerPresetHandlers } from './ipc/preset-handler';
import { registerChatHandlers } from './ipc/chat-handler';
import { registerSettingsHandlers } from './ipc/settings-handler';
import { registerStorageHandlers } from './ipc/storage-handler';
import { registerExportHandlers } from './ipc/export-handler';
import { registerSampleHandlers } from './ipc/sample-handler';

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 720,
    backgroundColor: '#0a0a0f',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.on('ready-to-show', () => win.show());

  win.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: 'deny' };
  });

  const devUrl = process.env['ELECTRON_RENDERER_URL'];
  if (devUrl) {
    void win.loadURL(devUrl);
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'));
  }
}

app.whenReady().then(() => {
  registerPresetHandlers();
  registerChatHandlers();
  registerSettingsHandlers();
  registerStorageHandlers();
  registerExportHandlers();
  registerSampleHandlers();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

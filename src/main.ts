import { app, BrowserWindow } from 'electron';
import started from 'electron-squirrel-startup';
import path from 'node:path';

import { registerSettingsIpc } from './main/settings-store';
import { configureUserDataDir } from './main/user-data';

const createWindow = async () => {
  const mainWindow = new BrowserWindow({
    height: 600,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
    },
    width: 800,
  });

  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    mainWindow.webContents.openDevTools();
    await mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
  } else {
    await mainWindow.loadFile(
      path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`),
    );
  }
};

// WHY: Exit early while Squirrel handles Windows installer shortcuts.
if (started) {
  app.quit();
} else {
  // WHY: Override userData before app.whenReady() so Chromium profiles and electron-store stay isolated per worktree.
  configureUserDataDir(app);

  app
    .whenReady()
    .then(async () => {
      registerSettingsIpc();
      await createWindow();

      app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
          createWindow().catch((cause: unknown) => {
            console.error('Failed to recreate main window:', cause);
          });
        }
      });
    })
    .catch((cause: unknown) => {
      console.error('Failed to initialize Electron app:', cause);
      app.quit();
    });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}

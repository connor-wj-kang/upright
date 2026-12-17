import { app, BrowserWindow, session } from 'electron';
import started from 'electron-squirrel-startup';
import path from 'node:path';

import {
  hardenWebContents,
  installContentSecurityPolicy,
  installCrashHandlers,
} from './main/security';
import { registerSettingsIpc } from './main/settings-store';
import { configureUserDataDir } from './main/user-data';

const resolveConvexUrl = (): string | undefined => {
  const buildConvexUrl = import.meta.env.VITE_CONVEX_URL?.trim() || undefined;
  if (app.isPackaged) {
    return buildConvexUrl;
  }
  return process.env.VITE_CONVEX_URL?.trim() || buildConvexUrl;
};

const createWindow = async () => {
  const mainWindow = new BrowserWindow({
    height: 600,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, 'preload.cjs'),
      sandbox: true,
    },
    width: 800,
  });

  const rendererHtmlPath = path.join(
    __dirname,
    `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`,
  );

  hardenWebContents(mainWindow.webContents, {
    devServerUrl: MAIN_WINDOW_VITE_DEV_SERVER_URL,
    rendererHtmlPath,
  });

  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    mainWindow.webContents.openDevTools();
    await mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
  } else {
    await mainWindow.loadFile(rendererHtmlPath);
  }
};

// WHY: Exit early while Squirrel handles Windows installer shortcuts.
if (started) {
  app.quit();
} else {
  installCrashHandlers({ app });
  // WHY: Override userData before app.whenReady() so Chromium profiles and electron-store stay isolated per worktree.
  configureUserDataDir(app);

  app
    .whenReady()
    .then(async () => {
      installContentSecurityPolicy(session.defaultSession, {
        convexUrl: resolveConvexUrl(),
        devServerUrl: MAIN_WINDOW_VITE_DEV_SERVER_URL,
      });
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

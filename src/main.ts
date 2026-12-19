import { app, BrowserWindow, protocol, session } from 'electron';
import started from 'electron-squirrel-startup';
import path from 'node:path';

import { registerHistoryIpc } from './main/history-store';
import {
  MEDIAPIPE_PRIVILEGED_SCHEME,
  registerMediaPipeAssetProtocol,
} from './main/mediapipe-assets';
import { registerPostureIpc } from './main/posture-ipc';
import {
  registerReminderOverlay,
  type ReminderOverlayController,
} from './main/reminder-overlay';
import {
  hardenWebContents,
  installContentSecurityPolicy,
  installCrashHandlers,
  installPermissionHandlers,
} from './main/security';
import { registerSettingsIpc } from './main/settings-store';
import { createTrayController, type TrayController } from './main/tray';
import { configureUserDataDir } from './main/user-data';

let isQuitting = false;
let mainWindow: BrowserWindow | null = null;
let reminderOverlay: null | ReminderOverlayController = null;
let trayController: null | TrayController = null;

const resolveConvexUrl = (): string | undefined => {
  const buildConvexUrl = import.meta.env.VITE_CONVEX_URL?.trim() || undefined;
  if (app.isPackaged) {
    return buildConvexUrl;
  }
  return process.env.VITE_CONVEX_URL?.trim() || buildConvexUrl;
};

const resolveRendererHtmlPath = (): string =>
  path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`);

const resolveMediaPipeAssetsRootDir = (): string =>
  MAIN_WINDOW_VITE_DEV_SERVER_URL
    ? path.join(app.getAppPath(), 'public', 'mediapipe')
    : path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/mediapipe`);

const createWindow = async (): Promise<BrowserWindow> => {
  const window = new BrowserWindow({
    height: 740,
    minHeight: 620,
    minWidth: 900,
    ...(process.platform === 'darwin'
      ? { titleBarStyle: 'hiddenInset' as const }
      : {}),
    webPreferences: {
      backgroundThrottling: false,
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, 'preload.cjs'),
      sandbox: true,
    },
    width: 1120,
  });

  mainWindow = window;

  window.on('close', (event) => {
    if (!isQuitting && process.platform === 'darwin') {
      event.preventDefault();
      window.hide();
    }
  });

  window.on('closed', () => {
    if (mainWindow === window) {
      mainWindow = null;
    }
  });

  const rendererHtmlPath = resolveRendererHtmlPath();

  hardenWebContents(window.webContents, {
    devServerUrl: MAIN_WINDOW_VITE_DEV_SERVER_URL,
    rendererHtmlPath,
  });

  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    window.webContents.openDevTools();
    await window.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
  } else {
    await window.loadFile(rendererHtmlPath);
  }

  return window;
};

const showMainWindow = async (): Promise<BrowserWindow> => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) {
      mainWindow.restore();
    }
    mainWindow.show();
    mainWindow.focus();
    return mainWindow;
  }
  return await createWindow();
};

// WHY: Exit early while Squirrel handles Windows installer shortcuts.
if (started) {
  app.quit();
} else {
  installCrashHandlers({ app });
  // WHY: Override userData before app.whenReady() so Chromium profiles and electron-store stay isolated per worktree.
  configureUserDataDir(app);
  // WHY: Custom schemes must be registered as privileged before app.whenReady() so fetch() and WASM streaming work.
  protocol.registerSchemesAsPrivileged([MEDIAPIPE_PRIVILEGED_SCHEME]);

  app.on('before-quit', () => {
    isQuitting = true;
    trayController?.destroy();
    trayController = null;
    reminderOverlay?.destroy();
    reminderOverlay = null;
  });

  app
    .whenReady()
    .then(async () => {
      const rendererHtmlPath = resolveRendererHtmlPath();

      registerMediaPipeAssetProtocol(protocol, {
        assetsRootDir: resolveMediaPipeAssetsRootDir(),
      });
      installContentSecurityPolicy(session.defaultSession, {
        convexUrl: resolveConvexUrl(),
        devServerUrl: MAIN_WINDOW_VITE_DEV_SERVER_URL,
      });
      installPermissionHandlers(session.defaultSession, {
        devServerUrl: MAIN_WINDOW_VITE_DEV_SERVER_URL,
        rendererHtmlPath,
      });
      registerSettingsIpc();
      registerHistoryIpc();
      registerPostureIpc();
      reminderOverlay = registerReminderOverlay({
        devServerUrl: MAIN_WINDOW_VITE_DEV_SERVER_URL,
        rendererHtmlPath,
      });
      trayController = createTrayController({
        devServerUrl: MAIN_WINDOW_VITE_DEV_SERVER_URL,
        getMainWindow: () => mainWindow,
        rendererHtmlPath,
        showMainWindow,
      });
      await createWindow();

      app.on('activate', () => {
        showMainWindow().catch((cause: unknown) => {
          console.error('Failed to show main window:', cause);
        });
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

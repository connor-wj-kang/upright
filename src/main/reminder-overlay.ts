import { BrowserWindow, ipcMain, screen } from 'electron';
import path from 'node:path';

import { edgeGlowStateSchema } from '../shared/history';
import { REMINDER_IPC_CHANNELS } from '../shared/ipc';
import { hardenWebContents } from './security';

export type RegisterReminderOverlayOptions = {
  devServerUrl?: string;
  preloadPath?: string;
  rendererHtmlPath: string;
};

export type ReminderOverlayController = {
  destroy: () => void;
  setActive: (active: boolean) => Promise<boolean>;
};

export const registerReminderOverlay = (
  options: RegisterReminderOverlayOptions,
): ReminderOverlayController => {
  const preloadPath =
    options.preloadPath ?? path.join(__dirname, 'preload.cjs');

  let desiredActive = false;
  let overlayWindow: BrowserWindow | null = null;

  const ensureOverlayWindow = async (): Promise<BrowserWindow> => {
    if (overlayWindow && !overlayWindow.isDestroyed()) {
      return overlayWindow;
    }

    const { workArea } = screen.getPrimaryDisplay();
    const overlay = new BrowserWindow({
      alwaysOnTop: true,
      focusable: false,
      frame: false,
      fullscreenable: false,
      hasShadow: false,
      height: workArea.height,
      movable: false,
      resizable: false,
      show: false,
      skipTaskbar: true,
      transparent: true,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        preload: preloadPath,
        sandbox: true,
      },
      width: workArea.width,
      x: workArea.x,
      y: workArea.y,
    });

    hardenWebContents(overlay.webContents, {
      devServerUrl: options.devServerUrl,
      rendererHtmlPath: options.rendererHtmlPath,
    });

    overlay.setIgnoreMouseEvents(true, { forward: true });
    overlay.setAlwaysOnTop(true, 'floating');
    if (typeof overlay.setVisibleOnAllWorkspaces === 'function') {
      overlay.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    }

    overlay.on('closed', () => {
      if (overlayWindow === overlay) {
        overlayWindow = null;
      }
    });

    overlayWindow = overlay;

    if (options.devServerUrl) {
      const overlayUrl = new URL(
        '/#/edge-glow',
        options.devServerUrl,
      ).toString();
      await overlay.loadURL(overlayUrl);
    } else {
      await overlay.loadFile(options.rendererHtmlPath, { hash: '/edge-glow' });
    }

    return overlay;
  };

  const setActive = async (active: boolean): Promise<boolean> => {
    desiredActive = active;

    if (!active) {
      if (overlayWindow && !overlayWindow.isDestroyed()) {
        overlayWindow.hide();
      }
      return true;
    }

    try {
      const overlay = await ensureOverlayWindow();
      if (!desiredActive || overlay.isDestroyed()) {
        return true;
      }
      const { workArea } = screen.getPrimaryDisplay();
      if (typeof overlay.setBounds === 'function') {
        overlay.setBounds(workArea);
      }
      overlay.setIgnoreMouseEvents(true, { forward: true });
      overlay.setAlwaysOnTop(true, 'floating');
      overlay.showInactive();
      return true;
    } catch {
      return false;
    }
  };

  ipcMain.handle(
    REMINDER_IPC_CHANNELS.setEdgeGlow,
    async (_event, rawActive: unknown): Promise<boolean> => {
      const active = edgeGlowStateSchema.parse(rawActive);
      return await setActive(active);
    },
  );

  const destroy = (): void => {
    desiredActive = false;
    if (overlayWindow && !overlayWindow.isDestroyed()) {
      overlayWindow.destroy();
    }
    overlayWindow = null;

    if (typeof ipcMain.removeHandler === 'function') {
      ipcMain.removeHandler(REMINDER_IPC_CHANNELS.setEdgeGlow);
    }
  };

  return {
    destroy,
    setActive,
  };
};

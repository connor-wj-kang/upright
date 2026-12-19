import {
  BrowserWindow,
  ipcMain,
  type NativeImage,
  nativeImage,
  screen,
  Tray,
} from 'electron';
import path from 'node:path';

import {
  defaultTrayState,
  trayActionSchema,
  trayNavigatePayloadSchema,
  type TrayStatePayload,
  trayStatePayloadSchema,
} from '../shared/history';
import { TRAY_IPC_CHANNELS } from '../shared/ipc';
import { hardenWebContents } from './security';

const TRAY_ICON_SIZE = 18;
const TRAY_POPOVER_HEIGHT = 360;
const TRAY_POPOVER_WIDTH = 320;
const TRAY_POPOVER_MARGIN = 8;

export type CreateTrayControllerOptions = {
  devServerUrl?: string;
  getMainWindow: () => BrowserWindow | null;
  platform?: NodeJS.Platform;
  preloadPath?: string;
  rendererHtmlPath: string;
  showMainWindow: () => BrowserWindow | null | Promise<BrowserWindow | null>;
};

export type TrayController = {
  destroy: () => void;
  getState: () => TrayStatePayload;
  hidePopover: () => void;
  togglePopover: () => Promise<void>;
};

const paintCircle = (
  bitmap: Buffer,
  centerX: number,
  centerY: number,
  radius: number,
  bgra: readonly [number, number, number, number],
): void => {
  const radiusSq = radius * radius;
  for (let y = 0; y < TRAY_ICON_SIZE; y += 1) {
    for (let x = 0; x < TRAY_ICON_SIZE; x += 1) {
      const dx = x + 0.5 - centerX;
      const dy = y + 0.5 - centerY;
      if (dx * dx + dy * dy <= radiusSq) {
        const offset = (y * TRAY_ICON_SIZE + x) * 4;
        bitmap[offset] = bgra[0];
        bitmap[offset + 1] = bgra[1];
        bitmap[offset + 2] = bgra[2];
        bitmap[offset + 3] = bgra[3];
      }
    }
  }
};

const paintRect = (
  bitmap: Buffer,
  xStart: number,
  yStart: number,
  xEnd: number,
  yEnd: number,
  bgra: readonly [number, number, number, number],
): void => {
  for (
    let y = Math.max(0, yStart);
    y < Math.min(TRAY_ICON_SIZE, yEnd);
    y += 1
  ) {
    for (
      let x = Math.max(0, xStart);
      x < Math.min(TRAY_ICON_SIZE, xEnd);
      x += 1
    ) {
      const offset = (y * TRAY_ICON_SIZE + x) * 4;
      bitmap[offset] = bgra[0];
      bitmap[offset + 1] = bgra[1];
      bitmap[offset + 2] = bgra[2];
      bitmap[offset + 3] = bgra[3];
    }
  }
};

const createTrayIcon = (
  isAlert: boolean,
  platform: NodeJS.Platform,
): NativeImage => {
  try {
    const bitmap = Buffer.alloc(TRAY_ICON_SIZE * TRAY_ICON_SIZE * 4);
    const ink: readonly [number, number, number, number] = [0, 0, 0, 255];

    paintCircle(bitmap, 9, 4.5, 2.5, ink);
    paintRect(bitmap, 8, 8, 10, 15, ink);
    paintRect(bitmap, 4, 10, 14, 12, ink);
    paintRect(bitmap, 3, 12, 6, 15, ink);
    paintRect(bitmap, 12, 12, 15, 15, ink);

    if (isAlert) {
      paintCircle(bitmap, 14.5, 4.5, 2.4, [6, 119, 217, 255]);
    }

    const image = nativeImage.createFromBitmap(bitmap, {
      height: TRAY_ICON_SIZE,
      width: TRAY_ICON_SIZE,
    });
    if (typeof image.setTemplateImage === 'function') {
      image.setTemplateImage(!isAlert && platform === 'darwin');
    }
    return image;
  } catch {
    return nativeImage.createEmpty();
  }
};

export const formatTrayTooltip = (state: TrayStatePayload): string => {
  if (state.pausedUntilMs !== null) {
    return 'Upright — Paused';
  }
  switch (state.state) {
    case 'bad':
      return 'Upright — Leaning Forward';
    case 'calibrating':
      return 'Upright — Calibrating';
    case 'error':
      return 'Upright — Camera Issue';
    case 'good':
      return `Upright — Good (${String(Math.round(state.goalPercent))}%)`;
    case 'idle':
      return 'Upright — Away';
    case 'initializing':
      return 'Upright — Starting';
    case 'stopped':
      return 'Upright — Monitoring Off';
    case 'uncalibrated':
      return 'Upright — Ready to Calibrate';
    case 'warning':
      return 'Upright — Check Posture';
  }
};

const positionPopoverNearTray = (
  popover: BrowserWindow,
  trayInstance: null | Tray,
): void => {
  const { workArea } = screen.getPrimaryDisplay();
  const trayBounds = trayInstance?.getBounds?.();

  let x = Math.round(
    workArea.x + workArea.width - TRAY_POPOVER_WIDTH - TRAY_POPOVER_MARGIN,
  );
  let y = Math.round(workArea.y + TRAY_POPOVER_MARGIN);

  if (
    trayBounds &&
    Number.isFinite(trayBounds.x) &&
    Number.isFinite(trayBounds.y) &&
    (trayBounds.width > 0 || trayBounds.height > 0)
  ) {
    const centeredX = Math.round(
      trayBounds.x + trayBounds.width / 2 - TRAY_POPOVER_WIDTH / 2,
    );
    x = Math.min(
      workArea.x + workArea.width - TRAY_POPOVER_WIDTH - TRAY_POPOVER_MARGIN,
      Math.max(workArea.x + TRAY_POPOVER_MARGIN, centeredX),
    );
    const belowTrayY = Math.round(trayBounds.y + trayBounds.height + 6);
    const aboveTrayY = Math.round(trayBounds.y - TRAY_POPOVER_HEIGHT - 6);
    y =
      belowTrayY + TRAY_POPOVER_HEIGHT <= workArea.y + workArea.height
        ? Math.max(workArea.y + TRAY_POPOVER_MARGIN, belowTrayY)
        : Math.max(workArea.y + TRAY_POPOVER_MARGIN, aboveTrayY);
  }

  popover.setPosition(x, y, false);
};

export const createTrayController = (
  options: CreateTrayControllerOptions,
): TrayController => {
  const platform = options.platform ?? process.platform;
  const preloadPath =
    options.preloadPath ?? path.join(__dirname, 'preload.cjs');

  let currentState: TrayStatePayload = { ...defaultTrayState };
  let popoverWindow: BrowserWindow | null = null;
  let tray: null | Tray = null;
  let lastAlertIconState = false;

  const normalIcon = createTrayIcon(false, platform);
  const alertIcon = createTrayIcon(true, platform);

  const hidePopover = (): void => {
    if (popoverWindow && !popoverWindow.isDestroyed()) {
      popoverWindow.hide();
    }
  };

  const ensurePopoverWindow = async (): Promise<BrowserWindow> => {
    if (popoverWindow && !popoverWindow.isDestroyed()) {
      return popoverWindow;
    }

    const popover = new BrowserWindow({
      alwaysOnTop: true,
      frame: false,
      fullscreenable: false,
      height: TRAY_POPOVER_HEIGHT,
      maximizable: false,
      minimizable: false,
      movable: false,
      resizable: false,
      show: false,
      skipTaskbar: true,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        preload: preloadPath,
        sandbox: true,
      },
      width: TRAY_POPOVER_WIDTH,
    });

    hardenWebContents(popover.webContents, {
      devServerUrl: options.devServerUrl,
      rendererHtmlPath: options.rendererHtmlPath,
    });

    popover.on('blur', () => {
      if (!popover.isDestroyed()) {
        popover.hide();
      }
    });

    popover.on('closed', () => {
      if (popoverWindow === popover) {
        popoverWindow = null;
      }
    });

    popoverWindow = popover;

    if (options.devServerUrl) {
      const trayUrl = new URL('/#/tray', options.devServerUrl).toString();
      await popover.loadURL(trayUrl);
    } else {
      await popover.loadFile(options.rendererHtmlPath, { hash: '/tray' });
    }

    if (!popover.isDestroyed()) {
      popover.webContents.send(TRAY_IPC_CHANNELS.onStateChange, currentState);
    }

    return popover;
  };

  const togglePopover = async (): Promise<void> => {
    try {
      if (
        popoverWindow &&
        !popoverWindow.isDestroyed() &&
        popoverWindow.isVisible()
      ) {
        popoverWindow.hide();
        return;
      }
      const popover = await ensurePopoverWindow();
      if (popover.isDestroyed()) {
        return;
      }
      positionPopoverNearTray(popover, tray);
      popover.show();
      popover.focus();
      popover.webContents.send(TRAY_IPC_CHANNELS.onStateChange, currentState);
    } catch {
      // WHY: Guard popover toggling in headless environments without display surfaces.
    }
  };

  ipcMain.handle(
    TRAY_IPC_CHANNELS.updateState,
    (_event, rawPayload: unknown): boolean => {
      const parsed = trayStatePayloadSchema.parse(rawPayload);
      currentState = parsed;

      if (tray && !tray.isDestroyed()) {
        const nextAlert =
          parsed.state === 'bad' && parsed.pausedUntilMs === null;
        if (nextAlert !== lastAlertIconState) {
          lastAlertIconState = nextAlert;
          tray.setImage(nextAlert ? alertIcon : normalIcon);
        }
        tray.setToolTip(formatTrayTooltip(parsed));
      }

      if (popoverWindow && !popoverWindow.isDestroyed()) {
        popoverWindow.webContents.send(TRAY_IPC_CHANNELS.onStateChange, parsed);
      }

      return true;
    },
  );

  ipcMain.handle(TRAY_IPC_CHANNELS.getState, (): TrayStatePayload => ({
    ...currentState,
  }));

  ipcMain.handle(
    TRAY_IPC_CHANNELS.dispatchAction,
    (_event, rawAction: unknown): boolean => {
      const parsed = trayActionSchema.parse(rawAction);
      const mainWindow = options.getMainWindow();
      if (!mainWindow || mainWindow.isDestroyed()) {
        return false;
      }
      mainWindow.webContents.send(TRAY_IPC_CHANNELS.onMainAction, parsed);
      return true;
    },
  );

  ipcMain.handle(
    TRAY_IPC_CHANNELS.openMainRoute,
    async (_event, rawPayload: unknown): Promise<boolean> => {
      const parsed = trayNavigatePayloadSchema.parse(rawPayload);
      hidePopover();
      const mainWindow = await options.showMainWindow();
      if (!mainWindow || mainWindow.isDestroyed()) {
        return false;
      }
      const sendNavigation = (): void => {
        if (!mainWindow.isDestroyed()) {
          mainWindow.webContents.send(TRAY_IPC_CHANNELS.onMainNavigate, parsed);
        }
      };
      if (
        typeof mainWindow.webContents.isLoading === 'function' &&
        mainWindow.webContents.isLoading()
      ) {
        mainWindow.webContents.once('did-finish-load', sendNavigation);
      } else {
        sendNavigation();
      }
      return true;
    },
  );

  try {
    const trayInstance = new Tray(normalIcon);
    trayInstance.setToolTip(formatTrayTooltip(currentState));
    trayInstance.on('click', () => {
      void togglePopover();
    });
    tray = trayInstance;
  } catch {
    tray = null;
  }

  const destroy = (): void => {
    if (popoverWindow && !popoverWindow.isDestroyed()) {
      popoverWindow.destroy();
    }
    popoverWindow = null;

    if (tray && !tray.isDestroyed()) {
      tray.destroy();
    }
    tray = null;

    if (typeof ipcMain.removeHandler === 'function') {
      ipcMain.removeHandler(TRAY_IPC_CHANNELS.updateState);
      ipcMain.removeHandler(TRAY_IPC_CHANNELS.getState);
      ipcMain.removeHandler(TRAY_IPC_CHANNELS.dispatchAction);
      ipcMain.removeHandler(TRAY_IPC_CHANNELS.openMainRoute);
    }
  };

  return {
    destroy,
    getState: () => ({ ...currentState }),
    hidePopover,
    togglePopover,
  };
};

import { type BrowserWindow } from 'electron';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ZodError } from 'zod';

import {
  defaultTrayState,
  type TrayNavigatePayload,
  type TrayStatePayload,
} from '../shared/history';
import { TRAY_IPC_CHANNELS } from '../shared/ipc';
import { createTrayController, formatTrayTooltip } from './tray';

type EventListener = (...args: unknown[]) => void;
type IpcHandler = (_event: unknown, ...args: unknown[]) => unknown;

const electronMocks = vi.hoisted(() => {
  const handlers = new Map<string, IpcHandler>();
  const browserWindows: MockBrowserWindow[] = [];
  const trayInstances: MockTray[] = [];
  const createdImages: Array<{
    buffer: Buffer;
    isTemplate: boolean;
    options: { height: number; width: number };
    setTemplateImage: ReturnType<typeof vi.fn>;
  }> = [];

  let shouldThrowOnTray = false;

  const handle = vi.fn((channel: string, listener: IpcHandler) => {
    handlers.set(channel, listener);
  });
  const removeHandler = vi.fn((channel: string) => {
    handlers.delete(channel);
  });

  const createFromBitmap = vi.fn(
    (buffer: Buffer, options: { height: number; width: number }) => {
      const img = {
        buffer,
        isTemplate: false,
        options,
        setTemplateImage: vi.fn((flag: boolean) => {
          img.isTemplate = flag;
        }),
      };
      createdImages.push(img);
      return img;
    },
  );
  const createEmpty = vi.fn(() => ({ isEmpty: true }));

  const getPrimaryDisplay = vi.fn(() => ({
    workArea: { height: 900, width: 1440, x: 0, y: 24 },
  }));

  class MockBrowserWindow {
    destroyed = false;
    destroy = vi.fn(() => {
      this.destroyed = true;
      this.emit('closed');
    });
    focus = vi.fn();
    visible = false;
    hide = vi.fn(() => {
      this.visible = false;
    });

    isDestroyed = vi.fn(() => this.destroyed);
    isVisible = vi.fn(() => this.visible);
    listeners = new Map<string, Set<EventListener>>();
    loadFile = vi.fn(async () => undefined);
    loadURL = vi.fn(async () => undefined);
    on = vi.fn((event: string, listener: EventListener) => {
      const set = this.listeners.get(event) ?? new Set<EventListener>();
      set.add(listener);
      this.listeners.set(event, set);
    });
    options: Record<string, unknown>;
    position: [number, number] = [0, 0];
    setPosition = vi.fn((x: number, y: number) => {
      this.position = [x, y];
    });
    show = vi.fn(() => {
      this.visible = true;
    });
    webContents = {
      isLoading: vi.fn(() => false),
      on: vi.fn(),
      once: vi.fn(),
      send: vi.fn(),
      setWindowOpenHandler: vi.fn(),
    };

    constructor(options: Record<string, unknown>) {
      this.options = options;
      browserWindows.push(this);
    }

    emit(event: string, ...args: unknown[]) {
      for (const listener of [...(this.listeners.get(event) ?? [])]) {
        listener(...args);
      }
    }
  }

  class MockTray {
    destroyed = false;
    destroy = vi.fn(() => {
      this.destroyed = true;
    });
    getBounds = vi.fn(() => ({ height: 22, width: 22, x: 1200, y: 0 }));
    image: unknown;

    isDestroyed = vi.fn(() => this.destroyed);
    listeners = new Map<string, Set<EventListener>>();
    on = vi.fn((event: string, listener: EventListener) => {
      const set = this.listeners.get(event) ?? new Set<EventListener>();
      set.add(listener);
      this.listeners.set(event, set);
    });
    setImage = vi.fn((nextImage: unknown) => {
      this.image = nextImage;
    });
    tooltip = '';
    setToolTip = vi.fn((nextTip: string) => {
      this.tooltip = nextTip;
    });

    constructor(icon: unknown) {
      if (shouldThrowOnTray) {
        throw new Error('Tray unsupported in headless environment');
      }
      this.image = icon;
      trayInstances.push(this);
    }

    emit(event: string, ...args: unknown[]) {
      for (const listener of [...(this.listeners.get(event) ?? [])]) {
        listener(...args);
      }
    }
  }

  return {
    browserWindows,
    createdImages,
    createEmpty,
    createFromBitmap,
    getPrimaryDisplay,
    getShouldThrowOnTray: () => shouldThrowOnTray,
    handle,
    handlers,
    MockBrowserWindow,
    MockTray,
    removeHandler,
    setShouldThrowOnTray: (value: boolean) => {
      shouldThrowOnTray = value;
    },
    trayInstances,
  };
});

vi.mock('electron', () => ({
  BrowserWindow: electronMocks.MockBrowserWindow,
  ipcMain: {
    handle: electronMocks.handle,
    removeHandler: electronMocks.removeHandler,
  },
  nativeImage: {
    createEmpty: electronMocks.createEmpty,
    createFromBitmap: electronMocks.createFromBitmap,
  },
  screen: {
    getPrimaryDisplay: electronMocks.getPrimaryDisplay,
  },
  Tray: electronMocks.MockTray,
}));

const getHandler = (channel: string): IpcHandler => {
  const handler = electronMocks.handlers.get(channel);
  if (!handler) {
    throw new Error(`Expected IPC handler for "${channel}"`);
  }
  return handler;
};

const createMockMainWindow = (loading = false) => {
  const onceListeners = new Map<string, EventListener>();
  const win = {
    isDestroyed: vi.fn(() => false),
    webContents: {
      isLoading: vi.fn(() => loading),
      once: vi.fn((event: string, listener: EventListener) => {
        onceListeners.set(event, listener);
      }),
      send: vi.fn(),
    },
  };
  return {
    onceListeners,
    window: win as unknown as BrowserWindow,
    windowMock: win,
  };
};

describe('createTrayController', () => {
  beforeEach(() => {
    electronMocks.handlers.clear();
    electronMocks.handle.mockClear();
    electronMocks.removeHandler.mockClear();
    electronMocks.browserWindows.length = 0;
    electronMocks.trayInstances.length = 0;
    electronMocks.createdImages.length = 0;
    electronMocks.createFromBitmap.mockClear();
    electronMocks.setShouldThrowOnTray(false);
  });

  it('creates template icon on darwin, registers all 4 tray IPC handlers, and formats tooltips', () => {
    const { window } = createMockMainWindow();
    const controller = createTrayController({
      getMainWindow: () => window,
      platform: 'darwin',
      preloadPath: '/tmp/preload.cjs',
      rendererHtmlPath: '/tmp/index.html',
      showMainWindow: () => window,
    });

    expect(electronMocks.browserWindows).toHaveLength(0);
    expect(electronMocks.trayInstances).toHaveLength(1);
    expect(electronMocks.createdImages).toHaveLength(2);
    expect(electronMocks.createdImages[0]?.isTemplate).toBe(true);
    expect(electronMocks.createdImages[1]?.isTemplate).toBe(false);
    expect(electronMocks.handle).toHaveBeenCalledTimes(4);
    expect(controller.getState()).toEqual(defaultTrayState);
    expect(electronMocks.trayInstances[0]?.tooltip).toBe(
      'Upright — Monitoring Off',
    );

    expect(
      formatTrayTooltip({
        goalPercent: 86,
        leanDeg: 12,
        pausedUntilMs: null,
        state: 'good',
        uprightDurationMs: 1000,
      }),
    ).toBe('Upright — Good (86%)');
    expect(
      formatTrayTooltip({
        goalPercent: 50,
        leanDeg: 25,
        pausedUntilMs: null,
        state: 'bad',
        uprightDurationMs: 1000,
      }),
    ).toBe('Upright — Leaning Forward');
    expect(
      formatTrayTooltip({
        goalPercent: 50,
        leanDeg: null,
        pausedUntilMs: 1_760_000_000_000,
        state: 'stopped',
        uprightDurationMs: 1000,
      }),
    ).toBe('Upright — Paused');

    controller.destroy();
    expect(electronMocks.trayInstances[0]?.destroy).toHaveBeenCalledTimes(1);
    expect(electronMocks.removeHandler).toHaveBeenCalledTimes(4);
  });

  it('lazily toggles a hardened frameless popover window and hides it on blur or second click', async () => {
    const { window } = createMockMainWindow();
    const controller = createTrayController({
      devServerUrl: 'http://localhost:5173',
      getMainWindow: () => window,
      preloadPath: '/tmp/preload.cjs',
      rendererHtmlPath: '/tmp/index.html',
      showMainWindow: () => window,
    });

    await controller.togglePopover();
    expect(electronMocks.browserWindows).toHaveLength(1);

    const popover = electronMocks.browserWindows[0];
    if (!popover) {
      throw new Error('Expected popover BrowserWindow');
    }
    expect(popover.options).toMatchObject({
      frame: false,
      fullscreenable: false,
      height: 360,
      maximizable: false,
      minimizable: false,
      movable: false,
      resizable: false,
      show: false,
      skipTaskbar: true,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        preload: '/tmp/preload.cjs',
        sandbox: true,
      },
      width: 320,
    });
    expect(popover.webContents.setWindowOpenHandler).toHaveBeenCalledTimes(1);
    expect(popover.loadURL).toHaveBeenCalledWith(
      'http://localhost:5173/#/tray',
    );
    expect(popover.show).toHaveBeenCalledTimes(1);
    expect(popover.focus).toHaveBeenCalledTimes(1);
    expect(popover.setPosition).toHaveBeenCalledTimes(1);

    await controller.togglePopover();
    expect(popover.hide).toHaveBeenCalledTimes(1);

    await controller.togglePopover();
    expect(popover.show).toHaveBeenCalledTimes(2);

    popover.emit('blur');
    expect(popover.hide).toHaveBeenCalledTimes(2);

    controller.destroy();
    expect(popover.destroy).toHaveBeenCalledTimes(1);
  });

  it('updates tray icon/tooltip, broadcasts state to popover, forwards actions, and opens allowlisted routes', async () => {
    const { onceListeners, window, windowMock } = createMockMainWindow(false);
    const showMainWindow = vi.fn(async () => window);
    const controller = createTrayController({
      getMainWindow: () => window,
      preloadPath: '/tmp/preload.cjs',
      rendererHtmlPath: '/tmp/index.html',
      showMainWindow,
    });

    await controller.togglePopover();
    const popover = electronMocks.browserWindows[0];
    expect(popover?.loadFile).toHaveBeenCalledWith('/tmp/index.html', {
      hash: '/tray',
    });

    const updateState = getHandler(TRAY_IPC_CHANNELS.updateState);
    const getState = getHandler(TRAY_IPC_CHANNELS.getState);
    const dispatchAction = getHandler(TRAY_IPC_CHANNELS.dispatchAction);
    const openMainRoute = getHandler(TRAY_IPC_CHANNELS.openMainRoute);

    const badState: TrayStatePayload = {
      goalPercent: 42,
      leanDeg: 28,
      pausedUntilMs: null,
      state: 'bad',
      uprightDurationMs: 600_000,
    };
    expect(updateState({}, badState)).toBe(true);
    expect(getState({})).toEqual(badState);
    expect(electronMocks.trayInstances[0]?.setImage).toHaveBeenCalledWith(
      electronMocks.createdImages[1],
    );
    expect(electronMocks.trayInstances[0]?.tooltip).toBe(
      'Upright — Leaning Forward',
    );
    expect(popover?.webContents.send).toHaveBeenLastCalledWith(
      TRAY_IPC_CHANNELS.onStateChange,
      badState,
    );

    const goodState: TrayStatePayload = {
      goalPercent: 86,
      leanDeg: 12,
      pausedUntilMs: null,
      state: 'good',
      uprightDurationMs: 1_200_000,
    };
    expect(updateState({}, goodState)).toBe(true);
    expect(electronMocks.trayInstances[0]?.setImage).toHaveBeenLastCalledWith(
      electronMocks.createdImages[0],
    );

    expect(dispatchAction({}, 'pause-30')).toBe(true);
    expect(windowMock.webContents.send).toHaveBeenCalledWith(
      TRAY_IPC_CHANNELS.onMainAction,
      'pause-30',
    );

    const navPayload: TrayNavigatePayload = {
      route: '/calibration',
      startCalibration: true,
    };
    expect(await openMainRoute({}, navPayload)).toBe(true);
    expect(popover?.hide).toHaveBeenCalled();
    expect(showMainWindow).toHaveBeenCalledTimes(1);
    expect(windowMock.webContents.send).toHaveBeenLastCalledWith(
      TRAY_IPC_CHANNELS.onMainNavigate,
      navPayload,
    );

    windowMock.webContents.isLoading.mockReturnValueOnce(true);
    expect(await openMainRoute({}, { route: '/reminders' })).toBe(true);
    expect(onceListeners.has('did-finish-load')).toBe(true);
    onceListeners.get('did-finish-load')?.();
    expect(windowMock.webContents.send).toHaveBeenLastCalledWith(
      TRAY_IPC_CHANNELS.onMainNavigate,
      { route: '/reminders' },
    );

    expect(() => updateState({}, { state: 'invalid' })).toThrow(ZodError);
    expect(() => dispatchAction({}, 'delete-all')).toThrow(ZodError);
    await expect(openMainRoute({}, { route: '/settings' })).rejects.toThrow(
      ZodError,
    );

    controller.destroy();
  });

  it('degrades safely when native Tray construction fails in headless CI environments', () => {
    electronMocks.setShouldThrowOnTray(true);
    const controller = createTrayController({
      getMainWindow: () => null,
      rendererHtmlPath: '/tmp/index.html',
      showMainWindow: () => null,
    });

    expect(electronMocks.trayInstances).toHaveLength(0);
    const updateState = getHandler(TRAY_IPC_CHANNELS.updateState);
    const dispatchAction = getHandler(TRAY_IPC_CHANNELS.dispatchAction);

    expect(updateState({}, defaultTrayState)).toBe(true);
    expect(dispatchAction({}, 'toggle-monitoring')).toBe(false);

    controller.destroy();
  });
});

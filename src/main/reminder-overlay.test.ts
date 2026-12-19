import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ZodError } from 'zod';

import { REMINDER_IPC_CHANNELS } from '../shared/ipc';
import { registerReminderOverlay } from './reminder-overlay';

type EventListener = (...args: unknown[]) => void;
type IpcHandler = (_event: unknown, ...args: unknown[]) => unknown;

const electronMocks = vi.hoisted(() => {
  const handlers = new Map<string, IpcHandler>();
  const browserWindows: MockBrowserWindow[] = [];
  let shouldThrowOnCreate = false;

  const handle = vi.fn((channel: string, listener: IpcHandler) => {
    handlers.set(channel, listener);
  });
  const removeHandler = vi.fn((channel: string) => {
    handlers.delete(channel);
  });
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

    hide = vi.fn();
    isDestroyed = vi.fn(() => this.destroyed);
    listeners = new Map<string, Set<EventListener>>();
    loadFile = vi.fn(async () => undefined);
    loadURL = vi.fn(async () => undefined);
    on = vi.fn((event: string, listener: EventListener) => {
      const set = this.listeners.get(event) ?? new Set<EventListener>();
      set.add(listener);
      this.listeners.set(event, set);
    });
    options: Record<string, unknown>;
    setAlwaysOnTop = vi.fn();
    setBounds = vi.fn();
    setIgnoreMouseEvents = vi.fn();
    setVisibleOnAllWorkspaces = vi.fn();
    show = vi.fn();
    showInactive = vi.fn();
    webContents = {
      on: vi.fn(),
      setWindowOpenHandler: vi.fn(),
    };

    constructor(options: Record<string, unknown>) {
      if (shouldThrowOnCreate) {
        throw new Error('Overlay display unavailable');
      }
      this.options = options;
      browserWindows.push(this);
    }

    emit(event: string, ...args: unknown[]) {
      for (const listener of [...(this.listeners.get(event) ?? [])]) {
        listener(...args);
      }
    }
  }

  return {
    browserWindows,
    getPrimaryDisplay,
    handle,
    handlers,
    MockBrowserWindow,
    removeHandler,
    setShouldThrowOnCreate: (value: boolean) => {
      shouldThrowOnCreate = value;
    },
  };
});

vi.mock('electron', () => ({
  BrowserWindow: electronMocks.MockBrowserWindow,
  ipcMain: {
    handle: electronMocks.handle,
    removeHandler: electronMocks.removeHandler,
  },
  screen: {
    getPrimaryDisplay: electronMocks.getPrimaryDisplay,
  },
}));

const getHandler = (channel: string): IpcHandler => {
  const handler = electronMocks.handlers.get(channel);
  if (!handler) {
    throw new Error(`Expected IPC handler for "${channel}"`);
  }
  return handler;
};

describe('registerReminderOverlay', () => {
  beforeEach(() => {
    electronMocks.handlers.clear();
    electronMocks.handle.mockClear();
    electronMocks.removeHandler.mockClear();
    electronMocks.browserWindows.length = 0;
    electronMocks.setShouldThrowOnCreate(false);
  });

  it('creates a lazy non-focusable click-through overlay window and never steals focus', async () => {
    const controller = registerReminderOverlay({
      devServerUrl: 'http://localhost:5173',
      preloadPath: '/tmp/preload.cjs',
      rendererHtmlPath: '/tmp/index.html',
    });

    expect(electronMocks.browserWindows).toHaveLength(0);
    const setEdgeGlow = getHandler(REMINDER_IPC_CHANNELS.setEdgeGlow);

    expect(await setEdgeGlow({}, false)).toBe(true);
    expect(electronMocks.browserWindows).toHaveLength(0);

    expect(await setEdgeGlow({}, true)).toBe(true);
    expect(electronMocks.browserWindows).toHaveLength(1);

    const overlay = electronMocks.browserWindows[0];
    if (!overlay) {
      throw new Error('Expected overlay BrowserWindow');
    }
    expect(overlay.options).toMatchObject({
      alwaysOnTop: true,
      focusable: false,
      frame: false,
      fullscreenable: false,
      hasShadow: false,
      height: 900,
      movable: false,
      resizable: false,
      show: false,
      skipTaskbar: true,
      transparent: true,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        preload: '/tmp/preload.cjs',
        sandbox: true,
      },
      width: 1440,
      x: 0,
      y: 24,
    });
    expect(overlay.webContents.setWindowOpenHandler).toHaveBeenCalledTimes(1);
    expect(overlay.loadURL).toHaveBeenCalledWith(
      'http://localhost:5173/#/edge-glow',
    );
    expect(overlay.setIgnoreMouseEvents).toHaveBeenCalledWith(true, {
      forward: true,
    });
    expect(overlay.setAlwaysOnTop).toHaveBeenCalledWith(true, 'floating');
    expect(overlay.setVisibleOnAllWorkspaces).toHaveBeenCalledWith(true, {
      visibleOnFullScreen: true,
    });
    expect(overlay.showInactive).toHaveBeenCalledTimes(1);
    expect(overlay.show).not.toHaveBeenCalled();
    expect(overlay.focus).not.toHaveBeenCalled();

    expect(await setEdgeGlow({}, false)).toBe(true);
    expect(overlay.hide).toHaveBeenCalledTimes(1);

    controller.destroy();
    expect(overlay.destroy).toHaveBeenCalledTimes(1);
    expect(electronMocks.removeHandler).toHaveBeenCalledWith(
      REMINDER_IPC_CHANNELS.setEdgeGlow,
    );
  });

  it('loads packaged renderer HTML hash route, validates boolean payloads, and handles headless failures', async () => {
    const controller = registerReminderOverlay({
      preloadPath: '/tmp/preload.cjs',
      rendererHtmlPath: '/tmp/index.html',
    });

    const setEdgeGlow = getHandler(REMINDER_IPC_CHANNELS.setEdgeGlow);
    await expect(setEdgeGlow({}, 'yes')).rejects.toThrow(ZodError);
    await expect(setEdgeGlow({}, null)).rejects.toThrow(ZodError);

    expect(await setEdgeGlow({}, true)).toBe(true);
    expect(electronMocks.browserWindows[0]?.loadFile).toHaveBeenCalledWith(
      '/tmp/index.html',
      { hash: '/edge-glow' },
    );

    controller.destroy();

    electronMocks.setShouldThrowOnCreate(true);
    const headlessController = registerReminderOverlay({
      rendererHtmlPath: '/tmp/index.html',
    });
    expect(await headlessController.setActive(true)).toBe(false);
    headlessController.destroy();
  });
});

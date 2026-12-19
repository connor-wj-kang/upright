import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ZodError } from 'zod';

import { SETTINGS_IPC_CHANNELS } from '../shared/ipc';
import {
  type AppSettings,
  defaultSettings,
  DISPLAY_NAME_MAX_LENGTH,
} from '../shared/settings';
import { getPersistedSettings, registerSettingsIpc } from './settings-store';

type IpcHandler = (_event: unknown, ...args: unknown[]) => unknown;

type MockStoreOptions = {
  defaults: AppSettings;
  name: string;
};

const electronMocks = vi.hoisted(() => {
  const handlers = new Map<string, IpcHandler>();
  const nativeTheme: { themeSource: AppSettings['theme'] } = {
    themeSource: 'system',
  };
  const storeInstances: Array<{
    options: MockStoreOptions;
    store: Record<string, unknown>;
  }> = [];
  const storeState = {
    initialData: undefined as Record<string, unknown> | undefined,
  };

  const handle = vi.fn((channel: string, listener: IpcHandler) => {
    handlers.set(channel, listener);
  });

  class MockStore {
    options: MockStoreOptions;
    store: Record<string, unknown>;

    constructor(options: MockStoreOptions) {
      this.options = options;
      this.store =
        storeState.initialData === undefined
          ? { ...options.defaults }
          : { ...storeState.initialData };
      storeInstances.push(this);
    }
  }

  return {
    handle,
    handlers,
    MockStore,
    nativeTheme,
    storeInstances,
    storeState,
  };
});

vi.mock('electron', () => ({
  ipcMain: {
    handle: electronMocks.handle,
  },
  nativeTheme: electronMocks.nativeTheme,
}));

vi.mock('electron-store', () => ({
  default: electronMocks.MockStore,
}));

const getHandler = (channel: string): IpcHandler => {
  const handler = electronMocks.handlers.get(channel);
  if (!handler) {
    throw new Error(`Expected IPC handler for channel "${channel}"`);
  }
  return handler;
};

describe('registerSettingsIpc', () => {
  beforeEach(() => {
    electronMocks.handlers.clear();
    electronMocks.handle.mockClear();
    electronMocks.nativeTheme.themeSource = 'system';
    electronMocks.storeInstances.length = 0;
    electronMocks.storeState.initialData = undefined;
  });

  it('loads default settings and registers IPC handlers', () => {
    registerSettingsIpc();

    expect(electronMocks.storeInstances).toHaveLength(1);
    const [storeInstance] = electronMocks.storeInstances;
    expect(storeInstance?.options).toEqual({
      defaults: defaultSettings,
      name: 'settings',
    });
    expect(electronMocks.nativeTheme.themeSource).toBe(defaultSettings.theme);
    expect(electronMocks.handle).toHaveBeenCalledTimes(2);

    const getSettings = getHandler(SETTINGS_IPC_CHANNELS.get);
    expect(getSettings({})).toEqual(defaultSettings);
    expect(getPersistedSettings()).toEqual(defaultSettings);
  });

  it('syncs nativeTheme from persisted legacy settings and merges missing posture/reminder fields with defaults', () => {
    electronMocks.storeState.initialData = {
      displayName: 'Ada',
      gracePeriodSeconds: undefined,
      locale: 'zh-CN',
      notificationsEnabled: false,
      theme: 'dark',
    };

    registerSettingsIpc();

    expect(electronMocks.nativeTheme.themeSource).toBe('dark');
    const getSettings = getHandler(SETTINGS_IPC_CHANNELS.get);
    expect(getSettings({})).toEqual({
      ...defaultSettings,
      displayName: 'Ada',
      locale: 'zh-CN',
      notificationsEnabled: false,
      theme: 'dark',
    });
  });

  it('validates, persists, and syncs nativeTheme on valid save round-trip', () => {
    registerSettingsIpc();

    const saveSettings = getHandler(SETTINGS_IPC_CHANNELS.save);
    const getSettings = getHandler(SETTINGS_IPC_CHANNELS.get);

    const saved = saveSettings(
      {},
      {
        breakIntervalMinutes: 60,
        breakRemindersEnabled: false,
        cameraDeviceId: 'webcam-1',
        dailyUprightGoalMinutes: 360,
        displayName: '  Connor  ',
        gracePeriodSeconds: 15,
        historyRetentionDays: 90,
        locale: 'zh-CN',
        notificationsEnabled: false,
        postureSensitivity: 'strict',
        quietDuringFullscreen: false,
        reminderCooldownSeconds: 120,
        reminderDelivery: 'both',
        theme: 'dark',
        trayQuickPauseEnabled: false,
      },
    );

    const expected: AppSettings = {
      breakIntervalMinutes: 60,
      breakRemindersEnabled: false,
      cameraDeviceId: 'webcam-1',
      dailyUprightGoalMinutes: 360,
      displayName: 'Connor',
      gracePeriodSeconds: 15,
      historyRetentionDays: 90,
      locale: 'zh-CN',
      notificationsEnabled: false,
      postureSensitivity: 'strict',
      quietDuringFullscreen: false,
      reminderCooldownSeconds: 120,
      reminderDelivery: 'both',
      theme: 'dark',
      trayQuickPauseEnabled: false,
    };

    expect(saved).toEqual(expected);
    expect(electronMocks.storeInstances[0]?.store).toEqual(expected);
    expect(electronMocks.nativeTheme.themeSource).toBe('dark');
    expect(getSettings({})).toEqual(expected);
    expect(getPersistedSettings()).toEqual(expected);

    const updated = saveSettings(
      {},
      {
        ...expected,
        historyRetentionDays: 365,
        theme: 'light',
      },
    );

    expect(updated).toEqual({
      ...expected,
      historyRetentionDays: 365,
      theme: 'light',
    });
    expect(electronMocks.nativeTheme.themeSource).toBe('light');
    expect(getPersistedSettings().historyRetentionDays).toBe(365);
  });

  it('rejects invalid IPC save payloads without mutating store or nativeTheme', () => {
    registerSettingsIpc();

    const saveSettings = getHandler(SETTINGS_IPC_CHANNELS.save);
    const getSettings = getHandler(SETTINGS_IPC_CHANNELS.get);

    const invalidPayloads: unknown[] = [
      null,
      { ...defaultSettings, breakIntervalMinutes: 10 },
      { ...defaultSettings, dailyUprightGoalMinutes: 800 },
      { ...defaultSettings, displayName: '   ' },
      {
        ...defaultSettings,
        displayName: 'a'.repeat(DISPLAY_NAME_MAX_LENGTH + 1),
      },
      { ...defaultSettings, gracePeriodSeconds: 0 },
      { ...defaultSettings, historyRetentionDays: 60 },
      { ...defaultSettings, locale: 'fr' },
      { ...defaultSettings, notificationsEnabled: 'yes' },
      { ...defaultSettings, postureSensitivity: 'aggressive' },
      { ...defaultSettings, reminderCooldownSeconds: 601 },
      { ...defaultSettings, reminderDelivery: 'banner' },
      { ...defaultSettings, theme: 'high-contrast' },
    ];

    for (const payload of invalidPayloads) {
      expect(() => saveSettings({}, payload)).toThrow(ZodError);
    }

    expect(electronMocks.storeInstances[0]?.store).toEqual(defaultSettings);
    expect(electronMocks.nativeTheme.themeSource).toBe('system');
    expect(getSettings({})).toEqual(defaultSettings);
  });

  it('falls back to defaultSettings when persisted store data is corrupted', () => {
    electronMocks.storeState.initialData = {
      displayName: '',
      locale: 'invalid-locale',
      notificationsEnabled: 'broken',
      theme: 'neon',
    };

    registerSettingsIpc();

    expect(electronMocks.nativeTheme.themeSource).toBe(defaultSettings.theme);
    const getSettings = getHandler(SETTINGS_IPC_CHANNELS.get);
    expect(getSettings({})).toEqual(defaultSettings);

    const [storeInstance] = electronMocks.storeInstances;
    if (!storeInstance) {
      throw new Error('Expected store instance to be initialized');
    }
    storeInstance.store = {
      ...defaultSettings,
      theme: 'corrupted-later',
    };
    expect(getSettings({})).toEqual(defaultSettings);
  });
});

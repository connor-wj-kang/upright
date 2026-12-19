import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getLocale } from '@/paraglide/runtime';
import { defaultPostureHistory, defaultTrayState } from '@/shared/history';
import { type ElectronAPI } from '@/shared/ipc';
import { type AppSettings, defaultSettings } from '@/shared/settings';

import {
  LOCALE_STORAGE_KEY,
  syncParaglideLocale,
  THEME_STORAGE_KEY,
  useAppStore,
} from './use-app-store';

const createElectronApiMock = (
  overrides: Partial<ElectronAPI> = {},
): ElectronAPI => ({
  clearHistory: vi.fn(async () => defaultPostureHistory),
  dispatchTrayAction: vi.fn(async () => true),
  getCameraPermission: vi.fn(async () => 'granted' as const),
  getHistory: vi.fn(async () => defaultPostureHistory),
  getSettings: vi.fn(async () => defaultSettings),
  getTrayState: vi.fn(async () => defaultTrayState),
  logBreak: vi.fn(async () => defaultPostureHistory),
  onMainAction: vi.fn(() => () => undefined),
  onMainNavigate: vi.fn(() => () => undefined),
  onTrayStateChange: vi.fn(() => () => undefined),
  openMainRoute: vi.fn(async () => true),
  recordHistorySample: vi.fn(async () => defaultPostureHistory),
  requestCameraPermission: vi.fn(async () => true),
  saveSettings: vi.fn(async (next: AppSettings) => next),
  setEdgeGlow: vi.fn(async () => true),
  showPostureNotification: vi.fn(async () => true),
  updateTrayState: vi.fn(async () => true),
  ...overrides,
});

describe('useAppStore', () => {
  beforeEach(() => {
    window.localStorage.clear();
    syncParaglideLocale('en');
    delete window.electronAPI;
    useAppStore.setState({
      settings: defaultSettings,
      settingsLoaded: false,
    });
  });

  it('loads settings from electronAPI when available', async () => {
    const persisted: AppSettings = {
      ...defaultSettings,
      displayName: 'Alex',
      gracePeriodSeconds: 12,
      locale: 'zh-CN',
      notificationsEnabled: false,
      postureSensitivity: 'strict',
      reminderCooldownSeconds: 120,
      theme: 'dark',
    };
    const getSettings = vi.fn(async () => persisted);
    const saveSettings = vi.fn(async (next: AppSettings) => next);
    window.electronAPI = createElectronApiMock({ getSettings, saveSettings });

    const loaded = await useAppStore.getState().loadSettings();
    expect(loaded).toEqual(persisted);
    expect(useAppStore.getState().settings).toEqual(persisted);
    expect(useAppStore.getState().settingsLoaded).toBe(true);
    expect(getLocale()).toBe('zh-CN');
    expect(getSettings).toHaveBeenCalledTimes(1);
  });

  it('falls back to localStorage theme and locale when electronAPI is absent', async () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'light');
    window.localStorage.setItem(LOCALE_STORAGE_KEY, 'zh-CN');

    const loaded = await useAppStore.getState().loadSettings();
    expect(loaded).toEqual({
      ...defaultSettings,
      locale: 'zh-CN',
      theme: 'light',
    });
    expect(getLocale()).toBe('zh-CN');
  });

  it('persists theme updates through electronAPI', async () => {
    const saveSettings = vi.fn(async (next: AppSettings) => next);
    window.electronAPI = createElectronApiMock({ saveSettings });

    const saved = await useAppStore.getState().setTheme('dark');
    expect(saved.theme).toBe('dark');
    expect(useAppStore.getState().settings.theme).toBe('dark');
    expect(saveSettings).toHaveBeenCalledWith({
      ...defaultSettings,
      theme: 'dark',
    });
  });

  it('persists locale updates through electronAPI and syncs Paraglide', async () => {
    const saveSettings = vi.fn(async (next: AppSettings) => next);
    window.electronAPI = createElectronApiMock({ saveSettings });

    const saved = await useAppStore.getState().setLocale('zh-CN');
    expect(saved.locale).toBe('zh-CN');
    expect(useAppStore.getState().settings.locale).toBe('zh-CN');
    expect(getLocale()).toBe('zh-CN');
    expect(saveSettings).toHaveBeenCalledWith({
      ...defaultSettings,
      locale: 'zh-CN',
    });
  });

  it('deduplicates concurrent loadSettings calls and syncs theme storage on save', async () => {
    const getSettings = vi.fn(async () => ({
      ...defaultSettings,
      theme: 'dark' as const,
    }));
    const saveSettings = vi.fn(async (next: AppSettings) => next);
    window.electronAPI = createElectronApiMock({ getSettings, saveSettings });

    const [first, second] = await Promise.all([
      useAppStore.getState().loadSettings(),
      useAppStore.getState().loadSettings(),
    ]);

    expect(first).toEqual(second);
    expect(getSettings).toHaveBeenCalledTimes(1);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    await useAppStore.getState().saveSettings({
      ...defaultSettings,
      theme: 'light',
    });
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
  });

  it('merges concurrent patches before settings finish loading without clobbering', async () => {
    let resolveLoad!: (value: AppSettings) => void;
    const getSettings = vi.fn(
      () =>
        new Promise<AppSettings>((resolve) => {
          resolveLoad = resolve;
        }),
    );
    const saveSettings = vi.fn(async (next: AppSettings) => next);
    window.electronAPI = createElectronApiMock({ getSettings, saveSettings });

    const themePromise = useAppStore.getState().setTheme('dark');
    const localePromise = useAppStore.getState().setLocale('zh-CN');

    resolveLoad({
      ...defaultSettings,
      displayName: 'Connor',
      locale: 'en',
      notificationsEnabled: false,
      theme: 'light',
    });

    await Promise.all([themePromise, localePromise]);

    const expected: AppSettings = {
      ...defaultSettings,
      displayName: 'Connor',
      locale: 'zh-CN',
      notificationsEnabled: false,
      theme: 'dark',
    };
    expect(getSettings).toHaveBeenCalledTimes(1);
    expect(useAppStore.getState().settings).toEqual(expected);
    expect(saveSettings).toHaveBeenLastCalledWith(expected);
  });

  it('rolls back optimistic patch when electronAPI.saveSettings rejects', async () => {
    useAppStore.setState({
      settings: {
        ...defaultSettings,
        theme: 'light',
      },
      settingsLoaded: true,
    });
    window.localStorage.setItem(THEME_STORAGE_KEY, 'light');
    window.electronAPI = createElectronApiMock({
      saveSettings: vi.fn(async () => {
        throw new Error('disk full');
      }),
    });

    await expect(useAppStore.getState().setTheme('dark')).rejects.toThrow(
      'disk full',
    );
    expect(useAppStore.getState().settings.theme).toBe('light');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
  });

  it('rolls back all concurrent patches to the last committed state when both saves fail', async () => {
    const initial: AppSettings = {
      ...defaultSettings,
      locale: 'en',
      theme: 'light',
    };
    useAppStore.setState({
      settings: initial,
      settingsLoaded: true,
    });
    window.localStorage.setItem(THEME_STORAGE_KEY, 'light');
    window.localStorage.setItem(LOCALE_STORAGE_KEY, 'en');

    window.electronAPI = createElectronApiMock({
      getSettings: vi.fn(async () => initial),
      saveSettings: vi.fn(async () => {
        throw new Error('disk full');
      }),
    });

    const [themeResult, localeResult] = await Promise.allSettled([
      useAppStore.getState().setTheme('dark'),
      useAppStore.getState().setLocale('zh-CN'),
    ]);

    expect(themeResult.status).toBe('rejected');
    expect(localeResult.status).toBe('rejected');
    expect(useAppStore.getState().settings).toEqual(initial);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('en');
  });

  it('rolls back only the failed patch when a queued concurrent patch succeeds', async () => {
    const initial: AppSettings = {
      ...defaultSettings,
      locale: 'en',
      theme: 'light',
    };
    useAppStore.setState({
      settings: initial,
      settingsLoaded: true,
    });

    const saveSettings = vi
      .fn<(next: AppSettings) => Promise<AppSettings>>()
      .mockRejectedValueOnce(new Error('transient error'))
      .mockImplementationOnce(async (next) => next);
    window.electronAPI = createElectronApiMock({
      getSettings: vi.fn(async () => initial),
      saveSettings,
    });

    const [themeResult, localeResult] = await Promise.allSettled([
      useAppStore.getState().setTheme('dark'),
      useAppStore.getState().setLocale('zh-CN'),
    ]);

    expect(themeResult.status).toBe('rejected');
    expect(localeResult.status).toBe('fulfilled');
    expect(useAppStore.getState().settings).toEqual({
      ...initial,
      locale: 'zh-CN',
      theme: 'light',
    });
    expect(saveSettings).toHaveBeenLastCalledWith({
      ...initial,
      locale: 'zh-CN',
      theme: 'light',
    });
  });

  it('serializes overlapping saveSettings and patchSettings IPC writes in FIFO order', async () => {
    useAppStore.setState({
      settings: {
        ...defaultSettings,
        theme: 'light',
      },
      settingsLoaded: true,
    });

    const persistedLog: AppSettings[] = [];
    let releaseFirstSave!: () => void;
    const firstSaveGate = new Promise<void>((resolve) => {
      releaseFirstSave = resolve;
    });

    const saveSettings = vi.fn(async (next: AppSettings) => {
      if (persistedLog.length === 0) {
        await firstSaveGate;
      }
      persistedLog.push(next);
      return next;
    });
    window.electronAPI = createElectronApiMock({ saveSettings });

    const firstSave = useAppStore.getState().saveSettings({
      ...defaultSettings,
      displayName: 'Connor',
      theme: 'light',
    });
    const secondPatch = useAppStore.getState().setTheme('dark');

    expect(saveSettings).toHaveBeenCalledTimes(1);
    releaseFirstSave();
    await Promise.all([firstSave, secondPatch]);

    expect(persistedLog).toEqual([
      {
        ...defaultSettings,
        displayName: 'Connor',
        theme: 'light',
      },
      {
        ...defaultSettings,
        displayName: 'Connor',
        theme: 'dark',
      },
    ]);
    expect(useAppStore.getState().settings).toEqual({
      ...defaultSettings,
      displayName: 'Connor',
      theme: 'dark',
    });
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { THEME_STORAGE_KEY } from '@/hooks/use-theme';
import { type AppSettings, defaultSettings } from '@/shared/settings';

import { useAppStore } from './use-app-store';

describe('useAppStore', () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete window.electronAPI;
    useAppStore.setState({
      count: 0,
      settings: defaultSettings,
      settingsLoaded: false,
    });
  });

  it('increments and resets the counter', () => {
    useAppStore.getState().increment();
    useAppStore.getState().increment();
    expect(useAppStore.getState().count).toBe(2);

    useAppStore.getState().resetCount();
    expect(useAppStore.getState().count).toBe(0);
  });

  it('loads settings from electronAPI when available', async () => {
    const persisted: AppSettings = {
      displayName: 'Alex',
      notificationsEnabled: false,
      theme: 'dark',
    };
    const getSettings = vi.fn(async () => persisted);
    const saveSettings = vi.fn(async (next: AppSettings) => next);
    window.electronAPI = { getSettings, saveSettings };

    const loaded = await useAppStore.getState().loadSettings();
    expect(loaded).toEqual(persisted);
    expect(useAppStore.getState().settings).toEqual(persisted);
    expect(useAppStore.getState().settingsLoaded).toBe(true);
    expect(getSettings).toHaveBeenCalledTimes(1);
  });

  it('falls back to localStorage theme when electronAPI is absent', async () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'light');

    const loaded = await useAppStore.getState().loadSettings();
    expect(loaded).toEqual({
      ...defaultSettings,
      theme: 'light',
    });
  });

  it('persists theme updates through electronAPI', async () => {
    const saveSettings = vi.fn(async (next: AppSettings) => next);
    window.electronAPI = {
      getSettings: vi.fn(async () => defaultSettings),
      saveSettings,
    };

    const saved = await useAppStore.getState().setTheme('dark');
    expect(saved.theme).toBe('dark');
    expect(useAppStore.getState().settings.theme).toBe('dark');
    expect(saveSettings).toHaveBeenCalledWith({
      ...defaultSettings,
      theme: 'dark',
    });
  });
});

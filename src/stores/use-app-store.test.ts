import { beforeEach, describe, expect, it, vi } from 'vitest';

import { LOCALE_STORAGE_KEY, syncParaglideLocale } from '@/hooks/use-locale';
import { THEME_STORAGE_KEY } from '@/hooks/use-theme';
import { getLocale } from '@/paraglide/runtime';
import { type AppSettings, defaultSettings } from '@/shared/settings';

import { useAppStore } from './use-app-store';

describe('useAppStore', () => {
  beforeEach(() => {
    window.localStorage.clear();
    syncParaglideLocale('en');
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
      locale: 'zh-CN',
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

  it('persists locale updates through electronAPI and syncs Paraglide', async () => {
    const saveSettings = vi.fn(async (next: AppSettings) => next);
    window.electronAPI = {
      getSettings: vi.fn(async () => defaultSettings),
      saveSettings,
    };

    const saved = await useAppStore.getState().setLocale('zh-CN');
    expect(saved.locale).toBe('zh-CN');
    expect(useAppStore.getState().settings.locale).toBe('zh-CN');
    expect(getLocale()).toBe('zh-CN');
    expect(saveSettings).toHaveBeenCalledWith({
      ...defaultSettings,
      locale: 'zh-CN',
    });
  });
});

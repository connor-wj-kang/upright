import { create } from 'zustand';

import { getStoredLocale, syncParaglideLocale } from '@/hooks/use-locale';
import { getStoredTheme, THEME_STORAGE_KEY } from '@/hooks/use-theme';
import {
  type AppLocale,
  type AppSettings,
  defaultSettings,
  type Theme,
} from '@/shared/settings';

type AppState = {
  count: number;
  increment: () => void;
  loadSettings: () => Promise<AppSettings>;
  resetCount: () => void;
  saveSettings: (nextSettings: AppSettings) => Promise<AppSettings>;
  setLocale: (locale: AppLocale) => Promise<AppSettings>;
  setTheme: (theme: Theme) => Promise<AppSettings>;
  settings: AppSettings;
  settingsLoaded: boolean;
};

export const useAppStore = create<AppState>()((set, get) => ({
  count: 0,
  increment: () => set((state) => ({ count: state.count + 1 })),
  loadSettings: async () => {
    if (get().settingsLoaded) {
      return get().settings;
    }
    const loaded = window.electronAPI
      ? await window.electronAPI.getSettings()
      : {
          ...get().settings,
          locale: getStoredLocale(get().settings.locale),
          theme: getStoredTheme(THEME_STORAGE_KEY, get().settings.theme),
        };
    syncParaglideLocale(loaded.locale);
    set({ settings: loaded, settingsLoaded: true });
    return loaded;
  },
  resetCount: () => set({ count: 0 }),
  saveSettings: async (nextSettings) => {
    const saved = window.electronAPI
      ? await window.electronAPI.saveSettings(nextSettings)
      : nextSettings;
    syncParaglideLocale(saved.locale);
    set({ settings: saved, settingsLoaded: true });
    return saved;
  },
  setLocale: async (locale) => {
    const baseSettings = get().settingsLoaded
      ? get().settings
      : await get().loadSettings();
    const nextSettings: AppSettings = {
      ...baseSettings,
      locale,
    };
    syncParaglideLocale(locale);
    set({ settings: nextSettings, settingsLoaded: true });
    const saved = window.electronAPI
      ? await window.electronAPI.saveSettings(nextSettings)
      : nextSettings;
    set((state) => {
      if (state.settings === nextSettings) {
        syncParaglideLocale(saved.locale);
        return { settings: saved, settingsLoaded: true };
      }
      return state;
    });
    return saved;
  },
  setTheme: async (theme) => {
    const baseSettings = get().settingsLoaded
      ? get().settings
      : await get().loadSettings();
    const nextSettings: AppSettings = {
      ...baseSettings,
      theme,
    };
    set({ settings: nextSettings, settingsLoaded: true });
    const saved = window.electronAPI
      ? await window.electronAPI.saveSettings(nextSettings)
      : nextSettings;
    set((state) =>
      state.settings === nextSettings
        ? { settings: saved, settingsLoaded: true }
        : state,
    );
    return saved;
  },
  settings: defaultSettings,
  settingsLoaded: false,
}));

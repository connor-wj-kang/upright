import { create } from 'zustand';

import {
  baseLocale,
  getLocale,
  type Locale,
  localStorageKey,
  setLocale as setParaglideLocale,
} from '@/paraglide/runtime';
import {
  type AppLocale,
  type AppSettings,
  defaultSettings,
  localeSchema,
  type Theme,
  themeSchema,
} from '@/shared/settings';

export const LOCALE_STORAGE_KEY = localStorageKey;
export const THEME_STORAGE_KEY = 'upright-theme';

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

const getStoredLocale = (defaultLocale: AppLocale = baseLocale): AppLocale => {
  try {
    const parsed = localeSchema.safeParse(
      window.localStorage.getItem(LOCALE_STORAGE_KEY),
    );
    return parsed.success ? parsed.data : defaultLocale;
  } catch {
    return defaultLocale;
  }
};

const getStoredTheme = (defaultTheme: Theme = defaultSettings.theme): Theme => {
  try {
    const parsed = themeSchema.safeParse(
      window.localStorage.getItem(THEME_STORAGE_KEY),
    );
    return parsed.success ? parsed.data : defaultTheme;
  } catch {
    return defaultTheme;
  }
};

export const syncParaglideLocale = (locale: Locale): void => {
  if (getLocale() !== locale) {
    void setParaglideLocale(locale, { reload: false });
  }
};

const persistThemeToStorage = (theme: Theme): void => {
  try {
    if (window.localStorage.getItem(THEME_STORAGE_KEY) !== theme) {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    }
  } catch {
    // WHY: Ignore storage write errors in restricted environments.
  }
};

const syncBrowserStorage = (settings: AppSettings): void => {
  syncParaglideLocale(settings.locale);
  persistThemeToStorage(settings.theme);
};

const getInitialSettings = (): AppSettings => ({
  ...defaultSettings,
  locale: getStoredLocale(defaultSettings.locale),
  theme: getStoredTheme(defaultSettings.theme),
});

type PendingPatch = {
  id: number;
  patch: Partial<AppSettings>;
};

export const useAppStore = create<AppState>()((set, get) => {
  let committedLoaded = false;
  let committedSettings: AppSettings | null = null;
  let inFlightWrites = 0;
  let loadRawSettingsPromise: null | Promise<AppSettings> = null;
  let nextPatchId = 0;
  const pendingPatches: PendingPatch[] = [];
  let writeTail: null | Promise<void> = null;

  const applyPendingPatches = (base: AppSettings): AppSettings =>
    pendingPatches.reduce((acc, entry) => ({ ...acc, ...entry.patch }), base);

  const removePendingPatch = (id: number): void => {
    const index = pendingPatches.findIndex((entry) => entry.id === id);
    if (index !== -1) {
      pendingPatches.splice(index, 1);
    }
  };

  const beginWrite = (): void => {
    if (inFlightWrites === 0) {
      committedSettings = get().settings;
      committedLoaded = get().settingsLoaded;
    }
    inFlightWrites += 1;
  };

  const finishWrite = (): void => {
    inFlightWrites -= 1;
    if (inFlightWrites === 0) {
      committedSettings = null;
      committedLoaded = false;
    }
  };

  const enqueueWrite = <T>(task: () => Promise<T>): Promise<T> => {
    const run = (writeTail ? writeTail.then(task, task) : task()).finally(
      finishWrite,
    );
    const tail = run.then(
      () => undefined,
      () => undefined,
    );
    writeTail = tail;
    void tail.finally(() => {
      if (writeTail === tail) {
        writeTail = null;
      }
    });
    return run;
  };

  const loadRawSettings = async (): Promise<AppSettings> => {
    if (!loadRawSettingsPromise) {
      loadRawSettingsPromise = (async () => {
        if (window.electronAPI) {
          return await window.electronAPI.getSettings();
        }
        return {
          ...get().settings,
          locale: getStoredLocale(get().settings.locale),
          theme: getStoredTheme(get().settings.theme),
        };
      })().finally(() => {
        loadRawSettingsPromise = null;
      });
    }
    return await loadRawSettingsPromise;
  };

  const patchSettings = (patch: Partial<AppSettings>): Promise<AppSettings> => {
    beginWrite();

    const patchId = ++nextPatchId;
    pendingPatches.push({ id: patchId, patch });

    const optimistic = applyPendingPatches(committedSettings ?? get().settings);
    syncBrowserStorage(optimistic);
    set({ settings: optimistic });

    return enqueueWrite(async () => {
      try {
        if (!committedLoaded) {
          committedSettings = await loadRawSettings();
          committedLoaded = true;
        }
        const base = committedSettings ?? get().settings;
        const nextSettings: AppSettings = { ...base, ...patch };
        const saved = window.electronAPI
          ? await window.electronAPI.saveSettings(nextSettings)
          : nextSettings;

        committedSettings = saved;
        removePendingPatch(patchId);
        const displayed = applyPendingPatches(saved);
        syncBrowserStorage(displayed);
        set({ settings: displayed, settingsLoaded: true });
        return saved;
      } catch (error) {
        removePendingPatch(patchId);
        const base = committedSettings ?? get().settings;
        const displayed = applyPendingPatches(base);
        syncBrowserStorage(displayed);
        set({ settings: displayed, settingsLoaded: committedLoaded });
        throw error;
      }
    });
  };

  return {
    count: 0,
    increment: () => set((state) => ({ count: state.count + 1 })),
    loadSettings: async () => {
      if (get().settingsLoaded) {
        return get().settings;
      }
      const loaded = await loadRawSettings();
      if (inFlightWrites > 0) {
        if (!committedLoaded) {
          committedSettings = loaded;
          committedLoaded = true;
        }
        const merged = applyPendingPatches(committedSettings ?? loaded);
        syncBrowserStorage(merged);
        set({ settings: merged, settingsLoaded: true });
        return merged;
      }
      if (get().settingsLoaded) {
        return get().settings;
      }
      syncBrowserStorage(loaded);
      set({ settings: loaded, settingsLoaded: true });
      return loaded;
    },
    resetCount: () => set({ count: 0 }),
    saveSettings: (nextSettings) => {
      beginWrite();

      return enqueueWrite(async () => {
        const saved = window.electronAPI
          ? await window.electronAPI.saveSettings(nextSettings)
          : nextSettings;
        committedSettings = saved;
        committedLoaded = true;
        const displayed = applyPendingPatches(saved);
        syncBrowserStorage(displayed);
        set({ settings: displayed, settingsLoaded: true });
        return saved;
      });
    },
    setLocale: (locale) => patchSettings({ locale }),
    setTheme: (theme) => patchSettings({ theme }),
    settings: getInitialSettings(),
    settingsLoaded: false,
  };
});

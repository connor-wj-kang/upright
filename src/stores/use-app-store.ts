import { create } from 'zustand';
import { defaultSettings, type AppSettings } from '../shared/settings';

interface AppState {
  count: number;
  settings: AppSettings;
  settingsLoaded: boolean;
  increment: () => void;
  resetCount: () => void;
  loadSettings: () => Promise<AppSettings>;
  saveSettings: (nextSettings: AppSettings) => Promise<AppSettings>;
}

export const useAppStore = create<AppState>()((set, get) => ({
  count: 0,
  settings: defaultSettings,
  settingsLoaded: false,
  increment: () => set((state) => ({ count: state.count + 1 })),
  resetCount: () => set({ count: 0 }),
  loadSettings: async () => {
    if (get().settingsLoaded) {
      return get().settings;
    }
    const loaded = window.electronAPI
      ? await window.electronAPI.getSettings()
      : defaultSettings;
    set({ settings: loaded, settingsLoaded: true });
    return loaded;
  },
  saveSettings: async (nextSettings) => {
    const saved = window.electronAPI
      ? await window.electronAPI.saveSettings(nextSettings)
      : nextSettings;
    set({ settings: saved, settingsLoaded: true });
    return saved;
  },
}));

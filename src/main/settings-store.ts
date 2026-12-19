import { ipcMain, nativeTheme } from 'electron';
import Store from 'electron-store';

import { SETTINGS_IPC_CHANNELS } from '../shared/ipc';
import {
  type AppSettings,
  defaultSettings,
  settingsSchema,
} from '../shared/settings';

let activeSettingsStore: null | Store<AppSettings> = null;

const readSettings = (settingsStore: Store<AppSettings>): AppSettings => {
  const persistedEntries = Object.entries(
    settingsStore.store as Record<string, unknown>,
  ).filter(([, value]) => value !== undefined);
  const parsed = settingsSchema.safeParse({
    ...defaultSettings,
    ...Object.fromEntries(persistedEntries),
  });
  return parsed.success ? parsed.data : defaultSettings;
};

export const getPersistedSettings = (): AppSettings =>
  activeSettingsStore ? readSettings(activeSettingsStore) : defaultSettings;

export const registerSettingsIpc = (): void => {
  const settingsStore = new Store<AppSettings>({
    defaults: defaultSettings,
    name: 'settings',
  });
  activeSettingsStore = settingsStore;
  nativeTheme.themeSource = readSettings(settingsStore).theme;

  ipcMain.handle(SETTINGS_IPC_CHANNELS.get, (): AppSettings => {
    return readSettings(settingsStore);
  });

  ipcMain.handle(
    SETTINGS_IPC_CHANNELS.save,
    (_event, rawSettings: unknown): AppSettings => {
      const parsed = settingsSchema.parse(rawSettings);
      settingsStore.store = parsed;
      nativeTheme.themeSource = parsed.theme;
      return parsed;
    },
  );
};

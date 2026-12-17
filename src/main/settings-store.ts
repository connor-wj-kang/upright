import { ipcMain, nativeTheme } from 'electron';
import Store from 'electron-store';

import { SETTINGS_IPC_CHANNELS } from '../shared/ipc';
import {
  type AppSettings,
  defaultSettings,
  settingsSchema,
} from '../shared/settings';

let store: null | Store<AppSettings> = null;

const getStore = (): Store<AppSettings> => {
  if (!store) {
    store = new Store<AppSettings>({
      defaults: defaultSettings,
      name: 'settings',
    });
  }
  return store;
};

const readSettings = (settingsStore: Store<AppSettings>): AppSettings => {
  const parsed = settingsSchema.safeParse({
    ...defaultSettings,
    ...settingsStore.store,
  });
  return parsed.success ? parsed.data : defaultSettings;
};

export const registerSettingsIpc = (): void => {
  const settingsStore = getStore();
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

import { ipcMain } from 'electron';
import Store from 'electron-store';
import { SETTINGS_IPC_CHANNELS } from '../shared/ipc';
import {
  defaultSettings,
  settingsSchema,
  type AppSettings,
} from '../shared/settings';

let store: Store<AppSettings> | null = null;

const getStore = (): Store<AppSettings> => {
  if (!store) {
    store = new Store<AppSettings>({
      name: 'settings',
      defaults: defaultSettings,
    });
  }
  return store;
};

export const registerSettingsIpc = (): void => {
  const settingsStore = getStore();

  ipcMain.handle(SETTINGS_IPC_CHANNELS.get, (): AppSettings => {
    const parsed = settingsSchema.safeParse(settingsStore.store);
    return parsed.success ? parsed.data : defaultSettings;
  });

  ipcMain.handle(
    SETTINGS_IPC_CHANNELS.save,
    (_event, rawSettings: unknown): AppSettings => {
      const parsed = settingsSchema.parse(rawSettings);
      settingsStore.store = parsed;
      return parsed;
    },
  );
};

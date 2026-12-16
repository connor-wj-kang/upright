import type { AppSettings } from './settings';

export const SETTINGS_IPC_CHANNELS = {
  get: 'settings:get',
  save: 'settings:save',
} as const;

export interface ElectronAPI {
  getSettings: () => Promise<AppSettings>;
  saveSettings: (settings: AppSettings) => Promise<AppSettings>;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}

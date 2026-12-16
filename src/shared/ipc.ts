import type { AppSettings } from './settings';

export const SETTINGS_IPC_CHANNELS = {
  get: 'settings:get',
  save: 'settings:save',
} as const;

export type ElectronAPI = {
  getSettings: () => Promise<AppSettings>;
  saveSettings: (settings: AppSettings) => Promise<AppSettings>;
};

declare global {
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- Required for global Window declaration merging.
  interface Window {
    electronAPI?: ElectronAPI;
  }
}

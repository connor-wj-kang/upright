import { contextBridge, ipcRenderer } from 'electron';
import { SETTINGS_IPC_CHANNELS, type ElectronAPI } from './shared/ipc';

const electronAPI: ElectronAPI = {
  getSettings: () => ipcRenderer.invoke(SETTINGS_IPC_CHANNELS.get),
  saveSettings: (settings) =>
    ipcRenderer.invoke(SETTINGS_IPC_CHANNELS.save, settings),
};

contextBridge.exposeInMainWorld('electronAPI', electronAPI);

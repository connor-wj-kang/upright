import { contextBridge, ipcRenderer } from 'electron';

import {
  type ElectronAPI,
  POSTURE_IPC_CHANNELS,
  SETTINGS_IPC_CHANNELS,
} from './shared/ipc';

const electronAPI: ElectronAPI = {
  getCameraPermission: () =>
    ipcRenderer.invoke(POSTURE_IPC_CHANNELS.getCameraPermission),
  getSettings: () => ipcRenderer.invoke(SETTINGS_IPC_CHANNELS.get),
  requestCameraPermission: () =>
    ipcRenderer.invoke(POSTURE_IPC_CHANNELS.requestCameraPermission),
  saveSettings: (settings) =>
    ipcRenderer.invoke(SETTINGS_IPC_CHANNELS.save, settings),
  showPostureNotification: (payload) =>
    ipcRenderer.invoke(POSTURE_IPC_CHANNELS.notify, payload),
};

contextBridge.exposeInMainWorld('electronAPI', electronAPI);

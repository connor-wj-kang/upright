import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';

import {
  type ElectronAPI,
  HISTORY_IPC_CHANNELS,
  POSTURE_IPC_CHANNELS,
  REMINDER_IPC_CHANNELS,
  SETTINGS_IPC_CHANNELS,
  TRAY_IPC_CHANNELS,
  trayActionSchema,
  trayNavigatePayloadSchema,
  trayStatePayloadSchema,
} from './shared/ipc';

const electronAPI: ElectronAPI = {
  clearHistory: () => ipcRenderer.invoke(HISTORY_IPC_CHANNELS.clear),
  dispatchTrayAction: (action) =>
    ipcRenderer.invoke(TRAY_IPC_CHANNELS.dispatchAction, action),
  getCameraPermission: () =>
    ipcRenderer.invoke(POSTURE_IPC_CHANNELS.getCameraPermission),
  getHistory: () => ipcRenderer.invoke(HISTORY_IPC_CHANNELS.get),
  getSettings: () => ipcRenderer.invoke(SETTINGS_IPC_CHANNELS.get),
  getTrayState: () => ipcRenderer.invoke(TRAY_IPC_CHANNELS.getState),
  logBreak: (input) => ipcRenderer.invoke(HISTORY_IPC_CHANNELS.logBreak, input),
  onMainAction: (listener) => {
    const handleAction = (
      _event: IpcRendererEvent,
      rawAction: unknown,
    ): void => {
      const parsed = trayActionSchema.safeParse(rawAction);
      if (parsed.success) {
        listener(parsed.data);
      }
    };
    ipcRenderer.on(TRAY_IPC_CHANNELS.onMainAction, handleAction);
    return () => {
      ipcRenderer.removeListener(TRAY_IPC_CHANNELS.onMainAction, handleAction);
    };
  },
  onMainNavigate: (listener) => {
    const handleNavigate = (
      _event: IpcRendererEvent,
      rawPayload: unknown,
    ): void => {
      const parsed = trayNavigatePayloadSchema.safeParse(rawPayload);
      if (parsed.success) {
        listener(parsed.data);
      }
    };
    ipcRenderer.on(TRAY_IPC_CHANNELS.onMainNavigate, handleNavigate);
    return () => {
      ipcRenderer.removeListener(
        TRAY_IPC_CHANNELS.onMainNavigate,
        handleNavigate,
      );
    };
  },
  onTrayStateChange: (listener) => {
    const handleStateChange = (
      _event: IpcRendererEvent,
      rawState: unknown,
    ): void => {
      const parsed = trayStatePayloadSchema.safeParse(rawState);
      if (parsed.success) {
        listener(parsed.data);
      }
    };
    ipcRenderer.on(TRAY_IPC_CHANNELS.onStateChange, handleStateChange);
    return () => {
      ipcRenderer.removeListener(
        TRAY_IPC_CHANNELS.onStateChange,
        handleStateChange,
      );
    };
  },
  openMainRoute: (payload) =>
    ipcRenderer.invoke(TRAY_IPC_CHANNELS.openMainRoute, payload),
  recordHistorySample: (sample) =>
    ipcRenderer.invoke(HISTORY_IPC_CHANNELS.recordSample, sample),
  requestCameraPermission: () =>
    ipcRenderer.invoke(POSTURE_IPC_CHANNELS.requestCameraPermission),
  saveSettings: (settings) =>
    ipcRenderer.invoke(SETTINGS_IPC_CHANNELS.save, settings),
  setEdgeGlow: (active) =>
    ipcRenderer.invoke(REMINDER_IPC_CHANNELS.setEdgeGlow, active),
  showPostureNotification: (payload) =>
    ipcRenderer.invoke(POSTURE_IPC_CHANNELS.notify, payload),
  updateTrayState: (payload) =>
    ipcRenderer.invoke(TRAY_IPC_CHANNELS.updateState, payload),
};

contextBridge.exposeInMainWorld('electronAPI', electronAPI);

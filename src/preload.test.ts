import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  type ElectronAPI,
  POSTURE_IPC_CHANNELS,
  type PostureNotificationPayload,
  SETTINGS_IPC_CHANNELS,
} from './shared/ipc';
import { type AppSettings, defaultSettings } from './shared/settings';

const electronMocks = vi.hoisted(() => ({
  exposeInMainWorld: vi.fn<(apiKey: string, api: unknown) => void>(),
  invoke: vi.fn<(channel: string, ...args: unknown[]) => Promise<unknown>>(),
}));

vi.mock('electron', () => ({
  contextBridge: {
    exposeInMainWorld: electronMocks.exposeInMainWorld,
  },
  ipcRenderer: {
    invoke: electronMocks.invoke,
  },
}));

const loadExposedApi = async (): Promise<ElectronAPI> => {
  vi.resetModules();
  await import('./preload');

  expect(electronMocks.exposeInMainWorld).toHaveBeenCalledTimes(1);
  const firstCall = electronMocks.exposeInMainWorld.mock.calls[0];
  if (!firstCall) {
    throw new Error('Expected contextBridge.exposeInMainWorld to be called');
  }

  const [apiKey, exposedApi] = firstCall;
  expect(apiKey).toBe('electronAPI');
  return exposedApi as ElectronAPI;
};

describe('preload', () => {
  beforeEach(() => {
    electronMocks.exposeInMainWorld.mockReset();
    electronMocks.invoke.mockReset();
  });

  it('exposes only the typed electronAPI methods via contextBridge', async () => {
    const exposedApi = await loadExposedApi();

    expect(Object.keys(exposedApi).sort()).toEqual([
      'getCameraPermission',
      'getSettings',
      'requestCameraPermission',
      'saveSettings',
      'showPostureNotification',
    ]);
    expect(typeof exposedApi.getCameraPermission).toBe('function');
    expect(typeof exposedApi.getSettings).toBe('function');
    expect(typeof exposedApi.requestCameraPermission).toBe('function');
    expect(typeof exposedApi.saveSettings).toBe('function');
    expect(typeof exposedApi.showPostureNotification).toBe('function');
    expect(electronMocks.invoke).not.toHaveBeenCalled();
  });

  it('forwards getSettings to the settings:get IPC channel', async () => {
    const expected: AppSettings = {
      ...defaultSettings,
      displayName: 'Ada',
      theme: 'dark',
    };
    electronMocks.invoke.mockResolvedValueOnce(expected);

    const exposedApi = await loadExposedApi();
    const result = await exposedApi.getSettings();

    expect(electronMocks.invoke).toHaveBeenCalledTimes(1);
    expect(electronMocks.invoke).toHaveBeenCalledWith(
      SETTINGS_IPC_CHANNELS.get,
    );
    expect(result).toEqual(expected);
  });

  it('forwards saveSettings payloads to the settings:save IPC channel', async () => {
    const payload: AppSettings = {
      ...defaultSettings,
      cameraDeviceId: 'cam-1',
      displayName: 'Connor',
      gracePeriodSeconds: 12,
      locale: 'zh-CN',
      notificationsEnabled: false,
      postureSensitivity: 'strict',
      reminderCooldownSeconds: 90,
      theme: 'light',
    };
    electronMocks.invoke.mockResolvedValueOnce(payload);

    const exposedApi = await loadExposedApi();
    const result = await exposedApi.saveSettings(payload);

    expect(electronMocks.invoke).toHaveBeenCalledTimes(1);
    expect(electronMocks.invoke).toHaveBeenCalledWith(
      SETTINGS_IPC_CHANNELS.save,
      payload,
    );
    expect(result).toEqual(payload);
  });

  it('forwards posture IPC calls to their corresponding channels', async () => {
    const notificationPayload: PostureNotificationPayload = {
      body: 'Straighten your back.',
      title: 'Posture reminder',
    };
    electronMocks.invoke
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce('granted')
      .mockResolvedValueOnce(true);

    const exposedApi = await loadExposedApi();

    await expect(
      exposedApi.showPostureNotification(notificationPayload),
    ).resolves.toBe(true);
    await expect(exposedApi.getCameraPermission()).resolves.toBe('granted');
    await expect(exposedApi.requestCameraPermission()).resolves.toBe(true);

    expect(electronMocks.invoke).toHaveBeenNthCalledWith(
      1,
      POSTURE_IPC_CHANNELS.notify,
      notificationPayload,
    );
    expect(electronMocks.invoke).toHaveBeenNthCalledWith(
      2,
      POSTURE_IPC_CHANNELS.getCameraPermission,
    );
    expect(electronMocks.invoke).toHaveBeenNthCalledWith(
      3,
      POSTURE_IPC_CHANNELS.requestCameraPermission,
    );
  });

  it('propagates IPC rejections from settings and posture methods', async () => {
    electronMocks.invoke
      .mockRejectedValueOnce(new Error('ipc get failed'))
      .mockRejectedValueOnce(new Error('ipc save failed'))
      .mockRejectedValueOnce(new Error('ipc notify failed'))
      .mockRejectedValueOnce(new Error('ipc permission get failed'))
      .mockRejectedValueOnce(new Error('ipc permission request failed'));

    const exposedApi = await loadExposedApi();

    await expect(exposedApi.getSettings()).rejects.toThrow('ipc get failed');
    await expect(exposedApi.saveSettings(defaultSettings)).rejects.toThrow(
      'ipc save failed',
    );
    await expect(
      exposedApi.showPostureNotification({
        body: 'Sit up',
        title: 'Posture',
      }),
    ).rejects.toThrow('ipc notify failed');
    await expect(exposedApi.getCameraPermission()).rejects.toThrow(
      'ipc permission get failed',
    );
    await expect(exposedApi.requestCameraPermission()).rejects.toThrow(
      'ipc permission request failed',
    );
  });
});

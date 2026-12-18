import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type ElectronAPI, SETTINGS_IPC_CHANNELS } from './shared/ipc';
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
      'getSettings',
      'saveSettings',
    ]);
    expect(typeof exposedApi.getSettings).toBe('function');
    expect(typeof exposedApi.saveSettings).toBe('function');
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
      displayName: 'Connor',
      locale: 'zh-CN',
      notificationsEnabled: false,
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

  it('propagates IPC rejections from getSettings and saveSettings', async () => {
    const getError = new Error('ipc get failed');
    const saveError = new Error('ipc save failed');
    electronMocks.invoke
      .mockRejectedValueOnce(getError)
      .mockRejectedValueOnce(saveError);

    const exposedApi = await loadExposedApi();

    await expect(exposedApi.getSettings()).rejects.toThrow('ipc get failed');
    await expect(exposedApi.saveSettings(defaultSettings)).rejects.toThrow(
      'ipc save failed',
    );
  });
});

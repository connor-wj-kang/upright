import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  defaultPostureHistory,
  defaultTrayState,
  type LogBreakInput,
  type PostureHistorySampleInput,
  type TrayAction,
  type TrayNavigatePayload,
  type TrayStatePayload,
} from './shared/history';
import {
  type ElectronAPI,
  HISTORY_IPC_CHANNELS,
  POSTURE_IPC_CHANNELS,
  type PostureNotificationPayload,
  REMINDER_IPC_CHANNELS,
  SETTINGS_IPC_CHANNELS,
  TRAY_IPC_CHANNELS,
} from './shared/ipc';
import { type AppSettings, defaultSettings } from './shared/settings';

type IpcListener = (_event: unknown, ...args: unknown[]) => void;

const electronMocks = vi.hoisted(() => {
  const listeners = new Map<string, Set<IpcListener>>();
  return {
    exposeInMainWorld: vi.fn<(apiKey: string, api: unknown) => void>(),
    invoke: vi.fn<(channel: string, ...args: unknown[]) => Promise<unknown>>(),
    listeners,
    on: vi.fn((channel: string, listener: IpcListener) => {
      const bucket = listeners.get(channel) ?? new Set<IpcListener>();
      bucket.add(listener);
      listeners.set(channel, bucket);
    }),
    removeListener: vi.fn((channel: string, listener: IpcListener) => {
      listeners.get(channel)?.delete(listener);
    }),
  };
});

vi.mock('electron', () => ({
  contextBridge: {
    exposeInMainWorld: electronMocks.exposeInMainWorld,
  },
  ipcRenderer: {
    invoke: electronMocks.invoke,
    on: electronMocks.on,
    removeListener: electronMocks.removeListener,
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
    electronMocks.on.mockClear();
    electronMocks.removeListener.mockClear();
    electronMocks.listeners.clear();
  });

  it('exposes only the typed electronAPI methods via contextBridge', async () => {
    const exposedApi = await loadExposedApi();

    expect(Object.keys(exposedApi).sort()).toEqual([
      'clearHistory',
      'dispatchTrayAction',
      'getCameraPermission',
      'getHistory',
      'getSettings',
      'getTrayState',
      'logBreak',
      'onMainAction',
      'onMainNavigate',
      'onTrayStateChange',
      'openMainRoute',
      'recordHistorySample',
      'requestCameraPermission',
      'saveSettings',
      'setEdgeGlow',
      'showPostureNotification',
      'updateTrayState',
    ]);
    for (const key of Object.keys(exposedApi) as Array<keyof ElectronAPI>) {
      expect(typeof exposedApi[key]).toBe('function');
    }
    expect(electronMocks.invoke).not.toHaveBeenCalled();
  });

  it('forwards settings IPC calls to their corresponding channels', async () => {
    const expected: AppSettings = {
      ...defaultSettings,
      displayName: 'Ada',
      reminderDelivery: 'both',
      theme: 'dark',
    };
    electronMocks.invoke
      .mockResolvedValueOnce(expected)
      .mockResolvedValueOnce(expected);

    const exposedApi = await loadExposedApi();
    expect(await exposedApi.getSettings()).toEqual(expected);
    expect(await exposedApi.saveSettings(expected)).toEqual(expected);

    expect(electronMocks.invoke).toHaveBeenNthCalledWith(
      1,
      SETTINGS_IPC_CHANNELS.get,
    );
    expect(electronMocks.invoke).toHaveBeenNthCalledWith(
      2,
      SETTINGS_IPC_CHANNELS.save,
      expected,
    );
  });

  it('forwards posture, history, tray, and reminder IPC calls to their channels', async () => {
    const notificationPayload: PostureNotificationPayload = {
      body: 'Straighten your back.',
      title: 'Posture reminder',
    };
    const sample: PostureHistorySampleInput = {
      badMs: 0,
      distanceCm: 60,
      hourStartMs: 3_600_000,
      idleMs: 0,
      leanDeg: 12,
      uprightMs: 15_000,
      warningMs: 0,
    };
    const breakInput: LogBreakInput = {
      action: 'increment',
      dateKey: '2026-12-19',
      goalCount: 8,
    };
    const trayState: TrayStatePayload = {
      goalPercent: 40,
      leanDeg: 12.5,
      pausedUntilMs: null,
      state: 'good',
      uprightDurationMs: 7_200_000,
    };
    const navPayload: TrayNavigatePayload = {
      route: '/calibration',
      startCalibration: true,
    };

    electronMocks.invoke
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce('granted')
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(defaultPostureHistory)
      .mockResolvedValueOnce(defaultPostureHistory)
      .mockResolvedValueOnce(defaultPostureHistory)
      .mockResolvedValueOnce(defaultPostureHistory)
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(defaultTrayState)
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(true);

    const exposedApi = await loadExposedApi();

    await expect(
      exposedApi.showPostureNotification(notificationPayload),
    ).resolves.toBe(true);
    await expect(exposedApi.getCameraPermission()).resolves.toBe('granted');
    await expect(exposedApi.requestCameraPermission()).resolves.toBe(true);
    await expect(exposedApi.getHistory()).resolves.toEqual(
      defaultPostureHistory,
    );
    await expect(exposedApi.recordHistorySample(sample)).resolves.toEqual(
      defaultPostureHistory,
    );
    await expect(exposedApi.logBreak(breakInput)).resolves.toEqual(
      defaultPostureHistory,
    );
    await expect(exposedApi.clearHistory()).resolves.toEqual(
      defaultPostureHistory,
    );
    await expect(exposedApi.updateTrayState(trayState)).resolves.toBe(true);
    await expect(exposedApi.getTrayState()).resolves.toEqual(defaultTrayState);
    await expect(exposedApi.dispatchTrayAction('pause-30')).resolves.toBe(true);
    await expect(exposedApi.openMainRoute(navPayload)).resolves.toBe(true);
    await expect(exposedApi.setEdgeGlow(true)).resolves.toBe(true);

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
    expect(electronMocks.invoke).toHaveBeenNthCalledWith(
      4,
      HISTORY_IPC_CHANNELS.get,
    );
    expect(electronMocks.invoke).toHaveBeenNthCalledWith(
      5,
      HISTORY_IPC_CHANNELS.recordSample,
      sample,
    );
    expect(electronMocks.invoke).toHaveBeenNthCalledWith(
      6,
      HISTORY_IPC_CHANNELS.logBreak,
      breakInput,
    );
    expect(electronMocks.invoke).toHaveBeenNthCalledWith(
      7,
      HISTORY_IPC_CHANNELS.clear,
    );
    expect(electronMocks.invoke).toHaveBeenNthCalledWith(
      8,
      TRAY_IPC_CHANNELS.updateState,
      trayState,
    );
    expect(electronMocks.invoke).toHaveBeenNthCalledWith(
      9,
      TRAY_IPC_CHANNELS.getState,
    );
    expect(electronMocks.invoke).toHaveBeenNthCalledWith(
      10,
      TRAY_IPC_CHANNELS.dispatchAction,
      'pause-30',
    );
    expect(electronMocks.invoke).toHaveBeenNthCalledWith(
      11,
      TRAY_IPC_CHANNELS.openMainRoute,
      navPayload,
    );
    expect(electronMocks.invoke).toHaveBeenNthCalledWith(
      12,
      REMINDER_IPC_CHANNELS.setEdgeGlow,
      true,
    );
  });

  it('validates incoming main-to-renderer event payloads with Zod and unsubscribes cleanly', async () => {
    const exposedApi = await loadExposedApi();
    const receivedNav: TrayNavigatePayload[] = [];
    const receivedStates: TrayStatePayload[] = [];
    const receivedActions: TrayAction[] = [];

    const unsubNav = exposedApi.onMainNavigate((payload) => {
      receivedNav.push(payload);
    });
    const unsubState = exposedApi.onTrayStateChange((state) => {
      receivedStates.push(state);
    });
    const unsubAction = exposedApi.onMainAction((action) => {
      receivedActions.push(action);
    });

    const emit = (channel: string, payload: unknown) => {
      for (const listener of [
        ...(electronMocks.listeners.get(channel) ?? []),
      ]) {
        listener({}, payload);
      }
    };

    emit(TRAY_IPC_CHANNELS.onMainNavigate, { route: '/reminders' });
    emit(TRAY_IPC_CHANNELS.onMainNavigate, {
      route: '/calibration',
      startCalibration: true,
    });
    emit(TRAY_IPC_CHANNELS.onMainNavigate, { route: '/disallowed-route' });

    const validState: TrayStatePayload = {
      goalPercent: 75,
      leanDeg: 13,
      pausedUntilMs: null,
      state: 'good',
      uprightDurationMs: 5_400_000,
    };
    emit(TRAY_IPC_CHANNELS.onStateChange, validState);
    emit(TRAY_IPC_CHANNELS.onStateChange, { state: 'invalid' });

    emit(TRAY_IPC_CHANNELS.onMainAction, 'toggle-monitoring');
    emit(TRAY_IPC_CHANNELS.onMainAction, 'pause-30');
    emit(TRAY_IPC_CHANNELS.onMainAction, 'not-an-action');

    expect(receivedNav).toEqual([
      { route: '/reminders' },
      { route: '/calibration', startCalibration: true },
    ]);
    expect(receivedStates).toEqual([validState]);
    expect(receivedActions).toEqual(['toggle-monitoring', 'pause-30']);

    unsubNav();
    unsubState();
    unsubAction();

    emit(TRAY_IPC_CHANNELS.onMainNavigate, { route: '/privacy' });
    emit(TRAY_IPC_CHANNELS.onStateChange, validState);
    emit(TRAY_IPC_CHANNELS.onMainAction, 'resume');

    expect(receivedNav).toHaveLength(2);
    expect(receivedStates).toHaveLength(1);
    expect(receivedActions).toHaveLength(2);
  });

  it('propagates IPC rejections from preload methods', async () => {
    electronMocks.invoke
      .mockRejectedValueOnce(new Error('ipc get failed'))
      .mockRejectedValueOnce(new Error('ipc save failed'))
      .mockRejectedValueOnce(new Error('ipc history failed'))
      .mockRejectedValueOnce(new Error('ipc glow failed'))
      .mockRejectedValueOnce(new Error('ipc tray failed'));

    const exposedApi = await loadExposedApi();

    await expect(exposedApi.getSettings()).rejects.toThrow('ipc get failed');
    await expect(exposedApi.saveSettings(defaultSettings)).rejects.toThrow(
      'ipc save failed',
    );
    await expect(exposedApi.getHistory()).rejects.toThrow('ipc history failed');
    await expect(exposedApi.setEdgeGlow(true)).rejects.toThrow(
      'ipc glow failed',
    );
    await expect(exposedApi.getTrayState()).rejects.toThrow('ipc tray failed');
  });
});

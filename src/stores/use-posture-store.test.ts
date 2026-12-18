import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  type CameraDeviceOption,
  POSTURE_ERROR_CODES,
  type PostureDelegate,
  type PostureEngine,
  type PostureEvent,
  type PostureSnapshot,
} from '@/lib/posture';
import { createEmptyHysteresisFlags } from '@/lib/posture/metrics';
import { type ElectronAPI } from '@/shared/ipc';
import { type AppSettings, defaultSettings } from '@/shared/settings';

import { useAppStore } from './use-app-store';
import { createPostureStore } from './use-posture-store';

const createBaseSnapshot = (
  overrides: Partial<PostureSnapshot> = {},
): PostureSnapshot => ({
  activeFlags: createEmptyHysteresisFlags(),
  activeViolations: [],
  badDurationMs: 0,
  baseline: null,
  calibrationProgress: 0,
  deviations: null,
  errorMessage: null,
  graceElapsedMs: 0,
  gracePeriodMs: 8000,
  graceRemainingMs: 0,
  hasCorePresence: false,
  hasEarPresence: false,
  landmarks: null,
  metrics: null,
  state: 'stopped',
  updatedAtMs: 0,
  ...overrides,
});

const createMockEngine = () => {
  const snapshotListeners = new Set<(snapshot: PostureSnapshot) => void>();
  const eventListeners = new Set<(event: PostureEvent) => void>();

  let currentSnapshot = createBaseSnapshot();
  let currentDelegate: null | PostureDelegate = null;
  let currentStream: MediaStream | null = null;

  const emitSnapshot = (next: PostureSnapshot) => {
    currentSnapshot = next;
    for (const listener of [...snapshotListeners]) {
      listener(next);
    }
  };

  const emitEvent = (event: PostureEvent) => {
    for (const listener of [...eventListeners]) {
      listener(event);
    }
  };

  const engine: PostureEngine = {
    getActiveDelegate: () => currentDelegate,
    getMediaStream: () => currentStream,
    getSnapshot: () => currentSnapshot,
    onEvent: (listener) => {
      eventListeners.add(listener);
      return () => {
        eventListeners.delete(listener);
      };
    },
    onSnapshot: (listener) => {
      snapshotListeners.add(listener);
      return () => {
        snapshotListeners.delete(listener);
      };
    },
    reportError: vi.fn((message: string) => {
      currentDelegate = null;
      currentStream = null;
      const next = createBaseSnapshot({
        errorMessage: message,
        state: 'error',
      });
      emitSnapshot(next);
      const event: PostureEvent = {
        message,
        timestampMs: 0,
        type: 'error',
      };
      emitEvent(event);
      return { events: [event], snapshot: next };
    }),
    setSensitivity: vi.fn(() => currentSnapshot),
    start: vi.fn(async (options?: { deviceId?: string }) => {
      currentDelegate = 'GPU';
      currentStream = { id: options?.deviceId ?? 'default' } as MediaStream;
      emitSnapshot(
        createBaseSnapshot({
          state: 'uncalibrated',
          updatedAtMs: 1000,
        }),
      );
    }),
    startCalibration: vi.fn(() => {
      const next = createBaseSnapshot({
        state: 'calibrating',
        updatedAtMs: 2000,
      });
      emitSnapshot(next);
      return { events: [], snapshot: next };
    }),
    stop: vi.fn(() => {
      currentDelegate = null;
      currentStream = null;
      emitSnapshot(createBaseSnapshot({ state: 'stopped', updatedAtMs: 9000 }));
    }),
    switchCamera: vi.fn(async (deviceId: string) => {
      currentStream = { id: deviceId } as MediaStream;
      emitSnapshot(
        createBaseSnapshot({
          state: 'uncalibrated',
          updatedAtMs: 3000,
        }),
      );
    }),
    updateConfig: vi.fn(() => currentSnapshot),
  };

  return {
    emitEvent,
    emitSnapshot,
    engine,
  };
};

const createElectronApiMock = (
  overrides: Partial<ElectronAPI> = {},
): ElectronAPI => ({
  getCameraPermission: vi.fn(async () => 'granted' as const),
  getSettings: vi.fn(async () => defaultSettings),
  requestCameraPermission: vi.fn(async () => true),
  saveSettings: vi.fn(async (next: AppSettings) => next),
  showPostureNotification: vi.fn(async () => true),
  ...overrides,
});

describe('usePostureStore', () => {
  beforeEach(() => {
    delete window.electronAPI;
    useAppStore.setState({
      settings: defaultSettings,
      settingsLoaded: true,
    });
  });

  it('requests camera permission when not-determined, starts monitoring, and refreshes cameras', async () => {
    const { engine } = createMockEngine();
    const cameras: CameraDeviceOption[] = [
      { deviceId: 'cam-1', label: 'FaceTime HD' },
    ];
    const listCameras = vi.fn(async () => cameras);
    const store = createPostureStore({
      createEngine: () => engine,
      listCameras,
    });

    const getCameraPermission = vi.fn(async () => 'not-determined' as const);
    const requestCameraPermission = vi.fn(async () => true);
    window.electronAPI = createElectronApiMock({
      getCameraPermission,
      requestCameraPermission,
    });

    await store.getState().startMonitoring();

    expect(getCameraPermission).toHaveBeenCalledTimes(1);
    expect(requestCameraPermission).toHaveBeenCalledTimes(1);
    expect(engine.updateConfig).toHaveBeenCalledWith(
      expect.objectContaining({
        gracePeriodMs: 8000,
        reminderCooldownMs: 60_000,
      }),
    );
    expect(engine.start).toHaveBeenCalledTimes(1);
    expect(store.getState().cameraPermission).toBe('granted');
    expect(store.getState().activeDelegate).toBe('GPU');
    expect(store.getState().cameraStream).toEqual({ id: 'default' });
    expect(store.getState().snapshot.state).toBe('uncalibrated');

    await Promise.resolve();
    expect(store.getState().availableCameras).toEqual(cameras);
  });

  it('blocks startup with coded error when camera permission is denied or restricted', async () => {
    const { engine } = createMockEngine();
    const store = createPostureStore({ createEngine: () => engine });

    window.electronAPI = createElectronApiMock({
      getCameraPermission: vi.fn(async () => 'denied' as const),
    });

    await store.getState().startMonitoring();
    expect(engine.start).not.toHaveBeenCalled();
    expect(store.getState().cameraPermission).toBe('denied');
    expect(store.getState().lastError).toBe(
      POSTURE_ERROR_CODES.cameraPermissionDenied,
    );
    expect(store.getState().snapshot.state).toBe('error');

    window.electronAPI = createElectronApiMock({
      getCameraPermission: vi.fn(async () => 'restricted' as const),
    });

    await store.getState().startMonitoring();
    expect(store.getState().lastError).toBe(
      POSTURE_ERROR_CODES.cameraPermissionRestricted,
    );
  });

  it('accumulates session stats, streaks, posture score, and caps activity log at 200 entries', async () => {
    const { emitEvent, emitSnapshot, engine } = createMockEngine();
    const store = createPostureStore({ createEngine: () => engine });

    await store.getState().startMonitoring();
    store.getState().startCalibration();

    emitEvent({
      baseline: {
        calibratedAtMs: 5000,
        earToShoulderRatio: 0.5,
        headTiltDeg: 0,
        sampleCount: 15,
        shoulderTiltDeg: 0,
        shoulderWidth: 128,
        slouchRatio: 0.7,
      },
      timestampMs: 5000,
      type: 'calibration-complete',
    });
    emitSnapshot(createBaseSnapshot({ state: 'good', updatedAtMs: 5000 }));
    emitSnapshot(createBaseSnapshot({ state: 'good', updatedAtMs: 11_000 }));
    emitSnapshot(createBaseSnapshot({ state: 'warning', updatedAtMs: 13_000 }));
    emitSnapshot(createBaseSnapshot({ state: 'bad', updatedAtMs: 15_000 }));

    emitEvent({
      isReminder: false,
      timestampMs: 15_000,
      type: 'bad-posture',
      violations: ['slouch'],
    });
    emitEvent({
      isReminder: true,
      timestampMs: 75_000,
      type: 'bad-posture',
      violations: ['slouch'],
    });
    emitSnapshot(createBaseSnapshot({ state: 'idle', updatedAtMs: 25_000 }));
    emitSnapshot(createBaseSnapshot({ state: 'good', updatedAtMs: 28_000 }));
    emitEvent({
      durationMs: 10_000,
      timestampMs: 28_000,
      type: 'posture-recovered',
    });

    const { sessionStats } = store.getState();
    expect(sessionStats.startedAtMs).toBe(5000);
    expect(sessionStats.goodDurationMs).toBe(9000);
    expect(sessionStats.warningDurationMs).toBe(2000);
    expect(sessionStats.badDurationMs).toBe(2000);
    expect(sessionStats.idleDurationMs).toBe(10_000);
    expect(sessionStats.badEpisodeCount).toBe(1);
    expect(sessionStats.currentGoodStreakMs).toBe(3000);
    expect(sessionStats.longestGoodStreakMs).toBe(6000);
    expect(sessionStats.postureScorePercent).toBe(
      Math.round((9000 / 13_000) * 100),
    );

    expect(store.getState().activityLog[0]).toMatchObject({
      durationMs: 10_000,
      kind: 'posture-recovered',
    });
    expect(store.getState().activityLog[1]).toMatchObject({
      isReminder: true,
      kind: 'bad-posture',
      reasons: ['slouch'],
    });

    for (let i = 0; i < 210; i += 1) {
      emitEvent({
        reason: 'timeout',
        timestampMs: 30_000 + i,
        type: 'calibration-failed',
      });
    }
    expect(store.getState().activityLog).toHaveLength(200);

    store.getState().clearSessionLog();
    expect(store.getState().activityLog).toEqual([]);
    expect(store.getState().sessionStats.badEpisodeCount).toBe(0);
    expect(store.getState().sessionStats.postureScorePercent).toBeNull();
  });

  it('dispatches native posture notifications respecting notificationsEnabled and custom formatter', async () => {
    const { emitEvent, engine } = createMockEngine();
    const store = createPostureStore({ createEngine: () => engine });
    const showPostureNotification = vi.fn(async () => true);
    window.electronAPI = createElectronApiMock({ showPostureNotification });

    emitEvent({
      isReminder: false,
      timestampMs: 5000,
      type: 'bad-posture',
      violations: ['slouch', 'forward-head'],
    });
    expect(showPostureNotification).toHaveBeenCalledWith({
      body: 'Detected slouching, leaning forward. Sit upright to reset.',
      title: 'Check Your Posture',
    });

    store.getState().setNotificationFormatter(({ isReminder, reasons }) => ({
      body: `Custom: ${reasons.join('+')}`,
      title: isReminder ? 'Custom Reminder' : 'Custom Alert',
    }));

    emitEvent({
      isReminder: true,
      timestampMs: 65_000,
      type: 'bad-posture',
      violations: ['head-tilt'],
    });
    expect(showPostureNotification).toHaveBeenLastCalledWith({
      body: 'Custom: head-tilt',
      title: 'Custom Reminder',
    });

    useAppStore.setState({
      settings: {
        ...defaultSettings,
        notificationsEnabled: false,
      },
    });
    emitEvent({
      isReminder: false,
      timestampMs: 70_000,
      type: 'bad-posture',
      violations: ['slouch'],
    });
    expect(showPostureNotification).toHaveBeenCalledTimes(2);
  });

  it('handles camera selection, preview/overlay toggles, settings sync, and stopMonitoring', async () => {
    const { engine } = createMockEngine();
    const store = createPostureStore({
      createEngine: () => engine,
      listCameras: vi.fn(async () => {
        throw new Error('enumerate failed');
      }),
    });

    expect(store.getState().previewVisible).toBe(true);
    expect(store.getState().overlayVisible).toBe(true);
    store.getState().setPreviewVisible(false);
    store.getState().setOverlayVisible(false);
    expect(store.getState().previewVisible).toBe(false);
    expect(store.getState().overlayVisible).toBe(false);

    expect(await store.getState().refreshCameras()).toEqual([]);

    await store.getState().setSelectedCameraId('cam-1');
    expect(store.getState().selectedCameraId).toBe('cam-1');
    expect(engine.switchCamera).not.toHaveBeenCalled();

    await store.getState().startMonitoring();
    expect(engine.start).toHaveBeenCalledWith({ deviceId: 'cam-1' });

    await store.getState().setSelectedCameraId('cam-2');
    expect(engine.switchCamera).toHaveBeenCalledWith('cam-2');
    expect(store.getState().cameraStream).toEqual({ id: 'cam-2' });

    store.getState().syncFromAppSettings({
      ...defaultSettings,
      cameraDeviceId: 'cam-3',
      gracePeriodSeconds: 15,
      postureSensitivity: 'strict',
      reminderCooldownSeconds: 0,
    });
    expect(engine.updateConfig).toHaveBeenLastCalledWith(
      expect.objectContaining({
        gracePeriodMs: 15_000,
        reminderCooldownMs: 0,
      }),
    );
    expect(engine.switchCamera).toHaveBeenCalledWith('cam-3');

    await store.getState().stopMonitoring();
    expect(engine.stop).toHaveBeenCalledTimes(1);
    expect(store.getState().cameraStream).toBeNull();
    expect(store.getState().activeDelegate).toBeNull();
    expect(store.getState().snapshot.state).toBe('stopped');
  });
});

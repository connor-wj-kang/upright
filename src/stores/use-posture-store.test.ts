import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  type CameraDeviceOption,
  POSTURE_ERROR_CODES,
  type PostureDelegate,
  type PostureEngine,
  type PostureEvent,
  type PostureSnapshot,
} from '@/lib/posture';
import { createEmptyHysteresisFlags } from '@/lib/posture/metrics';
import {
  defaultPostureHistory,
  defaultTrayState,
  formatLocalDateKey,
  getHourStartMs,
  HOUR_MS,
  type PostureHistoryData,
  type TrayAction,
} from '@/shared/history';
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
  estimatedCervicalLeanDeg: null,
  estimatedScreenDistanceCm: null,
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
  clearHistory: vi.fn(async () => defaultPostureHistory),
  dispatchTrayAction: vi.fn(async () => true),
  getCameraPermission: vi.fn(async () => 'granted' as const),
  getHistory: vi.fn(async () => defaultPostureHistory),
  getSettings: vi.fn(async () => defaultSettings),
  getTrayState: vi.fn(async () => defaultTrayState),
  logBreak: vi.fn(async () => defaultPostureHistory),
  onMainAction: vi.fn(() => () => undefined),
  onMainNavigate: vi.fn(() => () => undefined),
  onTrayStateChange: vi.fn(() => () => undefined),
  openMainRoute: vi.fn(async () => true),
  recordHistorySample: vi.fn(async () => defaultPostureHistory),
  requestCameraPermission: vi.fn(async () => true),
  saveSettings: vi.fn(async (next: AppSettings) => next),
  setEdgeGlow: vi.fn(async () => true),
  showPostureNotification: vi.fn(async () => true),
  updateTrayState: vi.fn(async () => true),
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

  afterEach(() => {
    vi.useRealTimers();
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

  it('routes bad-posture, recovery, and preview reminders across glow, chime, both, and notification modes', () => {
    vi.useFakeTimers();
    const { emitEvent, engine } = createMockEngine();
    const playChime = vi.fn(() => true);
    const store = createPostureStore({
      createEngine: () => engine,
      playChime,
    });
    const setEdgeGlow = vi.fn(async () => true);
    const showPostureNotification = vi.fn(async () => true);
    window.electronAPI = createElectronApiMock({
      setEdgeGlow,
      showPostureNotification,
    });

    emitEvent({
      isReminder: false,
      timestampMs: 5000,
      type: 'bad-posture',
      violations: ['slouch'],
    });
    expect(setEdgeGlow).toHaveBeenCalledWith(true);
    expect(store.getState().reminderGlowActive).toBe(true);
    expect(playChime).not.toHaveBeenCalled();
    expect(showPostureNotification).not.toHaveBeenCalled();

    emitEvent({
      durationMs: 4000,
      timestampMs: 9000,
      type: 'posture-recovered',
    });
    expect(setEdgeGlow).toHaveBeenLastCalledWith(false);
    expect(store.getState().reminderGlowActive).toBe(false);

    useAppStore.setState({
      settings: {
        ...defaultSettings,
        reminderDelivery: 'chime',
      },
    });
    emitEvent({
      isReminder: false,
      timestampMs: 12_000,
      type: 'bad-posture',
      violations: ['slouch'],
    });
    expect(playChime).toHaveBeenCalledTimes(1);
    expect(setEdgeGlow).toHaveBeenCalledTimes(2);

    useAppStore.setState({
      settings: {
        ...defaultSettings,
        reminderDelivery: 'both',
      },
    });
    emitEvent({
      isReminder: false,
      timestampMs: 16_000,
      type: 'bad-posture',
      violations: ['forward-head'],
    });
    expect(setEdgeGlow).toHaveBeenLastCalledWith(true);
    expect(playChime).toHaveBeenCalledTimes(2);

    emitEvent({
      from: 'bad',
      timestampMs: 20_000,
      to: 'idle',
      type: 'state-change',
    });
    expect(setEdgeGlow).toHaveBeenLastCalledWith(false);

    useAppStore.setState({
      settings: {
        ...defaultSettings,
        reminderDelivery: 'notification',
      },
    });
    emitEvent({
      isReminder: false,
      timestampMs: 25_000,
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
        reminderDelivery: 'notification',
      },
    });
    emitEvent({
      isReminder: false,
      timestampMs: 70_000,
      type: 'bad-posture',
      violations: ['slouch'],
    });
    expect(showPostureNotification).toHaveBeenCalledTimes(2);

    store.getState().previewReminder('both');
    expect(setEdgeGlow).toHaveBeenLastCalledWith(true);
    expect(playChime).toHaveBeenCalledTimes(3);
    expect(store.getState().reminderGlowActive).toBe(true);

    vi.advanceTimersByTime(1800);
    expect(setEdgeGlow).toHaveBeenLastCalledWith(false);
    expect(store.getState().reminderGlowActive).toBe(false);
  });

  it('pauses monitoring with auto-resume timer and cancels timer on manual resume or stop', async () => {
    vi.useFakeTimers();
    let fakeNowMs = 1_760_000_000_000;
    const { engine } = createMockEngine();
    const updateTrayState = vi.fn(async () => true);
    window.electronAPI = createElectronApiMock({ updateTrayState });

    const store = createPostureStore({
      createEngine: () => engine,
      now: () => fakeNowMs,
    });

    await store.getState().startMonitoring();
    expect(engine.start).toHaveBeenCalledTimes(1);

    await store.getState().pauseForMinutes(30);
    expect(engine.stop).toHaveBeenCalledTimes(1);
    expect(store.getState().pausedUntilMs).toBe(fakeNowMs + 30 * 60_000);
    expect(updateTrayState).toHaveBeenLastCalledWith(
      expect.objectContaining({
        pausedUntilMs: fakeNowMs + 30 * 60_000,
        state: 'stopped',
      }),
    );

    fakeNowMs += 30 * 60_000;
    await vi.advanceTimersByTimeAsync(30 * 60_000);
    expect(store.getState().pausedUntilMs).toBeNull();
    expect(engine.start).toHaveBeenCalledTimes(2);

    await store.getState().pauseForMinutes(15);
    expect(store.getState().pausedUntilMs).toBe(fakeNowMs + 15 * 60_000);

    await store.getState().stopMonitoring();
    expect(store.getState().pausedUntilMs).toBeNull();
    await vi.advanceTimersByTimeAsync(15 * 60_000);
    expect(engine.start).toHaveBeenCalledTimes(2);

    await store.getState().pauseForMinutes(10);
    await store.getState().resumeFromPause();
    expect(store.getState().pausedUntilMs).toBeNull();
    expect(engine.start).toHaveBeenCalledTimes(3);
  });

  it('flushes throttled hourly aggregates, manages history actions, and pushes concise tray updates', async () => {
    let fakeNowMs = new Date(2026, 11, 19, 10, 15, 0).getTime();
    const hour1StartMs = getHourStartMs(fakeNowMs);
    const todayKey = formatLocalDateKey(fakeNowMs);

    const { emitSnapshot, engine } = createMockEngine();
    const recordedHistory: PostureHistoryData = {
      breaks: [{ completedCount: 1, dateKey: todayKey, goalCount: 7 }],
      buckets: [
        {
          avgDistanceCm: 60,
          avgLeanDeg: 13,
          badMs: 0,
          hourStartMs: hour1StartMs,
          idleMs: 0,
          sampleCount: 1,
          uprightMs: 16_000,
          warningMs: 0,
        },
      ],
    };

    const getHistory = vi.fn(async () => recordedHistory);
    const recordHistorySample = vi.fn(async () => recordedHistory);
    const logBreak = vi.fn(async () => recordedHistory);
    const clearHistory = vi.fn(async () => defaultPostureHistory);
    const updateTrayState = vi.fn(async () => true);

    window.electronAPI = createElectronApiMock({
      clearHistory,
      getHistory,
      logBreak,
      recordHistorySample,
      updateTrayState,
    });

    const store = createPostureStore({
      createEngine: () => engine,
      now: () => fakeNowMs,
    });

    await store.getState().loadHistory();
    expect(store.getState().history).toEqual(recordedHistory);

    await store.getState().startMonitoring();
    emitSnapshot(
      createBaseSnapshot({
        estimatedCervicalLeanDeg: 12,
        estimatedScreenDistanceCm: 60,
        state: 'good',
        updatedAtMs: 10_000,
      }),
    );

    emitSnapshot(
      createBaseSnapshot({
        estimatedCervicalLeanDeg: 12,
        estimatedScreenDistanceCm: 60,
        state: 'good',
        updatedAtMs: 16_000,
      }),
    );
    expect(recordHistorySample).not.toHaveBeenCalled();

    emitSnapshot(
      createBaseSnapshot({
        estimatedCervicalLeanDeg: 14,
        estimatedScreenDistanceCm: 58,
        state: 'good',
        updatedAtMs: 26_000,
      }),
    );
    expect(recordHistorySample).toHaveBeenCalledTimes(1);
    expect(recordHistorySample).toHaveBeenCalledWith({
      badMs: 0,
      distanceCm: 59,
      hourStartMs: hour1StartMs,
      idleMs: 0,
      leanDeg: 13,
      uprightMs: 16_000,
      warningMs: 0,
    });

    fakeNowMs += HOUR_MS;
    emitSnapshot(
      createBaseSnapshot({
        estimatedCervicalLeanDeg: 22,
        estimatedScreenDistanceCm: 48,
        state: 'warning',
        updatedAtMs: 30_000,
      }),
    );
    expect(recordHistorySample).toHaveBeenCalledTimes(2);
    expect(recordHistorySample).toHaveBeenLastCalledWith({
      badMs: 0,
      distanceCm: 48,
      hourStartMs: hour1StartMs + HOUR_MS,
      idleMs: 0,
      leanDeg: 22,
      uprightMs: 0,
      warningMs: 4000,
    });

    await store.getState().logBreak();
    expect(logBreak).toHaveBeenCalledWith({
      action: 'increment',
      dateKey: todayKey,
      goalCount: 7,
    });

    await store.getState().clearHistory();
    expect(clearHistory).toHaveBeenCalledTimes(1);
    expect(store.getState().history).toEqual(defaultPostureHistory);
    expect(updateTrayState).toHaveBeenLastCalledWith(
      expect.objectContaining({
        goalPercent: 0,
        uprightDurationMs: 0,
      }),
    );
  });

  it('defaults previewVisible to false and handles local logBreak fallback, camera selection, settings sync, and stopMonitoring', async () => {
    const { engine } = createMockEngine();
    const store = createPostureStore({
      createEngine: () => engine,
      listCameras: vi.fn(async () => {
        throw new Error('enumerate failed');
      }),
    });

    expect(store.getState().previewVisible).toBe(false);
    expect(store.getState().overlayVisible).toBe(true);
    store.getState().setPreviewVisible(true);
    store.getState().setOverlayVisible(false);
    expect(store.getState().previewVisible).toBe(true);
    expect(store.getState().overlayVisible).toBe(false);

    const localBreak = await store.getState().logBreak({
      dateKey: '2026-12-19',
      goalCount: 6,
    });
    expect(localBreak.breaks).toEqual([
      { completedCount: 1, dateKey: '2026-12-19', goalCount: 6 },
    ]);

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

  it('binds onMainAction and handles toggle, pause-30, resume, and preview-reminder tray actions', async () => {
    vi.useFakeTimers();
    const { engine } = createMockEngine();
    const playChime = vi.fn(() => true);
    const setEdgeGlow = vi.fn(async () => true);
    const actionListeners = new Set<(action: TrayAction) => void>();
    const onMainAction = vi.fn((listener: (action: TrayAction) => void) => {
      actionListeners.add(listener);
      return () => {
        actionListeners.delete(listener);
      };
    });
    const updateTrayState = vi.fn(async () => true);

    window.electronAPI = createElectronApiMock({
      onMainAction,
      setEdgeGlow,
      updateTrayState,
    });

    const store = createPostureStore({
      createEngine: () => engine,
      playChime,
    });

    const unsubscribe = store.getState().bindTrayActions();
    expect(onMainAction).toHaveBeenCalledTimes(1);
    expect(updateTrayState).toHaveBeenCalledTimes(1);

    const dispatch = async (action: TrayAction) => {
      for (const listener of [...actionListeners]) {
        listener(action);
      }
      await Promise.resolve();
      await Promise.resolve();
    };

    await dispatch('toggle-monitoring');
    expect(engine.start).toHaveBeenCalledTimes(1);

    await dispatch('pause-30');
    expect(engine.stop).toHaveBeenCalledTimes(1);
    expect(store.getState().pausedUntilMs).not.toBeNull();

    await dispatch('resume');
    expect(store.getState().pausedUntilMs).toBeNull();
    expect(engine.start).toHaveBeenCalledTimes(2);

    await dispatch('preview-reminder');
    expect(setEdgeGlow).toHaveBeenCalledWith(true);

    await dispatch('toggle-monitoring');
    expect(engine.stop).toHaveBeenCalledTimes(2);

    unsubscribe();
    expect(actionListeners.size).toBe(0);
  });
});

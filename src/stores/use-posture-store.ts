import { create } from 'zustand';

import {
  type CameraDeviceOption,
  createPostureEngine,
  enumerateCameras,
  getPostureThresholds,
  playGentleChime,
  POSTURE_ERROR_CODES,
  type PostureDelegate,
  type PostureEngine,
  type PostureEvent,
  type PostureSnapshot,
  type PostureState,
  type PostureViolationReason,
} from '@/lib/posture';
import {
  type DailyBreakRecord,
  DEFAULT_DAILY_BREAK_GOAL,
  defaultPostureHistory,
  formatLocalDateKey,
  getHourStartMs,
  type LogBreakInput,
  type PostureHistoryData,
  type PostureHistorySampleInput,
  type TrayAction,
  type TrayStatePayload,
} from '@/shared/history';
import {
  type CameraPermissionStatus,
  type PostureNotificationPayload,
} from '@/shared/ipc';
import { type AppSettings, type ReminderDelivery } from '@/shared/settings';

import { useAppStore } from './use-app-store';

export type { CameraDeviceOption };

export type PostureActivityEvent = {
  durationMs?: number;
  id: string;
  isReminder?: boolean;
  kind:
    | 'bad-posture'
    | 'calibration-complete'
    | 'calibration-failed'
    | 'posture-recovered';
  reason?: string;
  reasons?: PostureViolationReason[];
  timestampMs: number;
};

export type PostureNotificationFormatter = (payload: {
  isReminder: boolean;
  reasons: PostureViolationReason[];
}) => PostureNotificationPayload;

export type PostureSessionStats = {
  badDurationMs: number;
  badEpisodeCount: number;
  currentGoodStreakMs: number;
  goodDurationMs: number;
  idleDurationMs: number;
  longestGoodStreakMs: number;
  postureScorePercent: null | number;
  startedAtMs: null | number;
  warningDurationMs: number;
};

type PendingHistorySample = {
  badMs: number;
  distanceCount: number;
  distanceSum: number;
  hourStartMs: number;
  idleMs: number;
  leanCount: number;
  leanSum: number;
  uprightMs: number;
  warningMs: number;
};

type PostureStoreDependencies = {
  createEngine?: () => PostureEngine;
  listCameras?: () => Promise<CameraDeviceOption[]>;
  now?: () => number;
  playChime?: () => boolean;
};

type PostureStoreState = {
  activeDelegate: null | PostureDelegate;
  activityLog: PostureActivityEvent[];
  availableCameras: CameraDeviceOption[];
  bindTrayActions: () => () => void;
  cameraPermission: CameraPermissionStatus;
  cameraStream: MediaStream | null;
  clearHistory: () => Promise<PostureHistoryData>;
  clearSessionLog: () => void;
  handleTrayAction: (action: TrayAction) => Promise<void>;
  history: PostureHistoryData;
  lastError: null | string;
  loadHistory: () => Promise<PostureHistoryData>;
  logBreak: (input?: LogBreakInput) => Promise<PostureHistoryData>;
  overlayVisible: boolean;
  pausedUntilMs: null | number;
  pauseForMinutes: (minutes: number) => Promise<void>;
  previewReminder: (deliveryOverride?: ReminderDelivery) => void;
  previewVisible: boolean;
  refreshCameras: () => Promise<CameraDeviceOption[]>;
  reminderGlowActive: boolean;
  resumeFromPause: () => Promise<void>;
  selectedCameraId: string;
  sessionStats: PostureSessionStats;
  setNotificationFormatter: (
    formatter: null | PostureNotificationFormatter,
  ) => void;
  setOverlayVisible: (visible: boolean) => void;
  setPreviewVisible: (visible: boolean) => void;
  setSelectedCameraId: (deviceId: string) => Promise<void>;
  snapshot: PostureSnapshot;
  startCalibration: () => void;
  startMonitoring: (options?: { deviceId?: string }) => Promise<void>;
  stopMonitoring: () => Promise<void>;
  syncFromAppSettings: (settings: AppSettings) => void;
};

const HISTORY_FLUSH_INTERVAL_MS = 15_000;
const MAX_ACTIVITY_LOG_ENTRIES = 200;
const MAX_BREAK_COMPLETED_COUNT = 500;
const PREVIEW_GLOW_DURATION_MS = 1800;

const DEFAULT_REASON_LABELS: Record<PostureViolationReason, string> = {
  'forward-head': 'leaning forward',
  'head-tilt': 'tilted head',
  'shoulder-tilt': 'uneven shoulders',
  slouch: 'slouching',
};

const formatDefaultNotification = (payload: {
  isReminder: boolean;
  reasons: PostureViolationReason[];
}): PostureNotificationPayload => {
  const title = payload.isReminder ? 'Posture Reminder' : 'Check Your Posture';
  const labels = payload.reasons.map((reason) => DEFAULT_REASON_LABELS[reason]);
  const body =
    labels.length > 0
      ? `Detected ${labels.join(', ')}. Sit upright to reset.`
      : 'Sit upright and align your shoulders to reset.';
  return { body, title };
};

const createInitialSessionStats = (): PostureSessionStats => ({
  badDurationMs: 0,
  badEpisodeCount: 0,
  currentGoodStreakMs: 0,
  goodDurationMs: 0,
  idleDurationMs: 0,
  longestGoodStreakMs: 0,
  postureScorePercent: null,
  startedAtMs: null,
  warningDurationMs: 0,
});

const createEmptyHistory = (): PostureHistoryData => ({
  breaks: [...defaultPostureHistory.breaks],
  buckets: [...defaultPostureHistory.buckets],
});

const isCalibratedState = (state: PostureState): boolean =>
  state === 'good' ||
  state === 'warning' ||
  state === 'bad' ||
  state === 'idle';

const isActiveEngineState = (state: PostureState): boolean =>
  state !== 'stopped' && state !== 'error';

const computePostureScorePercent = (
  stats: Pick<
    PostureSessionStats,
    'badDurationMs' | 'goodDurationMs' | 'warningDurationMs'
  >,
): null | number => {
  const activeMs =
    stats.goodDurationMs + stats.warningDurationMs + stats.badDurationMs;
  return activeMs > 0
    ? Math.round((stats.goodDurationMs / activeMs) * 100)
    : null;
};

const computeDefaultBreakGoal = (settings: AppSettings): number => {
  if (settings.breakIntervalMinutes <= 0) {
    return DEFAULT_DAILY_BREAK_GOAL;
  }
  return Math.min(
    100,
    Math.max(
      1,
      Math.round(
        settings.dailyUprightGoalMinutes / settings.breakIntervalMinutes,
      ),
    ),
  );
};

const computeTodayUprightDurationMs = (
  history: PostureHistoryData,
  pending: null | PendingHistorySample,
  effectiveSessionGoodMs: number,
  todayKey: string,
): number => {
  const persistedTodayMs = history.buckets.reduce(
    (total, bucket) =>
      formatLocalDateKey(bucket.hourStartMs) === todayKey
        ? total + bucket.uprightMs
        : total,
    0,
  );
  const pendingTodayMs =
    pending !== null && formatLocalDateKey(pending.hourStartMs) === todayKey
      ? pending.uprightMs
      : 0;
  return Math.max(effectiveSessionGoodMs, persistedTodayMs + pendingTodayMs);
};

const updateLocalBreakRecords = (
  breaks: DailyBreakRecord[],
  dateKey: string,
  action: 'increment' | 'reset',
  goalCount: number,
): DailyBreakRecord[] => {
  const nextBreaks = breaks.map((record) => ({ ...record }));
  const existingIndex = nextBreaks.findIndex(
    (record) => record.dateKey === dateKey,
  );
  if (existingIndex === -1) {
    nextBreaks.push({
      completedCount: action === 'reset' ? 0 : 1,
      dateKey,
      goalCount,
    });
  } else {
    const existing = nextBreaks[existingIndex];
    if (existing) {
      nextBreaks[existingIndex] = {
        completedCount:
          action === 'reset'
            ? 0
            : Math.min(MAX_BREAK_COMPLETED_COUNT, existing.completedCount + 1),
        dateKey,
        goalCount,
      };
    }
  }
  return nextBreaks.sort((left, right) =>
    left.dateKey.localeCompare(right.dateKey),
  );
};

export const createPostureStore = (dependencies?: PostureStoreDependencies) =>
  create<PostureStoreState>()((set, get) => {
    const engine = dependencies?.createEngine
      ? dependencies.createEngine()
      : createPostureEngine();
    const listCameras = dependencies?.listCameras ?? enumerateCameras;
    const now = dependencies?.now ?? (() => Date.now());
    const playChime = dependencies?.playChime ?? playGentleChime;

    let edgeGlowActive = false;
    let lastHistoryFlushMs: null | number = null;
    let lastTrackedTimestampMs: null | number = null;
    let lastTraySignature: null | string = null;
    let nextEventSequence = 0;
    let notificationFormatter: null | PostureNotificationFormatter = null;
    let pauseResumeTimer: null | ReturnType<typeof setTimeout> = null;
    let pendingHistory: null | PendingHistorySample = null;
    let previewGlowTimer: null | ReturnType<typeof setTimeout> = null;
    let sessionGoodOffsetMs = 0;
    let startRequestId = 0;

    const clearPauseTimer = (): void => {
      if (pauseResumeTimer !== null) {
        clearTimeout(pauseResumeTimer);
        pauseResumeTimer = null;
      }
    };

    const clearPreviewGlowTimer = (): void => {
      if (previewGlowTimer !== null) {
        clearTimeout(previewGlowTimer);
        previewGlowTimer = null;
      }
    };

    const setGlowState = (active: boolean): void => {
      if (active) {
        clearPreviewGlowTimer();
      }
      edgeGlowActive = active;
      if (get().reminderGlowActive !== active) {
        set({ reminderGlowActive: active });
      }
      if (window.electronAPI?.setEdgeGlow) {
        void window.electronAPI.setEdgeGlow(active).catch(() => undefined);
      }
    };

    const pushTrayState = (force = false): void => {
      if (!window.electronAPI?.updateTrayState) {
        return;
      }
      const current = get();
      const todayKey = formatLocalDateKey(now());
      const effectiveSessionGoodMs = Math.max(
        0,
        current.sessionStats.goodDurationMs - sessionGoodOffsetMs,
      );
      const uprightDurationMs = computeTodayUprightDurationMs(
        current.history,
        pendingHistory,
        effectiveSessionGoodMs,
        todayKey,
      );
      const goalMs = Math.max(
        1,
        useAppStore.getState().settings.dailyUprightGoalMinutes * 60_000,
      );
      const goalPercent = Math.min(
        100,
        Math.max(0, Math.round((uprightDurationMs / goalMs) * 100)),
      );
      const uprightMinutes = Math.floor(uprightDurationMs / 60_000);
      const signature = `${current.snapshot.state}|${current.pausedUntilMs ?? 'none'}|${uprightMinutes}|${goalPercent}`;

      if (!force && signature === lastTraySignature) {
        return;
      }
      lastTraySignature = signature;

      const payload: TrayStatePayload = {
        goalPercent,
        leanDeg: current.snapshot.estimatedCervicalLeanDeg ?? null,
        pausedUntilMs: current.pausedUntilMs,
        state: current.snapshot.state,
        uprightDurationMs: Math.round(uprightDurationMs),
      };
      void window.electronAPI.updateTrayState(payload).catch(() => undefined);
    };

    const flushPendingHistory = (): void => {
      const batch = pendingHistory;
      if (batch === null) {
        return;
      }
      pendingHistory = null;
      lastHistoryFlushMs = now();

      const totalMs =
        batch.uprightMs + batch.warningMs + batch.badMs + batch.idleMs;
      if (totalMs <= 0 && batch.leanCount === 0 && batch.distanceCount === 0) {
        return;
      }

      const sample: PostureHistorySampleInput = {
        badMs: Math.round(batch.badMs),
        distanceCm:
          batch.distanceCount > 0
            ? Math.round((batch.distanceSum / batch.distanceCount) * 10) / 10
            : null,
        hourStartMs: batch.hourStartMs,
        idleMs: Math.round(batch.idleMs),
        leanDeg:
          batch.leanCount > 0
            ? Math.round((batch.leanSum / batch.leanCount) * 10) / 10
            : null,
        uprightMs: Math.round(batch.uprightMs),
        warningMs: Math.round(batch.warningMs),
      };

      if (window.electronAPI?.recordHistorySample) {
        void window.electronAPI
          .recordHistorySample(sample)
          .then((updated) => {
            set({ history: updated });
            pushTrayState();
          })
          .catch(() => undefined);
      }
    };

    const accumulateHistorySample = (
      nextSnapshot: PostureSnapshot,
      deltaMs: number,
      stateChanged: boolean,
    ): void => {
      const currentNowMs = now();
      const hourStartMs = getHourStartMs(currentNowMs);

      if (
        pendingHistory !== null &&
        pendingHistory.hourStartMs !== hourStartMs
      ) {
        flushPendingHistory();
      }

      if (pendingHistory === null) {
        pendingHistory = {
          badMs: 0,
          distanceCount: 0,
          distanceSum: 0,
          hourStartMs,
          idleMs: 0,
          leanCount: 0,
          leanSum: 0,
          uprightMs: 0,
          warningMs: 0,
        };
        if (lastHistoryFlushMs === null) {
          lastHistoryFlushMs = currentNowMs;
        }
      }

      switch (nextSnapshot.state) {
        case 'bad':
          pendingHistory.badMs += deltaMs;
          break;
        case 'good':
          pendingHistory.uprightMs += deltaMs;
          break;
        case 'idle':
          pendingHistory.idleMs += deltaMs;
          break;
        case 'warning':
          pendingHistory.warningMs += deltaMs;
          break;
      }

      const leanDeg = nextSnapshot.estimatedCervicalLeanDeg;
      if (
        leanDeg !== undefined &&
        leanDeg !== null &&
        Number.isFinite(leanDeg)
      ) {
        pendingHistory.leanSum += leanDeg;
        pendingHistory.leanCount += 1;
      }

      const distanceCm = nextSnapshot.estimatedScreenDistanceCm;
      if (
        distanceCm !== undefined &&
        distanceCm !== null &&
        Number.isFinite(distanceCm)
      ) {
        pendingHistory.distanceSum += distanceCm;
        pendingHistory.distanceCount += 1;
      }

      const pendingTotalMs =
        pendingHistory.uprightMs +
        pendingHistory.warningMs +
        pendingHistory.badMs +
        pendingHistory.idleMs;

      if (
        stateChanged ||
        pendingTotalMs >= HISTORY_FLUSH_INTERVAL_MS ||
        (lastHistoryFlushMs !== null &&
          currentNowMs - lastHistoryFlushMs >= HISTORY_FLUSH_INTERVAL_MS)
      ) {
        flushPendingHistory();
      }
    };

    const prependActivity = (entry: PostureActivityEvent): void => {
      set((state) => ({
        activityLog: [entry, ...state.activityLog].slice(
          0,
          MAX_ACTIVITY_LOG_ENTRIES,
        ),
      }));
    };

    const applySettingsToEngine = (settings: AppSettings): void => {
      engine.updateConfig({
        gracePeriodMs: settings.gracePeriodSeconds * 1000,
        reminderCooldownMs: settings.reminderCooldownSeconds * 1000,
        thresholds: getPostureThresholds(settings.postureSensitivity),
      });
    };

    engine.onSnapshot((nextSnapshot) => {
      const prevState = get();
      const stateChanged = prevState.snapshot.state !== nextSnapshot.state;
      let nextStats = prevState.sessionStats;

      if (isCalibratedState(nextSnapshot.state)) {
        const startedAtMs =
          prevState.sessionStats.startedAtMs ?? nextSnapshot.updatedAtMs;
        if (lastTrackedTimestampMs !== null) {
          const deltaMs = Math.max(
            0,
            nextSnapshot.updatedAtMs - lastTrackedTimestampMs,
          );
          let {
            badDurationMs,
            currentGoodStreakMs,
            goodDurationMs,
            idleDurationMs,
            longestGoodStreakMs,
            warningDurationMs,
          } = prevState.sessionStats;

          switch (nextSnapshot.state) {
            case 'bad':
              badDurationMs += deltaMs;
              currentGoodStreakMs = 0;
              break;
            case 'good':
              goodDurationMs += deltaMs;
              currentGoodStreakMs += deltaMs;
              longestGoodStreakMs = Math.max(
                longestGoodStreakMs,
                currentGoodStreakMs,
              );
              break;
            case 'idle':
              idleDurationMs += deltaMs;
              break;
            case 'warning':
              warningDurationMs += deltaMs;
              currentGoodStreakMs = 0;
              break;
          }

          nextStats = {
            ...prevState.sessionStats,
            badDurationMs,
            currentGoodStreakMs,
            goodDurationMs,
            idleDurationMs,
            longestGoodStreakMs,
            postureScorePercent: computePostureScorePercent({
              badDurationMs,
              goodDurationMs,
              warningDurationMs,
            }),
            startedAtMs,
            warningDurationMs,
          };

          if (deltaMs > 0) {
            accumulateHistorySample(nextSnapshot, deltaMs, stateChanged);
          }
        } else if (prevState.sessionStats.startedAtMs === null) {
          nextStats = {
            ...prevState.sessionStats,
            startedAtMs,
          };
        }
        lastTrackedTimestampMs = nextSnapshot.updatedAtMs;
      } else {
        lastTrackedTimestampMs = null;
        if (pendingHistory !== null) {
          flushPendingHistory();
        }
      }

      set({
        activeDelegate: engine.getActiveDelegate(),
        cameraStream: engine.getMediaStream(),
        lastError:
          nextSnapshot.state === 'error'
            ? nextSnapshot.errorMessage
            : prevState.lastError,
        sessionStats: nextStats,
        snapshot: nextSnapshot,
      });

      pushTrayState();
    });

    engine.onEvent((event: PostureEvent) => {
      switch (event.type) {
        case 'bad-posture': {
          const entry: PostureActivityEvent = {
            id: `posture-event-${++nextEventSequence}-${event.timestampMs}`,
            isReminder: event.isReminder,
            kind: 'bad-posture',
            reasons: [...event.violations],
            timestampMs: event.timestampMs,
          };
          prependActivity(entry);

          if (!event.isReminder) {
            set((state) => ({
              sessionStats: {
                ...state.sessionStats,
                badEpisodeCount: state.sessionStats.badEpisodeCount + 1,
              },
            }));
          }

          const appSettings = useAppStore.getState().settings;
          if (appSettings.notificationsEnabled) {
            const delivery = appSettings.reminderDelivery;
            if (delivery === 'glow' || delivery === 'both') {
              setGlowState(true);
            }
            if (delivery === 'chime' || delivery === 'both') {
              playChime();
            }
            if (
              delivery === 'notification' &&
              window.electronAPI?.showPostureNotification
            ) {
              const payload = (
                notificationFormatter ?? formatDefaultNotification
              )({
                isReminder: event.isReminder,
                reasons: [...event.violations],
              });
              void window.electronAPI
                .showPostureNotification(payload)
                .catch(() => undefined);
            }
          }
          break;
        }
        case 'calibration-complete': {
          prependActivity({
            id: `posture-event-${++nextEventSequence}-${event.timestampMs}`,
            kind: 'calibration-complete',
            timestampMs: event.timestampMs,
          });
          break;
        }
        case 'calibration-failed': {
          prependActivity({
            id: `posture-event-${++nextEventSequence}-${event.timestampMs}`,
            kind: 'calibration-failed',
            reason: event.reason,
            timestampMs: event.timestampMs,
          });
          break;
        }
        case 'error': {
          if (edgeGlowActive || get().reminderGlowActive) {
            setGlowState(false);
          }
          set({
            cameraPermission:
              event.message === POSTURE_ERROR_CODES.cameraPermissionDenied
                ? 'denied'
                : event.message ===
                    POSTURE_ERROR_CODES.cameraPermissionRestricted
                  ? 'restricted'
                  : get().cameraPermission,
            lastError: event.message,
          });
          break;
        }
        case 'posture-recovered': {
          prependActivity({
            durationMs: event.durationMs,
            id: `posture-event-${++nextEventSequence}-${event.timestampMs}`,
            kind: 'posture-recovered',
            timestampMs: event.timestampMs,
          });
          const delivery = useAppStore.getState().settings.reminderDelivery;
          if (edgeGlowActive || delivery === 'glow' || delivery === 'both') {
            setGlowState(false);
          }
          break;
        }
        case 'state-change': {
          if (event.from === 'bad' && event.to !== 'bad' && edgeGlowActive) {
            setGlowState(false);
          }
          break;
        }
      }
    });

    return {
      activeDelegate: engine.getActiveDelegate(),
      activityLog: [],
      availableCameras: [],
      bindTrayActions: () => {
        pushTrayState(true);
        if (!window.electronAPI?.onMainAction) {
          return () => undefined;
        }
        return window.electronAPI.onMainAction((action) => {
          void get().handleTrayAction(action);
        });
      },
      cameraPermission: 'unknown',
      cameraStream: engine.getMediaStream(),
      clearHistory: async () => {
        pendingHistory = null;
        lastHistoryFlushMs = null;
        sessionGoodOffsetMs = get().sessionStats.goodDurationMs;
        const cleared = window.electronAPI?.clearHistory
          ? await window.electronAPI.clearHistory()
          : createEmptyHistory();
        set({ history: cleared });
        lastTraySignature = null;
        pushTrayState(true);
        return cleared;
      },
      clearSessionLog: () => {
        lastTrackedTimestampMs = null;
        sessionGoodOffsetMs = 0;
        set({
          activityLog: [],
          sessionStats: createInitialSessionStats(),
        });
      },
      handleTrayAction: async (action) => {
        switch (action) {
          case 'pause-30':
            await get().pauseForMinutes(30);
            break;
          case 'preview-reminder':
            get().previewReminder();
            break;
          case 'resume':
            await get().resumeFromPause();
            break;
          case 'toggle-monitoring':
            if (isActiveEngineState(get().snapshot.state)) {
              await get().stopMonitoring();
            } else {
              await get().startMonitoring();
            }
            break;
        }
      },
      history: createEmptyHistory(),
      lastError: null,
      loadHistory: async () => {
        if (!window.electronAPI?.getHistory) {
          return get().history;
        }
        const loaded = await window.electronAPI.getHistory();
        set({ history: loaded });
        pushTrayState();
        return loaded;
      },
      logBreak: async (input) => {
        const settings = useAppStore.getState().settings;
        const action = input?.action ?? 'increment';
        const dateKey = input?.dateKey ?? formatLocalDateKey(now());
        const goalCount = input?.goalCount ?? computeDefaultBreakGoal(settings);

        if (window.electronAPI?.logBreak) {
          const updated = await window.electronAPI.logBreak({
            action,
            dateKey,
            goalCount,
          });
          set({ history: updated });
          return updated;
        }

        const current = get().history;
        const updated: PostureHistoryData = {
          breaks: updateLocalBreakRecords(
            current.breaks,
            dateKey,
            action,
            goalCount,
          ),
          buckets: current.buckets,
        };
        set({ history: updated });
        return updated;
      },
      overlayVisible: true,
      pausedUntilMs: null,
      pauseForMinutes: (minutes) => {
        if (!Number.isFinite(minutes) || minutes <= 0) {
          return Promise.resolve();
        }
        clearPauseTimer();
        clearPreviewGlowTimer();
        flushPendingHistory();
        if (edgeGlowActive || get().reminderGlowActive) {
          setGlowState(false);
        }

        const durationMs = Math.round(minutes * 60_000);
        const pausedUntilMs = now() + durationMs;

        startRequestId += 1;
        lastTrackedTimestampMs = null;
        engine.stop();
        set({
          activeDelegate: null,
          cameraStream: null,
          pausedUntilMs,
          snapshot: engine.getSnapshot(),
        });
        pushTrayState(true);

        pauseResumeTimer = setTimeout(() => {
          pauseResumeTimer = null;
          if (get().pausedUntilMs !== null) {
            void get().resumeFromPause();
          }
        }, durationMs);

        return Promise.resolve();
      },
      previewReminder: (deliveryOverride) => {
        const delivery =
          deliveryOverride ?? useAppStore.getState().settings.reminderDelivery;
        if (delivery === 'glow' || delivery === 'both') {
          setGlowState(true);
          previewGlowTimer = setTimeout(() => {
            previewGlowTimer = null;
            if (get().snapshot.state !== 'bad') {
              setGlowState(false);
            }
          }, PREVIEW_GLOW_DURATION_MS);
        }
        if (delivery === 'chime' || delivery === 'both') {
          playChime();
        }
        if (
          delivery === 'notification' &&
          window.electronAPI?.showPostureNotification
        ) {
          const payload = (notificationFormatter ?? formatDefaultNotification)({
            isReminder: false,
            reasons: ['slouch'],
          });
          void window.electronAPI
            .showPostureNotification(payload)
            .catch(() => undefined);
        }
      },
      previewVisible: false,
      refreshCameras: async () => {
        try {
          const cameras = await listCameras();
          set({ availableCameras: cameras });
          return cameras;
        } catch {
          return get().availableCameras;
        }
      },
      reminderGlowActive: false,
      resumeFromPause: async () => {
        clearPauseTimer();
        set({ pausedUntilMs: null });
        pushTrayState(true);
        await get().startMonitoring();
      },
      selectedCameraId: useAppStore.getState().settings.cameraDeviceId,
      sessionStats: createInitialSessionStats(),
      setNotificationFormatter: (formatter) => {
        notificationFormatter = formatter;
      },
      setOverlayVisible: (visible) => {
        set({ overlayVisible: visible });
      },
      setPreviewVisible: (visible) => {
        set({ previewVisible: visible });
      },
      setSelectedCameraId: async (deviceId) => {
        set({ selectedCameraId: deviceId });
        if (isActiveEngineState(get().snapshot.state)) {
          await engine.switchCamera(deviceId);
          set({
            activeDelegate: engine.getActiveDelegate(),
            cameraStream: engine.getMediaStream(),
            snapshot: engine.getSnapshot(),
          });
        }
      },
      snapshot: engine.getSnapshot(),
      startCalibration: () => {
        set({ lastError: null });
        engine.startCalibration();
      },
      startMonitoring: async (options) => {
        clearPauseTimer();
        const myRequestId = ++startRequestId;
        const appSettings = useAppStore.getState().settings;
        applySettingsToEngine(appSettings);

        const currentState = get().snapshot.state;
        if (currentState === 'stopped' || currentState === 'error') {
          lastTrackedTimestampMs = null;
          sessionGoodOffsetMs = 0;
          set({
            lastError: null,
            pausedUntilMs: null,
            sessionStats: createInitialSessionStats(),
          });
        } else {
          set({ lastError: null, pausedUntilMs: null });
        }

        if (window.electronAPI?.getCameraPermission) {
          let permission = await window.electronAPI.getCameraPermission();
          if (startRequestId !== myRequestId) {
            return;
          }
          if (
            permission === 'not-determined' &&
            window.electronAPI.requestCameraPermission
          ) {
            const granted = await window.electronAPI.requestCameraPermission();
            if (startRequestId !== myRequestId) {
              return;
            }
            permission = granted ? 'granted' : 'denied';
          }
          set({ cameraPermission: permission });

          if (permission === 'denied' || permission === 'restricted') {
            const errorCode =
              permission === 'restricted'
                ? POSTURE_ERROR_CODES.cameraPermissionRestricted
                : POSTURE_ERROR_CODES.cameraPermissionDenied;
            engine.reportError(errorCode);
            set({
              activeDelegate: null,
              cameraStream: null,
              lastError: errorCode,
              snapshot: engine.getSnapshot(),
            });
            pushTrayState(true);
            return;
          }
        }

        const deviceId =
          options?.deviceId !== undefined
            ? options.deviceId
            : get().selectedCameraId;
        if (options?.deviceId !== undefined) {
          set({ selectedCameraId: options.deviceId });
        }

        await engine.start({ deviceId: deviceId || undefined });
        if (startRequestId !== myRequestId) {
          return;
        }

        const nextSnapshot = engine.getSnapshot();
        const nextPermission =
          nextSnapshot.state === 'uncalibrated' &&
          (get().cameraPermission === 'unknown' ||
            get().cameraPermission === 'not-determined')
            ? 'granted'
            : get().cameraPermission;

        set({
          activeDelegate: engine.getActiveDelegate(),
          cameraPermission: nextPermission,
          cameraStream: engine.getMediaStream(),
          snapshot: nextSnapshot,
        });
        pushTrayState(true);

        if (nextSnapshot.state === 'uncalibrated') {
          void get().refreshCameras();
        }
      },
      stopMonitoring: () => {
        clearPauseTimer();
        clearPreviewGlowTimer();
        flushPendingHistory();
        if (edgeGlowActive || get().reminderGlowActive) {
          setGlowState(false);
        }
        startRequestId += 1;
        lastTrackedTimestampMs = null;
        engine.stop();
        set({
          activeDelegate: null,
          cameraStream: null,
          pausedUntilMs: null,
          snapshot: engine.getSnapshot(),
        });
        pushTrayState(true);
        return Promise.resolve();
      },
      syncFromAppSettings: (settings) => {
        const previousCameraId = get().selectedCameraId;
        applySettingsToEngine(settings);
        if (settings.cameraDeviceId !== previousCameraId) {
          set({ selectedCameraId: settings.cameraDeviceId });
          if (isActiveEngineState(get().snapshot.state)) {
            void engine.switchCamera(settings.cameraDeviceId);
          }
        }
        pushTrayState();
      },
    };
  });

export const usePostureStore = createPostureStore();

import { create } from 'zustand';

import {
  type CameraDeviceOption,
  createPostureEngine,
  enumerateCameras,
  getPostureThresholds,
  POSTURE_ERROR_CODES,
  type PostureDelegate,
  type PostureEngine,
  type PostureEvent,
  type PostureSnapshot,
  type PostureState,
  type PostureViolationReason,
} from '@/lib/posture';
import {
  type CameraPermissionStatus,
  type PostureNotificationPayload,
} from '@/shared/ipc';
import { type AppSettings } from '@/shared/settings';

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

type PostureStoreDependencies = {
  createEngine?: () => PostureEngine;
  listCameras?: () => Promise<CameraDeviceOption[]>;
};

type PostureStoreState = {
  activeDelegate: null | PostureDelegate;
  activityLog: PostureActivityEvent[];
  availableCameras: CameraDeviceOption[];
  cameraPermission: CameraPermissionStatus;
  cameraStream: MediaStream | null;
  clearSessionLog: () => void;
  lastError: null | string;
  overlayVisible: boolean;
  previewVisible: boolean;
  refreshCameras: () => Promise<CameraDeviceOption[]>;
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

const MAX_ACTIVITY_LOG_ENTRIES = 200;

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

export const createPostureStore = (dependencies?: PostureStoreDependencies) =>
  create<PostureStoreState>()((set, get) => {
    const engine = dependencies?.createEngine
      ? dependencies.createEngine()
      : createPostureEngine();
    const listCameras = dependencies?.listCameras ?? enumerateCameras;

    let lastTrackedTimestampMs: null | number = null;
    let nextEventSequence = 0;
    let notificationFormatter: null | PostureNotificationFormatter = null;
    let startRequestId = 0;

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
        } else if (prevState.sessionStats.startedAtMs === null) {
          nextStats = {
            ...prevState.sessionStats,
            startedAtMs,
          };
        }
        lastTrackedTimestampMs = nextSnapshot.updatedAtMs;
      } else {
        lastTrackedTimestampMs = null;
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

          if (
            useAppStore.getState().settings.notificationsEnabled &&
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
          break;
        }
        case 'state-change':
          break;
      }
    });

    return {
      activeDelegate: engine.getActiveDelegate(),
      activityLog: [],
      availableCameras: [],
      cameraPermission: 'unknown',
      cameraStream: engine.getMediaStream(),
      clearSessionLog: () => {
        lastTrackedTimestampMs = null;
        set({
          activityLog: [],
          sessionStats: createInitialSessionStats(),
        });
      },
      lastError: null,
      overlayVisible: true,
      previewVisible: true,
      refreshCameras: async () => {
        try {
          const cameras = await listCameras();
          set({ availableCameras: cameras });
          return cameras;
        } catch {
          return get().availableCameras;
        }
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
        const myRequestId = ++startRequestId;
        const appSettings = useAppStore.getState().settings;
        applySettingsToEngine(appSettings);

        const currentState = get().snapshot.state;
        if (currentState === 'stopped' || currentState === 'error') {
          lastTrackedTimestampMs = null;
          set({
            lastError: null,
            sessionStats: createInitialSessionStats(),
          });
        } else {
          set({ lastError: null });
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

        if (nextSnapshot.state === 'uncalibrated') {
          void get().refreshCameras();
        }
      },
      stopMonitoring: () => {
        startRequestId += 1;
        lastTrackedTimestampMs = null;
        engine.stop();
        set({
          activeDelegate: null,
          cameraStream: null,
          snapshot: engine.getSnapshot(),
        });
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
      },
    };
  });

export const usePostureStore = createPostureStore();

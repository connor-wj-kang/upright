import { createBaselineCalibrator } from './calibration';
import { createLandmarkEmaFilter, normalizeEmaAlpha } from './ema';
import {
  clonePostureThresholds,
  computePostureDeviations,
  computePostureMetrics,
  createEmptyHysteresisFlags,
  estimateCervicalLeanDeg,
  estimateScreenDistanceCm,
  evaluatePostureHysteresis,
  extractTrackedLandmarks,
  hasAnyTrackedLandmark,
} from './metrics';
import {
  DEFAULT_POSTURE_CONFIG,
  type NormalizedLandmark,
  type PostureBaseline,
  type PostureConfigPatch,
  type PostureDeviations,
  type PostureEvent,
  type PostureHysteresisFlags,
  type PostureMetrics,
  type PostureSnapshot,
  type PostureState,
  type PostureStateMachineConfig,
  type PostureStepResult,
  type PostureViolationReason,
  type TrackedLandmarks,
} from './types';

export type PostureStateMachine = {
  getConfig: () => PostureStateMachineConfig;
  getSnapshot: () => PostureSnapshot;
  processFrame: (
    rawLandmarks: null | readonly NormalizedLandmark[],
    nowMs: number,
  ) => PostureStepResult;
  resetToUncalibrated: (nowMs: number) => PostureStepResult;
  setError: (message: string, nowMs: number) => PostureStepResult;
  setInitializing: (nowMs: number) => PostureStepResult;
  setState: (
    nextState: PostureLifecycleState,
    nowMs: number,
  ) => PostureStepResult;
  startCalibration: (nowMs: number) => PostureStepResult;
  stop: (nowMs: number) => PostureStepResult;
  updateConfig: (patch: PostureConfigPatch) => PostureSnapshot;
};

type PostureLifecycleState = 'initializing' | 'stopped' | 'uncalibrated';

const clampNonNegative = (
  value: number | undefined,
  fallback: number,
): number =>
  value !== undefined && Number.isFinite(value) && value >= 0
    ? value
    : fallback;

const clampPositive = (value: number | undefined, fallback: number): number =>
  value !== undefined && Number.isFinite(value) && value > 0 ? value : fallback;

const clampVisibility = (
  value: number | undefined,
  fallback: number,
): number => {
  if (value === undefined || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(1, Math.max(0, value));
};

const clampMinSamples = (
  value: number | undefined,
  fallback: number,
): number =>
  value !== undefined && Number.isFinite(value) && value >= 1
    ? Math.floor(value)
    : fallback;

const cloneTrackedLandmarks = (
  landmarks: null | TrackedLandmarks,
): null | TrackedLandmarks => {
  if (landmarks === null) {
    return null;
  }
  return {
    leftEar: landmarks.leftEar ? { ...landmarks.leftEar } : null,
    leftShoulder: landmarks.leftShoulder ? { ...landmarks.leftShoulder } : null,
    nose: landmarks.nose ? { ...landmarks.nose } : null,
    rightEar: landmarks.rightEar ? { ...landmarks.rightEar } : null,
    rightShoulder: landmarks.rightShoulder
      ? { ...landmarks.rightShoulder }
      : null,
  };
};

const resolveInitialConfig = (
  patch?: PostureConfigPatch,
): PostureStateMachineConfig => ({
  calibrationDurationMs: clampNonNegative(
    patch?.calibrationDurationMs,
    DEFAULT_POSTURE_CONFIG.calibrationDurationMs,
  ),
  calibrationTimeoutMs: clampNonNegative(
    patch?.calibrationTimeoutMs,
    DEFAULT_POSTURE_CONFIG.calibrationTimeoutMs,
  ),
  emaAlpha:
    patch?.emaAlpha !== undefined
      ? normalizeEmaAlpha(patch.emaAlpha)
      : DEFAULT_POSTURE_CONFIG.emaAlpha,
  frameHeight: clampPositive(
    patch?.frameHeight,
    DEFAULT_POSTURE_CONFIG.frameHeight,
  ),
  frameWidth: clampPositive(
    patch?.frameWidth,
    DEFAULT_POSTURE_CONFIG.frameWidth,
  ),
  gracePeriodMs: clampNonNegative(
    patch?.gracePeriodMs,
    DEFAULT_POSTURE_CONFIG.gracePeriodMs,
  ),
  idleDebounceMs: clampNonNegative(
    patch?.idleDebounceMs,
    DEFAULT_POSTURE_CONFIG.idleDebounceMs,
  ),
  minCalibrationSamples: clampMinSamples(
    patch?.minCalibrationSamples,
    DEFAULT_POSTURE_CONFIG.minCalibrationSamples,
  ),
  minVisibility: clampVisibility(
    patch?.minVisibility,
    DEFAULT_POSTURE_CONFIG.minVisibility,
  ),
  reminderCooldownMs:
    patch?.reminderCooldownMs !== undefined &&
    Number.isFinite(patch.reminderCooldownMs)
      ? patch.reminderCooldownMs
      : DEFAULT_POSTURE_CONFIG.reminderCooldownMs,
  thresholds: clonePostureThresholds(
    patch?.thresholds ?? DEFAULT_POSTURE_CONFIG.thresholds,
  ),
});

export const createPostureStateMachine = (
  initialConfig?: PostureConfigPatch,
): PostureStateMachine => {
  const config = resolveInitialConfig(initialConfig);
  const ema = createLandmarkEmaFilter(config.emaAlpha);
  const calibrator = createBaselineCalibrator({
    calibrationDurationMs: config.calibrationDurationMs,
    calibrationTimeoutMs: config.calibrationTimeoutMs,
    minCalibrationSamples: config.minCalibrationSamples,
  });

  let state: PostureState = 'stopped';
  let baseline: null | PostureBaseline = null;
  let landmarks: null | TrackedLandmarks = null;
  let metrics: null | PostureMetrics = null;
  let deviations: null | PostureDeviations = null;
  let activeFlags: PostureHysteresisFlags = createEmptyHysteresisFlags();
  let activeViolations: PostureViolationReason[] = [];
  let calibrationProgress = 0;
  let hasCorePresence = false;
  let hasEarPresence = false;
  let errorMessage: null | string = null;
  let updatedAtMs = 0;

  let idleMissingSinceMs: null | number = null;
  let graceStartedAtMs: null | number = null;
  let graceElapsedMs = 0;
  let graceRemainingMs = 0;
  let badStartedAtMs: null | number = null;
  let badDurationMs = 0;
  let lastReminderAtMs: null | number = null;
  let pendingEmaReset = false;

  const getFrameDimensions = () => ({
    frameHeight: config.frameHeight,
    frameWidth: config.frameWidth,
  });

  const clearTimersAndFlags = (): void => {
    idleMissingSinceMs = null;
    graceStartedAtMs = null;
    graceElapsedMs = 0;
    graceRemainingMs = 0;
    badStartedAtMs = null;
    badDurationMs = 0;
    lastReminderAtMs = null;
    activeFlags = createEmptyHysteresisFlags();
    activeViolations = [];
    deviations = null;
  };

  const getSnapshot = (): PostureSnapshot => ({
    activeFlags: { ...activeFlags },
    activeViolations: [...activeViolations],
    badDurationMs,
    baseline: baseline ? { ...baseline } : null,
    calibrationProgress,
    deviations: deviations ? { ...deviations } : null,
    errorMessage,
    estimatedCervicalLeanDeg: estimateCervicalLeanDeg(deviations),
    estimatedScreenDistanceCm: estimateScreenDistanceCm(metrics, baseline),
    graceElapsedMs,
    gracePeriodMs: config.gracePeriodMs,
    graceRemainingMs,
    hasCorePresence,
    hasEarPresence,
    landmarks: cloneTrackedLandmarks(landmarks),
    metrics: metrics ? { ...metrics } : null,
    state,
    updatedAtMs,
  });

  const transitionState = (
    nextState: PostureState,
    nowMs: number,
    events: PostureEvent[],
  ): void => {
    if (state === nextState) {
      return;
    }
    const previous = state;
    state = nextState;
    events.push({
      from: previous,
      timestampMs: nowMs,
      to: nextState,
      type: 'state-change',
    });
  };

  const setInitializing = (nowMs: number): PostureStepResult => {
    const events: PostureEvent[] = [];
    ema.reset();
    calibrator.reset();
    clearTimersAndFlags();
    baseline = null;
    landmarks = null;
    metrics = null;
    calibrationProgress = 0;
    hasCorePresence = false;
    hasEarPresence = false;
    errorMessage = null;
    pendingEmaReset = false;
    updatedAtMs = nowMs;
    transitionState('initializing', nowMs, events);
    return { events, snapshot: getSnapshot() };
  };

  const resetToUncalibrated = (nowMs: number): PostureStepResult => {
    const events: PostureEvent[] = [];
    ema.reset();
    calibrator.reset();
    clearTimersAndFlags();
    baseline = null;
    calibrationProgress = 0;
    errorMessage = null;
    pendingEmaReset = false;
    updatedAtMs = nowMs;
    transitionState('uncalibrated', nowMs, events);
    return { events, snapshot: getSnapshot() };
  };

  const stop = (nowMs: number): PostureStepResult => {
    const events: PostureEvent[] = [];
    ema.reset();
    calibrator.reset();
    clearTimersAndFlags();
    baseline = null;
    landmarks = null;
    metrics = null;
    calibrationProgress = 0;
    hasCorePresence = false;
    hasEarPresence = false;
    errorMessage = null;
    pendingEmaReset = false;
    updatedAtMs = nowMs;
    transitionState('stopped', nowMs, events);
    return { events, snapshot: getSnapshot() };
  };

  const setError = (message: string, nowMs: number): PostureStepResult => {
    const events: PostureEvent[] = [];
    ema.reset();
    calibrator.reset();
    clearTimersAndFlags();
    landmarks = null;
    metrics = null;
    calibrationProgress = 0;
    hasCorePresence = false;
    hasEarPresence = false;
    pendingEmaReset = false;
    errorMessage = message;
    updatedAtMs = nowMs;
    transitionState('error', nowMs, events);
    events.push({
      message,
      timestampMs: nowMs,
      type: 'error',
    });
    return { events, snapshot: getSnapshot() };
  };

  const startCalibration = (nowMs: number): PostureStepResult => {
    const events: PostureEvent[] = [];
    if (state === 'stopped' || state === 'initializing' || state === 'error') {
      return { events, snapshot: getSnapshot() };
    }
    ema.reset();
    calibrator.start(nowMs);
    clearTimersAndFlags();
    baseline = null;
    calibrationProgress = 0;
    errorMessage = null;
    pendingEmaReset = false;
    updatedAtMs = nowMs;
    transitionState('calibrating', nowMs, events);
    return { events, snapshot: getSnapshot() };
  };

  const setState = (
    nextState: PostureLifecycleState,
    nowMs: number,
  ): PostureStepResult => {
    switch (nextState) {
      case 'initializing':
        return setInitializing(nowMs);
      case 'stopped':
        return stop(nowMs);
      case 'uncalibrated':
        return resetToUncalibrated(nowMs);
    }
  };

  const handleMissingCorePresence = (
    rawTracked: TrackedLandmarks,
    nowMs: number,
    events: PostureEvent[],
  ): PostureStepResult => {
    updatedAtMs = nowMs;
    hasCorePresence = false;
    hasEarPresence = false;
    landmarks = hasAnyTrackedLandmark(rawTracked) ? rawTracked : null;
    metrics = null;

    if (state === 'idle') {
      return { events, snapshot: getSnapshot() };
    }

    if (idleMissingSinceMs === null) {
      idleMissingSinceMs = nowMs;
    }

    const missingDurationMs = Math.max(0, nowMs - idleMissingSinceMs);
    if (missingDurationMs >= config.idleDebounceMs) {
      clearTimersAndFlags();
      ema.reset();
      pendingEmaReset = true;
      transitionState('idle', nowMs, events);
    }

    return { events, snapshot: getSnapshot() };
  };

  const evaluateActivePosture = (
    nextMetrics: PostureMetrics,
    currentBaseline: PostureBaseline,
    nowMs: number,
    events: PostureEvent[],
  ): void => {
    const evaluation = evaluatePostureHysteresis(
      nextMetrics,
      currentBaseline,
      config.thresholds,
      activeFlags,
    );
    activeFlags = evaluation.activeFlags;
    activeViolations = evaluation.activeViolations;
    deviations = evaluation.deviations;

    if (activeViolations.length > 0) {
      if (state === 'good' || state === 'idle') {
        if (config.gracePeriodMs <= 0) {
          graceStartedAtMs = null;
          graceElapsedMs = 0;
          graceRemainingMs = 0;
          badStartedAtMs = nowMs;
          badDurationMs = 0;
          lastReminderAtMs = nowMs;
          transitionState('bad', nowMs, events);
          events.push({
            isReminder: false,
            timestampMs: nowMs,
            type: 'bad-posture',
            violations: [...activeViolations],
          });
        } else {
          graceStartedAtMs = nowMs;
          graceElapsedMs = 0;
          graceRemainingMs = config.gracePeriodMs;
          badStartedAtMs = null;
          badDurationMs = 0;
          lastReminderAtMs = null;
          transitionState('warning', nowMs, events);
        }
        return;
      }

      if (state === 'warning') {
        const started = graceStartedAtMs ?? nowMs;
        graceStartedAtMs = started;
        const elapsed = Math.max(0, nowMs - started);
        if (elapsed >= config.gracePeriodMs) {
          graceStartedAtMs = null;
          graceElapsedMs = 0;
          graceRemainingMs = 0;
          badStartedAtMs = nowMs;
          badDurationMs = 0;
          lastReminderAtMs = nowMs;
          transitionState('bad', nowMs, events);
          events.push({
            isReminder: false,
            timestampMs: nowMs,
            type: 'bad-posture',
            violations: [...activeViolations],
          });
        } else {
          graceElapsedMs = elapsed;
          graceRemainingMs = Math.max(0, config.gracePeriodMs - elapsed);
        }
        return;
      }

      if (state === 'bad') {
        const badStart = badStartedAtMs ?? nowMs;
        badStartedAtMs = badStart;
        badDurationMs = Math.max(0, nowMs - badStart);
        if (
          config.reminderCooldownMs > 0 &&
          lastReminderAtMs !== null &&
          nowMs - lastReminderAtMs >= config.reminderCooldownMs
        ) {
          lastReminderAtMs = nowMs;
          events.push({
            isReminder: true,
            timestampMs: nowMs,
            type: 'bad-posture',
            violations: [...activeViolations],
          });
        }
      }
      return;
    }

    if (state === 'warning') {
      graceStartedAtMs = null;
      graceElapsedMs = 0;
      graceRemainingMs = 0;
      transitionState('good', nowMs, events);
      return;
    }

    if (state === 'bad') {
      const durationMs =
        badStartedAtMs !== null ? Math.max(0, nowMs - badStartedAtMs) : 0;
      graceStartedAtMs = null;
      graceElapsedMs = 0;
      graceRemainingMs = 0;
      badStartedAtMs = null;
      badDurationMs = 0;
      lastReminderAtMs = null;
      transitionState('good', nowMs, events);
      events.push({
        durationMs,
        timestampMs: nowMs,
        type: 'posture-recovered',
      });
      return;
    }

    if (state === 'idle') {
      graceStartedAtMs = null;
      graceElapsedMs = 0;
      graceRemainingMs = 0;
      badStartedAtMs = null;
      badDurationMs = 0;
      lastReminderAtMs = null;
      transitionState('good', nowMs, events);
    }
  };

  const processFrame = (
    rawLandmarks: null | readonly NormalizedLandmark[],
    nowMs: number,
  ): PostureStepResult => {
    const events: PostureEvent[] = [];

    if (state === 'stopped' || state === 'initializing' || state === 'error') {
      return { events, snapshot: getSnapshot() };
    }

    const dimensions = getFrameDimensions();

    if (state === 'uncalibrated') {
      const smoothed = ema.update(rawLandmarks, config.minVisibility);
      const nextMetrics = computePostureMetrics(smoothed, dimensions);
      landmarks = hasAnyTrackedLandmark(smoothed) ? smoothed : null;
      metrics = nextMetrics;
      hasCorePresence = nextMetrics !== null;
      hasEarPresence = nextMetrics?.hasEars ?? false;
      deviations = null;
      activeFlags = createEmptyHysteresisFlags();
      activeViolations = [];
      updatedAtMs = nowMs;
      return { events, snapshot: getSnapshot() };
    }

    if (state === 'calibrating') {
      const smoothed = ema.update(rawLandmarks, config.minVisibility);
      const nextMetrics = computePostureMetrics(smoothed, dimensions);
      landmarks = hasAnyTrackedLandmark(smoothed) ? smoothed : null;
      metrics = nextMetrics;
      hasCorePresence = nextMetrics !== null;
      hasEarPresence = nextMetrics?.hasEars ?? false;
      updatedAtMs = nowMs;

      const step = calibrator.pushSample(nextMetrics, nowMs);
      if (step.status === 'in-progress') {
        calibrationProgress = step.progress;
        if (step.wasReset || nextMetrics === null) {
          ema.reset();
        }
        return { events, snapshot: getSnapshot() };
      }

      if (step.status === 'complete') {
        baseline = step.baseline;
        calibrationProgress = 1;
        clearTimersAndFlags();
        pendingEmaReset = false;
        deviations = nextMetrics
          ? computePostureDeviations(nextMetrics, step.baseline)
          : null;
        transitionState('good', nowMs, events);
        events.push({
          baseline: { ...step.baseline },
          timestampMs: nowMs,
          type: 'calibration-complete',
        });
        return { events, snapshot: getSnapshot() };
      }

      baseline = null;
      calibrationProgress = 0;
      clearTimersAndFlags();
      ema.reset();
      transitionState('uncalibrated', nowMs, events);
      events.push({
        reason: step.reason,
        timestampMs: nowMs,
        type: 'calibration-failed',
      });
      return { events, snapshot: getSnapshot() };
    }

    const currentBaseline = baseline;
    if (currentBaseline === null) {
      return resetToUncalibrated(nowMs);
    }

    const rawTracked = extractTrackedLandmarks(
      rawLandmarks,
      config.minVisibility,
    );
    const rawMetrics = computePostureMetrics(rawTracked, dimensions);
    if (rawMetrics === null) {
      return handleMissingCorePresence(rawTracked, nowMs, events);
    }

    idleMissingSinceMs = null;

    if (state === 'idle' || pendingEmaReset) {
      ema.reset();
      pendingEmaReset = false;
      activeFlags = createEmptyHysteresisFlags();
    }

    const smoothed = ema.update(rawLandmarks, config.minVisibility);
    const nextMetrics = computePostureMetrics(smoothed, dimensions);
    if (nextMetrics === null) {
      return handleMissingCorePresence(rawTracked, nowMs, events);
    }

    landmarks = smoothed;
    metrics = nextMetrics;
    hasCorePresence = true;
    hasEarPresence = nextMetrics.hasEars;
    updatedAtMs = nowMs;

    evaluateActivePosture(nextMetrics, currentBaseline, nowMs, events);

    return { events, snapshot: getSnapshot() };
  };

  const updateConfig = (patch: PostureConfigPatch): PostureSnapshot => {
    if (patch.emaAlpha !== undefined) {
      config.emaAlpha = normalizeEmaAlpha(patch.emaAlpha);
      ema.setAlpha(config.emaAlpha);
    }
    if (patch.minVisibility !== undefined) {
      config.minVisibility = clampVisibility(
        patch.minVisibility,
        config.minVisibility,
      );
    }
    if (patch.frameWidth !== undefined) {
      config.frameWidth = clampPositive(patch.frameWidth, config.frameWidth);
    }
    if (patch.frameHeight !== undefined) {
      config.frameHeight = clampPositive(patch.frameHeight, config.frameHeight);
    }
    if (patch.idleDebounceMs !== undefined) {
      config.idleDebounceMs = clampNonNegative(
        patch.idleDebounceMs,
        config.idleDebounceMs,
      );
    }
    if (patch.calibrationDurationMs !== undefined) {
      config.calibrationDurationMs = clampNonNegative(
        patch.calibrationDurationMs,
        config.calibrationDurationMs,
      );
      calibrator.updateConfig({
        calibrationDurationMs: config.calibrationDurationMs,
      });
    }
    if (patch.calibrationTimeoutMs !== undefined) {
      config.calibrationTimeoutMs = clampNonNegative(
        patch.calibrationTimeoutMs,
        config.calibrationTimeoutMs,
      );
      calibrator.updateConfig({
        calibrationTimeoutMs: config.calibrationTimeoutMs,
      });
    }
    if (patch.minCalibrationSamples !== undefined) {
      config.minCalibrationSamples = clampMinSamples(
        patch.minCalibrationSamples,
        config.minCalibrationSamples,
      );
      calibrator.updateConfig({
        minCalibrationSamples: config.minCalibrationSamples,
      });
    }
    if (patch.gracePeriodMs !== undefined) {
      config.gracePeriodMs = clampNonNegative(
        patch.gracePeriodMs,
        config.gracePeriodMs,
      );
      if (state === 'warning') {
        graceRemainingMs = Math.max(0, config.gracePeriodMs - graceElapsedMs);
      }
    }
    if (
      patch.reminderCooldownMs !== undefined &&
      Number.isFinite(patch.reminderCooldownMs)
    ) {
      config.reminderCooldownMs = patch.reminderCooldownMs;
    }
    if (patch.thresholds !== undefined) {
      config.thresholds = clonePostureThresholds(patch.thresholds);
    }

    return getSnapshot();
  };

  return {
    getConfig: () => ({
      ...config,
      thresholds: clonePostureThresholds(config.thresholds),
    }),
    getSnapshot,
    processFrame,
    resetToUncalibrated,
    setError,
    setInitializing,
    setState,
    startCalibration,
    stop,
    updateConfig,
  };
};

import {
  DEFAULT_CALIBRATION_DURATION_MS,
  DEFAULT_CALIBRATION_TIMEOUT_MS,
  DEFAULT_MIN_CALIBRATION_SAMPLES,
  type PostureBaseline,
  type PostureMetrics,
} from './types';

export type BaselineCalibrator = {
  getProgress: () => number;
  getSampleCount: () => number;
  isActive: () => boolean;
  pushSample: (
    metrics: null | PostureMetrics,
    nowMs: number,
  ) => CalibrationStepResult;
  reset: () => void;
  start: (nowMs: number) => void;
  updateConfig: (patch: Partial<BaselineCalibratorConfig>) => void;
};

export type BaselineCalibratorConfig = {
  calibrationDurationMs: number;
  calibrationTimeoutMs: number;
  minCalibrationSamples: number;
};

type CalibrationStepResult =
  | {
      baseline: PostureBaseline;
      elapsedMs: number;
      progress: 1;
      sampleCount: number;
      status: 'complete';
    }
  | {
      elapsedMs: number;
      progress: 0;
      reason: 'timeout';
      sampleCount: number;
      status: 'failed';
    }
  | {
      elapsedMs: number;
      progress: number;
      sampleCount: number;
      status: 'in-progress';
      wasReset: boolean;
    };

export const computeMedian = (values: readonly number[]): null | number => {
  if (values.length === 0) {
    return null;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    const median = sorted[mid] ?? 0;
    return median === 0 ? 0 : median;
  }
  const lower = sorted[mid - 1] ?? 0;
  const upper = sorted[mid] ?? 0;
  const median = (lower + upper) / 2;
  return median === 0 ? 0 : median;
};

const clampNonNegative = (
  value: number | undefined,
  fallback: number,
): number =>
  value !== undefined && Number.isFinite(value) && value >= 0
    ? value
    : fallback;

const clampMinSamples = (
  value: number | undefined,
  fallback: number,
): number =>
  value !== undefined && Number.isFinite(value) && value >= 1
    ? Math.floor(value)
    : fallback;

export const createBaselineCalibrator = (
  initialConfig?: Partial<BaselineCalibratorConfig>,
): BaselineCalibrator => {
  const config: BaselineCalibratorConfig = {
    calibrationDurationMs: clampNonNegative(
      initialConfig?.calibrationDurationMs,
      DEFAULT_CALIBRATION_DURATION_MS,
    ),
    calibrationTimeoutMs: clampNonNegative(
      initialConfig?.calibrationTimeoutMs,
      DEFAULT_CALIBRATION_TIMEOUT_MS,
    ),
    minCalibrationSamples: clampMinSamples(
      initialConfig?.minCalibrationSamples,
      DEFAULT_MIN_CALIBRATION_SAMPLES,
    ),
  };

  let active = false;
  let startedAtMs: null | number = null;
  let windowStartedAtMs: null | number = null;
  let progress = 0;
  let samples: PostureMetrics[] = [];

  const clearSamples = (): void => {
    samples = [];
    windowStartedAtMs = null;
    progress = 0;
  };

  const reset = (): void => {
    active = false;
    startedAtMs = null;
    clearSamples();
  };

  const start = (nowMs: number): void => {
    active = true;
    startedAtMs = nowMs;
    clearSamples();
  };

  const buildBaseline = (nowMs: number): PostureBaseline => {
    const slouchValues = samples.map((sample) => sample.slouchRatio);
    const shoulderWidthValues = samples.map((sample) => sample.shoulderWidth);
    const shoulderTiltValues = samples.map((sample) => sample.shoulderTiltDeg);

    const earToShoulderValues: number[] = [];
    const headTiltValues: number[] = [];
    for (const sample of samples) {
      if (sample.earToShoulderRatio !== null && sample.headTiltDeg !== null) {
        earToShoulderValues.push(sample.earToShoulderRatio);
        headTiltValues.push(sample.headTiltDeg);
      }
    }

    const hasSufficientEarSamples =
      earToShoulderValues.length * 2 >= samples.length;

    return {
      calibratedAtMs: nowMs,
      earToShoulderRatio: hasSufficientEarSamples
        ? computeMedian(earToShoulderValues)
        : null,
      headTiltDeg: hasSufficientEarSamples
        ? computeMedian(headTiltValues)
        : null,
      sampleCount: samples.length,
      shoulderTiltDeg: computeMedian(shoulderTiltValues) ?? 0,
      shoulderWidth: computeMedian(shoulderWidthValues) ?? 0,
      slouchRatio: computeMedian(slouchValues) ?? 0,
    };
  };

  const pushSample = (
    metrics: null | PostureMetrics,
    nowMs: number,
  ): CalibrationStepResult => {
    if (!active || startedAtMs === null) {
      start(nowMs);
    }

    const overallStart = startedAtMs ?? nowMs;
    const elapsedMs = Math.max(0, nowMs - overallStart);

    if (metrics === null) {
      const wasReset = samples.length > 0 || windowStartedAtMs !== null;
      clearSamples();
      if (elapsedMs >= config.calibrationTimeoutMs) {
        active = false;
        return {
          elapsedMs,
          progress: 0,
          reason: 'timeout',
          sampleCount: 0,
          status: 'failed',
        };
      }
      return {
        elapsedMs,
        progress: 0,
        sampleCount: 0,
        status: 'in-progress',
        wasReset,
      };
    }

    if (windowStartedAtMs === null) {
      windowStartedAtMs = nowMs;
    }
    samples.push(metrics);

    const validDurationMs = Math.max(0, nowMs - windowStartedAtMs);
    const timeProgress =
      config.calibrationDurationMs > 0
        ? Math.min(1, validDurationMs / config.calibrationDurationMs)
        : 1;
    const sampleProgress = Math.min(
      1,
      samples.length / config.minCalibrationSamples,
    );
    progress = Math.min(timeProgress, sampleProgress);

    if (
      validDurationMs >= config.calibrationDurationMs &&
      samples.length >= config.minCalibrationSamples
    ) {
      const baseline = buildBaseline(nowMs);
      const sampleCount = samples.length;
      active = false;
      progress = 1;
      return {
        baseline,
        elapsedMs,
        progress: 1,
        sampleCount,
        status: 'complete',
      };
    }

    if (elapsedMs >= config.calibrationTimeoutMs) {
      const sampleCount = samples.length;
      active = false;
      progress = 0;
      return {
        elapsedMs,
        progress: 0,
        reason: 'timeout',
        sampleCount,
        status: 'failed',
      };
    }

    return {
      elapsedMs,
      progress,
      sampleCount: samples.length,
      status: 'in-progress',
      wasReset: false,
    };
  };

  return {
    getProgress: () => progress,
    getSampleCount: () => samples.length,
    isActive: () => active,
    pushSample,
    reset,
    start,
    updateConfig: (patch: Partial<BaselineCalibratorConfig>) => {
      if (patch.calibrationDurationMs !== undefined) {
        config.calibrationDurationMs = clampNonNegative(
          patch.calibrationDurationMs,
          config.calibrationDurationMs,
        );
      }
      if (patch.calibrationTimeoutMs !== undefined) {
        config.calibrationTimeoutMs = clampNonNegative(
          patch.calibrationTimeoutMs,
          config.calibrationTimeoutMs,
        );
      }
      if (patch.minCalibrationSamples !== undefined) {
        config.minCalibrationSamples = clampMinSamples(
          patch.minCalibrationSamples,
          config.minCalibrationSamples,
        );
      }
    },
  };
};

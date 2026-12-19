import type { PostureState } from '../../shared/history';

export type { PostureState };

export const POSE_LANDMARK_INDEX = {
  LEFT_EAR: 7,
  LEFT_SHOULDER: 11,
  NOSE: 0,
  RIGHT_EAR: 8,
  RIGHT_SHOULDER: 12,
} as const;

export const POSTURE_ERROR_CODES = {
  cameraDisconnected: 'POSTURE_CAMERA_DISCONNECTED',
  cameraNotFound: 'POSTURE_CAMERA_NOT_FOUND',
  cameraPermissionDenied: 'POSTURE_CAMERA_PERMISSION_DENIED',
  cameraPermissionRestricted: 'POSTURE_CAMERA_PERMISSION_RESTRICTED',
  cameraUnavailable: 'POSTURE_CAMERA_UNAVAILABLE',
  landmarkerInitFailed: 'POSTURE_LANDMARKER_INIT_FAILED',
  landmarkerRuntimeFailed: 'POSTURE_LANDMARKER_RUNTIME_FAILED',
} as const;

export type PostureErrorCode =
  (typeof POSTURE_ERROR_CODES)[keyof typeof POSTURE_ERROR_CODES];

export const DEFAULT_FRAME_WIDTH = 320;
export const DEFAULT_FRAME_HEIGHT = 240;
export const DEFAULT_MIN_VISIBILITY = 0.5;
export const DEFAULT_EMA_ALPHA = 0.3;
export const DEFAULT_CALIBRATION_DURATION_MS = 3000;
export const DEFAULT_CALIBRATION_TIMEOUT_MS = 10_000;
export const DEFAULT_MIN_CALIBRATION_SAMPLES = 5;
const DEFAULT_IDLE_DEBOUNCE_MS = 1000;
const DEFAULT_GRACE_PERIOD_MS = 8000;
const DEFAULT_REMINDER_COOLDOWN_MS = 60_000;

export type FrameDimensions = {
  frameHeight: number;
  frameWidth: number;
};

export type HysteresisBand = {
  enter: number;
  exit: number;
};

export type NormalizedLandmark = {
  visibility?: number;
  x: number;
  y: number;
  z?: number;
};

export type Point2D = {
  x: number;
  y: number;
};

export type PostureBaseline = {
  calibratedAtMs: number;
  earToShoulderRatio: null | number;
  headTiltDeg: null | number;
  sampleCount: number;
  shoulderTiltDeg: number;
  shoulderWidth: number;
  slouchRatio: number;
};

export type PostureConfigPatch = Partial<PostureStateMachineConfig>;

export type PostureDeviations = {
  earToShoulderExpansion: null | number;
  headTiltDeltaDeg: null | number;
  shoulderTiltDeltaDeg: number;
  shoulderWidthExpansion: number;
  slouchDropRatio: number;
};

export type PostureEvent =
  | {
      baseline: PostureBaseline;
      timestampMs: number;
      type: 'calibration-complete';
    }
  | {
      durationMs: number;
      timestampMs: number;
      type: 'posture-recovered';
    }
  | {
      from: PostureState;
      timestampMs: number;
      to: PostureState;
      type: 'state-change';
    }
  | {
      isReminder: boolean;
      timestampMs: number;
      type: 'bad-posture';
      violations: PostureViolationReason[];
    }
  | {
      message: string;
      timestampMs: number;
      type: 'error';
    }
  | {
      reason: 'timeout';
      timestampMs: number;
      type: 'calibration-failed';
    };

export type PostureHysteresisEvaluation = {
  activeFlags: PostureHysteresisFlags;
  activeViolations: PostureViolationReason[];
  deviations: PostureDeviations;
};

export type PostureHysteresisFlags = {
  earToShoulderExpansion: boolean;
  headTilt: boolean;
  shoulderTilt: boolean;
  shoulderWidthExpansion: boolean;
  slouch: boolean;
};

export type PostureMetrics = {
  earToShoulderRatio: null | number;
  earWidth: null | number;
  hasEars: boolean;
  headTiltDeg: null | number;
  shoulderMidX: number;
  shoulderMidY: number;
  shoulderTiltDeg: number;
  shoulderWidth: number;
  slouchRatio: number;
};

export type PostureSensitivity = 'balanced' | 'relaxed' | 'strict';

export type PostureSnapshot = {
  activeFlags: PostureHysteresisFlags;
  activeViolations: PostureViolationReason[];
  badDurationMs: number;
  baseline: null | PostureBaseline;
  calibrationProgress: number;
  deviations: null | PostureDeviations;
  errorMessage: null | string;
  estimatedCervicalLeanDeg?: null | number;
  estimatedScreenDistanceCm?: null | number;
  graceElapsedMs: number;
  gracePeriodMs: number;
  graceRemainingMs: number;
  hasCorePresence: boolean;
  hasEarPresence: boolean;
  landmarks: null | TrackedLandmarks;
  metrics: null | PostureMetrics;
  state: PostureState;
  updatedAtMs: number;
};

export type PostureStateMachineConfig = {
  calibrationDurationMs: number;
  calibrationTimeoutMs: number;
  emaAlpha: number;
  frameHeight: number;
  frameWidth: number;
  gracePeriodMs: number;
  idleDebounceMs: number;
  minCalibrationSamples: number;
  minVisibility: number;
  reminderCooldownMs: number;
  thresholds: PostureThresholds;
};

export type PostureStepResult = {
  events: PostureEvent[];
  snapshot: PostureSnapshot;
};

export type PostureThresholds = {
  earToShoulderExpansion: HysteresisBand;
  headTiltDeg: HysteresisBand;
  shoulderTiltDeg: HysteresisBand;
  shoulderWidthExpansion: HysteresisBand;
  slouchDrop: HysteresisBand;
};

export type PostureViolationReason =
  'forward-head' | 'head-tilt' | 'shoulder-tilt' | 'slouch';

export type TrackedLandmark = {
  visibility: number;
  x: number;
  y: number;
};

export type TrackedLandmarkKey =
  'leftEar' | 'leftShoulder' | 'nose' | 'rightEar' | 'rightShoulder';

export type TrackedLandmarks = {
  leftEar: null | TrackedLandmark;
  leftShoulder: null | TrackedLandmark;
  nose: null | TrackedLandmark;
  rightEar: null | TrackedLandmark;
  rightShoulder: null | TrackedLandmark;
};

export const POSTURE_SENSITIVITY_PRESETS: Record<
  PostureSensitivity,
  PostureThresholds
> = {
  balanced: {
    earToShoulderExpansion: { enter: 0.15, exit: 0.1 },
    headTiltDeg: { enter: 10, exit: 6 },
    shoulderTiltDeg: { enter: 8, exit: 5 },
    shoulderWidthExpansion: { enter: 0.18, exit: 0.12 },
    slouchDrop: { enter: 0.15, exit: 0.1 },
  },
  relaxed: {
    earToShoulderExpansion: { enter: 0.22, exit: 0.15 },
    headTiltDeg: { enter: 14, exit: 9 },
    shoulderTiltDeg: { enter: 11, exit: 7 },
    shoulderWidthExpansion: { enter: 0.25, exit: 0.17 },
    slouchDrop: { enter: 0.22, exit: 0.15 },
  },
  strict: {
    earToShoulderExpansion: { enter: 0.1, exit: 0.06 },
    headTiltDeg: { enter: 7, exit: 4 },
    shoulderTiltDeg: { enter: 6, exit: 3.5 },
    shoulderWidthExpansion: { enter: 0.12, exit: 0.08 },
    slouchDrop: { enter: 0.1, exit: 0.06 },
  },
};

export const DEFAULT_POSTURE_CONFIG: PostureStateMachineConfig = {
  calibrationDurationMs: DEFAULT_CALIBRATION_DURATION_MS,
  calibrationTimeoutMs: DEFAULT_CALIBRATION_TIMEOUT_MS,
  emaAlpha: DEFAULT_EMA_ALPHA,
  frameHeight: DEFAULT_FRAME_HEIGHT,
  frameWidth: DEFAULT_FRAME_WIDTH,
  gracePeriodMs: DEFAULT_GRACE_PERIOD_MS,
  idleDebounceMs: DEFAULT_IDLE_DEBOUNCE_MS,
  minCalibrationSamples: DEFAULT_MIN_CALIBRATION_SAMPLES,
  minVisibility: DEFAULT_MIN_VISIBILITY,
  reminderCooldownMs: DEFAULT_REMINDER_COOLDOWN_MS,
  thresholds: POSTURE_SENSITIVITY_PRESETS.balanced,
};

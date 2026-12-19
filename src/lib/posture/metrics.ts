import {
  DEFAULT_FRAME_HEIGHT,
  DEFAULT_FRAME_WIDTH,
  DEFAULT_MIN_VISIBILITY,
  type FrameDimensions,
  type HysteresisBand,
  type NormalizedLandmark,
  type Point2D,
  POSE_LANDMARK_INDEX,
  POSTURE_SENSITIVITY_PRESETS,
  type PostureBaseline,
  type PostureDeviations,
  type PostureHysteresisEvaluation,
  type PostureHysteresisFlags,
  type PostureMetrics,
  type PostureSensitivity,
  type PostureThresholds,
  type PostureViolationReason,
  type TrackedLandmark,
  type TrackedLandmarks,
} from './types';

const MIN_SHOULDER_WIDTH_RATIO = 1e-3;
const RATIO_DENOMINATOR_EPSILON = 1e-4;
export const DEFAULT_NEUTRAL_CERVICAL_LEAN_DEG = 12;
export const MIN_CERVICAL_LEAN_DEG = 0;
export const MAX_CERVICAL_LEAN_DEG = 45;
export const DEFAULT_CALIBRATED_SCREEN_DISTANCE_CM = 60;
export const MIN_SCREEN_DISTANCE_CM = 35;
export const MAX_SCREEN_DISTANCE_CM = 95;

const clampRange = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

const roundToTenth = (value: number): number => Math.round(value * 10) / 10;

const resolveDimension = (
  value: number | undefined,
  fallback: number,
): number =>
  value !== undefined && Number.isFinite(value) && value > 0 ? value : fallback;

const toPixelPoint = (
  point: Point2D,
  frameWidth: number,
  frameHeight: number,
): Point2D => ({
  x: point.x * frameWidth,
  y: point.y * frameHeight,
});

export const isLandmarkVisible = (
  landmark: NormalizedLandmark | undefined,
  minVisibility: number = DEFAULT_MIN_VISIBILITY,
): landmark is NormalizedLandmark => {
  if (landmark === undefined) {
    return false;
  }
  const visibility = landmark.visibility ?? 0;
  return (
    Number.isFinite(landmark.x) &&
    Number.isFinite(landmark.y) &&
    Number.isFinite(visibility) &&
    visibility >= minVisibility
  );
};

const toTrackedLandmark = (
  landmark: NormalizedLandmark | undefined,
  minVisibility: number,
): null | TrackedLandmark => {
  if (!isLandmarkVisible(landmark, minVisibility)) {
    return null;
  }
  return {
    visibility: landmark.visibility ?? 0,
    x: landmark.x,
    y: landmark.y,
  };
};

export const extractTrackedLandmarks = (
  rawLandmarks: null | readonly NormalizedLandmark[] | undefined,
  minVisibility: number = DEFAULT_MIN_VISIBILITY,
): TrackedLandmarks => ({
  leftEar: toTrackedLandmark(
    rawLandmarks?.[POSE_LANDMARK_INDEX.LEFT_EAR],
    minVisibility,
  ),
  leftShoulder: toTrackedLandmark(
    rawLandmarks?.[POSE_LANDMARK_INDEX.LEFT_SHOULDER],
    minVisibility,
  ),
  nose: toTrackedLandmark(
    rawLandmarks?.[POSE_LANDMARK_INDEX.NOSE],
    minVisibility,
  ),
  rightEar: toTrackedLandmark(
    rawLandmarks?.[POSE_LANDMARK_INDEX.RIGHT_EAR],
    minVisibility,
  ),
  rightShoulder: toTrackedLandmark(
    rawLandmarks?.[POSE_LANDMARK_INDEX.RIGHT_SHOULDER],
    minVisibility,
  ),
});

export const hasAnyTrackedLandmark = (landmarks: TrackedLandmarks): boolean =>
  landmarks.nose !== null ||
  landmarks.leftShoulder !== null ||
  landmarks.rightShoulder !== null ||
  landmarks.leftEar !== null ||
  landmarks.rightEar !== null;

export const computeCanonicalRollAngleDeg = (
  a: Point2D,
  b: Point2D,
): number => {
  const left = a.x <= b.x ? a : b;
  const right = a.x <= b.x ? b : a;
  const dx = right.x - left.x;
  const dy = right.y - left.y;
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  return angle === 0 ? 0 : angle;
};

export const computePostureMetrics = (
  landmarks: TrackedLandmarks,
  dimensions?: Partial<FrameDimensions>,
): null | PostureMetrics => {
  const { leftEar, leftShoulder, nose, rightEar, rightShoulder } = landmarks;
  if (nose === null || leftShoulder === null || rightShoulder === null) {
    return null;
  }

  const frameWidth = resolveDimension(
    dimensions?.frameWidth,
    DEFAULT_FRAME_WIDTH,
  );
  const frameHeight = resolveDimension(
    dimensions?.frameHeight,
    DEFAULT_FRAME_HEIGHT,
  );

  const nosePx = toPixelPoint(nose, frameWidth, frameHeight);
  const leftShoulderPx = toPixelPoint(leftShoulder, frameWidth, frameHeight);
  const rightShoulderPx = toPixelPoint(rightShoulder, frameWidth, frameHeight);

  const shoulderWidth = Math.hypot(
    leftShoulderPx.x - rightShoulderPx.x,
    leftShoulderPx.y - rightShoulderPx.y,
  );
  const minShoulderWidthPx = MIN_SHOULDER_WIDTH_RATIO * frameWidth;
  if (!Number.isFinite(shoulderWidth) || shoulderWidth < minShoulderWidthPx) {
    return null;
  }

  const shoulderMidX = (leftShoulderPx.x + rightShoulderPx.x) / 2;
  const shoulderMidY = (leftShoulderPx.y + rightShoulderPx.y) / 2;
  const slouchRatio = (shoulderMidY - nosePx.y) / shoulderWidth;
  const shoulderTiltDeg = computeCanonicalRollAngleDeg(
    leftShoulderPx,
    rightShoulderPx,
  );

  const hasEars = leftEar !== null && rightEar !== null;
  if (!hasEars) {
    return {
      earToShoulderRatio: null,
      earWidth: null,
      hasEars: false,
      headTiltDeg: null,
      shoulderMidX,
      shoulderMidY,
      shoulderTiltDeg,
      shoulderWidth,
      slouchRatio,
    };
  }

  const leftEarPx = toPixelPoint(leftEar, frameWidth, frameHeight);
  const rightEarPx = toPixelPoint(rightEar, frameWidth, frameHeight);
  const earWidth = Math.hypot(
    leftEarPx.x - rightEarPx.x,
    leftEarPx.y - rightEarPx.y,
  );
  const earToShoulderRatio = earWidth / shoulderWidth;
  const headTiltDeg = computeCanonicalRollAngleDeg(leftEarPx, rightEarPx);

  return {
    earToShoulderRatio,
    earWidth,
    hasEars: true,
    headTiltDeg,
    shoulderMidX,
    shoulderMidY,
    shoulderTiltDeg,
    shoulderWidth,
    slouchRatio,
  };
};

export const computePostureDeviations = (
  current: PostureMetrics,
  baseline: PostureBaseline,
): PostureDeviations => {
  const slouchDropRatio =
    (baseline.slouchRatio - current.slouchRatio) /
    Math.max(baseline.slouchRatio, RATIO_DENOMINATOR_EPSILON);

  const earToShoulderExpansion =
    current.earToShoulderRatio !== null && baseline.earToShoulderRatio !== null
      ? (current.earToShoulderRatio - baseline.earToShoulderRatio) /
        Math.max(baseline.earToShoulderRatio, RATIO_DENOMINATOR_EPSILON)
      : null;

  const shoulderWidthExpansion =
    (current.shoulderWidth - baseline.shoulderWidth) /
    Math.max(baseline.shoulderWidth, RATIO_DENOMINATOR_EPSILON);

  const headTiltDeltaDeg =
    current.headTiltDeg !== null && baseline.headTiltDeg !== null
      ? Math.abs(current.headTiltDeg - baseline.headTiltDeg)
      : null;

  const shoulderTiltDeltaDeg = Math.abs(
    current.shoulderTiltDeg - baseline.shoulderTiltDeg,
  );

  return {
    earToShoulderExpansion,
    headTiltDeltaDeg,
    shoulderTiltDeltaDeg,
    shoulderWidthExpansion,
    slouchDropRatio,
  };
};

export const estimateCervicalLeanDeg = (
  deviations: null | PostureDeviations,
): null | number => {
  if (deviations === null) {
    return null;
  }
  const { earToShoulderExpansion, shoulderWidthExpansion, slouchDropRatio } =
    deviations;
  if (
    !Number.isFinite(shoulderWidthExpansion) ||
    !Number.isFinite(slouchDropRatio) ||
    (earToShoulderExpansion !== null &&
      !Number.isFinite(earToShoulderExpansion))
  ) {
    return null;
  }

  const forwardExpansion =
    earToShoulderExpansion !== null
      ? 0.65 * earToShoulderExpansion + 0.35 * shoulderWidthExpansion
      : shoulderWidthExpansion;

  const rawLeanDeg =
    DEFAULT_NEUTRAL_CERVICAL_LEAN_DEG +
    forwardExpansion * 50 +
    slouchDropRatio * 40;

  return roundToTenth(
    clampRange(rawLeanDeg, MIN_CERVICAL_LEAN_DEG, MAX_CERVICAL_LEAN_DEG),
  );
};

export const estimateScreenDistanceCm = (
  metrics: null | PostureMetrics,
  baseline: null | PostureBaseline,
): null | number => {
  if (metrics === null || baseline === null) {
    return null;
  }
  if (
    !Number.isFinite(baseline.shoulderWidth) ||
    !Number.isFinite(metrics.shoulderWidth) ||
    baseline.shoulderWidth <= 0 ||
    metrics.shoulderWidth <= 0
  ) {
    return null;
  }

  const rawDistanceCm =
    (baseline.shoulderWidth / metrics.shoulderWidth) *
    DEFAULT_CALIBRATED_SCREEN_DISTANCE_CM;

  return roundToTenth(
    clampRange(rawDistanceCm, MIN_SCREEN_DISTANCE_CM, MAX_SCREEN_DISTANCE_CM),
  );
};

export const createEmptyHysteresisFlags = (): PostureHysteresisFlags => ({
  earToShoulderExpansion: false,
  headTilt: false,
  shoulderTilt: false,
  shoulderWidthExpansion: false,
  slouch: false,
});

export const clonePostureThresholds = (
  thresholds: PostureThresholds,
): PostureThresholds => ({
  earToShoulderExpansion: { ...thresholds.earToShoulderExpansion },
  headTiltDeg: { ...thresholds.headTiltDeg },
  shoulderTiltDeg: { ...thresholds.shoulderTiltDeg },
  shoulderWidthExpansion: { ...thresholds.shoulderWidthExpansion },
  slouchDrop: { ...thresholds.slouchDrop },
});

export const getPostureThresholds = (
  sensitivity: PostureSensitivity,
): PostureThresholds =>
  clonePostureThresholds(POSTURE_SENSITIVITY_PRESETS[sensitivity]);

const evaluateHysteresisBand = (
  value: null | number,
  band: HysteresisBand,
  wasActive: boolean,
): boolean => {
  if (value === null || !Number.isFinite(value)) {
    return false;
  }
  return wasActive ? value >= band.exit : value >= band.enter;
};

export const evaluatePostureHysteresis = (
  metrics: PostureMetrics,
  baseline: PostureBaseline,
  thresholds: PostureThresholds,
  previousActive: PostureHysteresisFlags = createEmptyHysteresisFlags(),
): PostureHysteresisEvaluation => {
  const deviations = computePostureDeviations(metrics, baseline);

  const activeFlags: PostureHysteresisFlags = {
    earToShoulderExpansion: evaluateHysteresisBand(
      deviations.earToShoulderExpansion,
      thresholds.earToShoulderExpansion,
      previousActive.earToShoulderExpansion,
    ),
    headTilt: evaluateHysteresisBand(
      deviations.headTiltDeltaDeg,
      thresholds.headTiltDeg,
      previousActive.headTilt,
    ),
    shoulderTilt: evaluateHysteresisBand(
      deviations.shoulderTiltDeltaDeg,
      thresholds.shoulderTiltDeg,
      previousActive.shoulderTilt,
    ),
    shoulderWidthExpansion: evaluateHysteresisBand(
      deviations.shoulderWidthExpansion,
      thresholds.shoulderWidthExpansion,
      previousActive.shoulderWidthExpansion,
    ),
    slouch: evaluateHysteresisBand(
      deviations.slouchDropRatio,
      thresholds.slouchDrop,
      previousActive.slouch,
    ),
  };

  const activeViolations: PostureViolationReason[] = [];
  if (activeFlags.slouch) {
    activeViolations.push('slouch');
  }
  if (
    activeFlags.earToShoulderExpansion ||
    activeFlags.shoulderWidthExpansion
  ) {
    activeViolations.push('forward-head');
  }
  if (activeFlags.headTilt) {
    activeViolations.push('head-tilt');
  }
  if (activeFlags.shoulderTilt) {
    activeViolations.push('shoulder-tilt');
  }

  return {
    activeFlags,
    activeViolations,
    deviations,
  };
};

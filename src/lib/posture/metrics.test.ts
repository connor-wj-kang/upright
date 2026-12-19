// @vitest-environment node
import { describe, expect, it } from 'vitest';

import {
  computeCanonicalRollAngleDeg,
  computePostureDeviations,
  computePostureMetrics,
  createEmptyHysteresisFlags,
  DEFAULT_CALIBRATED_SCREEN_DISTANCE_CM,
  DEFAULT_NEUTRAL_CERVICAL_LEAN_DEG,
  estimateCervicalLeanDeg,
  estimateScreenDistanceCm,
  evaluatePostureHysteresis,
  extractTrackedLandmarks,
  getPostureThresholds,
  hasAnyTrackedLandmark,
  isLandmarkVisible,
  MAX_CERVICAL_LEAN_DEG,
  MAX_SCREEN_DISTANCE_CM,
  MIN_CERVICAL_LEAN_DEG,
  MIN_SCREEN_DISTANCE_CM,
} from './metrics';
import {
  type NormalizedLandmark,
  POSE_LANDMARK_INDEX,
  POSTURE_SENSITIVITY_PRESETS,
  type PostureBaseline,
  type PostureMetrics,
  type TrackedLandmarks,
} from './types';

const createTrackedPose = (
  overrides: Partial<TrackedLandmarks> = {},
): TrackedLandmarks => ({
  leftEar: { visibility: 0.95, x: 0.6, y: 0.3 },
  leftShoulder: { visibility: 0.95, x: 0.7, y: 0.7 },
  nose: { visibility: 0.95, x: 0.5, y: 0.35 },
  rightEar: { visibility: 0.95, x: 0.4, y: 0.3 },
  rightShoulder: { visibility: 0.95, x: 0.3, y: 0.7 },
  ...overrides,
});

const createBaseline = (
  overrides: Partial<PostureBaseline> = {},
): PostureBaseline => ({
  calibratedAtMs: 3000,
  earToShoulderRatio: 0.5,
  headTiltDeg: 0,
  sampleCount: 15,
  shoulderTiltDeg: 0,
  shoulderWidth: 128,
  slouchRatio: 0.65625,
  ...overrides,
});

const createMetrics = (
  overrides: Partial<PostureMetrics> = {},
): PostureMetrics => ({
  earToShoulderRatio: 0.5,
  earWidth: 64,
  hasEars: true,
  headTiltDeg: 0,
  shoulderMidX: 160,
  shoulderMidY: 168,
  shoulderTiltDeg: 0,
  shoulderWidth: 128,
  slouchRatio: 0.65625,
  ...overrides,
});

describe('landmark visibility and extraction', () => {
  it('checks finite coordinates and minimum visibility threshold', () => {
    expect(isLandmarkVisible(undefined)).toBe(false);
    expect(isLandmarkVisible({ x: 0.5, y: 0.5 })).toBe(false);
    expect(isLandmarkVisible({ visibility: 0.49, x: 0.5, y: 0.5 })).toBe(false);
    expect(isLandmarkVisible({ visibility: 0.5, x: 0.5, y: 0.5 })).toBe(true);
    expect(isLandmarkVisible({ visibility: 0.8, x: Number.NaN, y: 0.5 })).toBe(
      false,
    );
    expect(isLandmarkVisible({ visibility: 0.3, x: 0.5, y: 0.5 }, 0.25)).toBe(
      true,
    );
  });

  it('extracts the 5 tracked landmarks and reports presence helper', () => {
    const raw: NormalizedLandmark[] = Array.from({ length: 13 }, () => ({
      visibility: 0,
      x: 0,
      y: 0,
    }));
    raw[POSE_LANDMARK_INDEX.NOSE] = { visibility: 0.9, x: 0.5, y: 0.3 };
    raw[POSE_LANDMARK_INDEX.LEFT_SHOULDER] = {
      visibility: 0.85,
      x: 0.7,
      y: 0.7,
    };
    raw[POSE_LANDMARK_INDEX.RIGHT_SHOULDER] = {
      visibility: 0.4,
      x: 0.3,
      y: 0.7,
    };

    const extracted = extractTrackedLandmarks(raw);
    expect(extracted.nose).toEqual({ visibility: 0.9, x: 0.5, y: 0.3 });
    expect(extracted.leftShoulder).toEqual({
      visibility: 0.85,
      x: 0.7,
      y: 0.7,
    });
    expect(extracted.rightShoulder).toBeNull();
    expect(extracted.leftEar).toBeNull();
    expect(extracted.rightEar).toBeNull();
    expect(hasAnyTrackedLandmark(extracted)).toBe(true);

    expect(hasAnyTrackedLandmark(extractTrackedLandmarks(null))).toBe(false);
  });
});

describe('computeCanonicalRollAngleDeg', () => {
  it('returns 0 degrees for both mirrored and non-mirrored horizontal pairs without ±180 flip', () => {
    expect(
      computeCanonicalRollAngleDeg({ x: 200, y: 160 }, { x: 120, y: 160 }),
    ).toBe(0);
    expect(
      computeCanonicalRollAngleDeg({ x: 120, y: 160 }, { x: 200, y: 160 }),
    ).toBe(0);
  });

  it('is order-invariant and mirrors smoothly around 0 degrees in (-90, +90)', () => {
    const nonMirrored = computeCanonicalRollAngleDeg(
      { x: 200, y: 180 },
      { x: 120, y: 160 },
    );
    const swapped = computeCanonicalRollAngleDeg(
      { x: 120, y: 160 },
      { x: 200, y: 180 },
    );
    const mirrored = computeCanonicalRollAngleDeg(
      { x: 120, y: 180 },
      { x: 200, y: 160 },
    );

    expect(nonMirrored).toBeCloseTo(14.0362, 3);
    expect(swapped).toBeCloseTo(nonMirrored, 10);
    expect(mirrored).toBeCloseTo(-nonMirrored, 10);
    expect(Math.abs(nonMirrored)).toBeLessThan(90);
  });
});

describe('computePostureMetrics', () => {
  it('converts normalized coordinates to isotropic pixels before distances and angles', () => {
    const pose = createTrackedPose({
      leftEar: { visibility: 0.9, x: 0.575, y: 0.4 },
      leftShoulder: { visibility: 0.9, x: 0.65, y: 0.7 },
      nose: { visibility: 0.9, x: 0.5, y: 0.35 },
      rightEar: { visibility: 0.9, x: 0.5, y: 0.3 },
      rightShoulder: { visibility: 0.9, x: 0.35, y: 0.7 },
    });

    const metrics = computePostureMetrics(pose);
    expect(metrics).not.toBeNull();
    expect(metrics?.shoulderWidth).toBeCloseTo(0.3 * 320, 6);
    expect(metrics?.shoulderMidX).toBeCloseTo(160, 6);
    expect(metrics?.shoulderMidY).toBeCloseTo(0.7 * 240, 6);
    expect(metrics?.slouchRatio).toBeCloseTo((168 - 84) / 96, 6);
    expect(metrics?.earWidth).toBeCloseTo(Math.hypot(24, 24), 6);
    expect(metrics?.headTiltDeg).toBeCloseTo(45, 6);
    expect(metrics?.shoulderTiltDeg).toBe(0);
    expect(metrics?.hasEars).toBe(true);
  });

  it('respects custom frame dimensions', () => {
    const pose = createTrackedPose({
      leftEar: { visibility: 0.9, x: 0.6, y: 0.4 },
      rightEar: { visibility: 0.9, x: 0.5, y: 0.3 },
    });

    const metrics = computePostureMetrics(pose, {
      frameHeight: 360,
      frameWidth: 640,
    });
    expect(metrics?.headTiltDeg).toBeCloseTo(
      (Math.atan2(36, 64) * 180) / Math.PI,
      6,
    );
    expect(metrics?.shoulderWidth).toBeCloseTo(0.4 * 640, 6);
  });

  it('returns null when any core landmark is missing or shoulder width is below epsilon', () => {
    expect(computePostureMetrics(createTrackedPose({ nose: null }))).toBeNull();
    expect(
      computePostureMetrics(createTrackedPose({ leftShoulder: null })),
    ).toBeNull();
    expect(
      computePostureMetrics(createTrackedPose({ rightShoulder: null })),
    ).toBeNull();

    const collapsedShoulders = createTrackedPose({
      leftShoulder: { visibility: 0.95, x: 0.5002, y: 0.7 },
      rightShoulder: { visibility: 0.95, x: 0.5, y: 0.7 },
    });
    expect(computePostureMetrics(collapsedShoulders)).toBeNull();
  });

  it('degrades gracefully when one or both ears are occluded', () => {
    const metrics = computePostureMetrics(createTrackedPose({ leftEar: null }));
    expect(metrics).not.toBeNull();
    expect(metrics?.hasEars).toBe(false);
    expect(metrics?.earWidth).toBeNull();
    expect(metrics?.earToShoulderRatio).toBeNull();
    expect(metrics?.headTiltDeg).toBeNull();
    expect(metrics?.shoulderWidth).toBeCloseTo(128, 6);
    expect(metrics?.slouchRatio).toBeCloseTo((168 - 84) / 128, 6);
  });
});

describe('computePostureDeviations and evaluatePostureHysteresis', () => {
  it('computes normalized deviations and handles null ear metrics', () => {
    const baseline = createBaseline({
      earToShoulderRatio: 0.5,
      headTiltDeg: 2,
      shoulderTiltDeg: -1,
      shoulderWidth: 100,
      slouchRatio: 0.8,
    });
    const current = createMetrics({
      earToShoulderRatio: 0.6,
      headTiltDeg: 14,
      shoulderTiltDeg: 8,
      shoulderWidth: 120,
      slouchRatio: 0.64,
    });

    const deviations = computePostureDeviations(current, baseline);
    expect(deviations.slouchDropRatio).toBeCloseTo(0.2, 6);
    expect(deviations.earToShoulderExpansion).toBeCloseTo(0.2, 6);
    expect(deviations.shoulderWidthExpansion).toBeCloseTo(0.2, 6);
    expect(deviations.headTiltDeltaDeg).toBeCloseTo(12, 6);
    expect(deviations.shoulderTiltDeltaDeg).toBeCloseTo(9, 6);

    const noEarDeviations = computePostureDeviations(
      createMetrics({
        earToShoulderRatio: null,
        earWidth: null,
        hasEars: false,
        headTiltDeg: null,
      }),
      baseline,
    );
    expect(noEarDeviations.earToShoulderExpansion).toBeNull();
    expect(noEarDeviations.headTiltDeltaDeg).toBeNull();
  });

  it('orders strict < balanced < relaxed presets with exit < enter for every band', () => {
    const strict = getPostureThresholds('strict');
    const balanced = getPostureThresholds('balanced');
    const relaxed = getPostureThresholds('relaxed');

    const keys = [
      'slouchDrop',
      'earToShoulderExpansion',
      'shoulderWidthExpansion',
      'headTiltDeg',
      'shoulderTiltDeg',
    ] as const;

    for (const key of keys) {
      expect(strict[key].exit).toBeLessThan(strict[key].enter);
      expect(balanced[key].exit).toBeLessThan(balanced[key].enter);
      expect(relaxed[key].exit).toBeLessThan(relaxed[key].enter);
      expect(strict[key].enter).toBeLessThan(balanced[key].enter);
      expect(balanced[key].enter).toBeLessThan(relaxed[key].enter);
    }

    strict.slouchDrop.enter = 0.99;
    expect(POSTURE_SENSITIVITY_PRESETS.strict.slouchDrop.enter).toBe(0.1);
  });

  it('applies per-metric enter and exit hysteresis bands', () => {
    const baseline = createBaseline({ slouchRatio: 1 });
    const thresholds = POSTURE_SENSITIVITY_PRESETS.balanced;

    const belowEnter = evaluatePostureHysteresis(
      createMetrics({ slouchRatio: 0.87 }),
      baseline,
      thresholds,
      createEmptyHysteresisFlags(),
    );
    expect(belowEnter.activeViolations).toEqual([]);

    const entered = evaluatePostureHysteresis(
      createMetrics({ slouchRatio: 0.84 }),
      baseline,
      thresholds,
      belowEnter.activeFlags,
    );
    expect(entered.activeViolations).toEqual(['slouch']);
    expect(entered.activeFlags.slouch).toBe(true);

    const insideBand = evaluatePostureHysteresis(
      createMetrics({ slouchRatio: 0.88 }),
      baseline,
      thresholds,
      entered.activeFlags,
    );
    expect(insideBand.activeViolations).toEqual(['slouch']);
    expect(insideBand.activeFlags.slouch).toBe(true);

    const belowExit = evaluatePostureHysteresis(
      createMetrics({ slouchRatio: 0.91 }),
      baseline,
      thresholds,
      insideBand.activeFlags,
    );
    expect(belowExit.activeViolations).toEqual([]);
    expect(belowExit.activeFlags.slouch).toBe(false);
  });

  it('triggers forward-head via either sub-signal and clears only when both exit', () => {
    const baseline = createBaseline({
      earToShoulderRatio: 0.5,
      shoulderWidth: 100,
    });
    const thresholds = POSTURE_SENSITIVITY_PRESETS.balanced;

    const neckCraneOnly = evaluatePostureHysteresis(
      createMetrics({ earToShoulderRatio: 0.58, shoulderWidth: 102 }),
      baseline,
      thresholds,
    );
    expect(neckCraneOnly.activeViolations).toEqual(['forward-head']);
    expect(neckCraneOnly.activeFlags.earToShoulderExpansion).toBe(true);
    expect(neckCraneOnly.activeFlags.shoulderWidthExpansion).toBe(false);

    const torsoLeanWithoutEars = evaluatePostureHysteresis(
      createMetrics({
        earToShoulderRatio: null,
        earWidth: null,
        hasEars: false,
        headTiltDeg: null,
        shoulderWidth: 119,
      }),
      baseline,
      thresholds,
    );
    expect(torsoLeanWithoutEars.activeViolations).toEqual(['forward-head']);
    expect(torsoLeanWithoutEars.activeFlags.earToShoulderExpansion).toBe(false);
    expect(torsoLeanWithoutEars.activeFlags.shoulderWidthExpansion).toBe(true);

    const bothActive = evaluatePostureHysteresis(
      createMetrics({ earToShoulderRatio: 0.59, shoulderWidth: 120 }),
      baseline,
      thresholds,
    );
    expect(bothActive.activeFlags.earToShoulderExpansion).toBe(true);
    expect(bothActive.activeFlags.shoulderWidthExpansion).toBe(true);

    const onlyEarCleared = evaluatePostureHysteresis(
      createMetrics({ earToShoulderRatio: 0.52, shoulderWidth: 114 }),
      baseline,
      thresholds,
      bothActive.activeFlags,
    );
    expect(onlyEarCleared.activeFlags.earToShoulderExpansion).toBe(false);
    expect(onlyEarCleared.activeFlags.shoulderWidthExpansion).toBe(true);
    expect(onlyEarCleared.activeViolations).toEqual(['forward-head']);

    const bothCleared = evaluatePostureHysteresis(
      createMetrics({ earToShoulderRatio: 0.52, shoulderWidth: 110 }),
      baseline,
      thresholds,
      onlyEarCleared.activeFlags,
    );
    expect(bothCleared.activeViolations).toEqual([]);
  });

  it('clears ear-dependent violations when ears become unavailable', () => {
    const baseline = createBaseline({
      earToShoulderRatio: 0.5,
      headTiltDeg: 0,
      shoulderTiltDeg: 0,
    });
    const thresholds = POSTURE_SENSITIVITY_PRESETS.balanced;

    const activeAll = evaluatePostureHysteresis(
      createMetrics({
        earToShoulderRatio: 0.6,
        headTiltDeg: 13,
        shoulderTiltDeg: 10,
      }),
      baseline,
      thresholds,
    );
    expect(activeAll.activeViolations).toEqual([
      'forward-head',
      'head-tilt',
      'shoulder-tilt',
    ]);

    const earsLost = evaluatePostureHysteresis(
      createMetrics({
        earToShoulderRatio: null,
        earWidth: null,
        hasEars: false,
        headTiltDeg: null,
        shoulderTiltDeg: 10,
      }),
      baseline,
      thresholds,
      activeAll.activeFlags,
    );
    expect(earsLost.activeFlags.earToShoulderExpansion).toBe(false);
    expect(earsLost.activeFlags.headTilt).toBe(false);
    expect(earsLost.activeFlags.shoulderTilt).toBe(true);
    expect(earsLost.activeViolations).toEqual(['shoulder-tilt']);
  });
});

describe('estimateCervicalLeanDeg and estimateScreenDistanceCm', () => {
  it('anchors neutral cervical lean at 12° and scales smoothly within 0..45°', () => {
    expect(estimateCervicalLeanDeg(null)).toBeNull();

    const neutral = estimateCervicalLeanDeg({
      earToShoulderExpansion: 0,
      headTiltDeltaDeg: 0,
      shoulderTiltDeltaDeg: 0,
      shoulderWidthExpansion: 0,
      slouchDropRatio: 0,
    });
    expect(neutral).toBe(DEFAULT_NEUTRAL_CERVICAL_LEAN_DEG);

    const mildForward = estimateCervicalLeanDeg({
      earToShoulderExpansion: 0.15,
      headTiltDeltaDeg: 0,
      shoulderTiltDeltaDeg: 0,
      shoulderWidthExpansion: 0.1,
      slouchDropRatio: 0.12,
    });
    const heavySlouch = estimateCervicalLeanDeg({
      earToShoulderExpansion: 0.25,
      headTiltDeltaDeg: 0,
      shoulderTiltDeltaDeg: 0,
      shoulderWidthExpansion: 0.2,
      slouchDropRatio: 0.25,
    });
    expect(mildForward).not.toBeNull();
    expect(heavySlouch).not.toBeNull();
    expect(mildForward!).toBeGreaterThan(DEFAULT_NEUTRAL_CERVICAL_LEAN_DEG);
    expect(heavySlouch!).toBeGreaterThan(mildForward!);

    const occludedEars = estimateCervicalLeanDeg({
      earToShoulderExpansion: null,
      headTiltDeltaDeg: null,
      shoulderTiltDeltaDeg: 0,
      shoulderWidthExpansion: 0.2,
      slouchDropRatio: 0.1,
    });
    expect(occludedEars).toBeCloseTo(26, 1);

    expect(
      estimateCervicalLeanDeg({
        earToShoulderExpansion: 1.5,
        headTiltDeltaDeg: 0,
        shoulderTiltDeltaDeg: 0,
        shoulderWidthExpansion: 1.2,
        slouchDropRatio: 1.0,
      }),
    ).toBe(MAX_CERVICAL_LEAN_DEG);

    expect(
      estimateCervicalLeanDeg({
        earToShoulderExpansion: -0.5,
        headTiltDeltaDeg: 0,
        shoulderTiltDeltaDeg: 0,
        shoulderWidthExpansion: -0.5,
        slouchDropRatio: -0.5,
      }),
    ).toBe(MIN_CERVICAL_LEAN_DEG);
  });

  it('estimates screen distance from calibrated shoulder width ratio and clamps to 35..95 cm', () => {
    const baseline = createBaseline({ shoulderWidth: 120 });

    expect(estimateScreenDistanceCm(null, baseline)).toBeNull();
    expect(estimateScreenDistanceCm(createMetrics(), null)).toBeNull();
    expect(
      estimateScreenDistanceCm(createMetrics({ shoulderWidth: 0 }), baseline),
    ).toBeNull();

    expect(
      estimateScreenDistanceCm(createMetrics({ shoulderWidth: 120 }), baseline),
    ).toBe(DEFAULT_CALIBRATED_SCREEN_DISTANCE_CM);

    expect(
      estimateScreenDistanceCm(createMetrics({ shoulderWidth: 150 }), baseline),
    ).toBe(48);

    expect(
      estimateScreenDistanceCm(createMetrics({ shoulderWidth: 250 }), baseline),
    ).toBe(MIN_SCREEN_DISTANCE_CM);

    expect(
      estimateScreenDistanceCm(createMetrics({ shoulderWidth: 60 }), baseline),
    ).toBe(MAX_SCREEN_DISTANCE_CM);
  });
});

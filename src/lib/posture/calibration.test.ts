// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { computeMedian, createBaselineCalibrator } from './calibration';
import { type PostureMetrics } from './types';

const createSample = (
  overrides: Partial<PostureMetrics> = {},
): PostureMetrics => ({
  earToShoulderRatio: 0.5,
  earWidth: 60,
  hasEars: true,
  headTiltDeg: 1,
  shoulderMidX: 160,
  shoulderMidY: 168,
  shoulderTiltDeg: -0.5,
  shoulderWidth: 120,
  slouchRatio: 0.7,
  ...overrides,
});

describe('computeMedian', () => {
  it('computes exact medians for odd, even, unsorted, and empty arrays', () => {
    expect(computeMedian([])).toBeNull();
    expect(computeMedian([42])).toBe(42);
    expect(computeMedian([9, 1, 5])).toBe(5);
    expect(computeMedian([10, 2, 8, 4])).toBe(6);
    expect(computeMedian([-0, 0])).toBe(0);
  });
});

describe('createBaselineCalibrator', () => {
  it('completes after 3 seconds of continuous valid samples using medians', () => {
    const calibrator = createBaselineCalibrator();
    calibrator.start(1000);
    expect(calibrator.isActive()).toBe(true);

    let result = calibrator.pushSample(
      createSample({ slouchRatio: 2.5 }),
      1000,
    );
    expect(result.status).toBe('in-progress');
    expect(result.progress).toBe(0);

    for (let step = 1; step < 15; step += 1) {
      const nowMs = 1000 + step * 200;
      result = calibrator.pushSample(
        createSample({
          earToShoulderRatio: 0.5 + (step % 3) * 0.01,
          headTiltDeg: 2,
          shoulderTiltDeg: 1,
          shoulderWidth: 120 + step * 0.1,
          slouchRatio: 0.7,
        }),
        nowMs,
      );
      expect(result.status).toBe('in-progress');
    }

    const completed = calibrator.pushSample(
      createSample({ slouchRatio: 0.1 }),
      4000,
    );
    expect(completed.status).toBe('complete');
    if (completed.status !== 'complete') {
      throw new Error('Expected calibration to complete');
    }

    expect(completed.progress).toBe(1);
    expect(completed.sampleCount).toBe(16);
    expect(completed.baseline.slouchRatio).toBeCloseTo(0.7, 6);
    expect(completed.baseline.headTiltDeg).toBe(2);
    expect(completed.baseline.shoulderTiltDeg).toBe(1);
    expect(completed.baseline.calibratedAtMs).toBe(4000);
    expect(calibrator.isActive()).toBe(false);
  });

  it('requires minCalibrationSamples even if 3 seconds elapsed with too few frames', () => {
    const calibrator = createBaselineCalibrator({
      calibrationDurationMs: 3000,
      minCalibrationSamples: 5,
    });
    calibrator.start(0);

    expect(calibrator.pushSample(createSample(), 0).status).toBe('in-progress');
    const second = calibrator.pushSample(createSample(), 3000);
    expect(second.status).toBe('in-progress');
    expect(second.progress).toBeCloseTo(2 / 5, 6);

    calibrator.pushSample(createSample(), 3200);
    calibrator.pushSample(createSample(), 3400);
    const fifth = calibrator.pushSample(createSample(), 3600);
    expect(fifth.status).toBe('complete');
  });

  it('resets continuous samples on visibility loss while overall timeout keeps ticking', () => {
    const calibrator = createBaselineCalibrator({
      calibrationDurationMs: 3000,
      calibrationTimeoutMs: 10_000,
      minCalibrationSamples: 5,
    });
    calibrator.start(0);

    for (let t = 0; t <= 1200; t += 200) {
      calibrator.pushSample(createSample({ slouchRatio: 0.4 }), t);
    }
    expect(calibrator.getSampleCount()).toBe(7);

    const dropped = calibrator.pushSample(null, 1400);
    expect(dropped).toEqual({
      elapsedMs: 1400,
      progress: 0,
      sampleCount: 0,
      status: 'in-progress',
      wasReset: true,
    });
    expect(calibrator.getSampleCount()).toBe(0);

    let last = dropped;
    for (let t = 2000; t <= 5000; t += 200) {
      last = calibrator.pushSample(createSample({ slouchRatio: 0.85 }), t);
    }
    expect(last.status).toBe('complete');
    if (last.status === 'complete') {
      expect(last.baseline.slouchRatio).toBeCloseTo(0.85, 6);
      expect(last.sampleCount).toBe(16);
    }
  });

  it('fails with timeout when user never achieves a continuous 3s window within 10s', () => {
    const calibrator = createBaselineCalibrator({
      calibrationDurationMs: 3000,
      calibrationTimeoutMs: 10_000,
    });
    calibrator.start(0);

    expect(calibrator.pushSample(null, 5000).status).toBe('in-progress');
    const timedOutEmpty = calibrator.pushSample(null, 10_000);
    expect(timedOutEmpty).toEqual({
      elapsedMs: 10_000,
      progress: 0,
      reason: 'timeout',
      sampleCount: 0,
      status: 'failed',
    });

    calibrator.start(0);
    for (let t = 8000; t <= 9800; t += 200) {
      calibrator.pushSample(createSample(), t);
    }
    const timedOutPartial = calibrator.pushSample(createSample(), 10_000);
    expect(timedOutPartial.status).toBe('failed');
    if (timedOutPartial.status === 'failed') {
      expect(timedOutPartial.reason).toBe('timeout');
    }
  });

  it('succeeds when the continuous 3s window completes right at the timeout boundary', () => {
    const calibrator = createBaselineCalibrator({
      calibrationDurationMs: 3000,
      calibrationTimeoutMs: 10_000,
      minCalibrationSamples: 5,
    });
    calibrator.start(0);

    let result = calibrator.pushSample(null, 6800);
    for (let t = 7000; t <= 10_000; t += 200) {
      result = calibrator.pushSample(createSample(), t);
    }
    expect(result.status).toBe('complete');
  });

  it('includes ear medians only when at least 50% of calibration samples have valid ears', () => {
    const calibrator = createBaselineCalibrator({
      calibrationDurationMs: 800,
      minCalibrationSamples: 5,
    });

    calibrator.start(0);
    const withMajorityEars = [
      createSample({ earToShoulderRatio: 0.48, headTiltDeg: -1 }),
      createSample({ earToShoulderRatio: 0.52, headTiltDeg: 3 }),
      createSample({ earToShoulderRatio: 0.5, headTiltDeg: 1 }),
      createSample({
        earToShoulderRatio: null,
        earWidth: null,
        hasEars: false,
        headTiltDeg: null,
      }),
      createSample({
        earToShoulderRatio: null,
        earWidth: null,
        hasEars: false,
        headTiltDeg: null,
      }),
    ];
    let result = calibrator.pushSample(withMajorityEars[0] ?? null, 0);
    for (let i = 1; i < withMajorityEars.length; i += 1) {
      result = calibrator.pushSample(withMajorityEars[i] ?? null, i * 200);
    }
    expect(result.status).toBe('complete');
    if (result.status === 'complete') {
      expect(result.baseline.earToShoulderRatio).toBe(0.5);
      expect(result.baseline.headTiltDeg).toBe(1);
    }

    calibrator.start(0);
    const withMinorityEars = [
      createSample({ earToShoulderRatio: 0.48, headTiltDeg: -1 }),
      createSample({ earToShoulderRatio: 0.52, headTiltDeg: 3 }),
      createSample({
        earToShoulderRatio: null,
        earWidth: null,
        hasEars: false,
        headTiltDeg: null,
      }),
      createSample({
        earToShoulderRatio: null,
        earWidth: null,
        hasEars: false,
        headTiltDeg: null,
      }),
      createSample({
        earToShoulderRatio: null,
        earWidth: null,
        hasEars: false,
        headTiltDeg: null,
      }),
    ];
    result = calibrator.pushSample(withMinorityEars[0] ?? null, 0);
    for (let i = 1; i < withMinorityEars.length; i += 1) {
      result = calibrator.pushSample(withMinorityEars[i] ?? null, i * 200);
    }
    expect(result.status).toBe('complete');
    if (result.status === 'complete') {
      expect(result.baseline.earToShoulderRatio).toBeNull();
      expect(result.baseline.headTiltDeg).toBeNull();
    }
  });

  it('supports updateConfig and reset cleanly', () => {
    const calibrator = createBaselineCalibrator();
    calibrator.updateConfig({
      calibrationDurationMs: 400,
      calibrationTimeoutMs: 2000,
      minCalibrationSamples: 3,
    });
    calibrator.start(0);
    calibrator.pushSample(createSample(), 0);
    calibrator.pushSample(createSample(), 200);
    expect(calibrator.getProgress()).toBeCloseTo(0.5, 6);

    calibrator.reset();
    expect(calibrator.isActive()).toBe(false);
    expect(calibrator.getProgress()).toBe(0);
    expect(calibrator.getSampleCount()).toBe(0);
  });
});

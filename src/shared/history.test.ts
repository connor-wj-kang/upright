// @vitest-environment node
import { describe, expect, it } from 'vitest';

import {
  dailyBreakRecordSchema,
  defaultPostureHistory,
  defaultTrayState,
  edgeGlowStateSchema,
  formatLocalDateKey,
  getHourStartMs,
  HOUR_MS,
  hourlyPostureBucketSchema,
  logBreakInputSchema,
  POSTURE_STATES,
  postureHistoryDataSchema,
  postureHistorySampleInputSchema,
  postureStateSchema,
  TRAY_ACTION_TYPES,
  TRAY_ALLOWED_ROUTES,
  trayActionSchema,
  trayNavigatePayloadSchema,
  trayStatePayloadSchema,
} from './history';

describe('shared history and tray schemas', () => {
  it('validates hourly buckets, break records, and full history payload', () => {
    expect(postureHistoryDataSchema.parse(defaultPostureHistory)).toEqual(
      defaultPostureHistory,
    );

    const bucket = hourlyPostureBucketSchema.parse({
      avgDistanceCm: 61.5,
      avgLeanDeg: 13.2,
      badMs: 12_000,
      hourStartMs: 1_760_000_400_000,
      idleMs: 30_000,
      sampleCount: 4,
      uprightMs: 1_200_000,
      warningMs: 18_000,
    });
    expect(bucket.avgDistanceCm).toBe(61.5);

    const nullMetricsBucket = hourlyPostureBucketSchema.parse({
      avgDistanceCm: null,
      avgLeanDeg: null,
      badMs: 0,
      hourStartMs: 0,
      idleMs: 0,
      sampleCount: 0,
      uprightMs: 0,
      warningMs: 0,
    });
    expect(nullMetricsBucket.avgLeanDeg).toBeNull();

    const breakRecord = dailyBreakRecordSchema.parse({
      completedCount: 3,
      dateKey: '2026-12-19',
      goalCount: 8,
    });
    expect(breakRecord.completedCount).toBe(3);

    expect(
      postureHistoryDataSchema.parse({
        breaks: [breakRecord],
        buckets: [bucket],
      }),
    ).toEqual({
      breaks: [breakRecord],
      buckets: [bucket],
    });
  });

  it('rejects malformed history samples and break inputs', () => {
    expect(
      postureHistorySampleInputSchema.safeParse({
        badMs: 0,
        distanceCm: 58,
        hourStartMs: HOUR_MS * 100,
        idleMs: 0,
        leanDeg: 14,
        uprightMs: 15_000,
        warningMs: 0,
      }).success,
    ).toBe(true);

    for (const invalidSample of [
      {
        badMs: -1,
        distanceCm: 60,
        hourStartMs: HOUR_MS,
        idleMs: 0,
        leanDeg: 12,
        uprightMs: 1000,
        warningMs: 0,
      },
      {
        badMs: 0,
        distanceCm: 350,
        hourStartMs: HOUR_MS,
        idleMs: 0,
        leanDeg: 12,
        uprightMs: 1000,
        warningMs: 0,
      },
      {
        badMs: 0,
        distanceCm: 60,
        hourStartMs: HOUR_MS,
        idleMs: 0,
        leanDeg: 95,
        uprightMs: 1000,
        warningMs: 0,
      },
      {
        badMs: 0,
        distanceCm: 60,
        hourStartMs: 123.4,
        idleMs: 0,
        leanDeg: 12,
        uprightMs: 1000,
        warningMs: 0,
      },
    ]) {
      expect(
        postureHistorySampleInputSchema.safeParse(invalidSample).success,
      ).toBe(false);
    }

    expect(logBreakInputSchema.parse({})).toEqual({});
    expect(
      logBreakInputSchema.parse({
        action: 'reset',
        dateKey: '2026-12-19',
        goalCount: 6,
      }),
    ).toEqual({
      action: 'reset',
      dateKey: '2026-12-19',
      goalCount: 6,
    });
    expect(logBreakInputSchema.safeParse({ action: 'delete' }).success).toBe(
      false,
    );
    expect(
      logBreakInputSchema.safeParse({ dateKey: '12/19/2026' }).success,
    ).toBe(false);
    expect(logBreakInputSchema.safeParse({ goalCount: 0 }).success).toBe(false);
  });

  it('validates tray state, allowlisted tray navigation payloads, posture states, and edge glow', () => {
    for (const state of POSTURE_STATES) {
      expect(postureStateSchema.parse(state)).toBe(state);
    }

    expect(
      trayStatePayloadSchema.parse({
        goalPercent: 64,
        leanDeg: 13.5,
        pausedUntilMs: null,
        state: 'good',
        uprightDurationMs: 7_200_000,
      }),
    ).toEqual({
      goalPercent: 64,
      leanDeg: 13.5,
      pausedUntilMs: null,
      state: 'good',
      uprightDurationMs: 7_200_000,
    });

    expect(
      trayStatePayloadSchema.safeParse({
        goalPercent: 101,
        leanDeg: null,
        pausedUntilMs: null,
        state: 'good',
        uprightDurationMs: 0,
      }).success,
    ).toBe(false);

    for (const route of TRAY_ALLOWED_ROUTES) {
      expect(trayNavigatePayloadSchema.parse({ route })).toEqual({ route });
    }
    expect(
      trayNavigatePayloadSchema.parse({
        route: '/calibration',
        startCalibration: true,
      }),
    ).toEqual({
      route: '/calibration',
      startCalibration: true,
    });
    expect(
      trayNavigatePayloadSchema.safeParse({ route: '/settings' }).success,
    ).toBe(false);
    expect(
      trayNavigatePayloadSchema.safeParse({ route: 'https://example.com' })
        .success,
    ).toBe(false);

    expect(edgeGlowStateSchema.parse(true)).toBe(true);
    expect(edgeGlowStateSchema.safeParse('yes').success).toBe(false);

    expect(trayStatePayloadSchema.parse(defaultTrayState)).toEqual(
      defaultTrayState,
    );
    for (const action of TRAY_ACTION_TYPES) {
      expect(trayActionSchema.parse(action)).toBe(action);
    }
    expect(trayActionSchema.safeParse('unknown-action').success).toBe(false);
  });

  it('computes hour start alignment and local YYYY-MM-DD date keys', () => {
    expect(getHourStartMs(HOUR_MS * 10 + 45_123)).toBe(HOUR_MS * 10);
    expect(getHourStartMs(-500)).toBe(0);

    const localNoon = new Date(2026, 11, 19, 12, 30, 0).getTime();
    expect(formatLocalDateKey(localNoon)).toBe('2026-12-19');
  });
});

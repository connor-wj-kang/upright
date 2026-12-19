import { describe, expect, it } from 'vitest';

import {
  formatLocalDateKey,
  getHourStartMs,
  type HourlyPostureBucket,
  type PostureHistoryData,
} from '@/shared/history';

import {
  type PostureSessionStatsInput,
  selectActivityBars,
  selectAllSamplesTableRows,
  selectCervicalSeries,
  selectRangeSummary,
  selectRecentTrends,
  selectTodayBreaks,
} from './history-selectors';

const makeLocalTime = (
  year: number,
  month: number,
  day: number,
  hour: number,
  minute = 0,
): number => new Date(year, month - 1, day, hour, minute, 0, 0).getTime();

const makeBucket = (
  hourStartMs: number,
  overrides: Partial<HourlyPostureBucket> = {},
): HourlyPostureBucket => ({
  avgDistanceCm: 61,
  avgLeanDeg: 13.5,
  badMs: 0,
  hourStartMs: getHourStartMs(hourStartMs),
  idleMs: 0,
  sampleCount: 10,
  uprightMs: 3_000_000,
  warningMs: 0,
  ...overrides,
});

describe('history-selectors', () => {
  const nowMs = makeLocalTime(2026, 12, 19, 17, 30);

  const emptyHistory: PostureHistoryData = {
    breaks: [],
    buckets: [],
  };

  describe('selectActivityBars', () => {
    it('returns an empty array when no buckets exist in range', () => {
      expect(selectActivityBars(emptyHistory, 'today', nowMs)).toEqual([]);
      expect(selectActivityBars(emptyHistory, 'week', nowMs)).toEqual([]);
      expect(selectActivityBars(emptyHistory, 'month', nowMs)).toEqual([]);
    });

    it('builds sorted hourly bars for today with active threshold highlighting', () => {
      const history: PostureHistoryData = {
        breaks: [],
        buckets: [
          makeBucket(makeLocalTime(2026, 12, 19, 11), {
            badMs: 2_000_000,
            uprightMs: 1_000_000,
          }),
          makeBucket(makeLocalTime(2026, 12, 19, 9), {
            badMs: 300_000,
            uprightMs: 2_700_000,
          }),
          makeBucket(makeLocalTime(2026, 12, 18, 15), {
            uprightMs: 3_600_000,
          }),
        ],
      };

      const bars = selectActivityBars(history, 'today', nowMs, 'en');
      expect(bars).toHaveLength(2);
      expect(bars[0]).toMatchObject({
        active: true,
        minutes: 45,
        uprightPercent: 90,
      });
      expect(bars[1]).toMatchObject({
        active: false,
        minutes: 17,
        uprightPercent: 33,
      });
    });

    it('aggregates 7 daily bars for week and 5 bins for month', () => {
      const history: PostureHistoryData = {
        breaks: [],
        buckets: [
          makeBucket(makeLocalTime(2026, 12, 19, 10), {
            uprightMs: 3_600_000,
          }),
          makeBucket(makeLocalTime(2026, 12, 17, 10), {
            badMs: 1_800_000,
            uprightMs: 1_800_000,
          }),
          makeBucket(makeLocalTime(2026, 11, 25, 10), {
            uprightMs: 3_600_000,
          }),
        ],
      };

      const weekBars = selectActivityBars(history, 'week', nowMs, 'en');
      expect(weekBars).toHaveLength(7);
      expect(weekBars[6]).toMatchObject({
        active: true,
        minutes: 60,
        uprightPercent: 100,
      });
      expect(weekBars[4]).toMatchObject({
        active: false,
        minutes: 30,
        uprightPercent: 50,
      });

      const monthBars = selectActivityBars(history, 'month', nowMs, 'en');
      expect(monthBars).toHaveLength(5);
      expect(monthBars[0]?.minutes).toBe(60);
      expect(monthBars[4]?.minutes).toBe(90);
    });
  });

  describe('selectCervicalSeries', () => {
    it('returns empty array when no lean readings exist in range', () => {
      const history: PostureHistoryData = {
        breaks: [],
        buckets: [
          makeBucket(makeLocalTime(2026, 12, 19, 10), { avgLeanDeg: null }),
        ],
      };

      expect(selectCervicalSeries(history, 'today', nowMs)).toEqual([]);
      expect(selectCervicalSeries(history, 'week', nowMs)).toEqual([]);
      expect(selectCervicalSeries(history, 'month', nowMs)).toEqual([]);
    });

    it('computes weighted averages across today, week, and month without inventing zero days', () => {
      const history: PostureHistoryData = {
        breaks: [],
        buckets: [
          makeBucket(makeLocalTime(2026, 12, 19, 9), {
            avgLeanDeg: 12,
            sampleCount: 10,
          }),
          makeBucket(makeLocalTime(2026, 12, 19, 10), {
            avgLeanDeg: 16,
            sampleCount: 30,
          }),
          makeBucket(makeLocalTime(2026, 12, 15, 10), {
            avgLeanDeg: 14.2,
            sampleCount: 5,
          }),
          makeBucket(makeLocalTime(2026, 12, 10, 10), {
            avgLeanDeg: 15.8,
            sampleCount: 6,
          }),
          makeBucket(makeLocalTime(2026, 11, 22, 10), {
            avgLeanDeg: 18.4,
            sampleCount: 8,
          }),
        ],
      };

      const todaySeries = selectCervicalSeries(history, 'today', nowMs);
      expect(todaySeries).toHaveLength(2);
      expect(todaySeries[0]?.leanDeg).toBe(12);
      expect(todaySeries[1]?.leanDeg).toBe(16);

      const weekSeries = selectCervicalSeries(history, 'week', nowMs);
      expect(weekSeries).toHaveLength(2);
      expect(weekSeries[0]?.leanDeg).toBe(14.2);
      expect(weekSeries[1]?.leanDeg).toBe(15);

      const monthSeries = selectCervicalSeries(history, 'month', nowMs);
      expect(monthSeries).toHaveLength(3);
      expect(monthSeries[0]?.leanDeg).toBe(18.4);
      expect(monthSeries[1]?.leanDeg).toBe(15.8);
      expect(monthSeries[2]?.leanDeg).toBe(14.9);
    });
  });

  describe('selectRangeSummary', () => {
    it('returns null averages and delta when empty, while honoring live session stats', () => {
      const liveStats: PostureSessionStatsInput = {
        badDurationMs: 0,
        goodDurationMs: 1_800_000,
        idleDurationMs: 0,
        warningDurationMs: 0,
      };

      const summary = selectRangeSummary(
        emptyHistory,
        liveStats,
        60,
        'today',
        nowMs,
      );

      expect(summary).toEqual({
        avgDistanceCm: null,
        avgLeanDeg: null,
        goalPercent: 50,
        totalUprightMs: 1_800_000,
        weeklyDeltaPercent: null,
      });
    });

    it('merges persisted history with live session without double counting and computes weekly delta', () => {
      const history: PostureHistoryData = {
        breaks: [],
        buckets: [
          makeBucket(makeLocalTime(2026, 12, 19, 10), {
            avgDistanceCm: 62,
            avgLeanDeg: 13,
            badMs: 100_000,
            sampleCount: 20,
            uprightMs: 900_000,
          }),
          makeBucket(makeLocalTime(2026, 12, 17, 10), {
            avgDistanceCm: 60,
            avgLeanDeg: 14,
            badMs: 100_000,
            sampleCount: 20,
            uprightMs: 900_000,
          }),
          makeBucket(makeLocalTime(2026, 12, 10, 10), {
            avgDistanceCm: 58,
            avgLeanDeg: 16,
            badMs: 300_000,
            sampleCount: 20,
            uprightMs: 700_000,
          }),
        ],
      };

      const liveStats: PostureSessionStatsInput = {
        badDurationMs: 50_000,
        goodDurationMs: 600_000,
        warningDurationMs: 0,
      };

      const todaySummary = selectRangeSummary(
        history,
        liveStats,
        30,
        'today',
        nowMs,
      );
      expect(todaySummary).toEqual({
        avgDistanceCm: 62,
        avgLeanDeg: 13,
        goalPercent: 50,
        totalUprightMs: 900_000,
        weeklyDeltaPercent: 20,
      });

      const weekSummary = selectRangeSummary(history, null, 30, 'week', nowMs);
      expect(weekSummary.totalUprightMs).toBe(1_800_000);
      expect(weekSummary.avgDistanceCm).toBe(61);
      expect(weekSummary.avgLeanDeg).toBe(13.5);
      expect(weekSummary.weeklyDeltaPercent).toBe(20);
      expect(weekSummary.goalPercent).toBe(14);
    });

    it('handles non-positive daily goal minutes cleanly', () => {
      const summary = selectRangeSummary(emptyHistory, null, 0, 'month', nowMs);
      expect(summary.goalPercent).toBe(0);
    });
  });

  describe('selectRecentTrends', () => {
    it('returns empty arrays when last 7 days have no buckets', () => {
      expect(selectRecentTrends(emptyHistory, nowMs)).toEqual({
        flexionDays: [],
        uprightDays: [],
      });
    });

    it('returns 7 daily upright bars and only non-null flexion days', () => {
      const history: PostureHistoryData = {
        breaks: [],
        buckets: [
          makeBucket(makeLocalTime(2026, 12, 18, 10), {
            avgLeanDeg: 14.5,
            badMs: 600_000,
            uprightMs: 2_400_000,
          }),
          makeBucket(makeLocalTime(2026, 12, 19, 10), {
            avgLeanDeg: null,
            badMs: 300_000,
            uprightMs: 2_700_000,
          }),
        ],
      };

      const trends = selectRecentTrends(history, nowMs, 'en');
      expect(trends.uprightDays).toHaveLength(7);
      expect(trends.uprightDays[5]?.uprightPercent).toBe(80);
      expect(trends.uprightDays[6]?.uprightPercent).toBe(90);
      expect(trends.flexionDays).toHaveLength(1);
      expect(trends.flexionDays[0]?.leanDeg).toBe(14.5);
    });
  });

  describe('selectTodayBreaks', () => {
    it('falls back to defaultGoal with 0 completed when today has no break record', () => {
      expect(selectTodayBreaks(emptyHistory, nowMs, 6)).toEqual({
        completedCount: 0,
        goalCount: 6,
        percent: 0,
      });
    });

    it('returns progress clamped to 100% for today record', () => {
      const todayKey = formatLocalDateKey(nowMs);
      const history: PostureHistoryData = {
        breaks: [
          { completedCount: 5, dateKey: todayKey, goalCount: 6 },
          { completedCount: 8, dateKey: '2026-12-18', goalCount: 6 },
        ],
        buckets: [],
      };

      expect(selectTodayBreaks(history, nowMs, 8)).toEqual({
        completedCount: 5,
        goalCount: 6,
        percent: 83,
      });

      const overGoalHistory: PostureHistoryData = {
        breaks: [{ completedCount: 9, dateKey: todayKey, goalCount: 6 }],
        buckets: [],
      };
      expect(selectTodayBreaks(overGoalHistory, nowMs, 6).percent).toBe(100);
    });
  });

  describe('selectAllSamplesTableRows', () => {
    it('sorts hourly rows descending and classifies optimal, elevated, and idle statuses', () => {
      const h1 = makeLocalTime(2026, 12, 19, 9);
      const h2 = makeLocalTime(2026, 12, 19, 10);
      const h3 = makeLocalTime(2026, 12, 19, 11);
      const h4 = makeLocalTime(2026, 12, 19, 12);

      const history: PostureHistoryData = {
        breaks: [],
        buckets: [
          makeBucket(h1, {
            avgDistanceCm: 60.44,
            avgLeanDeg: 12.24,
            badMs: 100_000,
            idleMs: 0,
            uprightMs: 900_000,
          }),
          makeBucket(h3, {
            avgDistanceCm: 54,
            avgLeanDeg: 16.4,
            badMs: 100_000,
            idleMs: 0,
            uprightMs: 900_000,
          }),
          makeBucket(h2, {
            avgDistanceCm: null,
            avgLeanDeg: null,
            badMs: 0,
            idleMs: 1_500_000,
            uprightMs: 500_000,
          }),
          makeBucket(h4, {
            avgDistanceCm: 59,
            avgLeanDeg: 13.8,
            badMs: 500_000,
            idleMs: 0,
            uprightMs: 500_000,
          }),
        ],
      };

      const rows = selectAllSamplesTableRows(history);
      expect(rows.map((row) => row.hourStartMs)).toEqual([
        getHourStartMs(h4),
        getHourStartMs(h3),
        getHourStartMs(h2),
        getHourStartMs(h1),
      ]);
      expect(rows[0]).toMatchObject({
        avgDistanceCm: 59,
        avgLeanDeg: 13.8,
        status: 'elevated',
        uprightPercent: 50,
      });
      expect(rows[1]).toMatchObject({
        avgDistanceCm: 54,
        avgLeanDeg: 16.4,
        status: 'elevated',
        uprightPercent: 90,
      });
      expect(rows[2]).toMatchObject({
        avgDistanceCm: null,
        avgLeanDeg: null,
        status: 'idle',
        uprightPercent: 100,
      });
      expect(rows[3]).toMatchObject({
        avgDistanceCm: 60.4,
        avgLeanDeg: 12.2,
        status: 'optimal',
        uprightPercent: 90,
      });
    });
  });
});

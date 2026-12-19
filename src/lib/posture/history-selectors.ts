import {
  DEFAULT_DAILY_BREAK_GOAL,
  formatLocalDateKey,
  type HourlyPostureBucket,
  type PostureHistoryData,
} from '@/shared/history';

export type ActivityBarPoint = {
  active: boolean;
  label: string;
  minutes: number;
  uprightPercent: number;
};

export type CervicalSeriesPoint = {
  label: string;
  leanDeg: number;
};

export type HistoryRange = 'month' | 'today' | 'week';

export type PostureSessionStatsInput = {
  badDurationMs: number;
  goodDurationMs: number;
  idleDurationMs?: number;
  warningDurationMs: number;
};

export type RangeSummary = {
  avgDistanceCm: null | number;
  avgLeanDeg: null | number;
  goalPercent: number;
  totalUprightMs: number;
  weeklyDeltaPercent: null | number;
};

export type RecentTrendsData = {
  flexionDays: Array<{ label: string; leanDeg: number }>;
  uprightDays: Array<{ label: string; uprightPercent: number }>;
};

export type SampleTableRow = {
  avgDistanceCm: null | number;
  avgLeanDeg: null | number;
  hourStartMs: number;
  status: SampleTableRowStatus;
  uprightPercent: number;
};

export type SampleTableRowStatus = 'elevated' | 'idle' | 'optimal';

export type TodayBreaksSummary = {
  completedCount: number;
  goalCount: number;
  percent: number;
};

const ACTIVE_BAR_THRESHOLD_PERCENT = 75;
const ELEVATED_LEAN_THRESHOLD_DEG = 15;
const ELEVATED_UPRIGHT_THRESHOLD_PERCENT = 70;
const MONTH_BIN_COUNT = 5;
const MONTH_BIN_DAYS = 6;
const MONTH_DAYS = MONTH_BIN_COUNT * MONTH_BIN_DAYS;
const WEEK_DAYS = 7;

const clampPercent = (value: number): number =>
  Math.min(100, Math.max(0, Math.round(value)));

const roundToTenth = (value: number): number => Math.round(value * 10) / 10;

const getLocalDayStartMs = (timestampMs: number): number => {
  const date = new Date(timestampMs);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
};

const addLocalDays = (dayStartMs: number, deltaDays: number): number => {
  const date = new Date(dayStartMs);
  date.setDate(date.getDate() + deltaDays);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
};

const getBucketActiveMs = (bucket: HourlyPostureBucket): number =>
  bucket.uprightMs + bucket.warningMs + bucket.badMs;

const hasBucketActivity = (bucket: HourlyPostureBucket): boolean =>
  getBucketActiveMs(bucket) + bucket.idleMs > 0 || bucket.sampleCount > 0;

const computeUprightPercent = (uprightMs: number, activeMs: number): number =>
  activeMs > 0 ? clampPercent((uprightMs / activeMs) * 100) : 0;

const computeWeightedAverage = (
  buckets: readonly HourlyPostureBucket[],
  pickValue: (bucket: HourlyPostureBucket) => null | number,
): null | number => {
  let weightedSum = 0;
  let totalWeight = 0;

  for (const bucket of buckets) {
    const value = pickValue(bucket);
    if (value === null || !Number.isFinite(value)) {
      continue;
    }
    const weight = bucket.sampleCount > 0 ? bucket.sampleCount : 1;
    weightedSum += value * weight;
    totalWeight += weight;
  }

  if (totalWeight <= 0) {
    return null;
  }
  return roundToTenth(weightedSum / totalWeight);
};

const getRangeWindow = (
  range: HistoryRange,
  nowMs: number,
): { dayCount: number; endMs: number; startMs: number } => {
  const todayStartMs = getLocalDayStartMs(nowMs);
  const endMs = addLocalDays(todayStartMs, 1);

  if (range === 'today') {
    return { dayCount: 1, endMs, startMs: todayStartMs };
  }
  if (range === 'week') {
    return {
      dayCount: WEEK_DAYS,
      endMs,
      startMs: addLocalDays(todayStartMs, -(WEEK_DAYS - 1)),
    };
  }
  return {
    dayCount: MONTH_DAYS,
    endMs,
    startMs: addLocalDays(todayStartMs, -(MONTH_DAYS - 1)),
  };
};

const filterBucketsInWindow = (
  buckets: readonly HourlyPostureBucket[],
  startMs: number,
  endMs: number,
): HourlyPostureBucket[] =>
  buckets
    .filter(
      (bucket) => bucket.hourStartMs >= startMs && bucket.hourStartMs < endMs,
    )
    .sort((left, right) => left.hourStartMs - right.hourStartMs);

const formatHourLabel = (timestampMs: number, locale: string): string =>
  new Intl.DateTimeFormat(locale, { hour: 'numeric' }).format(
    new Date(timestampMs),
  );

const formatWeekdayLabel = (timestampMs: number, locale: string): string =>
  new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(
    new Date(timestampMs),
  );

const formatMonthDayLabel = (timestampMs: number, locale: string): string =>
  new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(
    new Date(timestampMs),
  );

const groupBucketsByDateKey = (
  buckets: readonly HourlyPostureBucket[],
): Map<string, HourlyPostureBucket[]> => {
  const grouped = new Map<string, HourlyPostureBucket[]>();
  for (const bucket of buckets) {
    const key = formatLocalDateKey(bucket.hourStartMs);
    const list = grouped.get(key);
    if (list) {
      list.push(bucket);
    } else {
      grouped.set(key, [bucket]);
    }
  }
  return grouped;
};

const aggregateDurationTotals = (
  buckets: readonly HourlyPostureBucket[],
): { activeMs: number; uprightMs: number } => {
  let activeMs = 0;
  let uprightMs = 0;
  for (const bucket of buckets) {
    activeMs += getBucketActiveMs(bucket);
    uprightMs += bucket.uprightMs;
  }
  return { activeMs, uprightMs };
};

export const selectActivityBars = (
  history: PostureHistoryData,
  range: HistoryRange,
  nowMs: number = Date.now(),
  locale = 'en',
): ActivityBarPoint[] => {
  const { endMs, startMs } = getRangeWindow(range, nowMs);
  const windowBuckets = filterBucketsInWindow(
    history.buckets,
    startMs,
    endMs,
  ).filter(hasBucketActivity);

  if (windowBuckets.length === 0) {
    return [];
  }

  if (range === 'today') {
    return windowBuckets.map((bucket) => {
      const uprightPercent = computeUprightPercent(
        bucket.uprightMs,
        getBucketActiveMs(bucket),
      );
      return {
        active: uprightPercent >= ACTIVE_BAR_THRESHOLD_PERCENT,
        label: formatHourLabel(bucket.hourStartMs, locale),
        minutes: Math.round(bucket.uprightMs / 60_000),
        uprightPercent,
      };
    });
  }

  if (range === 'week') {
    const byDate = groupBucketsByDateKey(windowBuckets);
    const bars: ActivityBarPoint[] = [];

    for (let offset = 0; offset < WEEK_DAYS; offset += 1) {
      const dayStartMs = addLocalDays(startMs, offset);
      const dayBuckets = byDate.get(formatLocalDateKey(dayStartMs)) ?? [];
      const { activeMs, uprightMs } = aggregateDurationTotals(dayBuckets);
      const uprightPercent = computeUprightPercent(uprightMs, activeMs);
      bars.push({
        active: uprightPercent >= ACTIVE_BAR_THRESHOLD_PERCENT,
        label: formatWeekdayLabel(dayStartMs, locale),
        minutes: Math.round(uprightMs / 60_000),
        uprightPercent,
      });
    }

    return bars;
  }

  const bars: ActivityBarPoint[] = [];
  for (let binIndex = 0; binIndex < MONTH_BIN_COUNT; binIndex += 1) {
    const binStartMs = addLocalDays(startMs, binIndex * MONTH_BIN_DAYS);
    const binEndMs = addLocalDays(binStartMs, MONTH_BIN_DAYS);
    const binBuckets = windowBuckets.filter(
      (bucket) =>
        bucket.hourStartMs >= binStartMs && bucket.hourStartMs < binEndMs,
    );
    const { activeMs, uprightMs } = aggregateDurationTotals(binBuckets);
    const uprightPercent = computeUprightPercent(uprightMs, activeMs);
    bars.push({
      active: uprightPercent >= ACTIVE_BAR_THRESHOLD_PERCENT,
      label: formatMonthDayLabel(binStartMs, locale),
      minutes: Math.round(uprightMs / 60_000),
      uprightPercent,
    });
  }

  return bars;
};

export const selectCervicalSeries = (
  history: PostureHistoryData,
  range: HistoryRange,
  nowMs: number = Date.now(),
  locale = 'en',
): CervicalSeriesPoint[] => {
  const { endMs, startMs } = getRangeWindow(range, nowMs);
  const windowBuckets = filterBucketsInWindow(
    history.buckets,
    startMs,
    endMs,
  ).filter((bucket) => bucket.avgLeanDeg !== null);

  if (windowBuckets.length === 0) {
    return [];
  }

  if (range === 'today') {
    return windowBuckets.flatMap((bucket) =>
      bucket.avgLeanDeg === null
        ? []
        : [
            {
              label: formatHourLabel(bucket.hourStartMs, locale),
              leanDeg: roundToTenth(bucket.avgLeanDeg),
            },
          ],
    );
  }

  if (range === 'week') {
    const byDate = groupBucketsByDateKey(windowBuckets);
    const points: CervicalSeriesPoint[] = [];

    for (let offset = 0; offset < WEEK_DAYS; offset += 1) {
      const dayStartMs = addLocalDays(startMs, offset);
      const dayBuckets = byDate.get(formatLocalDateKey(dayStartMs)) ?? [];
      const avgLean = computeWeightedAverage(
        dayBuckets,
        (bucket) => bucket.avgLeanDeg,
      );
      if (avgLean !== null) {
        points.push({
          label: formatWeekdayLabel(dayStartMs, locale),
          leanDeg: avgLean,
        });
      }
    }

    return points;
  }

  const points: CervicalSeriesPoint[] = [];
  for (let binIndex = 0; binIndex < MONTH_BIN_COUNT; binIndex += 1) {
    const binStartMs = addLocalDays(startMs, binIndex * MONTH_BIN_DAYS);
    const binEndMs = addLocalDays(binStartMs, MONTH_BIN_DAYS);
    const binBuckets = windowBuckets.filter(
      (bucket) =>
        bucket.hourStartMs >= binStartMs && bucket.hourStartMs < binEndMs,
    );
    const avgLean = computeWeightedAverage(
      binBuckets,
      (bucket) => bucket.avgLeanDeg,
    );
    if (avgLean !== null) {
      points.push({
        label: formatMonthDayLabel(binStartMs, locale),
        leanDeg: avgLean,
      });
    }
  }

  return points;
};

export const selectRangeSummary = (
  history: PostureHistoryData,
  sessionStats: null | PostureSessionStatsInput | undefined,
  dailyGoalMinutes: number,
  range: HistoryRange,
  nowMs: number = Date.now(),
): RangeSummary => {
  const { dayCount, endMs, startMs } = getRangeWindow(range, nowMs);
  const todayStartMs = getLocalDayStartMs(nowMs);
  const windowBuckets = filterBucketsInWindow(history.buckets, startMs, endMs);

  let persistedTodayUprightMs = 0;
  let persistedTodayActiveMs = 0;
  let persistedPriorUprightMs = 0;

  for (const bucket of windowBuckets) {
    if (bucket.hourStartMs >= todayStartMs) {
      persistedTodayUprightMs += bucket.uprightMs;
      persistedTodayActiveMs += getBucketActiveMs(bucket);
    } else {
      persistedPriorUprightMs += bucket.uprightMs;
    }
  }

  const sessionGoodMs = Math.max(0, sessionStats?.goodDurationMs ?? 0);
  const sessionActiveMs = sessionStats
    ? Math.max(
        0,
        sessionStats.goodDurationMs +
          sessionStats.warningDurationMs +
          sessionStats.badDurationMs,
      )
    : 0;

  const effectiveTodayUprightMs = Math.max(
    persistedTodayUprightMs,
    sessionGoodMs,
  );
  const totalUprightMs = persistedPriorUprightMs + effectiveTodayUprightMs;

  const goalMs =
    dailyGoalMinutes > 0 ? dailyGoalMinutes * dayCount * 60_000 : 0;
  const goalPercent =
    goalMs > 0 ? clampPercent((totalUprightMs / goalMs) * 100) : 0;

  const avgLeanDeg = computeWeightedAverage(
    windowBuckets,
    (bucket) => bucket.avgLeanDeg,
  );
  const avgDistanceCm = computeWeightedAverage(
    windowBuckets,
    (bucket) => bucket.avgDistanceCm,
  );

  const currentWeekStartMs = addLocalDays(todayStartMs, -(WEEK_DAYS - 1));
  const priorWeekStartMs = addLocalDays(currentWeekStartMs, -WEEK_DAYS);
  const currentWeekBuckets = filterBucketsInWindow(
    history.buckets,
    currentWeekStartMs,
    endMs,
  );
  const priorWeekBuckets = filterBucketsInWindow(
    history.buckets,
    priorWeekStartMs,
    currentWeekStartMs,
  );

  const currentWeekPriorBuckets = currentWeekBuckets.filter(
    (bucket) => bucket.hourStartMs < todayStartMs,
  );
  const currentWeekPriorTotals = aggregateDurationTotals(
    currentWeekPriorBuckets,
  );
  const useLiveTodayForDelta = sessionActiveMs > persistedTodayActiveMs;
  const currentWeekActiveMs =
    currentWeekPriorTotals.activeMs +
    (useLiveTodayForDelta ? sessionActiveMs : persistedTodayActiveMs);
  const currentWeekUprightMs =
    currentWeekPriorTotals.uprightMs +
    (useLiveTodayForDelta ? sessionGoodMs : persistedTodayUprightMs);

  const priorWeekTotals = aggregateDurationTotals(priorWeekBuckets);

  let weeklyDeltaPercent: null | number = null;
  if (currentWeekActiveMs > 0 && priorWeekTotals.activeMs > 0) {
    const currentWeekPct = (currentWeekUprightMs / currentWeekActiveMs) * 100;
    const priorWeekPct =
      (priorWeekTotals.uprightMs / priorWeekTotals.activeMs) * 100;
    weeklyDeltaPercent = Math.round(currentWeekPct - priorWeekPct);
  }

  return {
    avgDistanceCm,
    avgLeanDeg,
    goalPercent,
    totalUprightMs,
    weeklyDeltaPercent,
  };
};

export const selectRecentTrends = (
  history: PostureHistoryData,
  nowMs: number = Date.now(),
  locale = 'en',
): RecentTrendsData => {
  const { endMs, startMs } = getRangeWindow('week', nowMs);
  const weekBuckets = filterBucketsInWindow(history.buckets, startMs, endMs);

  if (weekBuckets.length === 0) {
    return {
      flexionDays: [],
      uprightDays: [],
    };
  }

  const byDate = groupBucketsByDateKey(weekBuckets);
  const hasAnyActiveWeekBucket = weekBuckets.some(hasBucketActivity);
  const uprightDays: Array<{ label: string; uprightPercent: number }> = [];
  const flexionDays: Array<{ label: string; leanDeg: number }> = [];

  for (let offset = 0; offset < WEEK_DAYS; offset += 1) {
    const dayStartMs = addLocalDays(startMs, offset);
    const label = formatWeekdayLabel(dayStartMs, locale);
    const dayBuckets = byDate.get(formatLocalDateKey(dayStartMs)) ?? [];

    if (hasAnyActiveWeekBucket) {
      const { activeMs, uprightMs } = aggregateDurationTotals(dayBuckets);
      uprightDays.push({
        label,
        uprightPercent: computeUprightPercent(uprightMs, activeMs),
      });
    }

    const avgLean = computeWeightedAverage(
      dayBuckets,
      (bucket) => bucket.avgLeanDeg,
    );
    if (avgLean !== null) {
      flexionDays.push({
        label,
        leanDeg: avgLean,
      });
    }
  }

  return {
    flexionDays,
    uprightDays,
  };
};

export const selectTodayBreaks = (
  history: PostureHistoryData,
  nowMs: number = Date.now(),
  defaultGoal: number = DEFAULT_DAILY_BREAK_GOAL,
): TodayBreaksSummary => {
  const todayKey = formatLocalDateKey(nowMs);
  const record = history.breaks.find((item) => item.dateKey === todayKey);
  const safeDefaultGoal = Math.max(1, Math.round(defaultGoal));
  const goalCount = record ? Math.max(1, record.goalCount) : safeDefaultGoal;
  const completedCount = Math.max(0, record?.completedCount ?? 0);
  const percent = clampPercent((completedCount / goalCount) * 100);

  return {
    completedCount,
    goalCount,
    percent,
  };
};

export const selectAllSamplesTableRows = (
  history: PostureHistoryData,
): SampleTableRow[] =>
  [...history.buckets]
    .sort((left, right) => right.hourStartMs - left.hourStartMs)
    .map((bucket) => {
      const activeMs = getBucketActiveMs(bucket);
      const uprightPercent = computeUprightPercent(bucket.uprightMs, activeMs);

      let status: SampleTableRowStatus;
      if (activeMs === 0 || bucket.idleMs > activeMs) {
        status = 'idle';
      } else if (
        (bucket.avgLeanDeg !== null &&
          bucket.avgLeanDeg > ELEVATED_LEAN_THRESHOLD_DEG) ||
        uprightPercent < ELEVATED_UPRIGHT_THRESHOLD_PERCENT
      ) {
        status = 'elevated';
      } else {
        status = 'optimal';
      }

      return {
        avgDistanceCm:
          bucket.avgDistanceCm !== null
            ? roundToTenth(bucket.avgDistanceCm)
            : null,
        avgLeanDeg:
          bucket.avgLeanDeg !== null ? roundToTenth(bucket.avgLeanDeg) : null,
        hourStartMs: bucket.hourStartMs,
        status,
        uprightPercent,
      };
    });

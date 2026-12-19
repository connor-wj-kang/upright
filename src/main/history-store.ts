import { ipcMain } from 'electron';
import Store from 'electron-store';

import {
  type DailyBreakRecord,
  DAY_MS,
  DEFAULT_DAILY_BREAK_GOAL,
  defaultPostureHistory,
  formatLocalDateKey,
  getHourStartMs,
  type HourlyPostureBucket,
  logBreakInputSchema,
  type PostureHistoryData,
  postureHistoryDataSchema,
  postureHistorySampleInputSchema,
} from '../shared/history';
import { HISTORY_IPC_CHANNELS } from '../shared/ipc';
import { type HistoryRetentionDays } from '../shared/settings';
import { getPersistedSettings } from './settings-store';

const MAX_BREAK_COMPLETED_COUNT = 500;

export type RegisterHistoryIpcOptions = {
  getRetentionDays?: () => HistoryRetentionDays;
  now?: () => number;
};

const createEmptyHistory = (): PostureHistoryData => ({
  breaks: [],
  buckets: [],
});

const readRawHistory = (
  historyStore: Store<PostureHistoryData>,
): { data: PostureHistoryData; valid: boolean } => {
  const parsed = postureHistoryDataSchema.safeParse(historyStore.store);
  if (!parsed.success) {
    return {
      data: createEmptyHistory(),
      valid: false,
    };
  }
  return {
    data: {
      breaks: parsed.data.breaks.map((record) => ({ ...record })),
      buckets: parsed.data.buckets.map((bucket) => ({ ...bucket })),
    },
    valid: true,
  };
};

const pruneHistory = (
  data: PostureHistoryData,
  retentionDays: HistoryRetentionDays,
  nowMs: number,
): PostureHistoryData => {
  const cutoffMs = nowMs - retentionDays * DAY_MS;
  const cutoffDateKey = formatLocalDateKey(cutoffMs);

  const buckets = data.buckets
    .filter((bucket) => bucket.hourStartMs >= cutoffMs)
    .sort((left, right) => left.hourStartMs - right.hourStartMs);

  const breaks = data.breaks
    .filter((record) => record.dateKey >= cutoffDateKey)
    .sort((left, right) => left.dateKey.localeCompare(right.dateKey));

  return { breaks, buckets };
};

const mergeRunningAverage = (
  previousAvg: null | number,
  previousCount: number,
  nextValue: null | number,
): null | number => {
  if (nextValue === null) {
    return previousAvg;
  }
  if (previousAvg === null || previousCount <= 0) {
    return nextValue;
  }
  return (previousAvg * previousCount + nextValue) / (previousCount + 1);
};

export const registerHistoryIpc = (
  options: RegisterHistoryIpcOptions = {},
): void => {
  const historyStore = new Store<PostureHistoryData>({
    defaults: defaultPostureHistory,
    name: 'history',
  });
  const getRetentionDays =
    options.getRetentionDays ??
    (() => getPersistedSettings().historyRetentionDays);
  const now = options.now ?? (() => Date.now());

  ipcMain.handle(HISTORY_IPC_CHANNELS.get, (): PostureHistoryData => {
    const raw = readRawHistory(historyStore);
    const pruned = pruneHistory(raw.data, getRetentionDays(), now());
    if (
      raw.valid &&
      (pruned.buckets.length !== raw.data.buckets.length ||
        pruned.breaks.length !== raw.data.breaks.length)
    ) {
      historyStore.store = pruned;
    }
    return pruned;
  });

  ipcMain.handle(
    HISTORY_IPC_CHANNELS.recordSample,
    (_event, rawSample: unknown): PostureHistoryData => {
      const sample = postureHistorySampleInputSchema.parse(rawSample);
      const hourStartMs = getHourStartMs(sample.hourStartMs);
      const current = readRawHistory(historyStore).data;

      const existingIndex = current.buckets.findIndex(
        (bucket) => bucket.hourStartMs === hourStartMs,
      );

      if (existingIndex === -1) {
        const nextBucket: HourlyPostureBucket = {
          avgDistanceCm: sample.distanceCm,
          avgLeanDeg: sample.leanDeg,
          badMs: sample.badMs,
          hourStartMs,
          idleMs: sample.idleMs,
          sampleCount: 1,
          uprightMs: sample.uprightMs,
          warningMs: sample.warningMs,
        };
        current.buckets.push(nextBucket);
      } else {
        const existing = current.buckets[existingIndex];
        if (existing) {
          current.buckets[existingIndex] = {
            avgDistanceCm: mergeRunningAverage(
              existing.avgDistanceCm,
              existing.sampleCount,
              sample.distanceCm,
            ),
            avgLeanDeg: mergeRunningAverage(
              existing.avgLeanDeg,
              existing.sampleCount,
              sample.leanDeg,
            ),
            badMs: existing.badMs + sample.badMs,
            hourStartMs,
            idleMs: existing.idleMs + sample.idleMs,
            sampleCount: existing.sampleCount + 1,
            uprightMs: existing.uprightMs + sample.uprightMs,
            warningMs: existing.warningMs + sample.warningMs,
          };
        }
      }

      const pruned = pruneHistory(current, getRetentionDays(), now());
      historyStore.store = pruned;
      return pruned;
    },
  );

  ipcMain.handle(
    HISTORY_IPC_CHANNELS.logBreak,
    (_event, rawInput?: unknown): PostureHistoryData => {
      const parsed = logBreakInputSchema.parse(
        rawInput === undefined ? {} : rawInput,
      );
      const nowMs = now();
      const action = parsed.action ?? 'increment';
      const dateKey = parsed.dateKey ?? formatLocalDateKey(nowMs);
      const current = readRawHistory(historyStore).data;

      const existingIndex = current.breaks.findIndex(
        (record) => record.dateKey === dateKey,
      );

      if (existingIndex === -1) {
        const nextRecord: DailyBreakRecord = {
          completedCount: action === 'reset' ? 0 : 1,
          dateKey,
          goalCount: parsed.goalCount ?? DEFAULT_DAILY_BREAK_GOAL,
        };
        current.breaks.push(nextRecord);
      } else {
        const existing = current.breaks[existingIndex];
        if (existing) {
          current.breaks[existingIndex] = {
            completedCount:
              action === 'reset'
                ? 0
                : Math.min(
                    MAX_BREAK_COMPLETED_COUNT,
                    existing.completedCount + 1,
                  ),
            dateKey,
            goalCount: parsed.goalCount ?? existing.goalCount,
          };
        }
      }

      const pruned = pruneHistory(current, getRetentionDays(), nowMs);
      historyStore.store = pruned;
      return pruned;
    },
  );

  ipcMain.handle(HISTORY_IPC_CHANNELS.clear, (): PostureHistoryData => {
    const empty = createEmptyHistory();
    historyStore.store = empty;
    return empty;
  });
};

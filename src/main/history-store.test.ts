import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ZodError } from 'zod';

import {
  DAY_MS,
  DEFAULT_DAILY_BREAK_GOAL,
  defaultPostureHistory,
  formatLocalDateKey,
  HOUR_MS,
  type PostureHistoryData,
} from '../shared/history';
import { HISTORY_IPC_CHANNELS, SETTINGS_IPC_CHANNELS } from '../shared/ipc';
import { defaultSettings, type HistoryRetentionDays } from '../shared/settings';
import { registerHistoryIpc } from './history-store';
import { registerSettingsIpc } from './settings-store';

type IpcHandler = (_event: unknown, ...args: unknown[]) => unknown;

type MockStoreOptions = {
  defaults: unknown;
  name: string;
};

const electronMocks = vi.hoisted(() => {
  const handlers = new Map<string, IpcHandler>();
  const storeInstances: Array<{
    options: MockStoreOptions;
    store: unknown;
  }> = [];
  const initialByName = new Map<string, unknown>();

  const handle = vi.fn((channel: string, listener: IpcHandler) => {
    handlers.set(channel, listener);
  });

  class MockStore {
    options: MockStoreOptions;
    store: unknown;

    constructor(options: MockStoreOptions) {
      this.options = options;
      this.store = initialByName.has(options.name)
        ? initialByName.get(options.name)
        : structuredClone(options.defaults);
      storeInstances.push(this);
    }
  }

  return {
    handle,
    handlers,
    initialByName,
    MockStore,
    nativeTheme: { themeSource: 'system' },
    storeInstances,
  };
});

vi.mock('electron', () => ({
  ipcMain: {
    handle: electronMocks.handle,
  },
  nativeTheme: electronMocks.nativeTheme,
}));

vi.mock('electron-store', () => ({
  default: electronMocks.MockStore,
}));

const getHandler = (channel: string): IpcHandler => {
  const handler = electronMocks.handlers.get(channel);
  if (!handler) {
    throw new Error(`Expected IPC handler for channel "${channel}"`);
  }
  return handler;
};

describe('registerHistoryIpc', () => {
  const fixedNowMs = new Date(2026, 11, 19, 14, 30, 0).getTime();
  const currentHourMs = Math.floor(fixedNowMs / HOUR_MS) * HOUR_MS;

  beforeEach(() => {
    electronMocks.handlers.clear();
    electronMocks.handle.mockClear();
    electronMocks.storeInstances.length = 0;
    electronMocks.initialByName.clear();
  });

  it('registers all four history IPC handlers and reads default empty history', () => {
    registerHistoryIpc({ now: () => fixedNowMs });

    const historyStore = electronMocks.storeInstances.find(
      (instance) => instance.options.name === 'history',
    );
    expect(historyStore?.options).toEqual({
      defaults: defaultPostureHistory,
      name: 'history',
    });
    expect(electronMocks.handle).toHaveBeenCalledTimes(4);

    const getHistory = getHandler(HISTORY_IPC_CHANNELS.get);
    expect(getHistory({})).toEqual(defaultPostureHistory);
  });

  it('merges samples into hourly buckets with running weighted averages and snaps timestamps to hour start', () => {
    registerHistoryIpc({ now: () => fixedNowMs });
    const recordSample = getHandler(HISTORY_IPC_CHANNELS.recordSample);

    recordSample(
      {},
      {
        badMs: 2000,
        distanceCm: 60,
        hourStartMs: currentHourMs + 12_345,
        idleMs: 1000,
        leanDeg: 10,
        uprightMs: 10_000,
        warningMs: 2000,
      },
    );

    const afterSecond = recordSample(
      {},
      {
        badMs: 3000,
        distanceCm: 70,
        hourStartMs: currentHourMs + 45_000,
        idleMs: 500,
        leanDeg: 20,
        uprightMs: 12_000,
        warningMs: 1000,
      },
    ) as PostureHistoryData;

    expect(afterSecond.buckets).toEqual([
      {
        avgDistanceCm: 65,
        avgLeanDeg: 15,
        badMs: 5000,
        hourStartMs: currentHourMs,
        idleMs: 1500,
        sampleCount: 2,
        uprightMs: 22_000,
        warningMs: 3000,
      },
    ]);

    const afterNullSample = recordSample(
      {},
      {
        badMs: 0,
        distanceCm: null,
        hourStartMs: currentHourMs,
        idleMs: 5000,
        leanDeg: null,
        uprightMs: 0,
        warningMs: 0,
      },
    ) as PostureHistoryData;

    expect(afterNullSample.buckets[0]).toEqual({
      avgDistanceCm: 65,
      avgLeanDeg: 15,
      badMs: 5000,
      hourStartMs: currentHourMs,
      idleMs: 6500,
      sampleCount: 3,
      uprightMs: 22_000,
      warningMs: 3000,
    });
  });

  it('prunes expired buckets and break records using retentionDays on read and write', () => {
    const expiredHourMs = currentHourMs - 31 * DAY_MS;
    const retainedHourMs = currentHourMs - 10 * DAY_MS;
    const expiredDateKey = formatLocalDateKey(fixedNowMs - 35 * DAY_MS);
    const retainedDateKey = formatLocalDateKey(fixedNowMs - 5 * DAY_MS);

    electronMocks.initialByName.set('history', {
      breaks: [
        { completedCount: 4, dateKey: expiredDateKey, goalCount: 8 },
        { completedCount: 2, dateKey: retainedDateKey, goalCount: 8 },
      ],
      buckets: [
        {
          avgDistanceCm: 60,
          avgLeanDeg: 12,
          badMs: 0,
          hourStartMs: expiredHourMs,
          idleMs: 0,
          sampleCount: 1,
          uprightMs: 60_000,
          warningMs: 0,
        },
        {
          avgDistanceCm: 62,
          avgLeanDeg: 14,
          badMs: 0,
          hourStartMs: retainedHourMs,
          idleMs: 0,
          sampleCount: 1,
          uprightMs: 120_000,
          warningMs: 0,
        },
      ],
    });

    let retentionDays: HistoryRetentionDays = 30;
    registerHistoryIpc({
      getRetentionDays: () => retentionDays,
      now: () => fixedNowMs,
    });

    const getHistory = getHandler(HISTORY_IPC_CHANNELS.get);
    const read = getHistory({}) as PostureHistoryData;
    expect(read.buckets.map((bucket) => bucket.hourStartMs)).toEqual([
      retainedHourMs,
    ]);
    expect(read.breaks.map((record) => record.dateKey)).toEqual([
      retainedDateKey,
    ]);

    const historyStore = electronMocks.storeInstances.find(
      (instance) => instance.options.name === 'history',
    );
    expect(historyStore?.store).toEqual(read);

    retentionDays = 90;
    const recordSample = getHandler(HISTORY_IPC_CHANNELS.recordSample);
    const within90DaysHourMs = currentHourMs - 60 * DAY_MS;
    const updated = recordSample(
      {},
      {
        badMs: 0,
        distanceCm: 58,
        hourStartMs: within90DaysHourMs,
        idleMs: 0,
        leanDeg: 13,
        uprightMs: 30_000,
        warningMs: 0,
      },
    ) as PostureHistoryData;

    expect(updated.buckets.map((bucket) => bucket.hourStartMs)).toEqual([
      within90DaysHourMs,
      retainedHourMs,
    ]);
  });

  it('reads historyRetentionDays from settings store when no custom getter is passed', () => {
    const day60HourMs = currentHourMs - 60 * DAY_MS;
    electronMocks.initialByName.set('history', {
      breaks: [],
      buckets: [
        {
          avgDistanceCm: 60,
          avgLeanDeg: 12,
          badMs: 0,
          hourStartMs: day60HourMs,
          idleMs: 0,
          sampleCount: 1,
          uprightMs: 60_000,
          warningMs: 0,
        },
      ],
    });

    registerSettingsIpc();
    const saveSettings = getHandler(SETTINGS_IPC_CHANNELS.save);
    saveSettings({}, { ...defaultSettings, historyRetentionDays: 90 });

    registerHistoryIpc({ now: () => fixedNowMs });
    const getHistory = getHandler(HISTORY_IPC_CHANNELS.get);
    expect((getHistory({}) as PostureHistoryData).buckets).toHaveLength(1);

    saveSettings({}, { ...defaultSettings, historyRetentionDays: 30 });
    expect((getHistory({}) as PostureHistoryData).buckets).toHaveLength(0);
  });

  it('supports incrementing, resetting breaks, and clearing all history', () => {
    registerHistoryIpc({ now: () => fixedNowMs });

    const logBreak = getHandler(HISTORY_IPC_CHANNELS.logBreak);
    const clearHistory = getHandler(HISTORY_IPC_CHANNELS.clear);
    const recordSample = getHandler(HISTORY_IPC_CHANNELS.recordSample);
    const todayKey = formatLocalDateKey(fixedNowMs);

    const firstBreak = logBreak({}, undefined) as PostureHistoryData;
    expect(firstBreak.breaks).toEqual([
      {
        completedCount: 1,
        dateKey: todayKey,
        goalCount: DEFAULT_DAILY_BREAK_GOAL,
      },
    ]);

    const secondBreak = logBreak(
      {},
      { dateKey: todayKey, goalCount: 6 },
    ) as PostureHistoryData;
    expect(secondBreak.breaks).toEqual([
      {
        completedCount: 2,
        dateKey: todayKey,
        goalCount: 6,
      },
    ]);

    const resetBreak = logBreak(
      {},
      { action: 'reset', dateKey: todayKey },
    ) as PostureHistoryData;
    expect(resetBreak.breaks).toEqual([
      {
        completedCount: 0,
        dateKey: todayKey,
        goalCount: 6,
      },
    ]);

    recordSample(
      {},
      {
        badMs: 0,
        distanceCm: 60,
        hourStartMs: currentHourMs,
        idleMs: 0,
        leanDeg: 12,
        uprightMs: 15_000,
        warningMs: 0,
      },
    );

    const cleared = clearHistory({}) as PostureHistoryData;
    expect(cleared).toEqual(defaultPostureHistory);
  });

  it('rejects invalid payloads without mutating store and recovers safely from corrupted persisted store', () => {
    registerHistoryIpc({ now: () => fixedNowMs });
    const recordSample = getHandler(HISTORY_IPC_CHANNELS.recordSample);
    const logBreak = getHandler(HISTORY_IPC_CHANNELS.logBreak);
    const getHistory = getHandler(HISTORY_IPC_CHANNELS.get);

    for (const badSample of [
      null,
      {},
      {
        badMs: -5,
        distanceCm: 60,
        hourStartMs: currentHourMs,
        idleMs: 0,
        leanDeg: 12,
        uprightMs: 1000,
        warningMs: 0,
      },
      {
        badMs: 0,
        distanceCm: 60,
        hourStartMs: currentHourMs,
        idleMs: 0,
        leanDeg: 120,
        uprightMs: 1000,
        warningMs: 0,
      },
    ]) {
      expect(() => recordSample({}, badSample)).toThrow(ZodError);
    }

    for (const badBreak of [
      null,
      { action: 'remove' },
      { dateKey: 'not-a-date' },
      { goalCount: 0 },
    ]) {
      expect(() => logBreak({}, badBreak)).toThrow(ZodError);
    }

    expect(getHistory({})).toEqual(defaultPostureHistory);

    const historyStore = electronMocks.storeInstances.find(
      (instance) => instance.options.name === 'history',
    );
    if (!historyStore) {
      throw new Error('Expected history store instance');
    }
    historyStore.store = {
      breaks: 'corrupted',
      buckets: [{ badMs: -1 }],
    };

    expect(getHistory({})).toEqual(defaultPostureHistory);
  });
});

import { z } from 'zod';

export const HOUR_MS = 3_600_000;
export const DAY_MS = 86_400_000;
export const DEFAULT_DAILY_BREAK_GOAL = 8;

export const POSTURE_STATES = [
  'bad',
  'calibrating',
  'error',
  'good',
  'idle',
  'initializing',
  'stopped',
  'uncalibrated',
  'warning',
] as const;

export const postureStateSchema = z.enum(POSTURE_STATES);

export type PostureState = z.infer<typeof postureStateSchema>;

const dateKeySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const hourlyPostureBucketSchema = z.object({
  avgDistanceCm: z.number().min(0).max(300).nullable(),
  avgLeanDeg: z.number().min(0).max(90).nullable(),
  badMs: z.number().min(0),
  hourStartMs: z.number().int().min(0),
  idleMs: z.number().min(0),
  sampleCount: z.number().int().min(0),
  uprightMs: z.number().min(0),
  warningMs: z.number().min(0),
});

export type HourlyPostureBucket = z.infer<typeof hourlyPostureBucketSchema>;

export const dailyBreakRecordSchema = z.object({
  completedCount: z.number().int().min(0).max(500),
  dateKey: dateKeySchema,
  goalCount: z.number().int().min(1).max(100),
});

export type DailyBreakRecord = z.infer<typeof dailyBreakRecordSchema>;

export const postureHistoryDataSchema = z.object({
  breaks: z.array(dailyBreakRecordSchema),
  buckets: z.array(hourlyPostureBucketSchema),
});

export type PostureHistoryData = z.infer<typeof postureHistoryDataSchema>;

export const defaultPostureHistory: PostureHistoryData = {
  breaks: [],
  buckets: [],
};

export const postureHistorySampleInputSchema = z.object({
  badMs: z.number().min(0),
  distanceCm: z.number().min(0).max(300).nullable(),
  hourStartMs: z.number().int().min(0),
  idleMs: z.number().min(0),
  leanDeg: z.number().min(0).max(90).nullable(),
  uprightMs: z.number().min(0),
  warningMs: z.number().min(0),
});

export type PostureHistorySampleInput = z.infer<
  typeof postureHistorySampleInputSchema
>;

const LOG_BREAK_ACTIONS = ['increment', 'reset'] as const;

export const logBreakInputSchema = z.object({
  action: z.enum(LOG_BREAK_ACTIONS).optional(),
  dateKey: dateKeySchema.optional(),
  goalCount: z.number().int().min(1).max(100).optional(),
});

export type LogBreakInput = z.infer<typeof logBreakInputSchema>;

export const trayStatePayloadSchema = z.object({
  goalPercent: z.number().min(0).max(100),
  leanDeg: z.number().min(0).max(90).nullable(),
  pausedUntilMs: z.number().int().min(0).nullable(),
  state: postureStateSchema,
  uprightDurationMs: z.number().min(0),
});

export type TrayStatePayload = z.infer<typeof trayStatePayloadSchema>;

export const defaultTrayState: TrayStatePayload = {
  goalPercent: 0,
  leanDeg: null,
  pausedUntilMs: null,
  state: 'stopped',
  uprightDurationMs: 0,
};

export const TRAY_ACTION_TYPES = [
  'toggle-monitoring',
  'pause-30',
  'resume',
  'preview-reminder',
] as const;

export const trayActionSchema = z.enum(TRAY_ACTION_TYPES);

export type TrayAction = z.infer<typeof trayActionSchema>;

export const TRAY_ALLOWED_ROUTES = [
  '/',
  '/calibration',
  '/reminders',
  '/privacy',
] as const;

const trayAllowedRouteSchema = z.enum(TRAY_ALLOWED_ROUTES);

export const trayNavigatePayloadSchema = z.object({
  route: trayAllowedRouteSchema,
  startCalibration: z.boolean().optional(),
});

export type TrayNavigatePayload = z.infer<typeof trayNavigatePayloadSchema>;

export const edgeGlowStateSchema = z.boolean();

export const getHourStartMs = (timestampMs: number): number =>
  Math.floor(Math.max(0, timestampMs) / HOUR_MS) * HOUR_MS;

export const formatLocalDateKey = (timestampMs: number): string => {
  const date = new Date(timestampMs);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

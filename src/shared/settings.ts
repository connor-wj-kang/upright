import { z } from 'zod';

const SUPPORTED_LOCALES = ['en', 'zh-CN'] as const;
export const SUPPORTED_HISTORY_RETENTION_DAYS = [30, 90, 365] as const;
export const SUPPORTED_POSTURE_SENSITIVITIES = [
  'relaxed',
  'balanced',
  'strict',
] as const;
export const SUPPORTED_REMINDER_DELIVERIES = [
  'glow',
  'chime',
  'both',
  'notification',
] as const;
export const SUPPORTED_THEMES = ['system', 'light', 'dark'] as const;

export const BREAK_INTERVAL_MAX_MINUTES = 120;
export const BREAK_INTERVAL_MIN_MINUTES = 15;
export const CAMERA_DEVICE_ID_MAX_LENGTH = 256;
export const DAILY_UPRIGHT_GOAL_MAX_MINUTES = 720;
export const DAILY_UPRIGHT_GOAL_MIN_MINUTES = 30;
export const DISPLAY_NAME_MAX_LENGTH = 50;
export const GRACE_PERIOD_MAX_SECONDS = 60;
export const GRACE_PERIOD_MIN_SECONDS = 1;
export const REMINDER_COOLDOWN_MAX_SECONDS = 600;
export const REMINDER_COOLDOWN_MIN_SECONDS = 0;

export const SETTINGS_VALIDATION_ERRORS = {
  breakIntervalOutOfRange: 'BREAK_INTERVAL_OUT_OF_RANGE',
  cameraDeviceIdTooLong: 'CAMERA_DEVICE_ID_TOO_LONG',
  dailyUprightGoalOutOfRange: 'DAILY_UPRIGHT_GOAL_OUT_OF_RANGE',
  displayNameRequired: 'DISPLAY_NAME_REQUIRED',
  displayNameTooLong: 'DISPLAY_NAME_TOO_LONG',
  gracePeriodOutOfRange: 'GRACE_PERIOD_OUT_OF_RANGE',
  reminderCooldownOutOfRange: 'REMINDER_COOLDOWN_OUT_OF_RANGE',
} as const;

export const historyRetentionDaysSchema = z.union([
  z.literal(SUPPORTED_HISTORY_RETENTION_DAYS[0]),
  z.literal(SUPPORTED_HISTORY_RETENTION_DAYS[1]),
  z.literal(SUPPORTED_HISTORY_RETENTION_DAYS[2]),
]);
export const localeSchema = z.enum(SUPPORTED_LOCALES);
export const postureSensitivitySchema = z.enum(SUPPORTED_POSTURE_SENSITIVITIES);
export const reminderDeliverySchema = z.enum(SUPPORTED_REMINDER_DELIVERIES);
export const themeSchema = z.enum(SUPPORTED_THEMES);

export const settingsSchema = z.object({
  breakIntervalMinutes: z
    .number()
    .int(SETTINGS_VALIDATION_ERRORS.breakIntervalOutOfRange)
    .min(
      BREAK_INTERVAL_MIN_MINUTES,
      SETTINGS_VALIDATION_ERRORS.breakIntervalOutOfRange,
    )
    .max(
      BREAK_INTERVAL_MAX_MINUTES,
      SETTINGS_VALIDATION_ERRORS.breakIntervalOutOfRange,
    ),
  breakRemindersEnabled: z.boolean(),
  cameraDeviceId: z
    .string()
    .max(
      CAMERA_DEVICE_ID_MAX_LENGTH,
      SETTINGS_VALIDATION_ERRORS.cameraDeviceIdTooLong,
    ),
  dailyUprightGoalMinutes: z
    .number()
    .int(SETTINGS_VALIDATION_ERRORS.dailyUprightGoalOutOfRange)
    .min(
      DAILY_UPRIGHT_GOAL_MIN_MINUTES,
      SETTINGS_VALIDATION_ERRORS.dailyUprightGoalOutOfRange,
    )
    .max(
      DAILY_UPRIGHT_GOAL_MAX_MINUTES,
      SETTINGS_VALIDATION_ERRORS.dailyUprightGoalOutOfRange,
    ),
  displayName: z
    .string()
    .trim()
    .min(1, SETTINGS_VALIDATION_ERRORS.displayNameRequired)
    .max(
      DISPLAY_NAME_MAX_LENGTH,
      SETTINGS_VALIDATION_ERRORS.displayNameTooLong,
    ),
  gracePeriodSeconds: z
    .number()
    .int(SETTINGS_VALIDATION_ERRORS.gracePeriodOutOfRange)
    .min(
      GRACE_PERIOD_MIN_SECONDS,
      SETTINGS_VALIDATION_ERRORS.gracePeriodOutOfRange,
    )
    .max(
      GRACE_PERIOD_MAX_SECONDS,
      SETTINGS_VALIDATION_ERRORS.gracePeriodOutOfRange,
    ),
  historyRetentionDays: historyRetentionDaysSchema,
  locale: localeSchema,
  notificationsEnabled: z.boolean(),
  postureSensitivity: postureSensitivitySchema,
  quietDuringFullscreen: z.boolean(),
  reminderCooldownSeconds: z
    .number()
    .int(SETTINGS_VALIDATION_ERRORS.reminderCooldownOutOfRange)
    .min(
      REMINDER_COOLDOWN_MIN_SECONDS,
      SETTINGS_VALIDATION_ERRORS.reminderCooldownOutOfRange,
    )
    .max(
      REMINDER_COOLDOWN_MAX_SECONDS,
      SETTINGS_VALIDATION_ERRORS.reminderCooldownOutOfRange,
    ),
  reminderDelivery: reminderDeliverySchema,
  theme: themeSchema,
  trayQuickPauseEnabled: z.boolean(),
});

export type AppLocale = z.infer<typeof localeSchema>;
export type AppSettings = z.infer<typeof settingsSchema>;
export type HistoryRetentionDays = z.infer<typeof historyRetentionDaysSchema>;
export type PostureSensitivity = z.infer<typeof postureSensitivitySchema>;
export type ReminderDelivery = z.infer<typeof reminderDeliverySchema>;
export type Theme = z.infer<typeof themeSchema>;

export const defaultSettings: AppSettings = {
  breakIntervalMinutes: 45,
  breakRemindersEnabled: true,
  cameraDeviceId: '',
  dailyUprightGoalMinutes: 300,
  displayName: 'User',
  gracePeriodSeconds: 8,
  historyRetentionDays: 30,
  locale: 'en',
  notificationsEnabled: true,
  postureSensitivity: 'balanced',
  quietDuringFullscreen: true,
  reminderCooldownSeconds: 60,
  reminderDelivery: 'glow',
  theme: 'system',
  trayQuickPauseEnabled: true,
};

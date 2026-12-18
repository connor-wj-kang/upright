import { z } from 'zod';

const SUPPORTED_LOCALES = ['en', 'zh-CN'] as const;
export const SUPPORTED_POSTURE_SENSITIVITIES = [
  'relaxed',
  'balanced',
  'strict',
] as const;
export const SUPPORTED_THEMES = ['system', 'light', 'dark'] as const;

export const CAMERA_DEVICE_ID_MAX_LENGTH = 256;
export const DISPLAY_NAME_MAX_LENGTH = 50;
export const GRACE_PERIOD_MAX_SECONDS = 60;
export const GRACE_PERIOD_MIN_SECONDS = 1;
export const REMINDER_COOLDOWN_MAX_SECONDS = 600;
export const REMINDER_COOLDOWN_MIN_SECONDS = 0;

export const SETTINGS_VALIDATION_ERRORS = {
  cameraDeviceIdTooLong: 'CAMERA_DEVICE_ID_TOO_LONG',
  displayNameRequired: 'DISPLAY_NAME_REQUIRED',
  displayNameTooLong: 'DISPLAY_NAME_TOO_LONG',
  gracePeriodOutOfRange: 'GRACE_PERIOD_OUT_OF_RANGE',
  reminderCooldownOutOfRange: 'REMINDER_COOLDOWN_OUT_OF_RANGE',
} as const;

export const localeSchema = z.enum(SUPPORTED_LOCALES);
export const postureSensitivitySchema = z.enum(SUPPORTED_POSTURE_SENSITIVITIES);
export const themeSchema = z.enum(SUPPORTED_THEMES);

export const settingsSchema = z.object({
  cameraDeviceId: z
    .string()
    .max(
      CAMERA_DEVICE_ID_MAX_LENGTH,
      SETTINGS_VALIDATION_ERRORS.cameraDeviceIdTooLong,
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
  locale: localeSchema,
  notificationsEnabled: z.boolean(),
  postureSensitivity: postureSensitivitySchema,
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
  theme: themeSchema,
});

export type AppLocale = z.infer<typeof localeSchema>;
export type AppSettings = z.infer<typeof settingsSchema>;
export type PostureSensitivity = z.infer<typeof postureSensitivitySchema>;
export type Theme = z.infer<typeof themeSchema>;

export const defaultSettings: AppSettings = {
  cameraDeviceId: '',
  displayName: 'User',
  gracePeriodSeconds: 8,
  locale: 'en',
  notificationsEnabled: true,
  postureSensitivity: 'balanced',
  reminderCooldownSeconds: 60,
  theme: 'system',
};

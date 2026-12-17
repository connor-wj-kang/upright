import { z } from 'zod';

const SUPPORTED_LOCALES = ['en', 'zh-CN'] as const;
export const SUPPORTED_THEMES = ['system', 'light', 'dark'] as const;

export const DISPLAY_NAME_MAX_LENGTH = 50;

export const SETTINGS_VALIDATION_ERRORS = {
  displayNameRequired: 'DISPLAY_NAME_REQUIRED',
  displayNameTooLong: 'DISPLAY_NAME_TOO_LONG',
} as const;

export const localeSchema = z.enum(SUPPORTED_LOCALES);
export const themeSchema = z.enum(SUPPORTED_THEMES);

export const settingsSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, SETTINGS_VALIDATION_ERRORS.displayNameRequired)
    .max(
      DISPLAY_NAME_MAX_LENGTH,
      SETTINGS_VALIDATION_ERRORS.displayNameTooLong,
    ),
  locale: localeSchema,
  notificationsEnabled: z.boolean(),
  theme: themeSchema,
});

export type AppLocale = z.infer<typeof localeSchema>;
export type AppSettings = z.infer<typeof settingsSchema>;
export type Theme = z.infer<typeof themeSchema>;

export const defaultSettings: AppSettings = {
  displayName: 'User',
  locale: 'en',
  notificationsEnabled: true,
  theme: 'system',
};

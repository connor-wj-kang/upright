import { z } from 'zod';

export const themeSchema = z.enum(['system', 'light', 'dark']);

export const settingsSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, 'Display name is required')
    .max(50, 'Display name must be at most 50 characters'),
  theme: themeSchema,
  notificationsEnabled: z.boolean(),
});

export type Theme = z.infer<typeof themeSchema>;
export type AppSettings = z.infer<typeof settingsSchema>;

export const defaultSettings: AppSettings = {
  displayName: 'User',
  theme: 'system',
  notificationsEnabled: true,
};

import { z } from 'zod';

export const themeSchema = z.enum(['system', 'light', 'dark']);

export const settingsSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, 'Display name is required')
    .max(50, 'Display name must be at most 50 characters'),
  notificationsEnabled: z.boolean(),
  theme: themeSchema,
});

export type AppSettings = z.infer<typeof settingsSchema>;
export type Theme = z.infer<typeof themeSchema>;

export const defaultSettings: AppSettings = {
  displayName: 'User',
  notificationsEnabled: true,
  theme: 'system',
};

// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { defaultSettings, settingsSchema } from './settings';

describe('settingsSchema', () => {
  it('accepts default settings and trims displayName', () => {
    expect(settingsSchema.parse(defaultSettings)).toEqual(defaultSettings);

    const parsed = settingsSchema.parse({
      displayName: '  Connor  ',
      locale: 'zh-CN',
      notificationsEnabled: false,
      theme: 'dark',
    });

    expect(parsed).toEqual({
      displayName: 'Connor',
      locale: 'zh-CN',
      notificationsEnabled: false,
      theme: 'dark',
    });
  });

  it('rejects empty or overly long display names', () => {
    const emptyResult = settingsSchema.safeParse({
      ...defaultSettings,
      displayName: '   ',
    });
    expect(emptyResult.success).toBe(false);

    const longResult = settingsSchema.safeParse({
      ...defaultSettings,
      displayName: 'a'.repeat(51),
    });
    expect(longResult.success).toBe(false);
  });

  it('rejects unsupported themes and locales', () => {
    const themeResult = settingsSchema.safeParse({
      ...defaultSettings,
      theme: 'sepia',
    });
    expect(themeResult.success).toBe(false);

    const localeResult = settingsSchema.safeParse({
      ...defaultSettings,
      locale: 'fr',
    });
    expect(localeResult.success).toBe(false);
  });
});

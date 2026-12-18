// @vitest-environment node
import { describe, expect, it } from 'vitest';

import {
  CAMERA_DEVICE_ID_MAX_LENGTH,
  defaultSettings,
  GRACE_PERIOD_MAX_SECONDS,
  GRACE_PERIOD_MIN_SECONDS,
  REMINDER_COOLDOWN_MAX_SECONDS,
  REMINDER_COOLDOWN_MIN_SECONDS,
  settingsSchema,
  SUPPORTED_POSTURE_SENSITIVITIES,
} from './settings';

describe('settingsSchema', () => {
  it('accepts default settings, posture options, and trims displayName', () => {
    expect(settingsSchema.parse(defaultSettings)).toEqual(defaultSettings);

    const parsed = settingsSchema.parse({
      cameraDeviceId: 'camera-device-123',
      displayName: '  Connor  ',
      gracePeriodSeconds: 12,
      locale: 'zh-CN',
      notificationsEnabled: false,
      postureSensitivity: 'strict',
      reminderCooldownSeconds: 0,
      theme: 'dark',
    });

    expect(parsed).toEqual({
      cameraDeviceId: 'camera-device-123',
      displayName: 'Connor',
      gracePeriodSeconds: 12,
      locale: 'zh-CN',
      notificationsEnabled: false,
      postureSensitivity: 'strict',
      reminderCooldownSeconds: 0,
      theme: 'dark',
    });

    for (const sensitivity of SUPPORTED_POSTURE_SENSITIVITIES) {
      expect(
        settingsSchema.parse({
          ...defaultSettings,
          postureSensitivity: sensitivity,
        }).postureSensitivity,
      ).toBe(sensitivity);
    }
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

  it('rejects unsupported themes, locales, and posture sensitivities', () => {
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

    const sensitivityResult = settingsSchema.safeParse({
      ...defaultSettings,
      postureSensitivity: 'extreme',
    });
    expect(sensitivityResult.success).toBe(false);
  });

  it('validates posture numeric bounds and cameraDeviceId length', () => {
    expect(
      settingsSchema.safeParse({
        ...defaultSettings,
        gracePeriodSeconds: GRACE_PERIOD_MIN_SECONDS,
        reminderCooldownSeconds: REMINDER_COOLDOWN_MIN_SECONDS,
      }).success,
    ).toBe(true);

    expect(
      settingsSchema.safeParse({
        ...defaultSettings,
        cameraDeviceId: 'd'.repeat(CAMERA_DEVICE_ID_MAX_LENGTH),
        gracePeriodSeconds: GRACE_PERIOD_MAX_SECONDS,
        reminderCooldownSeconds: REMINDER_COOLDOWN_MAX_SECONDS,
      }).success,
    ).toBe(true);

    for (const invalidPatch of [
      { gracePeriodSeconds: GRACE_PERIOD_MIN_SECONDS - 1 },
      { gracePeriodSeconds: GRACE_PERIOD_MAX_SECONDS + 1 },
      { gracePeriodSeconds: 8.5 },
      { reminderCooldownSeconds: REMINDER_COOLDOWN_MIN_SECONDS - 1 },
      { reminderCooldownSeconds: REMINDER_COOLDOWN_MAX_SECONDS + 1 },
      { reminderCooldownSeconds: 30.5 },
      { cameraDeviceId: 'd'.repeat(CAMERA_DEVICE_ID_MAX_LENGTH + 1) },
    ]) {
      expect(
        settingsSchema.safeParse({
          ...defaultSettings,
          ...invalidPatch,
        }).success,
      ).toBe(false);
    }
  });
});

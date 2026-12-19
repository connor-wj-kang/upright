// @vitest-environment node
import { describe, expect, it } from 'vitest';

import {
  BREAK_INTERVAL_MAX_MINUTES,
  BREAK_INTERVAL_MIN_MINUTES,
  CAMERA_DEVICE_ID_MAX_LENGTH,
  DAILY_UPRIGHT_GOAL_MAX_MINUTES,
  DAILY_UPRIGHT_GOAL_MIN_MINUTES,
  defaultSettings,
  GRACE_PERIOD_MAX_SECONDS,
  GRACE_PERIOD_MIN_SECONDS,
  historyRetentionDaysSchema,
  REMINDER_COOLDOWN_MAX_SECONDS,
  REMINDER_COOLDOWN_MIN_SECONDS,
  reminderDeliverySchema,
  SETTINGS_VALIDATION_ERRORS,
  settingsSchema,
  SUPPORTED_HISTORY_RETENTION_DAYS,
  SUPPORTED_POSTURE_SENSITIVITIES,
  SUPPORTED_REMINDER_DELIVERIES,
} from './settings';

describe('settingsSchema', () => {
  it('accepts default settings, posture options, new reminder/history fields, and trims displayName', () => {
    expect(settingsSchema.parse(defaultSettings)).toEqual(defaultSettings);

    const parsed = settingsSchema.parse({
      breakIntervalMinutes: 60,
      breakRemindersEnabled: false,
      cameraDeviceId: 'camera-device-123',
      dailyUprightGoalMinutes: 420,
      displayName: '  Connor  ',
      gracePeriodSeconds: 12,
      historyRetentionDays: 90,
      locale: 'zh-CN',
      notificationsEnabled: false,
      postureSensitivity: 'strict',
      quietDuringFullscreen: false,
      reminderCooldownSeconds: 0,
      reminderDelivery: 'both',
      theme: 'dark',
      trayQuickPauseEnabled: false,
    });

    expect(parsed).toEqual({
      breakIntervalMinutes: 60,
      breakRemindersEnabled: false,
      cameraDeviceId: 'camera-device-123',
      dailyUprightGoalMinutes: 420,
      displayName: 'Connor',
      gracePeriodSeconds: 12,
      historyRetentionDays: 90,
      locale: 'zh-CN',
      notificationsEnabled: false,
      postureSensitivity: 'strict',
      quietDuringFullscreen: false,
      reminderCooldownSeconds: 0,
      reminderDelivery: 'both',
      theme: 'dark',
      trayQuickPauseEnabled: false,
    });

    for (const sensitivity of SUPPORTED_POSTURE_SENSITIVITIES) {
      expect(
        settingsSchema.parse({
          ...defaultSettings,
          postureSensitivity: sensitivity,
        }).postureSensitivity,
      ).toBe(sensitivity);
    }

    for (const delivery of SUPPORTED_REMINDER_DELIVERIES) {
      expect(reminderDeliverySchema.parse(delivery)).toBe(delivery);
      expect(
        settingsSchema.parse({
          ...defaultSettings,
          reminderDelivery: delivery,
        }).reminderDelivery,
      ).toBe(delivery);
    }

    for (const days of SUPPORTED_HISTORY_RETENTION_DAYS) {
      expect(historyRetentionDaysSchema.parse(days)).toBe(days);
      expect(
        settingsSchema.parse({
          ...defaultSettings,
          historyRetentionDays: days,
        }).historyRetentionDays,
      ).toBe(days);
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

  it('rejects unsupported themes, locales, sensitivities, reminder deliveries, and retention days', () => {
    expect(
      settingsSchema.safeParse({
        ...defaultSettings,
        theme: 'sepia',
      }).success,
    ).toBe(false);

    expect(
      settingsSchema.safeParse({
        ...defaultSettings,
        locale: 'fr',
      }).success,
    ).toBe(false);

    expect(
      settingsSchema.safeParse({
        ...defaultSettings,
        postureSensitivity: 'extreme',
      }).success,
    ).toBe(false);

    expect(
      settingsSchema.safeParse({
        ...defaultSettings,
        reminderDelivery: 'popup',
      }).success,
    ).toBe(false);

    for (const invalidRetention of [7, 14, 60, 180, '30', 30.5]) {
      expect(
        settingsSchema.safeParse({
          ...defaultSettings,
          historyRetentionDays: invalidRetention,
        }).success,
      ).toBe(false);
    }
  });

  it('validates posture numeric bounds, break/goal bounds, and cameraDeviceId length', () => {
    expect(
      settingsSchema.safeParse({
        ...defaultSettings,
        breakIntervalMinutes: BREAK_INTERVAL_MIN_MINUTES,
        dailyUprightGoalMinutes: DAILY_UPRIGHT_GOAL_MIN_MINUTES,
        gracePeriodSeconds: GRACE_PERIOD_MIN_SECONDS,
        reminderCooldownSeconds: REMINDER_COOLDOWN_MIN_SECONDS,
      }).success,
    ).toBe(true);

    expect(
      settingsSchema.safeParse({
        ...defaultSettings,
        breakIntervalMinutes: BREAK_INTERVAL_MAX_MINUTES,
        cameraDeviceId: 'd'.repeat(CAMERA_DEVICE_ID_MAX_LENGTH),
        dailyUprightGoalMinutes: DAILY_UPRIGHT_GOAL_MAX_MINUTES,
        gracePeriodSeconds: GRACE_PERIOD_MAX_SECONDS,
        reminderCooldownSeconds: REMINDER_COOLDOWN_MAX_SECONDS,
      }).success,
    ).toBe(true);

    const breakErr = settingsSchema.safeParse({
      ...defaultSettings,
      breakIntervalMinutes: BREAK_INTERVAL_MIN_MINUTES - 1,
    });
    expect(breakErr.success).toBe(false);
    if (!breakErr.success) {
      expect(breakErr.error.issues[0]?.message).toBe(
        SETTINGS_VALIDATION_ERRORS.breakIntervalOutOfRange,
      );
    }

    const goalErr = settingsSchema.safeParse({
      ...defaultSettings,
      dailyUprightGoalMinutes: DAILY_UPRIGHT_GOAL_MAX_MINUTES + 1,
    });
    expect(goalErr.success).toBe(false);
    if (!goalErr.success) {
      expect(goalErr.error.issues[0]?.message).toBe(
        SETTINGS_VALIDATION_ERRORS.dailyUprightGoalOutOfRange,
      );
    }

    for (const invalidPatch of [
      { breakIntervalMinutes: BREAK_INTERVAL_MIN_MINUTES - 1 },
      { breakIntervalMinutes: BREAK_INTERVAL_MAX_MINUTES + 1 },
      { breakIntervalMinutes: 45.5 },
      { dailyUprightGoalMinutes: DAILY_UPRIGHT_GOAL_MIN_MINUTES - 1 },
      { dailyUprightGoalMinutes: DAILY_UPRIGHT_GOAL_MAX_MINUTES + 1 },
      { dailyUprightGoalMinutes: 300.5 },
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

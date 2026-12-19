// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { POSTURE_ERROR_CODES } from '@/lib/posture';
import { SETTINGS_VALIDATION_ERRORS } from '@/shared/settings';

import {
  formatDuration,
  formatPostureError,
  formatPostureNotification,
  formatSettingsValidationError,
  getCameraPermissionLabel,
  getHistoryRetentionLabel,
  getPostureSensitivityLabel,
  getPostureStateLabel,
  getPostureViolationLabel,
  getReminderDeliveryLabel,
  getThemeLabel,
} from './i18n-labels';

describe('i18n labels', () => {
  it('returns localized theme labels', () => {
    expect(getThemeLabel('system', 'en')).toBe('System');
    expect(getThemeLabel('dark', 'en')).toBe('Dark');
    expect(getThemeLabel('light', 'zh-CN')).toBe('浅色');
    expect(getThemeLabel('dark', 'zh-CN')).toBe('深色');
  });

  it('returns localized reminder delivery, history retention, and camera permission labels', () => {
    expect(getReminderDeliveryLabel('glow', 'en')).toBe('Ambient Edge Glow');
    expect(getReminderDeliveryLabel('chime', 'zh-CN')).toBe('轻柔提示音');
    expect(getReminderDeliveryLabel('both', 'en')).toBe('Edge Glow + Chime');
    expect(getReminderDeliveryLabel('notification', 'zh-CN')).toBe(
      '系统桌面通知',
    );

    expect(getHistoryRetentionLabel(30, 'en')).toBe('30 Days');
    expect(getHistoryRetentionLabel(90, 'zh-CN')).toBe('90 天');
    expect(getHistoryRetentionLabel(365, 'en')).toBe('1 Year');
    expect(getHistoryRetentionLabel(365, 'zh-CN')).toBe('1 年');

    expect(getCameraPermissionLabel('granted', 'en')).toBe('Camera Allowed');
    expect(getCameraPermissionLabel('not-determined', 'zh-CN')).toBe(
      '需要授权',
    );
    expect(getCameraPermissionLabel('denied', 'en')).toBe('Camera Denied');
    expect(getCameraPermissionLabel('restricted', 'zh-CN')).toBe('摄像头受限');
    expect(getCameraPermissionLabel('unknown', 'en')).toBe('Ready');
  });

  it('returns localized posture sensitivity, state, and violation labels', () => {
    expect(getPostureSensitivityLabel('relaxed', 'en')).toBe('Relaxed');
    expect(getPostureSensitivityLabel('balanced', 'zh-CN')).toBe('平衡');
    expect(getPostureSensitivityLabel('strict', 'zh-CN')).toBe('严格');

    expect(getPostureStateLabel('good', 'en')).toBe('Upright');
    expect(getPostureStateLabel('warning', 'en')).toBe('Check posture');
    expect(getPostureStateLabel('bad', 'zh-CN')).toBe('坐姿不良');
    expect(getPostureStateLabel('idle', 'zh-CN')).toBe('暂离画面');

    expect(getPostureViolationLabel('slouch', 'en')).toBe('Slouching');
    expect(getPostureViolationLabel('forward-head', 'zh-CN')).toBe('头部前倾');
    expect(getPostureViolationLabel('head-tilt', 'en')).toBe('Head tilt');
    expect(getPostureViolationLabel('shoulder-tilt', 'zh-CN')).toBe('双肩倾斜');
  });

  it('formats posture error codes and passes through unknown messages', () => {
    expect(
      formatPostureError(POSTURE_ERROR_CODES.cameraPermissionDenied, 'en'),
    ).toContain('Camera access was denied');
    expect(
      formatPostureError(POSTURE_ERROR_CODES.cameraDisconnected, 'zh-CN'),
    ).toContain('摄像头已断开');
    expect(
      formatPostureError(POSTURE_ERROR_CODES.landmarkerInitFailed, 'en'),
    ).toContain('offline pose model');
    expect(formatPostureError('Unexpected stream failure', 'en')).toBe(
      'Unexpected stream failure',
    );
  });

  it('formats posture notifications in English and Simplified Chinese', () => {
    expect(
      formatPostureNotification(
        { isReminder: false, reasons: ['slouch', 'forward-head'] },
        'en',
      ),
    ).toEqual({
      body: 'Detected: Slouching, Forward head. Sit upright to reset.',
      title: 'Check your posture',
    });

    expect(
      formatPostureNotification(
        { isReminder: true, reasons: ['head-tilt', 'shoulder-tilt'] },
        'zh-CN',
      ),
    ).toEqual({
      body: '检测到：头部倾斜、双肩倾斜。请坐直以恢复。',
      title: '坐姿持续提醒',
    });

    expect(
      formatPostureNotification({ isReminder: false, reasons: [] }, 'en'),
    ).toEqual({
      body: 'Sit upright and relax your shoulders.',
      title: 'Check your posture',
    });
  });

  it('formats compact durations across seconds, minutes, and hours', () => {
    expect(formatDuration(0, 'en')).toBe('0s');
    expect(formatDuration(42_000, 'en')).toBe('42s');
    expect(formatDuration(195_000, 'en')).toBe('3m 15s');
    expect(formatDuration(4_320_000, 'en')).toBe('1h 12m');
    expect(formatDuration(195_000, 'zh-CN')).toBe('3 分 15 秒');
    expect(formatDuration(4_320_000, 'zh-CN')).toBe('1 小时 12 分');
  });

  it('formats settings validation errors and numeric fallbacks', () => {
    expect(
      formatSettingsValidationError(
        SETTINGS_VALIDATION_ERRORS.displayNameRequired,
        'en',
      ),
    ).toBe('Display name is required');
    expect(
      formatSettingsValidationError(
        SETTINGS_VALIDATION_ERRORS.displayNameTooLong,
        'zh-CN',
      ),
    ).toBe('显示名称最多不能超过 50 个字符');
    expect(
      formatSettingsValidationError(
        SETTINGS_VALIDATION_ERRORS.gracePeriodOutOfRange,
        'en',
      ),
    ).toBe('Grace period must be an integer between 1 and 60 seconds');
    expect(
      formatSettingsValidationError(
        SETTINGS_VALIDATION_ERRORS.reminderCooldownOutOfRange,
        'zh-CN',
      ),
    ).toBe('重复提醒间隔必须是 0 到 600 之间的整数（秒）');
    expect(
      formatSettingsValidationError(
        SETTINGS_VALIDATION_ERRORS.breakIntervalOutOfRange,
        'en',
      ),
    ).toBe('Break interval must be an integer between 15 and 120 minutes');
    expect(
      formatSettingsValidationError(
        SETTINGS_VALIDATION_ERRORS.dailyUprightGoalOutOfRange,
        'zh-CN',
      ),
    ).toBe('每日端正目标必须是 30 到 720 之间的整数（分钟）');
    expect(
      formatSettingsValidationError(
        SETTINGS_VALIDATION_ERRORS.cameraDeviceIdTooLong,
        'en',
      ),
    ).toBe('Camera identifier must be at most 256 characters');
    expect(
      formatSettingsValidationError(
        'Invalid input: expected number, received NaN',
        'en',
        'gracePeriodSeconds',
      ),
    ).toBe('Grace period must be an integer between 1 and 60 seconds');
    expect(
      formatSettingsValidationError(
        'Invalid input: expected number, received NaN',
        'zh-CN',
        'reminderCooldownSeconds',
      ),
    ).toBe('重复提醒间隔必须是 0 到 600 之间的整数（秒）');
    expect(
      formatSettingsValidationError(
        'Invalid input: expected number, received NaN',
        'en',
        'breakIntervalMinutes',
      ),
    ).toBe('Break interval must be an integer between 15 and 120 minutes');
    expect(
      formatSettingsValidationError(
        'Invalid input: expected number, received NaN',
        'zh-CN',
        'dailyUprightGoalMinutes',
      ),
    ).toBe('每日端正目标必须是 30 到 720 之间的整数（分钟）');
    expect(formatSettingsValidationError('Custom error', 'en')).toBe(
      'Custom error',
    );
  });
});

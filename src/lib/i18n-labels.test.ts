// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { SETTINGS_VALIDATION_ERRORS } from '@/shared/settings';

import { formatSettingsValidationError, getThemeLabel } from './i18n-labels';

describe('i18n labels', () => {
  it('returns localized theme labels', () => {
    expect(getThemeLabel('system', 'en')).toBe('System');
    expect(getThemeLabel('dark', 'en')).toBe('Dark');
    expect(getThemeLabel('light', 'zh-CN')).toBe('浅色');
    expect(getThemeLabel('dark', 'zh-CN')).toBe('深色');
  });

  it('formats settings validation errors and passes through unknown messages', () => {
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
    expect(formatSettingsValidationError('Custom error', 'en')).toBe(
      'Custom error',
    );
  });
});

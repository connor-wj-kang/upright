import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { syncParaglideLocale } from '@/hooks/use-locale';

import {
  formatChangePasswordError,
  formatSignInError,
  formatSignUpError,
} from './auth-errors';

describe('auth error formatters', () => {
  beforeEach(() => {
    window.localStorage.clear();
    syncParaglideLocale('en');
  });

  afterEach(() => {
    syncParaglideLocale('en');
  });

  it('formats sign-in errors', () => {
    expect(formatSignInError({ error: 'INVALID_CREDENTIALS' })).toBe(
      'Incorrect username or password.',
    );
    expect(formatSignInError({ error: 'USER_NOT_FOUND' })).toBe(
      'No account exists with that username.',
    );
    expect(
      formatSignInError({ error: 'RATE_LIMITED', retryAfterMs: 1200 }),
    ).toBe('Too many attempts. Try again in 2 seconds.');
  });

  it('formats sign-up errors', () => {
    expect(formatSignUpError({ error: 'USERNAME_TAKEN' })).toBe(
      'That username is already taken.',
    );
    expect(
      formatSignUpError({ error: 'PASSWORD_TOO_SHORT', minimumLength: 12 }),
    ).toBe('Password must be at least 12 characters.');
    expect(formatSignUpError({ error: 'PASSWORD_TOO_COMMON' })).toBe(
      'That password is too common. Choose a stronger password.',
    );
  });

  it('formats change-password errors', () => {
    expect(formatChangePasswordError({ error: 'INVALID_CREDENTIALS' })).toBe(
      'Current password is incorrect.',
    );
    expect(formatChangePasswordError({ error: 'NOT_LOGGED_IN' })).toBe(
      'Your session has ended. Sign in again to change your password.',
    );
  });

  it('formats errors in zh-CN when switched to Simplified Chinese', () => {
    syncParaglideLocale('zh-CN');

    expect(formatSignInError({ error: 'INVALID_CREDENTIALS' })).toBe(
      '用户名或密码错误。',
    );
    expect(
      formatSignUpError({ error: 'PASSWORD_TOO_SHORT', minimumLength: 12 }),
    ).toBe('密码至少需要 12 个字符。');
    expect(formatChangePasswordError({ error: 'INVALID_CREDENTIALS' })).toBe(
      '当前密码不正确。',
    );
  });
});

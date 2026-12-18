// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { AUTH_VALIDATION_ERRORS } from '@/shared/auth';

import {
  formatAuthValidationError,
  resolveChangePasswordError,
  resolveSignInError,
  resolveSignUpError,
} from './auth-errors';

describe('auth error resolvers', () => {
  it('resolves sign-in errors to localized messages and target fields', () => {
    expect(resolveSignInError({ error: 'INVALID_CREDENTIALS' }, 'en')).toEqual({
      field: 'form',
      message: 'Incorrect username or password.',
    });
    expect(resolveSignInError({ error: 'USER_NOT_FOUND' }, 'en')).toEqual({
      field: 'username',
      message: 'No account exists with that username.',
    });
    expect(
      resolveSignInError({ error: 'RATE_LIMITED', retryAfterMs: 1200 }, 'en'),
    ).toEqual({
      field: 'form',
      message: 'Too many attempts. Try again in 2 seconds.',
    });
    expect(
      resolveSignInError(
        { error: 'PASSWORD_TOO_SHORT', minimumLength: 12 },
        'en',
      ),
    ).toEqual({
      field: 'password',
      message: 'Password must be at least 12 characters.',
    });
  });

  it('resolves sign-up errors to localized messages and target fields', () => {
    expect(resolveSignUpError({ error: 'USERNAME_TAKEN' }, 'en')).toEqual({
      field: 'username',
      message: 'That username is already taken.',
    });
    expect(
      resolveSignUpError(
        { error: 'PASSWORD_TOO_SHORT', minimumLength: 12 },
        'en',
      ),
    ).toEqual({
      field: 'password',
      message: 'Password must be at least 12 characters.',
    });
    expect(resolveSignUpError({ error: 'PASSWORD_TOO_COMMON' }, 'en')).toEqual({
      field: 'password',
      message: 'That password is too common. Choose a stronger password.',
    });
  });

  it('resolves change-password errors to localized messages and target fields', () => {
    expect(
      resolveChangePasswordError({ error: 'INVALID_CREDENTIALS' }, 'en'),
    ).toEqual({
      field: 'currentPassword',
      message: 'Current password is incorrect.',
    });
    expect(
      resolveChangePasswordError({ error: 'NOT_LOGGED_IN' }, 'en'),
    ).toEqual({
      field: 'form',
      message: 'Your session has ended. Sign in again to change your password.',
    });
    expect(
      resolveChangePasswordError({ error: 'PASSWORD_TOO_COMMON' }, 'en'),
    ).toEqual({
      field: 'newPassword',
      message: 'That password is too common. Choose a stronger password.',
    });
  });

  it('formats auth errors in zh-CN when passed zh-CN locale', () => {
    expect(
      resolveSignInError({ error: 'INVALID_CREDENTIALS' }, 'zh-CN').message,
    ).toBe('用户名或密码错误。');
    expect(
      resolveSignUpError(
        { error: 'PASSWORD_TOO_SHORT', minimumLength: 12 },
        'zh-CN',
      ).message,
    ).toBe('密码至少需要 12 个字符。');
    expect(
      resolveChangePasswordError({ error: 'INVALID_CREDENTIALS' }, 'zh-CN')
        .message,
    ).toBe('当前密码不正确。');
    expect(
      formatAuthValidationError(
        AUTH_VALIDATION_ERRORS.usernameRequired,
        'zh-CN',
      ),
    ).toBe('请输入用户名。');
  });
});

// @vitest-environment node
import { DEFAULT_MIN_PASSWORD_LENGTH } from '@convex-dev/auth/methods/username-password';
import { describe, expect, it } from 'vitest';

import {
  AUTH_VALIDATION_ERRORS,
  changePasswordSchema,
  signInSchema,
  signUpSchema,
} from './auth';

describe('auth schemas', () => {
  it('validates sign-in credentials', () => {
    expect(
      signInSchema.safeParse({ password: 'secret', username: 'alex' }).success,
    ).toBe(true);

    const empty = signInSchema.safeParse({ password: '', username: '   ' });
    expect(empty.success).toBe(false);
    if (!empty.success) {
      expect(empty.error.issues.map((issue) => issue.message)).toEqual([
        AUTH_VALIDATION_ERRORS.passwordRequired,
        AUTH_VALIDATION_ERRORS.usernameRequired,
      ]);
    }
  });

  it('validates sign-up length and surrounding whitespace rules', () => {
    const validPassword = 'a'.repeat(DEFAULT_MIN_PASSWORD_LENGTH);
    expect(
      signUpSchema.safeParse({ password: validPassword, username: 'alex' })
        .success,
    ).toBe(true);

    const bad = signUpSchema.safeParse({
      password: ' short ',
      username: ' alex ',
    });
    expect(bad.success).toBe(false);
    if (!bad.success) {
      expect(bad.error.issues.map((issue) => issue.message)).toEqual([
        AUTH_VALIDATION_ERRORS.passwordTooShort,
        AUTH_VALIDATION_ERRORS.passwordWhitespace,
        AUTH_VALIDATION_ERRORS.usernameWhitespace,
      ]);
    }
  });

  it('validates change-password inputs', () => {
    const validPassword = 'a'.repeat(DEFAULT_MIN_PASSWORD_LENGTH);
    expect(
      changePasswordSchema.safeParse({
        currentPassword: 'old-password',
        newPassword: validPassword,
        signOutOtherSessions: true,
      }).success,
    ).toBe(true);

    const invalid = changePasswordSchema.safeParse({
      currentPassword: '',
      newPassword: 'short',
      signOutOtherSessions: false,
    });
    expect(invalid.success).toBe(false);
    if (!invalid.success) {
      expect(invalid.error.issues.map((issue) => issue.message)).toEqual([
        AUTH_VALIDATION_ERRORS.currentPasswordRequired,
        AUTH_VALIDATION_ERRORS.newPasswordTooShort,
      ]);
    }
  });
});

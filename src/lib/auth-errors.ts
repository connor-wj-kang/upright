import type {
  SignInWithUsernamePasswordResult,
  SignUpWithUsernamePasswordResult,
} from '@convex-dev/auth/methods/username-password/react';
import type { ChangePasswordResult } from '@convex-dev/auth/methods/username-password/server';

import { m } from '@/paraglide/messages';
import { type AppLocale } from '@/shared/settings';

export type ChangePasswordUserError = Extract<
  ChangePasswordResult,
  { success: false }
>['userError'];
export type SignInUserError = Extract<
  SignInWithUsernamePasswordResult,
  { status: 'error' }
>['userError'];
export type SignUpUserError = Extract<
  SignUpWithUsernamePasswordResult,
  { status: 'error' }
>['userError'];

export const formatSignInError = (
  userError: SignInUserError,
  locale?: AppLocale,
): string => {
  const options = locale ? { locale } : undefined;
  switch (userError.error) {
    case 'INVALID_CREDENTIALS':
      return m.auth_error_invalid_credentials(undefined, options);
    case 'OTHER_ERROR':
      console.error('Sign-in failed:', userError.cause);
      return m.auth_error_sign_in_other(undefined, options);
    case 'PASSWORD_HAS_SURROUNDING_WHITESPACE':
      return m.auth_error_password_whitespace(undefined, options);
    case 'PASSWORD_TOO_LONG':
      return m.auth_error_password_too_long(
        { max: userError.maximumLength },
        options,
      );
    case 'PASSWORD_TOO_SHORT':
      return m.auth_error_password_too_short(
        { min: userError.minimumLength },
        options,
      );
    case 'RATE_LIMITED':
      return m.auth_error_rate_limited(
        {
          seconds: Math.ceil(userError.retryAfterMs / 1000),
        },
        options,
      );
    case 'USER_NOT_FOUND':
      return m.auth_error_user_not_found(undefined, options);
    default: {
      const unexpected: never = userError;
      console.error('Unexpected sign-in error:', unexpected);
      return m.auth_error_unexpected(undefined, options);
    }
  }
};

export const formatSignUpError = (
  userError: SignUpUserError,
  locale?: AppLocale,
): string => {
  const options = locale ? { locale } : undefined;
  switch (userError.error) {
    case 'OTHER_ERROR':
      console.error('Sign-up failed:', userError.cause);
      return m.auth_error_sign_up_other(undefined, options);
    case 'PASSWORD_HAS_SURROUNDING_WHITESPACE':
      return m.auth_error_password_whitespace(undefined, options);
    case 'PASSWORD_TOO_COMMON':
      return m.auth_error_password_too_common(undefined, options);
    case 'PASSWORD_TOO_LONG':
      return m.auth_error_password_too_long(
        { max: userError.maximumLength },
        options,
      );
    case 'PASSWORD_TOO_SHORT':
      return m.auth_error_password_too_short(
        { min: userError.minimumLength },
        options,
      );
    case 'USERNAME_HAS_INVALID_CHARACTERS':
      return m.auth_error_username_invalid_chars(undefined, options);
    case 'USERNAME_HAS_SURROUNDING_WHITESPACE':
      return m.auth_error_username_whitespace(undefined, options);
    case 'USERNAME_TAKEN':
      return m.auth_error_username_taken(undefined, options);
    case 'USERNAME_TOO_LONG':
      return m.auth_error_username_too_long(
        { max: userError.maximumLength },
        options,
      );
    case 'USERNAME_TOO_SHORT':
      return m.auth_error_username_too_short(
        { min: userError.minimumLength },
        options,
      );
    default: {
      const unexpected: never = userError;
      console.error('Unexpected sign-up error:', unexpected);
      return m.auth_error_unexpected(undefined, options);
    }
  }
};

export const formatChangePasswordError = (
  userError: ChangePasswordUserError,
  locale?: AppLocale,
): string => {
  const options = locale ? { locale } : undefined;
  switch (userError.error) {
    case 'INVALID_CREDENTIALS':
      return m.auth_error_current_password_incorrect(undefined, options);
    case 'NOT_LOGGED_IN':
      return m.auth_error_not_logged_in(undefined, options);
    case 'PASSWORD_HAS_SURROUNDING_WHITESPACE':
      return m.auth_error_new_password_whitespace(undefined, options);
    case 'PASSWORD_TOO_COMMON':
      return m.auth_error_password_too_common(undefined, options);
    case 'PASSWORD_TOO_LONG':
      return m.auth_error_new_password_too_long(
        {
          max: userError.maximumLength,
        },
        options,
      );
    case 'PASSWORD_TOO_SHORT':
      return m.auth_error_new_password_too_short(
        {
          min: userError.minimumLength,
        },
        options,
      );
    case 'RATE_LIMITED':
      return m.auth_error_rate_limited(
        {
          seconds: Math.ceil(userError.retryAfterMs / 1000),
        },
        options,
      );
    default: {
      const unexpected: never = userError;
      console.error('Unexpected password change error:', unexpected);
      return m.auth_error_unexpected(undefined, options);
    }
  }
};

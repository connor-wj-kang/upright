import type {
  SignInWithUsernamePasswordResult,
  SignUpWithUsernamePasswordResult,
} from '@convex-dev/auth/methods/username-password/react';
import type { ChangePasswordResult } from '@convex-dev/auth/methods/username-password/server';

import { DEFAULT_MIN_PASSWORD_LENGTH } from '@convex-dev/auth/methods/username-password';

import { m } from '@/paraglide/messages';
import { AUTH_VALIDATION_ERRORS } from '@/shared/auth';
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

type ResolvedAuthError = {
  field: 'form' | 'password' | 'username';
  message: string;
};

type ResolvedChangePasswordError = {
  field: 'currentPassword' | 'form' | 'newPassword';
  message: string;
};

const fallbackUnexpectedError = (
  unexpected: never,
  options: { locale: AppLocale },
): { field: 'form'; message: string } => {
  void unexpected;
  return {
    field: 'form',
    message: m.auth_error_unexpected(undefined, options),
  };
};

export const resolveSignInError = (
  userError: SignInUserError,
  locale: AppLocale,
): ResolvedAuthError => {
  const options = { locale };
  switch (userError.error) {
    case 'INVALID_CREDENTIALS':
      return {
        field: 'form',
        message: m.auth_error_invalid_credentials(undefined, options),
      };
    case 'OTHER_ERROR':
      return {
        field: 'form',
        message: m.auth_error_sign_in_other(undefined, options),
      };
    case 'PASSWORD_HAS_SURROUNDING_WHITESPACE':
      return {
        field: 'password',
        message: m.auth_error_password_whitespace(undefined, options),
      };
    case 'PASSWORD_TOO_LONG':
      return {
        field: 'password',
        message: m.auth_error_password_too_long(
          { max: userError.maximumLength },
          options,
        ),
      };
    case 'PASSWORD_TOO_SHORT':
      return {
        field: 'password',
        message: m.auth_error_password_too_short(
          { min: userError.minimumLength },
          options,
        ),
      };
    case 'RATE_LIMITED':
      return {
        field: 'form',
        message: m.auth_error_rate_limited(
          { seconds: Math.ceil(userError.retryAfterMs / 1000) },
          options,
        ),
      };
    case 'USER_NOT_FOUND':
      return {
        field: 'username',
        message: m.auth_error_user_not_found(undefined, options),
      };
    default:
      return fallbackUnexpectedError(userError, options);
  }
};

export const resolveSignUpError = (
  userError: SignUpUserError,
  locale: AppLocale,
): ResolvedAuthError => {
  const options = { locale };
  switch (userError.error) {
    case 'OTHER_ERROR':
      return {
        field: 'form',
        message: m.auth_error_sign_up_other(undefined, options),
      };
    case 'PASSWORD_HAS_SURROUNDING_WHITESPACE':
      return {
        field: 'password',
        message: m.auth_error_password_whitespace(undefined, options),
      };
    case 'PASSWORD_TOO_COMMON':
      return {
        field: 'password',
        message: m.auth_error_password_too_common(undefined, options),
      };
    case 'PASSWORD_TOO_LONG':
      return {
        field: 'password',
        message: m.auth_error_password_too_long(
          { max: userError.maximumLength },
          options,
        ),
      };
    case 'PASSWORD_TOO_SHORT':
      return {
        field: 'password',
        message: m.auth_error_password_too_short(
          { min: userError.minimumLength },
          options,
        ),
      };
    case 'USERNAME_HAS_INVALID_CHARACTERS':
      return {
        field: 'username',
        message: m.auth_error_username_invalid_chars(undefined, options),
      };
    case 'USERNAME_HAS_SURROUNDING_WHITESPACE':
      return {
        field: 'username',
        message: m.auth_error_username_whitespace(undefined, options),
      };
    case 'USERNAME_TAKEN':
      return {
        field: 'username',
        message: m.auth_error_username_taken(undefined, options),
      };
    case 'USERNAME_TOO_LONG':
      return {
        field: 'username',
        message: m.auth_error_username_too_long(
          { max: userError.maximumLength },
          options,
        ),
      };
    case 'USERNAME_TOO_SHORT':
      return {
        field: 'username',
        message: m.auth_error_username_too_short(
          { min: userError.minimumLength },
          options,
        ),
      };
    default:
      return fallbackUnexpectedError(userError, options);
  }
};

export const resolveChangePasswordError = (
  userError: ChangePasswordUserError,
  locale: AppLocale,
): ResolvedChangePasswordError => {
  const options = { locale };
  switch (userError.error) {
    case 'INVALID_CREDENTIALS':
      return {
        field: 'currentPassword',
        message: m.auth_error_current_password_incorrect(undefined, options),
      };
    case 'NOT_LOGGED_IN':
      return {
        field: 'form',
        message: m.auth_error_not_logged_in(undefined, options),
      };
    case 'PASSWORD_HAS_SURROUNDING_WHITESPACE':
      return {
        field: 'newPassword',
        message: m.auth_error_new_password_whitespace(undefined, options),
      };
    case 'PASSWORD_TOO_COMMON':
      return {
        field: 'newPassword',
        message: m.auth_error_password_too_common(undefined, options),
      };
    case 'PASSWORD_TOO_LONG':
      return {
        field: 'newPassword',
        message: m.auth_error_new_password_too_long(
          { max: userError.maximumLength },
          options,
        ),
      };
    case 'PASSWORD_TOO_SHORT':
      return {
        field: 'newPassword',
        message: m.auth_error_new_password_too_short(
          { min: userError.minimumLength },
          options,
        ),
      };
    case 'RATE_LIMITED':
      return {
        field: 'form',
        message: m.auth_error_rate_limited(
          { seconds: Math.ceil(userError.retryAfterMs / 1000) },
          options,
        ),
      };
    default:
      return fallbackUnexpectedError(userError, options);
  }
};

export const formatAuthValidationError = (
  message: string,
  locale: AppLocale,
): string => {
  const options = { locale };
  switch (message) {
    case AUTH_VALIDATION_ERRORS.currentPasswordRequired:
      return m.auth_validation_current_password_required(undefined, options);
    case AUTH_VALIDATION_ERRORS.newPasswordRequired:
      return m.auth_validation_new_password_required(undefined, options);
    case AUTH_VALIDATION_ERRORS.newPasswordTooShort:
      return m.auth_error_new_password_too_short(
        { min: DEFAULT_MIN_PASSWORD_LENGTH },
        options,
      );
    case AUTH_VALIDATION_ERRORS.newPasswordWhitespace:
      return m.auth_error_new_password_whitespace(undefined, options);
    case AUTH_VALIDATION_ERRORS.passwordRequired:
      return m.auth_validation_password_required(undefined, options);
    case AUTH_VALIDATION_ERRORS.passwordTooShort:
      return m.auth_error_password_too_short(
        { min: DEFAULT_MIN_PASSWORD_LENGTH },
        options,
      );
    case AUTH_VALIDATION_ERRORS.passwordWhitespace:
      return m.auth_error_password_whitespace(undefined, options);
    case AUTH_VALIDATION_ERRORS.usernameRequired:
      return m.auth_validation_username_required(undefined, options);
    case AUTH_VALIDATION_ERRORS.usernameWhitespace:
      return m.auth_error_username_whitespace(undefined, options);
    default:
      return message;
  }
};

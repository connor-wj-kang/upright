import type {
  SignInWithUsernamePasswordResult,
  SignUpWithUsernamePasswordResult,
} from '@convex-dev/auth/methods/username-password/react';
import type { ChangePasswordResult } from '@convex-dev/auth/methods/username-password/server';

type ChangePasswordUserError = Extract<
  ChangePasswordResult,
  { success: false }
>['userError'];
type SignInUserError = Extract<
  SignInWithUsernamePasswordResult,
  { status: 'error' }
>['userError'];
type SignUpUserError = Extract<
  SignUpWithUsernamePasswordResult,
  { status: 'error' }
>['userError'];

export const formatSignInError = (userError: SignInUserError): string => {
  switch (userError.error) {
    case 'INVALID_CREDENTIALS':
      return 'Incorrect username or password.';
    case 'OTHER_ERROR':
      console.error('Sign-in failed:', userError.cause);
      return 'Unable to sign in right now. Make sure the Convex backend is running and try again.';
    case 'PASSWORD_HAS_SURROUNDING_WHITESPACE':
      return "Password can't start or end with spaces.";
    case 'PASSWORD_TOO_LONG':
      return `Password must be at most ${userError.maximumLength} characters.`;
    case 'PASSWORD_TOO_SHORT':
      return `Password must be at least ${userError.minimumLength} characters.`;
    case 'RATE_LIMITED':
      return `Too many attempts. Try again in ${Math.ceil(userError.retryAfterMs / 1000)} seconds.`;
    case 'USER_NOT_FOUND':
      return 'No account exists with that username.';
    default: {
      const unexpected: never = userError;
      console.error('Unexpected sign-in error:', unexpected);
      return 'Something went wrong. Please try again.';
    }
  }
};

export const formatSignUpError = (userError: SignUpUserError): string => {
  switch (userError.error) {
    case 'OTHER_ERROR':
      console.error('Sign-up failed:', userError.cause);
      return 'Unable to create your account right now. Make sure the Convex backend is running and try again.';
    case 'PASSWORD_HAS_SURROUNDING_WHITESPACE':
      return "Password can't start or end with spaces.";
    case 'PASSWORD_TOO_COMMON':
      return 'That password is too common. Choose a stronger password.';
    case 'PASSWORD_TOO_LONG':
      return `Password must be at most ${userError.maximumLength} characters.`;
    case 'PASSWORD_TOO_SHORT':
      return `Password must be at least ${userError.minimumLength} characters.`;
    case 'USERNAME_HAS_INVALID_CHARACTERS':
      return 'Username contains characters that are not allowed.';
    case 'USERNAME_HAS_SURROUNDING_WHITESPACE':
      return "Username can't start or end with spaces.";
    case 'USERNAME_TAKEN':
      return 'That username is already taken.';
    case 'USERNAME_TOO_LONG':
      return `Username must be at most ${userError.maximumLength} characters.`;
    case 'USERNAME_TOO_SHORT':
      return `Username must be at least ${userError.minimumLength} characters.`;
    default: {
      const unexpected: never = userError;
      console.error('Unexpected sign-up error:', unexpected);
      return 'Something went wrong. Please try again.';
    }
  }
};

export const formatChangePasswordError = (
  userError: ChangePasswordUserError,
): string => {
  switch (userError.error) {
    case 'INVALID_CREDENTIALS':
      return 'Current password is incorrect.';
    case 'NOT_LOGGED_IN':
      return 'Your session has ended. Sign in again to change your password.';
    case 'PASSWORD_HAS_SURROUNDING_WHITESPACE':
      return "New password can't start or end with spaces.";
    case 'PASSWORD_TOO_COMMON':
      return 'That password is too common. Choose a stronger password.';
    case 'PASSWORD_TOO_LONG':
      return `New password must be at most ${userError.maximumLength} characters.`;
    case 'PASSWORD_TOO_SHORT':
      return `New password must be at least ${userError.minimumLength} characters.`;
    case 'RATE_LIMITED':
      return `Too many attempts. Try again in ${Math.ceil(userError.retryAfterMs / 1000)} seconds.`;
    default: {
      const unexpected: never = userError;
      console.error('Unexpected password change error:', unexpected);
      return 'Something went wrong. Please try again.';
    }
  }
};

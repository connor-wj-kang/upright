import { DEFAULT_MIN_PASSWORD_LENGTH } from '@convex-dev/auth/methods/username-password';
import { z } from 'zod';

export const AUTH_VALIDATION_ERRORS = {
  currentPasswordRequired: 'AUTH_CURRENT_PASSWORD_REQUIRED',
  newPasswordRequired: 'AUTH_NEW_PASSWORD_REQUIRED',
  newPasswordTooShort: 'AUTH_NEW_PASSWORD_TOO_SHORT',
  newPasswordWhitespace: 'AUTH_NEW_PASSWORD_WHITESPACE',
  passwordRequired: 'AUTH_PASSWORD_REQUIRED',
  passwordTooShort: 'AUTH_PASSWORD_TOO_SHORT',
  passwordWhitespace: 'AUTH_PASSWORD_WHITESPACE',
  usernameRequired: 'AUTH_USERNAME_REQUIRED',
  usernameWhitespace: 'AUTH_USERNAME_WHITESPACE',
} as const;

const hasNonWhitespace = (value: string) => value.trim().length > 0;
const hasNoPasswordEdgeWhitespace = (value: string) =>
  value.length === 0 || value === value.trim();
const hasNoUsernameEdgeWhitespace = (value: string) =>
  value.trim().length === 0 || value === value.trim();
const meetsMinPasswordLength = (value: string) =>
  value.length === 0 || value.length >= DEFAULT_MIN_PASSWORD_LENGTH;

export const signInSchema = z.object({
  password: z.string().min(1, AUTH_VALIDATION_ERRORS.passwordRequired),
  username: z
    .string()
    .refine(hasNonWhitespace, AUTH_VALIDATION_ERRORS.usernameRequired),
});

export const signUpSchema = z.object({
  password: z
    .string()
    .min(1, AUTH_VALIDATION_ERRORS.passwordRequired)
    .refine(meetsMinPasswordLength, AUTH_VALIDATION_ERRORS.passwordTooShort)
    .refine(
      hasNoPasswordEdgeWhitespace,
      AUTH_VALIDATION_ERRORS.passwordWhitespace,
    ),
  username: z
    .string()
    .refine(hasNonWhitespace, AUTH_VALIDATION_ERRORS.usernameRequired)
    .refine(
      hasNoUsernameEdgeWhitespace,
      AUTH_VALIDATION_ERRORS.usernameWhitespace,
    ),
});

export const changePasswordSchema = z.object({
  currentPassword: z
    .string()
    .min(1, AUTH_VALIDATION_ERRORS.currentPasswordRequired),
  newPassword: z
    .string()
    .min(1, AUTH_VALIDATION_ERRORS.newPasswordRequired)
    .refine(meetsMinPasswordLength, AUTH_VALIDATION_ERRORS.newPasswordTooShort)
    .refine(
      hasNoPasswordEdgeWhitespace,
      AUTH_VALIDATION_ERRORS.newPasswordWhitespace,
    ),
  signOutOtherSessions: z.boolean(),
});

export type AuthFormValues = z.infer<typeof signInSchema>;
export type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;

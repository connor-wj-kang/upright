import { DEFAULT_MIN_PASSWORD_LENGTH } from '@convex-dev/auth/methods/username-password';
import {
  useSignInWithUsernamePassword,
  useSignUpWithUsernamePassword,
} from '@convex-dev/auth/methods/username-password/react';
import { api } from '@convex/_generated/api';
import { revalidateLogic, useForm } from '@tanstack/react-form';
import { AlertCircleIcon } from 'lucide-react';
import { useState } from 'react';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { useLocale } from '@/hooks/use-locale';
import {
  formatAuthValidationError,
  resolveSignInError,
  resolveSignUpError,
  type SignInUserError,
  type SignUpUserError,
} from '@/lib/auth-errors';
import { localizeFieldErrors } from '@/lib/i18n-labels';
import { m } from '@/paraglide/messages';
import { type AuthFormValues, signInSchema, signUpSchema } from '@/shared/auth';

type AuthErrorState =
  | { error: SignInUserError; mode: 'signIn' }
  | { error: SignUpUserError; mode: 'signUp' };

type AuthMode = 'signIn' | 'signUp';

const AuthCard = () => {
  const { locale, t } = useLocale();
  const { pending: signingIn, signIn } = useSignInWithUsernamePassword(
    api.auth,
  );
  const { pending: signingUp, signUp } = useSignUpWithUsernamePassword(
    api.auth,
  );
  const [mode, setMode] = useState<AuthMode>('signIn');
  const [authError, setAuthError] = useState<AuthErrorState | null>(null);

  const isSignUp = mode === 'signUp';
  const pending = signingIn || signingUp;

  const resolvedError = authError
    ? authError.mode === 'signUp'
      ? resolveSignUpError(authError.error, locale)
      : resolveSignInError(authError.error, locale)
    : null;

  const formatFieldError = (message: string) =>
    formatAuthValidationError(message, locale);

  const form = useForm({
    defaultValues: {
      password: '',
      username: '',
    } satisfies AuthFormValues,
    onSubmit: async ({ value }) => {
      setAuthError(null);
      if (isSignUp) {
        const result = await signUp(value);
        if (result.status === 'error') {
          if (result.userError.error === 'OTHER_ERROR') {
            console.error('Sign-up failed:', result.userError.cause);
          }
          setAuthError({ error: result.userError, mode: 'signUp' });
        }
        return;
      }

      const result = await signIn(value);
      if (result.status === 'error') {
        if (result.userError.error === 'OTHER_ERROR') {
          console.error('Sign-in failed:', result.userError.cause);
        }
        setAuthError({ error: result.userError, mode: 'signIn' });
      }
    },
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: isSignUp ? signUpSchema : signInSchema,
    },
  });

  const handleToggleMode = () => {
    const nextUsername = form.getFieldValue('username');
    setMode((current) => (current === 'signIn' ? 'signUp' : 'signIn'));
    setAuthError(null);
    form.reset(
      {
        password: '',
        username: nextUsername,
      },
      { keepDefaultValues: true },
    );
  };

  const getSubmitLabel = (busy: boolean) => {
    if (isSignUp) {
      return busy ? t(m.auth_creating_account) : t(m.auth_create_account);
    }
    return busy ? t(m.auth_signing_in) : t(m.auth_sign_in);
  };

  const getDescribedBy = (
    fieldErrorId: string,
    hasFieldErrors: boolean,
    hasServerError: boolean,
  ): string | undefined => {
    const ids = [
      hasFieldErrors ? fieldErrorId : null,
      hasServerError ? 'auth-form-error' : null,
    ].filter(Boolean);
    return ids.length > 0 ? ids.join(' ') : undefined;
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">
          {isSignUp ? t(m.auth_sign_up_title) : t(m.auth_sign_in_title)}
        </CardTitle>
        <CardDescription>
          {isSignUp
            ? t(m.auth_sign_up_description)
            : t(m.auth_sign_in_description)}
        </CardDescription>
      </CardHeader>

      <CardContent>
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting) => {
            const busy = pending || isSubmitting;
            return (
              <form
                className="flex flex-col gap-4"
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  void form.handleSubmit();
                }}
              >
                <FieldGroup className="gap-4">
                  <form.Field name="username">
                    {(field) => {
                      const hasFieldErrors =
                        field.state.meta.isTouched && !field.state.meta.isValid;
                      const hasServerError =
                        resolvedError?.field === 'username';
                      const isInvalid = hasFieldErrors || hasServerError;
                      const errorId = `${field.name}-error`;
                      return (
                        <Field data-disabled={busy} data-invalid={isInvalid}>
                          <FieldLabel htmlFor={field.name}>
                            {t(m.auth_username_label)}
                          </FieldLabel>
                          <Input
                            aria-describedby={getDescribedBy(
                              errorId,
                              hasFieldErrors,
                              hasServerError,
                            )}
                            aria-invalid={isInvalid}
                            autoComplete="username"
                            disabled={busy}
                            id={field.name}
                            name={field.name}
                            onBlur={field.handleBlur}
                            onChange={(event) => {
                              setAuthError(null);
                              field.handleChange(event.target.value);
                            }}
                            placeholder={t(m.auth_username_placeholder)}
                            type="text"
                            value={field.state.value}
                          />
                          {hasFieldErrors ? (
                            <FieldError
                              errors={localizeFieldErrors(
                                field.state.meta.errors,
                                formatFieldError,
                              )}
                              id={errorId}
                            />
                          ) : null}
                        </Field>
                      );
                    }}
                  </form.Field>

                  <form.Field name="password">
                    {(field) => {
                      const hasFieldErrors =
                        field.state.meta.isTouched && !field.state.meta.isValid;
                      const hasServerError =
                        resolvedError?.field === 'password';
                      const isInvalid = hasFieldErrors || hasServerError;
                      const errorId = `${field.name}-error`;
                      return (
                        <Field data-disabled={busy} data-invalid={isInvalid}>
                          <FieldLabel htmlFor={field.name}>
                            {t(m.auth_password_label)}
                          </FieldLabel>
                          <Input
                            aria-describedby={getDescribedBy(
                              errorId,
                              hasFieldErrors,
                              hasServerError,
                            )}
                            aria-invalid={isInvalid}
                            autoComplete={
                              isSignUp ? 'new-password' : 'current-password'
                            }
                            disabled={busy}
                            id={field.name}
                            name={field.name}
                            onBlur={field.handleBlur}
                            onChange={(event) => {
                              setAuthError(null);
                              field.handleChange(event.target.value);
                            }}
                            placeholder={
                              isSignUp
                                ? t(m.auth_password_min_placeholder, {
                                    minLength: DEFAULT_MIN_PASSWORD_LENGTH,
                                  })
                                : t(m.auth_password_enter_placeholder)
                            }
                            type="password"
                            value={field.state.value}
                          />
                          {hasFieldErrors ? (
                            <FieldError
                              errors={localizeFieldErrors(
                                field.state.meta.errors,
                                formatFieldError,
                              )}
                              id={errorId}
                            />
                          ) : isSignUp ? (
                            <FieldDescription className="text-xs">
                              {t(m.auth_password_hint, {
                                minLength: DEFAULT_MIN_PASSWORD_LENGTH,
                              })}
                            </FieldDescription>
                          ) : null}
                        </Field>
                      );
                    }}
                  </form.Field>
                </FieldGroup>

                {resolvedError ? (
                  <Alert id="auth-form-error" variant="destructive">
                    <AlertCircleIcon />
                    <AlertDescription>{resolvedError.message}</AlertDescription>
                  </Alert>
                ) : null}

                <div className="pt-1">
                  <Button className="w-full" disabled={busy} type="submit">
                    {busy ? <Spinner data-icon="inline-start" /> : null}
                    {getSubmitLabel(busy)}
                  </Button>
                </div>
              </form>
            );
          }}
        </form.Subscribe>
      </CardContent>

      <CardFooter className="justify-between border-t border-border">
        <span className="text-xs text-muted-foreground">
          {isSignUp ? t(m.auth_already_have_account) : t(m.auth_new_to_upright)}
        </span>
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting) => (
            <Button
              className="px-0"
              disabled={pending || isSubmitting}
              onClick={handleToggleMode}
              size="sm"
              type="button"
              variant="link"
            >
              {isSignUp ? t(m.auth_sign_in_instead) : t(m.auth_create_account)}
            </Button>
          )}
        </form.Subscribe>
      </CardFooter>
    </Card>
  );
};

export default AuthCard;

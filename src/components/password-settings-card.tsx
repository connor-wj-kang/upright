import { DEFAULT_MIN_PASSWORD_LENGTH } from '@convex-dev/auth/methods/username-password';
import { api } from '@convex/_generated/api';
import { revalidateLogic, useForm } from '@tanstack/react-form';
import { Authenticated, useMutation, useQuery } from 'convex/react';
import { AlertCircleIcon, CheckCircle2Icon } from 'lucide-react';
import { useState } from 'react';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { useLocale } from '@/hooks/use-locale';
import {
  type ChangePasswordUserError,
  formatAuthValidationError,
  resolveChangePasswordError,
} from '@/lib/auth-errors';
import { isConvexConfigured } from '@/lib/convex';
import { localizeFieldErrors } from '@/lib/i18n-labels';
import { m } from '@/paraglide/messages';
import {
  type ChangePasswordFormValues,
  changePasswordSchema,
} from '@/shared/auth';

type PasswordErrorState =
  | { error: ChangePasswordUserError; kind: 'userError' }
  | { kind: 'unexpected' };

const DEFAULT_VALUES: ChangePasswordFormValues = {
  currentPassword: '',
  newPassword: '',
  signOutOtherSessions: false,
};

const ChangePasswordForm = () => {
  const { locale, t } = useLocale();
  const user = useQuery(api.users.current);
  const changePassword = useMutation(api.auth.changePassword);
  const [passwordError, setPasswordError] = useState<null | PasswordErrorState>(
    null,
  );
  const [saved, setSaved] = useState(false);

  const clearStatus = () => {
    setPasswordError(null);
    setSaved(false);
  };

  const form = useForm({
    defaultValues: DEFAULT_VALUES,
    onSubmit: async ({ value }) => {
      clearStatus();
      try {
        const result = await changePassword(value);
        if (result.success) {
          form.reset();
          setSaved(true);
        } else {
          setPasswordError({ error: result.userError, kind: 'userError' });
        }
      } catch (cause) {
        console.error('Password change failed:', cause);
        setPasswordError({ kind: 'unexpected' });
      }
    },
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: changePasswordSchema,
    },
  });

  if (!user) {
    return null;
  }

  const resolvedError = passwordError
    ? passwordError.kind === 'userError'
      ? resolveChangePasswordError(passwordError.error, locale)
      : { field: 'form' as const, message: t(m.auth_error_unexpected) }
    : null;

  const formatFieldError = (message: string) =>
    formatAuthValidationError(message, locale);

  const getDescribedBy = (
    fieldErrorId: string,
    hasFieldErrors: boolean,
    hasServerError: boolean,
  ): string | undefined => {
    const ids = [
      hasFieldErrors ? fieldErrorId : null,
      hasServerError ? 'password-form-error' : null,
    ].filter(Boolean);
    return ids.length > 0 ? ids.join(' ') : undefined;
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">{t(m.password_title)}</CardTitle>
        <CardDescription>
          {user.username
            ? t(m.password_description_user, { username: user.username })
            : t(m.password_description_default)}
        </CardDescription>
      </CardHeader>

      <CardContent>
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting) => (
            <form
              className="flex flex-col gap-5"
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                event.stopPropagation();
                void form.handleSubmit();
              }}
            >
              <Input
                aria-hidden="true"
                autoComplete="username"
                className="hidden"
                id="account-username"
                name="username"
                readOnly
                tabIndex={-1}
                type="text"
                value={user.username ?? ''}
              />

              <FieldGroup className="gap-5">
                <form.Field name="currentPassword">
                  {(field) => {
                    const hasFieldErrors =
                      field.state.meta.isTouched && !field.state.meta.isValid;
                    const hasServerError =
                      resolvedError?.field === 'currentPassword';
                    const isInvalid = hasFieldErrors || hasServerError;
                    const errorId = 'current-password-error';
                    return (
                      <Field
                        data-disabled={isSubmitting}
                        data-invalid={isInvalid}
                      >
                        <FieldLabel htmlFor="current-password">
                          {t(m.password_current_label)}
                        </FieldLabel>
                        <Input
                          aria-describedby={getDescribedBy(
                            errorId,
                            hasFieldErrors,
                            hasServerError,
                          )}
                          aria-invalid={isInvalid}
                          autoComplete="current-password"
                          disabled={isSubmitting}
                          id="current-password"
                          name={field.name}
                          onBlur={field.handleBlur}
                          onChange={(event) => {
                            clearStatus();
                            field.handleChange(event.target.value);
                          }}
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
                        ) : null}
                      </Field>
                    );
                  }}
                </form.Field>

                <form.Field name="newPassword">
                  {(field) => {
                    const hasFieldErrors =
                      field.state.meta.isTouched && !field.state.meta.isValid;
                    const hasServerError =
                      resolvedError?.field === 'newPassword';
                    const isInvalid = hasFieldErrors || hasServerError;
                    const errorId = 'new-password-error';
                    return (
                      <Field
                        data-disabled={isSubmitting}
                        data-invalid={isInvalid}
                      >
                        <FieldLabel htmlFor="new-password">
                          {t(m.password_new_label)}
                        </FieldLabel>
                        <Input
                          aria-describedby={getDescribedBy(
                            errorId,
                            hasFieldErrors,
                            hasServerError,
                          )}
                          aria-invalid={isInvalid}
                          autoComplete="new-password"
                          disabled={isSubmitting}
                          id="new-password"
                          name={field.name}
                          onBlur={field.handleBlur}
                          onChange={(event) => {
                            clearStatus();
                            field.handleChange(event.target.value);
                          }}
                          placeholder={t(m.auth_password_min_placeholder, {
                            minLength: DEFAULT_MIN_PASSWORD_LENGTH,
                          })}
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
                        ) : null}
                      </Field>
                    );
                  }}
                </form.Field>

                <form.Field name="signOutOtherSessions">
                  {(field) => (
                    <Field
                      data-disabled={isSubmitting}
                      orientation="horizontal"
                    >
                      <Checkbox
                        checked={field.state.value}
                        disabled={isSubmitting}
                        id="sign-out-other-sessions"
                        name={field.name}
                        onBlur={field.handleBlur}
                        onCheckedChange={(checked) => {
                          clearStatus();
                          field.handleChange(checked);
                        }}
                      />
                      <FieldLabel htmlFor="sign-out-other-sessions">
                        {t(m.password_sign_out_other_sessions)}
                      </FieldLabel>
                    </Field>
                  )}
                </form.Field>
              </FieldGroup>

              {resolvedError ? (
                <Alert id="password-form-error" variant="destructive">
                  <AlertCircleIcon />
                  <AlertDescription>{resolvedError.message}</AlertDescription>
                </Alert>
              ) : null}

              <div className="flex items-center gap-3 pt-1">
                <Button disabled={isSubmitting} type="submit">
                  {isSubmitting ? <Spinner data-icon="inline-start" /> : null}
                  {isSubmitting ? t(m.password_updating) : t(m.password_update)}
                </Button>
                {saved ? (
                  <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <CheckCircle2Icon className="size-4 text-primary" />
                    {t(m.password_updated)}
                  </p>
                ) : null}
              </div>
            </form>
          )}
        </form.Subscribe>
      </CardContent>
    </Card>
  );
};

const PasswordSettingsCard = () => {
  if (!isConvexConfigured) {
    return null;
  }

  return (
    <Authenticated>
      <ChangePasswordForm />
    </Authenticated>
  );
};

export default PasswordSettingsCard;

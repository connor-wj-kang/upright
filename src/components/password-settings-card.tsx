import { DEFAULT_MIN_PASSWORD_LENGTH } from '@convex-dev/auth/methods/username-password';
import { api } from '@convex/_generated/api';
import { Authenticated, useMutation, useQuery } from 'convex/react';
import { AlertCircleIcon, CheckCircle2Icon, Loader2Icon } from 'lucide-react';
import { type FormEvent, useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useLocale } from '@/hooks/use-locale';
import {
  type ChangePasswordUserError,
  formatChangePasswordError,
} from '@/lib/auth-errors';
import { isConvexConfigured } from '@/lib/convex';
import { m } from '@/paraglide/messages';

type PasswordErrorState =
  | { error: ChangePasswordUserError; kind: 'userError' }
  | { kind: 'unexpected' };

const ChangePasswordForm = () => {
  const { locale, t } = useLocale();
  const user = useQuery(api.users.current);
  const changePassword = useMutation(api.auth.changePassword);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [signOutOtherSessions, setSignOutOtherSessions] = useState(false);
  const [pending, setPending] = useState(false);
  const [passwordError, setPasswordError] = useState<null | PasswordErrorState>(
    null,
  );
  const [saved, setSaved] = useState(false);

  if (!user) {
    return null;
  }

  const error = passwordError
    ? passwordError.kind === 'userError'
      ? formatChangePasswordError(passwordError.error, locale)
      : t(m.auth_error_unexpected)
    : null;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPasswordError(null);
    setSaved(false);
    setPending(true);

    try {
      const result = await changePassword({
        currentPassword,
        newPassword,
        signOutOtherSessions,
      });

      if (result.success) {
        setCurrentPassword('');
        setNewPassword('');
        setSignOutOtherSessions(false);
        setSaved(true);
      } else {
        setPasswordError({ error: result.userError, kind: 'userError' });
      }
    } catch (cause) {
      console.error('Password change failed:', cause);
      setPasswordError({ kind: 'unexpected' });
    } finally {
      setPending(false);
    }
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
        <form
          className="flex flex-col gap-5"
          onSubmit={(event) => void handleSubmit(event)}
        >
          <input
            autoComplete="username"
            className="hidden"
            id="account-username"
            name="username"
            readOnly
            type="text"
            value={user.username ?? ''}
          />

          <div className="flex flex-col gap-2">
            <Label htmlFor="current-password">
              {t(m.password_current_label)}
            </Label>
            <Input
              aria-invalid={error !== null}
              autoComplete="current-password"
              disabled={pending}
              id="current-password"
              name="current-password"
              onChange={(event) => {
                setPasswordError(null);
                setSaved(false);
                setCurrentPassword(event.target.value);
              }}
              required
              type="password"
              value={currentPassword}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="new-password">{t(m.password_new_label)}</Label>
            <Input
              aria-invalid={error !== null}
              autoComplete="new-password"
              disabled={pending}
              id="new-password"
              minLength={DEFAULT_MIN_PASSWORD_LENGTH}
              name="new-password"
              onChange={(event) => {
                setPasswordError(null);
                setSaved(false);
                setNewPassword(event.target.value);
              }}
              placeholder={t(m.auth_password_min_placeholder, {
                minLength: DEFAULT_MIN_PASSWORD_LENGTH,
              })}
              required
              type="password"
              value={newPassword}
            />
          </div>

          <div className="flex items-center gap-2.5">
            <Checkbox
              checked={signOutOtherSessions}
              disabled={pending}
              id="sign-out-other-sessions"
              onCheckedChange={(checked) => {
                setSaved(false);
                setSignOutOtherSessions(checked);
              }}
            />
            <Label htmlFor="sign-out-other-sessions">
              {t(m.password_sign_out_other_sessions)}
            </Label>
          </div>

          {error ? (
            <div
              className="flex items-start gap-2 rounded-2xl border border-destructive/20 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive"
              role="alert"
            >
              <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          <div className="flex items-center gap-3 pt-1">
            <Button disabled={pending} type="submit">
              {pending ? (
                <Loader2Icon
                  className="animate-spin"
                  data-icon="inline-start"
                />
              ) : null}
              {pending ? t(m.password_updating) : t(m.password_update)}
            </Button>
            {saved ? (
              <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <CheckCircle2Icon className="size-4 text-primary" />
                {t(m.password_updated)}
              </p>
            ) : null}
          </div>
        </form>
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

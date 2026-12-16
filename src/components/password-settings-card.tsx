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
import { formatChangePasswordError } from '@/lib/auth-errors';
import { isConvexConfigured } from '@/lib/convex';

const ChangePasswordForm = () => {
  const user = useQuery(api.users.current);
  const changePassword = useMutation(api.auth.changePassword);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [signOutOtherSessions, setSignOutOtherSessions] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<null | string>(null);
  const [savedMessage, setSavedMessage] = useState<null | string>(null);

  if (!user) {
    return null;
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSavedMessage(null);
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
        setSavedMessage('Password updated.');
      } else {
        setError(formatChangePasswordError(result.userError));
      }
    } catch (cause) {
      console.error('Password change failed:', cause);
      setError('Something went wrong. Please try again.');
    } finally {
      setPending(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Account password</CardTitle>
        <CardDescription>
          {user.username
            ? `Update the Convex Auth password for @${user.username}.`
            : 'Update your Convex Auth password.'}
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
            <Label htmlFor="current-password">Current password</Label>
            <Input
              aria-invalid={error !== null}
              autoComplete="current-password"
              disabled={pending}
              id="current-password"
              name="current-password"
              onChange={(event) => {
                setError(null);
                setSavedMessage(null);
                setCurrentPassword(event.target.value);
              }}
              required
              type="password"
              value={currentPassword}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="new-password">New password</Label>
            <Input
              aria-invalid={error !== null}
              autoComplete="new-password"
              disabled={pending}
              id="new-password"
              minLength={DEFAULT_MIN_PASSWORD_LENGTH}
              name="new-password"
              onChange={(event) => {
                setError(null);
                setSavedMessage(null);
                setNewPassword(event.target.value);
              }}
              placeholder={`At least ${DEFAULT_MIN_PASSWORD_LENGTH} characters`}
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
                setSavedMessage(null);
                setSignOutOtherSessions(checked);
              }}
            />
            <Label htmlFor="sign-out-other-sessions">
              Sign out of all other sessions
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
              {pending ? 'Updating password…' : 'Update password'}
            </Button>
            {savedMessage ? (
              <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <CheckCircle2Icon className="size-4 text-primary" />
                {savedMessage}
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

import { DEFAULT_MIN_PASSWORD_LENGTH } from '@convex-dev/auth/methods/username-password';
import {
  useSignInWithUsernamePassword,
  useSignUpWithUsernamePassword,
} from '@convex-dev/auth/methods/username-password/react';
import { api } from '@convex/_generated/api';
import { AlertCircleIcon, Loader2Icon } from 'lucide-react';
import { type FormEvent, useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useLocale } from '@/hooks/use-locale';
import {
  formatSignInError,
  formatSignUpError,
  type SignInUserError,
  type SignUpUserError,
} from '@/lib/auth-errors';
import { m } from '@/paraglide/messages';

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
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<AuthErrorState | null>(null);

  const pending = signingIn || signingUp;
  const isSignUp = mode === 'signUp';
  const error = authError
    ? authError.mode === 'signUp'
      ? formatSignUpError(authError.error, locale)
      : formatSignInError(authError.error, locale)
    : null;

  const handleToggleMode = () => {
    setMode((current) => (current === 'signIn' ? 'signUp' : 'signIn'));
    setPassword('');
    setAuthError(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthError(null);

    if (isSignUp) {
      const result = await signUp({ password, username });
      if (result.status === 'error') {
        setAuthError({ error: result.userError, mode: 'signUp' });
      }
      return;
    }

    const result = await signIn({ password, username });
    if (result.status === 'error') {
      setAuthError({ error: result.userError, mode: 'signIn' });
    }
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
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => void handleSubmit(event)}
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="username">{t(m.auth_username_label)}</Label>
            <Input
              aria-invalid={error !== null}
              autoComplete="username"
              disabled={pending}
              id="username"
              name="username"
              onChange={(event) => {
                setAuthError(null);
                setUsername(event.target.value);
              }}
              placeholder={t(m.auth_username_placeholder)}
              required
              type="text"
              value={username}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="password">{t(m.auth_password_label)}</Label>
            <Input
              aria-invalid={error !== null}
              autoComplete={isSignUp ? 'new-password' : 'current-password'}
              disabled={pending}
              id="password"
              minLength={isSignUp ? DEFAULT_MIN_PASSWORD_LENGTH : undefined}
              name="password"
              onChange={(event) => {
                setAuthError(null);
                setPassword(event.target.value);
              }}
              placeholder={
                isSignUp
                  ? t(m.auth_password_min_placeholder, {
                      minLength: DEFAULT_MIN_PASSWORD_LENGTH,
                    })
                  : t(m.auth_password_enter_placeholder)
              }
              required
              type="password"
              value={password}
            />
            {isSignUp ? (
              <p className="text-xs text-muted-foreground">
                {t(m.auth_password_hint, {
                  minLength: DEFAULT_MIN_PASSWORD_LENGTH,
                })}
              </p>
            ) : null}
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

          <div className="pt-1">
            <Button className="w-full" disabled={pending} type="submit">
              {pending ? (
                <Loader2Icon
                  className="animate-spin"
                  data-icon="inline-start"
                />
              ) : null}
              {isSignUp
                ? pending
                  ? t(m.auth_creating_account)
                  : t(m.auth_create_account)
                : pending
                  ? t(m.auth_signing_in)
                  : t(m.auth_sign_in)}
            </Button>
          </div>
        </form>
      </CardContent>

      <CardFooter className="justify-between border-t border-border">
        <span className="text-xs text-muted-foreground">
          {isSignUp ? t(m.auth_already_have_account) : t(m.auth_new_to_upright)}
        </span>
        <Button
          className="px-0"
          disabled={pending}
          onClick={handleToggleMode}
          size="sm"
          type="button"
          variant="link"
        >
          {isSignUp ? t(m.auth_sign_in_instead) : t(m.auth_create_account)}
        </Button>
      </CardFooter>
    </Card>
  );
};

export default AuthCard;

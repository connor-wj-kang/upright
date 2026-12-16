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
import { formatSignInError, formatSignUpError } from '@/lib/auth-errors';

type AuthMode = 'signIn' | 'signUp';

const AuthCard = () => {
  const { pending: signingIn, signIn } = useSignInWithUsernamePassword(
    api.auth,
  );
  const { pending: signingUp, signUp } = useSignUpWithUsernamePassword(
    api.auth,
  );
  const [mode, setMode] = useState<AuthMode>('signIn');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<null | string>(null);

  const pending = signingIn || signingUp;
  const isSignUp = mode === 'signUp';

  const handleToggleMode = () => {
    setMode((current) => (current === 'signIn' ? 'signUp' : 'signIn'));
    setPassword('');
    setError(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (isSignUp) {
      const result = await signUp({ password, username });
      if (result.status === 'error') {
        setError(formatSignUpError(result.userError));
      }
      return;
    }

    const result = await signIn({ password, username });
    if (result.status === 'error') {
      setError(formatSignInError(result.userError));
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">
          {isSignUp ? 'Create an account' : 'Sign in to Upright'}
        </CardTitle>
        <CardDescription>
          {isSignUp
            ? 'Choose a username and password to start syncing tasks with Convex.'
            : 'Sign in with Convex Auth to access your real-time tasks.'}
        </CardDescription>
      </CardHeader>

      <CardContent>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => void handleSubmit(event)}
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="username">Username</Label>
            <Input
              aria-invalid={error !== null}
              autoComplete="username"
              disabled={pending}
              id="username"
              name="username"
              onChange={(event) => {
                setError(null);
                setUsername(event.target.value);
              }}
              placeholder="e.g. alex"
              required
              type="text"
              value={username}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="password">Password</Label>
            <Input
              aria-invalid={error !== null}
              autoComplete={isSignUp ? 'new-password' : 'current-password'}
              disabled={pending}
              id="password"
              minLength={isSignUp ? DEFAULT_MIN_PASSWORD_LENGTH : undefined}
              name="password"
              onChange={(event) => {
                setError(null);
                setPassword(event.target.value);
              }}
              placeholder={
                isSignUp
                  ? `At least ${DEFAULT_MIN_PASSWORD_LENGTH} characters`
                  : 'Enter your password'
              }
              required
              type="password"
              value={password}
            />
            {isSignUp ? (
              <p className="text-xs text-muted-foreground">
                Use at least {DEFAULT_MIN_PASSWORD_LENGTH} characters and avoid
                common passwords.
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
                  ? 'Creating account…'
                  : 'Create account'
                : pending
                  ? 'Signing in…'
                  : 'Sign in'}
            </Button>
          </div>
        </form>
      </CardContent>

      <CardFooter className="justify-between border-t border-border">
        <span className="text-xs text-muted-foreground">
          {isSignUp ? 'Already have an account?' : 'New to Upright?'}
        </span>
        <Button
          className="px-0"
          disabled={pending}
          onClick={handleToggleMode}
          size="sm"
          type="button"
          variant="link"
        >
          {isSignUp ? 'Sign in instead' : 'Create account'}
        </Button>
      </CardFooter>
    </Card>
  );
};

export default AuthCard;

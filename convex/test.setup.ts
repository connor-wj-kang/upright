/// <reference types="vite/client" />
import { registerPassword } from '@convex-dev/auth/components/password/test';
import { registerUsername } from '@convex-dev/auth/components/username/test';
import { registerCore, sessionIdentity } from '@convex-dev/auth/test';
import { convexTest } from 'convex-test';

import { api } from './_generated/api';
import schema from './schema';

export const modules = import.meta.glob([
  './**/*.{ts,js}',
  '!./**/*.test.ts',
  '!./**/*.setup.ts',
]);

export const createConvexTest = () => {
  const t = convexTest(schema, modules);
  registerCore(t);
  registerPassword(t);
  registerUsername(t);
  return t;
};

export const signUpTestUser = async (
  t: ReturnType<typeof createConvexTest>,
  credentials: { password: string; username: string },
) => {
  const result = await t.mutation(
    api.auth.signUpWithUsernamePassword,
    credentials,
  );
  if (result.status !== 'complete') {
    throw new Error(
      `Expected test sign-up to succeed, received: ${JSON.stringify(result)}`,
    );
  }
  return {
    asUser: t.withIdentity(sessionIdentity(result.tokens)),
    tokens: result.tokens,
  };
};

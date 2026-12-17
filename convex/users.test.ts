import { describe, expect, it } from 'vitest';

import type { Id } from './_generated/dataModel';

import { api } from './_generated/api';
import { createConvexTest, signUpTestUser } from './test.setup';

describe('users and auth', () => {
  it('returns null for current user when unauthenticated', async () => {
    const t = createConvexTest();

    expect(await t.query(api.users.current)).toBeNull();
  });

  it('returns the signed-in user and clears session on sign out', async () => {
    const t = createConvexTest();
    const { asUser, tokens } = await signUpTestUser(t, {
      password: 'correct-horse-battery-staple',
      username: 'connor',
    });

    const current = await asUser.query(api.users.current);
    expect(current).toEqual({
      id: tokens.userId,
      username: 'connor',
    });

    const badSignIn = await t.mutation(api.auth.signInWithUsernamePassword, {
      password: 'wrong-password-1234',
      username: 'connor',
    });
    expect(badSignIn).toEqual({
      status: 'error',
      userError: { error: 'INVALID_CREDENTIALS' },
    });

    await asUser.mutation(api.auth.signOut, {
      refreshToken: tokens.refreshToken,
    });
    expect(await asUser.query(api.users.current)).toBeNull();
  });

  it('returns null when the signed-in user document is missing', async () => {
    const t = createConvexTest();
    const { asUser, tokens } = await signUpTestUser(t, {
      password: 'correct-horse-battery-staple',
      username: 'ghost',
    });

    await t.run(async (ctx) => {
      await ctx.db.delete('users', tokens.userId as Id<'users'>);
    });

    expect(await asUser.query(api.users.current)).toBeNull();
  });
});

import { sessionIdentity } from '@convex-dev/auth/test';
import { describe, expect, it } from 'vitest';

import { api } from './_generated/api';
import { createConvexTest, signUpTestUser } from './test.setup';

describe('auth', () => {
  it('completes a valid signInWithUsernamePassword round-trip and tracks isAuthenticated', async () => {
    const t = createConvexTest();

    expect(await t.query(api.auth.isAuthenticated)).toBe(false);

    const signUp = await signUpTestUser(t, {
      password: 'correct-horse-battery-staple',
      username: 'alice',
    });

    expect(await signUp.asUser.query(api.auth.isAuthenticated)).toBe(true);

    const signIn = await t.mutation(api.auth.signInWithUsernamePassword, {
      password: 'correct-horse-battery-staple',
      username: 'alice',
    });

    expect(signIn.status).toBe('complete');
    if (signIn.status !== 'complete') {
      throw new Error('Expected signInWithUsernamePassword to succeed');
    }

    expect(signIn.tokens.userId).toBe(signUp.tokens.userId);
    const asSignedIn = t.withIdentity(sessionIdentity(signIn.tokens));
    expect(await asSignedIn.query(api.auth.isAuthenticated)).toBe(true);
    expect(await asSignedIn.query(api.users.current)).toEqual({
      id: signUp.tokens.userId,
      username: 'alice',
    });

    const missingUser = await t.mutation(api.auth.signInWithUsernamePassword, {
      password: 'correct-horse-battery-staple',
      username: 'does-not-exist',
    });
    expect(missingUser).toEqual({
      status: 'error',
      userError: { error: 'USER_NOT_FOUND' },
    });

    await asSignedIn.mutation(api.auth.signOut, {
      refreshToken: signIn.tokens.refreshToken,
    });
    expect(await asSignedIn.query(api.auth.isAuthenticated)).toBe(false);
    expect(await signUp.asUser.query(api.auth.isAuthenticated)).toBe(true);
  });

  it('rejects duplicate usernames on sign up', async () => {
    const t = createConvexTest();

    await signUpTestUser(t, {
      password: 'correct-horse-battery-staple',
      username: 'alice',
    });

    const duplicate = await t.mutation(api.auth.signUpWithUsernamePassword, {
      password: 'another-strong-passphrase-42',
      username: 'alice',
    });

    expect(duplicate).toEqual({
      status: 'error',
      userError: { error: 'USERNAME_TAKEN' },
    });
  });

  it('rotates valid refresh tokens and returns noSession for revoked or unknown tokens', async () => {
    const t = createConvexTest();
    const { tokens } = await signUpTestUser(t, {
      password: 'correct-horse-battery-staple',
      username: 'bob',
    });

    const refreshed = await t.mutation(api.auth.refreshSession, {
      refreshToken: tokens.refreshToken,
    });

    expect(refreshed.kind).toBe('rotated');
    if (refreshed.kind !== 'rotated') {
      throw new Error('Expected refreshSession to rotate tokens');
    }

    expect(refreshed.tokens.userId).toBe(tokens.userId);
    expect(refreshed.tokens.refreshToken).not.toBe(tokens.refreshToken);

    const asRefreshed = t.withIdentity(sessionIdentity(refreshed.tokens));
    expect(await asRefreshed.query(api.auth.isAuthenticated)).toBe(true);

    await asRefreshed.mutation(api.auth.signOut, {
      refreshToken: refreshed.tokens.refreshToken,
    });

    expect(
      await t.mutation(api.auth.refreshSession, {
        refreshToken: refreshed.tokens.refreshToken,
      }),
    ).toEqual({ kind: 'noSession' });

    expect(
      await t.mutation(api.auth.refreshSession, {
        refreshToken: 'non-existent-refresh-token',
      }),
    ).toEqual({ kind: 'noSession' });
  });

  it('validates authentication and current password when changing password', async () => {
    const t = createConvexTest();

    const unauthenticated = await t.mutation(api.auth.changePassword, {
      currentPassword: 'correct-horse-battery-staple',
      newPassword: 'brand-new-strong-passphrase-99',
    });
    expect(unauthenticated).toEqual({
      success: false,
      userError: { error: 'NOT_LOGGED_IN' },
    });

    const { asUser } = await signUpTestUser(t, {
      password: 'correct-horse-battery-staple',
      username: 'carol',
    });

    const wrongPassword = await asUser.mutation(api.auth.changePassword, {
      currentPassword: 'wrong-current-password-123',
      newPassword: 'brand-new-strong-passphrase-99',
    });
    expect(wrongPassword).toEqual({
      success: false,
      userError: { error: 'INVALID_CREDENTIALS' },
    });

    const changed = await asUser.mutation(api.auth.changePassword, {
      currentPassword: 'correct-horse-battery-staple',
      newPassword: 'brand-new-strong-passphrase-99',
    });
    expect(changed).toEqual({ success: true });

    const oldPasswordSignIn = await t.mutation(
      api.auth.signInWithUsernamePassword,
      {
        password: 'correct-horse-battery-staple',
        username: 'carol',
      },
    );
    expect(oldPasswordSignIn).toEqual({
      status: 'error',
      userError: { error: 'INVALID_CREDENTIALS' },
    });

    const newPasswordSignIn = await t.mutation(
      api.auth.signInWithUsernamePassword,
      {
        password: 'brand-new-strong-passphrase-99',
        username: 'carol',
      },
    );
    expect(newPasswordSignIn.status).toBe('complete');
  });

  it('invalidates other sessions only when changePassword sets signOutOtherSessions', async () => {
    const t = createConvexTest();
    const primarySession = await signUpTestUser(t, {
      password: 'correct-horse-battery-staple',
      username: 'dave',
    });

    const secondSignIn = await t.mutation(api.auth.signInWithUsernamePassword, {
      password: 'correct-horse-battery-staple',
      username: 'dave',
    });
    if (secondSignIn.status !== 'complete') {
      throw new Error('Expected second sign-in to succeed');
    }
    const secondSession = t.withIdentity(sessionIdentity(secondSignIn.tokens));

    const keepOtherSessions = await primarySession.asUser.mutation(
      api.auth.changePassword,
      {
        currentPassword: 'correct-horse-battery-staple',
        newPassword: 'intermediate-strong-passphrase-77',
        signOutOtherSessions: false,
      },
    );
    expect(keepOtherSessions).toEqual({ success: true });
    expect(await secondSession.query(api.auth.isAuthenticated)).toBe(true);

    const revokeOtherSessions = await primarySession.asUser.mutation(
      api.auth.changePassword,
      {
        currentPassword: 'intermediate-strong-passphrase-77',
        newPassword: 'final-strong-passphrase-88',
        signOutOtherSessions: true,
      },
    );
    expect(revokeOtherSessions).toEqual({ success: true });

    expect(await primarySession.asUser.query(api.auth.isAuthenticated)).toBe(
      true,
    );
    expect(await secondSession.query(api.auth.isAuthenticated)).toBe(false);
    expect(
      await t.mutation(api.auth.refreshSession, {
        refreshToken: secondSignIn.tokens.refreshToken,
      }),
    ).toEqual({ kind: 'noSession' });

    const finalSignIn = await t.mutation(api.auth.signInWithUsernamePassword, {
      password: 'final-strong-passphrase-88',
      username: 'dave',
    });
    expect(finalSignIn.status).toBe('complete');
  });
});

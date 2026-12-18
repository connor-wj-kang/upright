import crypto from 'node:crypto';

import { expect, test } from './fixtures';

const e2eConvexUrl = process.env.E2E_CONVEX_URL?.trim();

test.describe('Convex auth and account settings', () => {
  test.skip(!e2eConvexUrl, 'Requires E2E_CONVEX_URL');

  test('completes sign-up, password update, sign-out, and sign-in against live Convex', async ({
    page,
  }) => {
    test.setTimeout(60_000);

    const suffix = `${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
    const username = `e2e_${suffix}`;
    const initialPassword = `upright-e2e-${crypto.randomBytes(6).toString('hex')}`;
    const updatedPassword = `upright-e2e-next-${crypto.randomBytes(6).toString('hex')}`;

    await page.getByRole('link', { exact: true, name: 'Settings' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Settings' }),
    ).toBeVisible();

    await expect(page.getByText('Sign in to Upright')).toBeVisible({
      timeout: 20_000,
    });

    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByText('Create an account')).toBeVisible();

    await page.getByLabel('Username').fill(username);
    await page.getByLabel('Password').fill(initialPassword);
    await page.getByRole('button', { name: 'Create account' }).click();

    const accountTrigger = page.getByRole('button', { name: `@${username}` });
    await expect(accountTrigger).toBeVisible({ timeout: 20_000 });
    await expect(
      page.getByText(`Update the Convex Auth password for @${username}.`),
    ).toBeVisible({ timeout: 20_000 });

    await page.getByLabel('Current password').fill(initialPassword);
    await page.getByLabel('New password').fill(updatedPassword);
    await page.getByRole('button', { name: 'Update password' }).click();
    await expect(page.getByText('Password updated.')).toBeVisible({
      timeout: 15_000,
    });

    await accountTrigger.click();
    await expect(page.getByText(`Signed in as @${username}`)).toBeVisible();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();

    await expect(page.getByText('Sign in to Upright')).toBeVisible({
      timeout: 20_000,
    });
    await expect(accountTrigger).toBeHidden();

    await page.getByLabel('Username').fill(username);
    await page.getByLabel('Password').fill(updatedPassword);
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(accountTrigger).toBeVisible({ timeout: 20_000 });
    await expect(
      page.getByText(`Update the Convex Auth password for @${username}.`),
    ).toBeVisible({ timeout: 20_000 });

    await accountTrigger.click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page.getByText('Sign in to Upright')).toBeVisible({
      timeout: 20_000,
    });
    await expect(accountTrigger).toBeHidden();
  });
});

import crypto from 'node:crypto';

import { expect, test } from './fixtures';

const e2eConvexUrl = process.env.E2E_CONVEX_URL?.trim();

test.describe('Convex auth and real-time tasks', () => {
  test.skip(!e2eConvexUrl, 'Requires E2E_CONVEX_URL');

  test('completes sign-up, task CRUD, sign-out, and sign-in against live Convex', async ({
    page,
  }) => {
    test.setTimeout(60_000);

    const suffix = `${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
    const username = `e2e_${suffix}`;
    const password = `upright-e2e-${crypto.randomBytes(6).toString('hex')}`;
    const taskTitle = `Preview E2E task ${suffix}`;

    await expect(page.getByText('Sign in to Upright')).toBeVisible({
      timeout: 20_000,
    });

    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByText('Create an account')).toBeVisible();

    await page.getByLabel('Username').fill(username);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Create account' }).click();

    await expect(
      page.getByText(`Synced live with Convex for @${username}.`),
    ).toBeVisible({ timeout: 20_000 });
    const accountTrigger = page.getByRole('button', { name: `@${username}` });
    await expect(accountTrigger).toBeVisible();
    await expect(page.getByText('No tasks yet')).toBeVisible();
    await expect(page.getByText('0 left · 0 total')).toBeVisible();

    const taskInput = page.getByLabel('New task');
    await taskInput.fill(taskTitle);
    await page.getByRole('button', { name: 'Add' }).click();

    const taskCheckbox = page.getByRole('checkbox', { name: taskTitle });
    await expect(taskCheckbox).toBeVisible({ timeout: 15_000 });
    await expect(taskCheckbox).not.toBeChecked();
    await expect(taskInput).toHaveValue('');
    await expect(page.getByText('1 left · 1 total')).toBeVisible();
    await expect(page.getByText('0 of 1 completed')).toBeVisible();

    await taskCheckbox.click();
    await expect(taskCheckbox).toBeChecked({ timeout: 15_000 });
    await expect(page.getByText('0 left · 1 total')).toBeVisible();
    await expect(page.getByText('1 of 1 completed')).toBeVisible();

    await accountTrigger.click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();

    await expect(page.getByText('Sign in to Upright')).toBeVisible({
      timeout: 20_000,
    });
    await expect(accountTrigger).toBeHidden();

    await page.getByLabel('Username').fill(username);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(
      page.getByText(`Synced live with Convex for @${username}.`),
    ).toBeVisible({ timeout: 20_000 });
    await expect(taskCheckbox).toBeVisible({ timeout: 15_000 });
    await expect(taskCheckbox).toBeChecked();
    await expect(page.getByText('1 of 1 completed')).toBeVisible();

    await page.getByRole('button', { name: `Delete "${taskTitle}"` }).click();
    await expect(taskCheckbox).toBeHidden({ timeout: 15_000 });
    await expect(page.getByText('No tasks yet')).toBeVisible();
    await expect(page.getByText('0 left · 0 total')).toBeVisible();

    await accountTrigger.click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page.getByText('Sign in to Upright')).toBeVisible({
      timeout: 20_000,
    });
  });
});

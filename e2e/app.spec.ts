import { expect, test } from './fixtures';

test.describe('Upright Electron app', () => {
  test('renders home view and updates Zustand counter', async ({ page }) => {
    await expect(page).toHaveTitle('Upright');
    await expect(page.getByText('Welcome, User')).toBeVisible();

    const incrementButton = page.getByRole('button', { name: 'Increment' });
    const resetButton = page.getByRole('button', { name: 'Reset' });

    await incrementButton.click();
    await incrementButton.click();
    await expect(page.getByText('2', { exact: true })).toBeVisible();

    await resetButton.click();
    await expect(page.getByText('0', { exact: true })).toBeVisible();
  });

  test('validates settings form input', async ({ page }) => {
    await page.getByRole('link', { exact: true, name: 'Settings' }).click();

    const displayNameInput = page.getByLabel('Display name');
    await displayNameInput.fill('   ');

    await expect(page.getByText('Display name is required')).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Save settings' }),
    ).toBeDisabled();
  });

  test('persists settings in electron-store across app restarts', async ({
    electronApp,
    launchElectron,
    page,
    userDataDir,
  }) => {
    await page.getByRole('link', { exact: true, name: 'Settings' }).click();

    await page.getByLabel('Display name').fill('Connor');
    await page.getByRole('checkbox', { name: 'Enable notifications' }).click();
    await page.getByRole('button', { name: 'Save settings' }).click();

    await expect(
      page.getByText('Settings saved to electron-store.'),
    ).toBeVisible();

    await page.getByRole('link', { name: 'Home' }).click();
    await expect(page.getByText('Welcome, Connor')).toBeVisible();
    await expect(page.getByText('Off', { exact: true })).toBeVisible();

    await electronApp.close();

    const restartedApp = await launchElectron(userDataDir);
    const restartedPage = await restartedApp.firstWindow();
    await restartedPage.waitForLoadState('domcontentloaded');

    await expect(restartedPage.getByText('Welcome, Connor')).toBeVisible();
    await expect(restartedPage.getByText('Off', { exact: true })).toBeVisible();
  });
});

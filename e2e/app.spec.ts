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

  test('switches language reactively and persists locale across app restarts', async ({
    electronApp,
    launchElectron,
    page,
    userDataDir,
  }) => {
    await page.getByRole('button', { name: 'Increment' }).click();
    await expect(page.getByText('1', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Switch language' }).click();
    await page.getByRole('menuitemradio', { name: '简体中文' }).click();

    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
    await expect(page.getByText('欢迎，User')).toBeVisible();
    await expect(page.getByText('1', { exact: true })).toBeVisible();

    await page.getByRole('link', { exact: true, name: '设置' }).click();
    await expect(page.getByLabel('显示名称')).toBeVisible();

    await page.getByLabel('显示名称').fill('   ');
    await expect(page.getByText('请输入显示名称')).toBeVisible();

    await page.getByLabel('显示名称').fill('小陈');
    await page.getByRole('button', { name: '保存设置' }).click();
    await expect(page.getByText('设置已保存到 electron-store。')).toBeVisible();

    await electronApp.close();

    const restartedApp = await launchElectron(userDataDir);
    const restartedPage = await restartedApp.firstWindow();
    await restartedPage.waitForLoadState('domcontentloaded');

    await expect(restartedPage.locator('html')).toHaveAttribute(
      'lang',
      'zh-CN',
    );
    await expect(restartedPage.getByText('欢迎，小陈')).toBeVisible();
  });

  test('switches theme in settings and persists it across app restarts', async ({
    electronApp,
    launchElectron,
    page,
    userDataDir,
  }) => {
    await page.getByRole('link', { exact: true, name: 'Settings' }).click();

    await page.getByRole('combobox', { name: 'Theme' }).click();
    await page.getByRole('option', { name: 'Dark' }).click();
    await page.getByRole('button', { name: 'Save settings' }).click();

    await expect(
      page.getByText('Settings saved to electron-store.'),
    ).toBeVisible();
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);

    await page.getByRole('link', { name: 'Home' }).click();
    await expect(page.getByText('Dark', { exact: true })).toBeVisible();

    await electronApp.close();

    const restartedApp = await launchElectron(userDataDir);
    const restartedPage = await restartedApp.firstWindow();
    await restartedPage.waitForLoadState('domcontentloaded');

    await expect(restartedPage.locator('html')).toHaveClass(/\bdark\b/);
    await expect(
      restartedPage.getByText('Dark', { exact: true }),
    ).toBeVisible();

    await restartedPage
      .getByRole('link', { exact: true, name: 'Settings' })
      .click();
    await expect(
      restartedPage.getByRole('combobox', { name: 'Theme' }),
    ).toContainText('Dark');
  });
});

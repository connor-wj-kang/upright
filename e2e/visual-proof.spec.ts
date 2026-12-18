import type { Page } from '@playwright/test';

import {
  assertDefaultLaunchWindowLayout,
  assertNoCriticalOrSeriousA11yViolations,
  captureVisualProof,
  expect,
  setVisualProofWindowSize,
  test,
} from './fixtures';

const selectTheme = async (
  page: Page,
  toggleLabel: string,
  optionLabel: string,
  expectedClass: 'dark' | 'light',
): Promise<void> => {
  await page.getByRole('button', { name: toggleLabel }).click();
  await page.getByRole('menuitemradio', { name: optionLabel }).click();
  await expect(page.getByRole('menu')).toBeHidden();
  await expect(page.locator('html')).toHaveClass(
    new RegExp(`\\b${expectedClass}\\b`),
  );
  const oppositeClass = expectedClass === 'dark' ? 'light' : 'dark';
  await expect(page.locator('html')).not.toHaveClass(
    new RegExp(`\\b${oppositeClass}\\b`),
  );
};

const selectChineseLocale = async (page: Page): Promise<void> => {
  await page.getByRole('button', { name: 'Switch language' }).click();
  await page.getByRole('menuitemradio', { name: '简体中文' }).click();
  await expect(page.getByRole('menu')).toBeHidden();
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
};

test.describe('UI visual proof captures', () => {
  test('captures Home view in English light theme', async ({
    electronApp,
    page,
  }, testInfo) => {
    await expect(page).toHaveTitle('Upright');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');

    await selectTheme(page, 'Toggle theme', 'Light', 'light');

    await expect(page.getByText('Connect Convex')).toBeVisible();
    await expect(page.getByText('Welcome, User')).toBeVisible();
    await expect(page.getByText('Light', { exact: true })).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Manage settings' }),
    ).toBeVisible();

    await assertDefaultLaunchWindowLayout(electronApp, page, 'home-en-light');

    await setVisualProofWindowSize(electronApp, page);
    await captureVisualProof(page, testInfo, 'home-en-light');
  });

  test('captures Settings view in English dark theme', async ({
    electronApp,
    page,
  }, testInfo) => {
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');

    await page.getByRole('link', { exact: true, name: 'Settings' }).click();
    await selectTheme(page, 'Toggle theme', 'Dark', 'dark');

    await expect(
      page.getByRole('main').getByText('Settings', { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(
        'Validated with Zod + TanStack Form and persisted via electron-store.',
      ),
    ).toBeVisible();
    await expect(page.getByLabel('Display name')).toBeVisible();
    await expect(
      page.getByRole('combobox', { name: 'Language' }),
    ).toContainText('English');
    await expect(page.getByRole('combobox', { name: 'Theme' })).toContainText(
      'Dark',
    );
    await expect(
      page.getByRole('button', { name: 'Save settings' }),
    ).toBeVisible();

    await assertDefaultLaunchWindowLayout(
      electronApp,
      page,
      'settings-en-dark',
    );

    await setVisualProofWindowSize(electronApp, page);
    await captureVisualProof(page, testInfo, 'settings-en-dark');
  });

  test('captures Home view in Simplified Chinese light theme', async ({
    electronApp,
    page,
  }, testInfo) => {
    await selectChineseLocale(page);
    await selectTheme(page, '切换主题', '浅色', 'light');

    await expect(page.getByText('连接 Convex')).toBeVisible();
    await expect(page.getByText('欢迎，User')).toBeVisible();
    await expect(page.getByText('浅色', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: '管理设置' })).toBeVisible();

    await assertDefaultLaunchWindowLayout(
      electronApp,
      page,
      'home-zh-cn-light',
    );

    await setVisualProofWindowSize(electronApp, page);
    await captureVisualProof(page, testInfo, 'home-zh-cn-light');
  });

  test('captures Settings view in Simplified Chinese dark theme', async ({
    electronApp,
    page,
  }, testInfo) => {
    await selectChineseLocale(page);

    await page.getByRole('link', { exact: true, name: '设置' }).click();
    await selectTheme(page, '切换主题', '深色', 'dark');

    await expect(
      page.getByRole('main').getByText('设置', { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(
        '使用 Zod 与 TanStack Form 校验，并通过 electron-store 持久化保存。',
      ),
    ).toBeVisible();
    await expect(page.getByLabel('显示名称')).toBeVisible();
    await expect(page.getByRole('combobox', { name: '语言' })).toContainText(
      '简体中文',
    );
    await expect(page.getByRole('combobox', { name: '主题' })).toContainText(
      '深色',
    );
    await expect(page.getByRole('button', { name: '保存设置' })).toBeVisible();

    await assertDefaultLaunchWindowLayout(
      electronApp,
      page,
      'settings-zh-cn-dark',
    );

    await setVisualProofWindowSize(electronApp, page);
    await captureVisualProof(page, testInfo, 'settings-zh-cn-dark');
  });
});

test.describe('Rendered accessibility and default viewport checks', () => {
  test('has zero critical or serious WCAG violations on Home in light and dark themes', async ({
    electronApp,
    page,
  }) => {
    await expect(page.getByText('Welcome, User')).toBeVisible();

    await selectTheme(page, 'Toggle theme', 'Light', 'light');
    await assertDefaultLaunchWindowLayout(electronApp, page, 'a11y-home-light');
    await assertNoCriticalOrSeriousA11yViolations(page, 'Home (light theme)');

    await selectTheme(page, 'Toggle theme', 'Dark', 'dark');
    await assertDefaultLaunchWindowLayout(electronApp, page, 'a11y-home-dark');
    await assertNoCriticalOrSeriousA11yViolations(page, 'Home (dark theme)');
  });

  test('has zero critical or serious WCAG violations on Settings in light and dark themes', async ({
    electronApp,
    page,
  }) => {
    await page.getByRole('link', { exact: true, name: 'Settings' }).click();
    await expect(page.getByLabel('Display name')).toBeVisible();

    await selectTheme(page, 'Toggle theme', 'Light', 'light');
    await assertDefaultLaunchWindowLayout(
      electronApp,
      page,
      'a11y-settings-light',
    );
    await assertNoCriticalOrSeriousA11yViolations(
      page,
      'Settings (light theme)',
    );

    await selectTheme(page, 'Toggle theme', 'Dark', 'dark');
    await assertDefaultLaunchWindowLayout(
      electronApp,
      page,
      'a11y-settings-dark',
    );
    await assertNoCriticalOrSeriousA11yViolations(
      page,
      'Settings (dark theme)',
    );
  });
});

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
  await expect(page.getByRole('menu')).toBeVisible();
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
  await expect(
    page.getByRole('heading', { level: 1, name: 'Monitor' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Switch language' }).click();
  await expect(page.getByRole('menu')).toBeVisible();
  await page.getByRole('menuitemradio', { name: '简体中文' }).click();
  await expect(page.getByRole('menu')).toBeHidden();
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
};

test.describe('UI visual proof captures', () => {
  test('captures Monitor view in English light and dark themes', async ({
    electronApp,
    page,
  }, testInfo) => {
    await expect(page).toHaveTitle('Upright');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Monitor' }),
    ).toBeVisible();
    await expect(page.getByText('Camera & calibration')).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Start monitoring' }),
    ).toBeVisible();
    await expect(page.getByText('Live telemetry')).toBeVisible();

    await selectTheme(page, 'Toggle theme', 'Light', 'light');
    await assertDefaultLaunchWindowLayout(
      electronApp,
      page,
      'monitor-en-light',
    );

    await selectTheme(page, 'Toggle theme', 'Dark', 'dark');
    await assertDefaultLaunchWindowLayout(electronApp, page, 'monitor-en-dark');

    await setVisualProofWindowSize(electronApp, page);
    await captureVisualProof(page, testInfo, 'monitor-en-dark');

    await selectTheme(page, 'Toggle theme', 'Light', 'light');
    await captureVisualProof(page, testInfo, 'monitor-en-light');
  });

  test('captures Session Log view in English light and dark themes', async ({
    electronApp,
    page,
  }, testInfo) => {
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');

    await page.getByRole('link', { exact: true, name: 'Session Log' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Session Log' }),
    ).toBeVisible();
    await expect(page.getByText('Posture score')).toBeVisible();
    await expect(page.getByText('Event timeline')).toBeVisible();
    await expect(page.getByText('No session activity yet')).toBeVisible();

    await selectTheme(page, 'Toggle theme', 'Light', 'light');
    await assertDefaultLaunchWindowLayout(
      electronApp,
      page,
      'activity-en-light',
    );

    await selectTheme(page, 'Toggle theme', 'Dark', 'dark');
    await assertDefaultLaunchWindowLayout(
      electronApp,
      page,
      'activity-en-dark',
    );

    await setVisualProofWindowSize(electronApp, page);
    await captureVisualProof(page, testInfo, 'activity-en-dark');

    await selectTheme(page, 'Toggle theme', 'Light', 'light');
    await captureVisualProof(page, testInfo, 'activity-en-light');
  });

  test('captures Settings view in English light and dark themes', async ({
    electronApp,
    page,
  }, testInfo) => {
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');

    await page.getByRole('link', { exact: true, name: 'Settings' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Settings' }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 2, name: 'Posture detection' }),
    ).toBeVisible();
    await expect(page.getByLabel('Display name')).toBeVisible();
    await expect(
      page.getByRole('combobox', { name: 'Language' }),
    ).toContainText('English');
    await expect(
      page.getByRole('button', { name: 'Save settings' }),
    ).toBeVisible();

    await selectTheme(page, 'Toggle theme', 'Light', 'light');
    await expect(page.getByRole('combobox', { name: 'Theme' })).toContainText(
      'Light',
    );
    await assertDefaultLaunchWindowLayout(
      electronApp,
      page,
      'settings-en-light',
    );

    await selectTheme(page, 'Toggle theme', 'Dark', 'dark');
    await expect(page.getByRole('combobox', { name: 'Theme' })).toContainText(
      'Dark',
    );
    await assertDefaultLaunchWindowLayout(
      electronApp,
      page,
      'settings-en-dark',
    );

    await setVisualProofWindowSize(electronApp, page);
    await captureVisualProof(page, testInfo, 'settings-en-dark');

    await selectTheme(page, 'Toggle theme', 'Light', 'light');
    await captureVisualProof(page, testInfo, 'settings-en-light');
  });

  test('captures Monitor view in Simplified Chinese light theme', async ({
    electronApp,
    page,
  }, testInfo) => {
    await selectChineseLocale(page);
    await selectTheme(page, '切换主题', '浅色', 'light');

    await expect(
      page.getByRole('heading', { level: 1, name: '坐姿监测' }),
    ).toBeVisible();
    await expect(page.getByText('摄像头与校准')).toBeVisible();
    await expect(page.getByRole('button', { name: '开始监测' })).toBeVisible();
    await expect(page.getByText('实时姿态指标')).toBeVisible();

    await assertDefaultLaunchWindowLayout(
      electronApp,
      page,
      'monitor-zh-cn-light',
    );

    await setVisualProofWindowSize(electronApp, page);
    await captureVisualProof(page, testInfo, 'monitor-zh-cn-light');
  });

  test('captures Session Log view in Simplified Chinese light theme', async ({
    electronApp,
    page,
  }, testInfo) => {
    await selectChineseLocale(page);

    await page.getByRole('link', { exact: true, name: '会话记录' }).click();
    await selectTheme(page, '切换主题', '浅色', 'light');

    await expect(
      page.getByRole('heading', { level: 1, name: '会话记录' }),
    ).toBeVisible();
    await expect(page.getByText('坐姿评分', { exact: true })).toBeVisible();
    await expect(page.getByText('事件时间线')).toBeVisible();
    await expect(page.getByText('暂无会话记录')).toBeVisible();

    await assertDefaultLaunchWindowLayout(
      electronApp,
      page,
      'activity-zh-cn-light',
    );

    await setVisualProofWindowSize(electronApp, page);
    await captureVisualProof(page, testInfo, 'activity-zh-cn-light');
  });

  test('captures Settings view in Simplified Chinese dark theme', async ({
    electronApp,
    page,
  }, testInfo) => {
    await selectChineseLocale(page);

    await page.getByRole('link', { exact: true, name: '设置' }).click();
    await selectTheme(page, '切换主题', '深色', 'dark');

    await expect(
      page.getByRole('heading', { level: 1, name: '设置' }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 2, name: '坐姿检测' }),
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
  test('has zero critical or serious WCAG violations on Monitor in light and dark themes', async ({
    electronApp,
    page,
  }) => {
    await expect(
      page.getByRole('heading', { level: 1, name: 'Monitor' }),
    ).toBeVisible();

    await selectTheme(page, 'Toggle theme', 'Light', 'light');
    await assertDefaultLaunchWindowLayout(
      electronApp,
      page,
      'a11y-monitor-light',
    );
    await assertNoCriticalOrSeriousA11yViolations(
      page,
      'Monitor (light theme)',
    );

    await selectTheme(page, 'Toggle theme', 'Dark', 'dark');
    await assertDefaultLaunchWindowLayout(
      electronApp,
      page,
      'a11y-monitor-dark',
    );
    await assertNoCriticalOrSeriousA11yViolations(page, 'Monitor (dark theme)');
  });

  test('has zero critical or serious WCAG violations on Session Log in light and dark themes', async ({
    electronApp,
    page,
  }) => {
    await page.getByRole('link', { exact: true, name: 'Session Log' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Session Log' }),
    ).toBeVisible();

    await selectTheme(page, 'Toggle theme', 'Light', 'light');
    await assertDefaultLaunchWindowLayout(
      electronApp,
      page,
      'a11y-activity-light',
    );
    await assertNoCriticalOrSeriousA11yViolations(
      page,
      'Session Log (light theme)',
    );

    await selectTheme(page, 'Toggle theme', 'Dark', 'dark');
    await assertDefaultLaunchWindowLayout(
      electronApp,
      page,
      'a11y-activity-dark',
    );
    await assertNoCriticalOrSeriousA11yViolations(
      page,
      'Session Log (dark theme)',
    );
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

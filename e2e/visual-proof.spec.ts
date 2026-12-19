import type { Locator, Page, TestInfo } from '@playwright/test';

import {
  assertDefaultLaunchWindowLayout,
  assertNoCriticalOrSeriousA11yViolations,
  captureVisualProof,
  expect,
  setVisualProofWindowSize,
  test,
} from './fixtures';

const captureAnchoredVisualProof = async (
  page: Page,
  testInfo: TestInfo,
  name: string,
): Promise<string> => {
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    const main = document.querySelector('main');
    if (main) {
      main.scrollTop = 0;
      for (const child of main.children) {
        if (child instanceof HTMLElement) {
          child.scrollTop = 0;
        }
      }
    }
  });
  return await captureVisualProof(page, testInfo, name);
};

const COMPACT_VIEWPORT = {
  height: 600,
  width: 800,
} as const;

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
    page.getByRole('heading', { level: 1, name: 'Overview' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Switch language' }).click();
  await expect(page.getByRole('menu')).toBeVisible();
  await page.getByRole('menuitemradio', { name: '简体中文' }).click();
  await expect(page.getByRole('menu')).toBeHidden();
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
};

const assertZeroOverflowAtCompactViewport = async (
  page: Page,
  contextLabel: string,
): Promise<void> => {
  await page.setViewportSize(COMPACT_VIEWPORT);
  const metrics = await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => resolve());
      });
    });
    const main = document.querySelector('main');
    return {
      clientWidth: document.documentElement.clientWidth,
      mainClientWidth: main ? main.clientWidth : null,
      mainScrollWidth: main ? main.scrollWidth : null,
      scrollWidth: document.documentElement.scrollWidth,
    };
  });

  expect(
    metrics.scrollWidth,
    `Expected zero horizontal overflow at 800x600 for ${contextLabel}`,
  ).toBeLessThanOrEqual(metrics.clientWidth);
  if (metrics.mainClientWidth !== null && metrics.mainScrollWidth !== null) {
    expect(
      metrics.mainScrollWidth,
      `Expected zero main overflow at 800x600 for ${contextLabel}`,
    ).toBeLessThanOrEqual(metrics.mainClientWidth);
  }
};

type BoundingBox = {
  height: number;
  width: number;
  x: number;
  y: number;
};

const requireBoundingBox = async (
  locator: Locator,
  label: string,
): Promise<BoundingBox> => {
  const box = await locator.boundingBox();
  expect(box, `Expected non-null bounding box for ${label}`).not.toBeNull();
  if (!box) {
    throw new Error(`Missing bounding box for ${label}`);
  }
  return box;
};

const assertCenteredWithinBox = (
  container: BoundingBox,
  child: BoundingBox,
  label: string,
  maxDeltaPx: number,
): { leftMargin: number; rightMargin: number } => {
  const leftMargin = child.x - container.x;
  const rightMargin = container.x + container.width - (child.x + child.width);

  expect(
    leftMargin,
    `Expected ${label} not to overflow left edge (leftMargin=${String(leftMargin)})`,
  ).toBeGreaterThanOrEqual(0);
  expect(
    rightMargin,
    `Expected ${label} not to overflow right edge (rightMargin=${String(rightMargin)})`,
  ).toBeGreaterThanOrEqual(0);
  expect(
    Math.abs(leftMargin - rightMargin),
    `Expected ${label} to be horizontally centered (leftMargin=${String(leftMargin)}, rightMargin=${String(rightMargin)})`,
  ).toBeLessThanOrEqual(maxDeltaPx);

  return { leftMargin, rightMargin };
};

const waitForSidebarTransition = async (page: Page): Promise<void> => {
  await page.evaluate(async () => {
    const sidebar = document.querySelector('[data-slot="sidebar"]');
    if (sidebar instanceof HTMLElement) {
      await Promise.allSettled(
        sidebar.getAnimations({ subtree: true }).map((a) => a.finished),
      );
    }
    await document.fonts.ready;
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => resolve());
      });
    });
  });
};

test.describe('UI visual proof captures', () => {
  test('captures Overview in English light and dark themes', async ({
    electronApp,
    page,
  }, testInfo) => {
    await expect(page).toHaveTitle('Upright');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Overview' }),
    ).toBeVisible();
    await expect(page.getByText('Live Alignment')).toBeVisible();
    await expect(page.getByText('Posture & Cervical Activity')).toBeVisible();

    await selectTheme(page, 'Toggle theme', 'Light', 'light');
    await assertDefaultLaunchWindowLayout(
      electronApp,
      page,
      'overview-en-light',
    );

    await selectTheme(page, 'Toggle theme', 'Dark', 'dark');
    await assertDefaultLaunchWindowLayout(
      electronApp,
      page,
      'overview-en-dark',
    );
    await assertZeroOverflowAtCompactViewport(page, 'overview-en-dark');

    await setVisualProofWindowSize(electronApp, page);
    await captureAnchoredVisualProof(page, testInfo, 'overview-en-dark');

    await selectTheme(page, 'Toggle theme', 'Light', 'light');
    await captureAnchoredVisualProof(page, testInfo, 'overview-en-light');
  });

  test('captures collapsed floating sidebar with centered separator, icons, and AccountMenu button', async ({
    electronApp,
    page,
  }, testInfo) => {
    await expect(
      page.getByRole('heading', { level: 1, name: 'Overview' }),
    ).toBeVisible();

    await setVisualProofWindowSize(electronApp, page);
    await selectTheme(page, 'Toggle theme', 'Light', 'light');

    const sidebarRoot = page.locator('[data-slot="sidebar"]');
    const sidebarCard = page.locator('[data-sidebar="sidebar"]');
    const collapseTrigger = sidebarCard.locator('[data-sidebar="trigger"]');

    await collapseTrigger.click();
    await expect(sidebarRoot).toHaveAttribute('data-state', 'collapsed');
    await expect(sidebarRoot).toHaveAttribute('data-collapsible', 'icon');
    await expect
      .poll(async () => (await sidebarCard.boundingBox())?.width ?? 999)
      .toBeLessThan(80);
    await waitForSidebarTransition(page);

    const sidebarBox = await requireBoundingBox(
      sidebarCard,
      'collapsed sidebar card',
    );

    const separator = sidebarCard.locator('[data-sidebar="separator"]');
    const separatorBox = await requireBoundingBox(
      separator,
      'collapsed SidebarSeparator',
    );
    const separatorMargins = assertCenteredWithinBox(
      sidebarBox,
      separatorBox,
      'collapsed SidebarSeparator',
      2,
    );
    expect(
      separatorMargins.leftMargin,
      'Expected collapsed SidebarSeparator left margin inside footer padding',
    ).toBeGreaterThanOrEqual(4);
    expect(
      separatorMargins.rightMargin,
      'Expected collapsed SidebarSeparator right margin inside footer padding',
    ).toBeGreaterThanOrEqual(4);

    const accountButton = sidebarCard.getByRole('button', {
      name: /Account & preferences/i,
    });
    await expect(accountButton).toHaveAttribute('data-slot', 'button');
    await expect(
      accountButton.locator('[data-icon="inline-start"]'),
    ).toHaveCount(0);

    const accountButtonBox = await requireBoundingBox(
      accountButton,
      'collapsed AccountMenu button',
    );
    assertCenteredWithinBox(
      sidebarBox,
      accountButtonBox,
      'collapsed AccountMenu button',
      2,
    );

    const accountIconBox = await requireBoundingBox(
      accountButton.locator('svg').first(),
      'collapsed AccountMenu UserIcon',
    );
    assertCenteredWithinBox(
      accountButtonBox,
      accountIconBox,
      'collapsed AccountMenu UserIcon inside button',
      1,
    );

    const headerLogoMark = sidebarCard
      .locator('[data-sidebar="header"] svg')
      .first();
    const headerLogoBox = await requireBoundingBox(
      headerLogoMark,
      'collapsed header logo icon',
    );
    assertCenteredWithinBox(
      sidebarBox,
      headerLogoBox,
      'collapsed header logo icon',
      2,
    );

    const navButtons = sidebarCard.locator('[data-sidebar="menu-button"]');
    await expect(navButtons).toHaveCount(4);
    for (let index = 0; index < 4; index += 1) {
      const navButton = navButtons.nth(index);
      const navButtonBox = await requireBoundingBox(
        navButton,
        `collapsed nav item ${String(index)}`,
      );
      assertCenteredWithinBox(
        sidebarBox,
        navButtonBox,
        `collapsed nav item ${String(index)}`,
        2,
      );
      const navIconBox = await requireBoundingBox(
        navButton.locator('svg').first(),
        `collapsed nav icon ${String(index)}`,
      );
      assertCenteredWithinBox(
        navButtonBox,
        navIconBox,
        `collapsed nav icon ${String(index)} inside button`,
        1,
      );
    }

    const triggerBox = await requireBoundingBox(
      collapseTrigger,
      'collapsed SidebarTrigger button',
    );
    assertCenteredWithinBox(
      sidebarBox,
      triggerBox,
      'collapsed SidebarTrigger button',
      2,
    );
    const triggerIconBox = await requireBoundingBox(
      collapseTrigger.locator('svg').first(),
      'collapsed SidebarTrigger icon',
    );
    assertCenteredWithinBox(
      triggerBox,
      triggerIconBox,
      'collapsed SidebarTrigger icon inside button',
      1,
    );

    const languageButton = sidebarCard.getByRole('button', {
      name: 'Switch language',
    });
    const languageButtonBox = await requireBoundingBox(
      languageButton,
      'collapsed LanguageToggle button',
    );
    assertCenteredWithinBox(
      sidebarBox,
      languageButtonBox,
      'collapsed LanguageToggle button',
      2,
    );
    const languageIconBox = await requireBoundingBox(
      languageButton.locator('svg').first(),
      'collapsed LanguageToggle icon',
    );
    assertCenteredWithinBox(
      languageButtonBox,
      languageIconBox,
      'collapsed LanguageToggle icon inside button',
      1,
    );

    const themeButton = sidebarCard.getByRole('button', {
      name: 'Toggle theme',
    });
    const themeButtonBox = await requireBoundingBox(
      themeButton,
      'collapsed ModeToggle button',
    );
    assertCenteredWithinBox(
      sidebarBox,
      themeButtonBox,
      'collapsed ModeToggle button',
      2,
    );
    const themeIconBox = await requireBoundingBox(
      themeButton.locator('svg').first(),
      'collapsed ModeToggle icon',
    );
    assertCenteredWithinBox(
      themeButtonBox,
      themeIconBox,
      'collapsed ModeToggle icon inside button',
      1,
    );

    await captureAnchoredVisualProof(
      page,
      testInfo,
      'collapsed-sidebar-en-light',
    );

    await accountButton.click();
    await expect(
      page.getByRole('heading', { name: 'Account & Preferences' }),
    ).toBeVisible();
  });

  test('captures Calibration in English light and dark themes', async ({
    electronApp,
    page,
  }, testInfo) => {
    await page.getByRole('link', { exact: true, name: 'Calibration' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Calibration' }),
    ).toBeVisible();
    await expect(page.getByText('Baseline & Sensitivity')).toBeVisible();

    await selectTheme(page, 'Toggle theme', 'Light', 'light');
    await assertDefaultLaunchWindowLayout(
      electronApp,
      page,
      'calibration-en-light',
    );

    await selectTheme(page, 'Toggle theme', 'Dark', 'dark');
    await assertDefaultLaunchWindowLayout(
      electronApp,
      page,
      'calibration-en-dark',
    );
    await assertZeroOverflowAtCompactViewport(page, 'calibration-en-dark');

    await setVisualProofWindowSize(electronApp, page);
    await captureAnchoredVisualProof(page, testInfo, 'calibration-en-dark');

    await selectTheme(page, 'Toggle theme', 'Light', 'light');
    await captureAnchoredVisualProof(page, testInfo, 'calibration-en-light');
  });

  test('captures Reminders in English light and dark themes', async ({
    electronApp,
    page,
  }, testInfo) => {
    await page.getByRole('link', { exact: true, name: 'Reminders' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Reminders' }),
    ).toBeVisible();
    await expect(page.getByText('Ambient Edge Glow')).toBeVisible();

    await selectTheme(page, 'Toggle theme', 'Light', 'light');
    await assertDefaultLaunchWindowLayout(
      electronApp,
      page,
      'reminders-en-light',
    );

    await selectTheme(page, 'Toggle theme', 'Dark', 'dark');
    await assertDefaultLaunchWindowLayout(
      electronApp,
      page,
      'reminders-en-dark',
    );
    await assertZeroOverflowAtCompactViewport(page, 'reminders-en-dark');

    await setVisualProofWindowSize(electronApp, page);
    await captureAnchoredVisualProof(page, testInfo, 'reminders-en-dark');

    await selectTheme(page, 'Toggle theme', 'Light', 'light');
    await captureAnchoredVisualProof(page, testInfo, 'reminders-en-light');
  });

  test('captures Privacy in English light and dark themes', async ({
    electronApp,
    page,
  }, testInfo) => {
    await page.getByRole('link', { exact: true, name: 'Privacy' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Privacy' }),
    ).toBeVisible();
    await expect(page.getByText('100% On-Device Processing')).toBeVisible();

    await selectTheme(page, 'Toggle theme', 'Light', 'light');
    await assertDefaultLaunchWindowLayout(
      electronApp,
      page,
      'privacy-en-light',
    );

    await selectTheme(page, 'Toggle theme', 'Dark', 'dark');
    await assertDefaultLaunchWindowLayout(electronApp, page, 'privacy-en-dark');
    await assertZeroOverflowAtCompactViewport(page, 'privacy-en-dark');

    await setVisualProofWindowSize(electronApp, page);
    await captureAnchoredVisualProof(page, testInfo, 'privacy-en-dark');

    await selectTheme(page, 'Toggle theme', 'Light', 'light');
    await captureAnchoredVisualProof(page, testInfo, 'privacy-en-light');
  });

  test('captures Overview and Calibration in Simplified Chinese light theme', async ({
    electronApp,
    page,
  }, testInfo) => {
    await selectChineseLocale(page);
    await selectTheme(page, '切换主题', '浅色', 'light');

    await expect(
      page.getByRole('heading', { level: 1, name: '概览' }),
    ).toBeVisible();
    await assertDefaultLaunchWindowLayout(
      electronApp,
      page,
      'overview-zh-cn-light',
    );
    await setVisualProofWindowSize(electronApp, page);
    await captureAnchoredVisualProof(page, testInfo, 'overview-zh-cn-light');

    await page.getByRole('link', { exact: true, name: '校准' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: '基准校准' }),
    ).toBeVisible();
    await captureAnchoredVisualProof(page, testInfo, 'calibration-zh-cn-light');
  });

  test('captures Reminders and Privacy in Simplified Chinese dark theme', async ({
    electronApp,
    page,
  }, testInfo) => {
    await selectChineseLocale(page);
    await selectTheme(page, '切换主题', '深色', 'dark');

    await page.getByRole('link', { exact: true, name: '提醒' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: '提醒' }),
    ).toBeVisible();
    await assertDefaultLaunchWindowLayout(
      electronApp,
      page,
      'reminders-zh-cn-dark',
    );
    await setVisualProofWindowSize(electronApp, page);
    await captureAnchoredVisualProof(page, testInfo, 'reminders-zh-cn-dark');

    await page.getByRole('link', { exact: true, name: '隐私' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: '隐私' }),
    ).toBeVisible();
    await captureAnchoredVisualProof(page, testInfo, 'privacy-zh-cn-dark');
  });
});

test.describe('Rendered accessibility and responsive checks', () => {
  test('has zero critical or serious WCAG violations on Overview and Calibration in light and dark themes', async ({
    electronApp,
    page,
  }) => {
    await expect(
      page.getByRole('heading', { level: 1, name: 'Overview' }),
    ).toBeVisible();

    await selectTheme(page, 'Toggle theme', 'Light', 'light');
    await assertDefaultLaunchWindowLayout(
      electronApp,
      page,
      'a11y-overview-light',
    );
    await assertNoCriticalOrSeriousA11yViolations(
      page,
      'Overview (light theme)',
    );

    await selectTheme(page, 'Toggle theme', 'Dark', 'dark');
    await assertDefaultLaunchWindowLayout(
      electronApp,
      page,
      'a11y-overview-dark',
    );
    await assertNoCriticalOrSeriousA11yViolations(
      page,
      'Overview (dark theme)',
    );

    await page.getByRole('link', { exact: true, name: 'Calibration' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Calibration' }),
    ).toBeVisible();
    await assertNoCriticalOrSeriousA11yViolations(
      page,
      'Calibration (dark theme)',
    );

    await selectTheme(page, 'Toggle theme', 'Light', 'light');
    await assertNoCriticalOrSeriousA11yViolations(
      page,
      'Calibration (light theme)',
    );
  });

  test('has zero critical or serious WCAG violations on Reminders and Privacy in light and dark themes', async ({
    electronApp,
    page,
  }) => {
    await page.getByRole('link', { exact: true, name: 'Reminders' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Reminders' }),
    ).toBeVisible();

    await selectTheme(page, 'Toggle theme', 'Light', 'light');
    await assertDefaultLaunchWindowLayout(
      electronApp,
      page,
      'a11y-reminders-light',
    );
    await assertNoCriticalOrSeriousA11yViolations(
      page,
      'Reminders (light theme)',
    );

    await selectTheme(page, 'Toggle theme', 'Dark', 'dark');
    await assertDefaultLaunchWindowLayout(
      electronApp,
      page,
      'a11y-reminders-dark',
    );
    await assertNoCriticalOrSeriousA11yViolations(
      page,
      'Reminders (dark theme)',
    );

    await page.getByRole('link', { exact: true, name: 'Privacy' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Privacy' }),
    ).toBeVisible();
    await assertNoCriticalOrSeriousA11yViolations(page, 'Privacy (dark theme)');

    await selectTheme(page, 'Toggle theme', 'Light', 'light');
    await assertNoCriticalOrSeriousA11yViolations(
      page,
      'Privacy (light theme)',
    );
  });
});

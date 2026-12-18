import { expect, test } from './fixtures';

const MEDIAPIPE_OFFLINE_ASSETS = [
  {
    contentType: 'application/wasm',
    magicBytes: [0x00, 0x61, 0x73, 0x6d],
    minByteLength: 1_000_000,
    url: 'upright-asset://mediapipe/wasm/vision_wasm_internal.wasm',
  },
  {
    contentType: 'application/javascript',
    magicBytes: [],
    minByteLength: 10_000,
    url: 'upright-asset://mediapipe/wasm/vision_wasm_internal.js',
  },
  {
    contentType: 'application/octet-stream',
    magicBytes: [],
    minByteLength: 1_000_000,
    url: 'upright-asset://mediapipe/models/pose_landmarker_lite.task',
  },
] as const;

test.describe('Upright Electron app', () => {
  test('renders 3-route sidebar, starts privacy-first with camera off, and shows empty Session Log', async ({
    page,
  }) => {
    await expect(page).toHaveTitle('Upright');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Monitor' }),
    ).toBeVisible();

    await expect(
      page.getByRole('link', { exact: true, name: 'Monitor' }),
    ).toBeVisible();
    await expect(
      page.getByRole('link', { exact: true, name: 'Session Log' }),
    ).toBeVisible();
    await expect(
      page.getByRole('link', { exact: true, name: 'Settings' }),
    ).toBeVisible();

    const sidebarStatus = page.getByRole('status');
    await expect(sidebarStatus.getByText('Live status')).toBeVisible();
    await expect(sidebarStatus.getByText('Stopped')).toBeVisible();
    await expect(sidebarStatus.getByText('Camera is off')).toBeVisible();

    const main = page.getByRole('main');
    await expect(main.getByText('Camera & calibration')).toBeVisible();
    await expect(main.getByText('Stopped', { exact: true })).toBeVisible();
    await expect(main.getByText('Camera is off')).toBeVisible();
    await expect(
      main.getByText(
        'Start monitoring when you are ready. Upright never enables your camera automatically.',
      ),
    ).toBeVisible();
    await expect(
      main.getByRole('button', { name: 'Start monitoring' }),
    ).toBeVisible();
    await expect(page.locator('video')).toHaveCount(0);

    await expect(main.getByText('Live telemetry')).toBeVisible();
    await expect(main.getByText('Balanced', { exact: true })).toBeVisible();
    await expect(main.getByText('Standby', { exact: true })).toBeVisible();
    await expect(main.getByText('Session score: —')).toBeVisible();

    const hidePreviewButton = main.getByRole('button', {
      name: 'Hide preview',
    });
    const hideGuidesButton = main.getByRole('button', { name: 'Hide guides' });
    await expect(hidePreviewButton).toHaveAttribute('aria-pressed', 'false');
    await expect(hideGuidesButton).toHaveAttribute('aria-pressed', 'true');
    await expect(hideGuidesButton).toBeEnabled();

    await hidePreviewButton.click();
    const showPreviewButton = main.getByRole('button', {
      name: 'Show preview',
    });
    await expect(showPreviewButton).toHaveAttribute('aria-pressed', 'true');
    await expect(hideGuidesButton).toBeDisabled();

    await showPreviewButton.click();
    await expect(hideGuidesButton).toBeEnabled();
    await hideGuidesButton.click();
    const showGuidesButton = main.getByRole('button', { name: 'Show guides' });
    await expect(showGuidesButton).toHaveAttribute('aria-pressed', 'false');
    await showGuidesButton.click();
    await expect(hideGuidesButton).toHaveAttribute('aria-pressed', 'true');

    await page.getByRole('link', { exact: true, name: 'Session Log' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Session Log' }),
    ).toBeVisible();
    await expect(main.getByText('Posture score')).toBeVisible();
    await expect(main.getByText('Upright time')).toBeVisible();
    await expect(main.getByText('Bad episodes')).toBeVisible();
    await expect(main.getByText('Longest streak')).toBeVisible();
    await expect(main.getByText('Away / idle')).toBeVisible();
    await expect(main.getByText('No session activity yet')).toBeVisible();
    await expect(
      main.getByRole('button', { name: 'Clear log' }),
    ).toBeDisabled();
    await expect(sidebarStatus.getByText('Stopped')).toBeVisible();

    await main.getByRole('link', { name: 'Go to Monitor' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Monitor' }),
    ).toBeVisible();

    await page.getByRole('link', { exact: true, name: 'Settings' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Settings' }),
    ).toBeVisible();
    await expect(
      main.getByRole('heading', { level: 2, name: 'Posture detection' }),
    ).toBeVisible();
    await expect(
      main.getByRole('heading', { level: 2, name: 'General' }),
    ).toBeVisible();
    await expect(main.getByText('Local-first mode')).toBeVisible();
  });

  test('validates posture and general settings form inputs', async ({
    page,
  }) => {
    await page.getByRole('link', { exact: true, name: 'Settings' }).click();

    const graceInput = page.getByLabel('Grace period (seconds)');
    const cooldownInput = page.getByLabel('Reminder cooldown (seconds)');
    const displayNameInput = page.getByLabel('Display name');
    const saveButton = page.getByRole('button', { name: 'Save settings' });

    await graceInput.fill('0');
    await graceInput.blur();
    await expect(
      page.getByText(
        'Grace period must be an integer between 1 and 60 seconds',
      ),
    ).toBeVisible();
    await expect(saveButton).toBeDisabled();

    await graceInput.fill('61');
    await expect(
      page.getByText(
        'Grace period must be an integer between 1 and 60 seconds',
      ),
    ).toBeVisible();
    await expect(saveButton).toBeDisabled();

    await graceInput.fill('8');
    await expect(
      page.getByText(
        'Grace period must be an integer between 1 and 60 seconds',
      ),
    ).toBeHidden();

    await cooldownInput.fill('-1');
    await cooldownInput.blur();
    await expect(
      page.getByText(
        'Reminder cooldown must be an integer between 0 and 600 seconds',
      ),
    ).toBeVisible();
    await expect(saveButton).toBeDisabled();

    await cooldownInput.fill('601');
    await expect(
      page.getByText(
        'Reminder cooldown must be an integer between 0 and 600 seconds',
      ),
    ).toBeVisible();
    await expect(saveButton).toBeDisabled();

    await cooldownInput.fill('60');
    await expect(
      page.getByText(
        'Reminder cooldown must be an integer between 0 and 600 seconds',
      ),
    ).toBeHidden();

    await displayNameInput.fill('   ');
    await displayNameInput.blur();
    await expect(page.getByText('Display name is required')).toBeVisible();
    await expect(saveButton).toBeDisabled();

    await displayNameInput.fill('a'.repeat(51));
    await expect(
      page.getByText('Display name must be at most 50 characters'),
    ).toBeVisible();
    await expect(saveButton).toBeDisabled();

    await displayNameInput.fill('Connor');
    await expect(
      page.getByText('Display name must be at most 50 characters'),
    ).toBeHidden();
    await expect(saveButton).toBeEnabled();
  });

  test('persists posture settings and display name in electron-store across app restarts', async ({
    electronApp,
    launchElectron,
    page,
    userDataDir,
  }) => {
    await page.getByRole('link', { exact: true, name: 'Settings' }).click();

    await page.getByRole('combobox', { name: 'Sensitivity preset' }).click();
    await page.getByRole('option', { name: 'Strict' }).click();
    await page.getByLabel('Grace period (seconds)').fill('15');
    await page.getByLabel('Reminder cooldown (seconds)').fill('120');

    const notificationsSwitch = page.getByRole('switch', {
      name: 'Desktop notifications',
    });
    await expect(notificationsSwitch).toBeChecked();
    await notificationsSwitch.click();
    await expect(notificationsSwitch).not.toBeChecked();

    await page.getByLabel('Display name').fill('Connor');
    await page.getByRole('button', { name: 'Save settings' }).click();
    await expect(page.getByText('Settings saved.')).toBeVisible();

    await page.getByRole('link', { exact: true, name: 'Monitor' }).click();
    await expect(
      page.getByRole('main').getByText('Strict', { exact: true }),
    ).toBeVisible();

    await electronApp.close();

    const restartedApp = await launchElectron(userDataDir);
    const restartedPage = await restartedApp.firstWindow();
    await restartedPage.waitForLoadState('domcontentloaded');

    await expect(
      restartedPage.getByRole('main').getByText('Strict', { exact: true }),
    ).toBeVisible();

    await restartedPage
      .getByRole('link', { exact: true, name: 'Settings' })
      .click();
    await expect(
      restartedPage.getByRole('combobox', { name: 'Sensitivity preset' }),
    ).toContainText('Strict');
    await expect(
      restartedPage.getByLabel('Grace period (seconds)'),
    ).toHaveValue('15');
    await expect(
      restartedPage.getByLabel('Reminder cooldown (seconds)'),
    ).toHaveValue('120');
    await expect(
      restartedPage.getByRole('switch', { name: 'Desktop notifications' }),
    ).not.toBeChecked();
    await expect(restartedPage.getByLabel('Display name')).toHaveValue(
      'Connor',
    );
  });

  test('switches language reactively across routes and persists locale across app restarts', async ({
    electronApp,
    launchElectron,
    page,
    userDataDir,
  }) => {
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Monitor' }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Switch language' }).click();
    await expect(page.getByRole('menu')).toBeVisible();
    await page.getByRole('menuitemradio', { name: '简体中文' }).click();
    await expect(page.getByRole('menu')).toBeHidden();

    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
    await expect(
      page.getByRole('heading', { level: 1, name: '坐姿监测' }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: '开始监测' })).toBeVisible();
    await expect(
      page.getByRole('main').getByText('实时姿态指标'),
    ).toBeVisible();

    await page.getByRole('link', { exact: true, name: '会话记录' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: '会话记录' }),
    ).toBeVisible();
    await expect(page.getByText('暂无会话记录')).toBeVisible();
    await expect(page.getByText('坐姿评分', { exact: true })).toBeVisible();

    await page.getByRole('link', { exact: true, name: '设置' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: '设置' }),
    ).toBeVisible();
    await expect(page.getByLabel('显示名称')).toBeVisible();

    await page.getByLabel('显示名称').fill('   ');
    await page.getByLabel('显示名称').blur();
    await expect(page.getByText('请输入显示名称')).toBeVisible();

    await page.getByLabel('宽限时间（秒）').fill('99');
    await page.getByLabel('宽限时间（秒）').blur();
    await expect(
      page.getByText('宽限时间必须是 1 到 60 之间的整数（秒）'),
    ).toBeVisible();

    await page.getByLabel('宽限时间（秒）').fill('8');
    await page.getByLabel('显示名称').fill('小陈');
    await page.getByRole('button', { name: '保存设置' }).click();
    await expect(page.getByText('设置已保存。')).toBeVisible();

    await electronApp.close();

    const restartedApp = await launchElectron(userDataDir);
    const restartedPage = await restartedApp.firstWindow();
    await restartedPage.waitForLoadState('domcontentloaded');

    await expect(restartedPage.locator('html')).toHaveAttribute(
      'lang',
      'zh-CN',
    );
    await expect(
      restartedPage.getByRole('heading', { level: 1, name: '坐姿监测' }),
    ).toBeVisible();
    await expect(
      restartedPage.getByRole('button', { name: '开始监测' }),
    ).toBeVisible();

    await restartedPage
      .getByRole('link', { exact: true, name: '设置' })
      .click();
    await expect(restartedPage.getByLabel('显示名称')).toHaveValue('小陈');
    await expect(
      restartedPage.getByRole('combobox', { name: '语言' }),
    ).toContainText('简体中文');

    await restartedPage.getByRole('button', { name: '切换语言' }).click();
    await expect(restartedPage.getByRole('menu')).toBeVisible();
    await restartedPage.getByRole('menuitemradio', { name: 'English' }).click();
    await expect(restartedPage.getByRole('menu')).toBeHidden();
    await expect(restartedPage.locator('html')).toHaveAttribute('lang', 'en');
    await expect(
      restartedPage.getByRole('heading', { level: 1, name: 'Settings' }),
    ).toBeVisible();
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

    await expect(page.getByText('Settings saved.')).toBeVisible();
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);

    await page.getByRole('link', { exact: true, name: 'Monitor' }).click();
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);

    await electronApp.close();

    const darkApp = await launchElectron(userDataDir);
    const darkPage = await darkApp.firstWindow();
    await darkPage.waitForLoadState('domcontentloaded');

    await expect(darkPage.locator('html')).toHaveClass(/\bdark\b/);
    await darkPage.getByRole('link', { exact: true, name: 'Settings' }).click();
    await expect(
      darkPage.getByRole('combobox', { name: 'Theme' }),
    ).toContainText('Dark');

    await darkPage.getByRole('combobox', { name: 'Theme' }).click();
    await darkPage.getByRole('option', { name: 'Light' }).click();
    await darkPage.getByRole('button', { name: 'Save settings' }).click();

    await expect(darkPage.getByText('Settings saved.')).toBeVisible();
    await expect(darkPage.locator('html')).toHaveClass(/\blight\b/);
    await expect(darkPage.locator('html')).not.toHaveClass(/\bdark\b/);

    await darkApp.close();

    const lightApp = await launchElectron(userDataDir);
    const lightPage = await lightApp.firstWindow();
    await lightPage.waitForLoadState('domcontentloaded');

    await expect(lightPage.locator('html')).toHaveClass(/\blight\b/);
    await expect(lightPage.locator('html')).not.toHaveClass(/\bdark\b/);
    await lightPage
      .getByRole('link', { exact: true, name: 'Settings' })
      .click();
    await expect(
      lightPage.getByRole('combobox', { name: 'Theme' }),
    ).toContainText('Light');
  });

  test('serves offline MediaPipe assets locally and starts posture monitoring with fake camera without external network calls', async ({
    launchElectron,
    userDataDir,
  }) => {
    const app = await launchElectron(userDataDir, { useFakeMedia: true });
    const page = await app.firstWindow();
    const externalRequests: string[] = [];

    page.on('request', (request) => {
      if (/^https?:/iu.test(request.url())) {
        externalRequests.push(request.url());
      }
    });

    await page.waitForLoadState('domcontentloaded');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Monitor' }),
    ).toBeVisible();

    const assetChecks = await page.evaluate(async (assets) => {
      const results: Array<{
        byteLength: number;
        contentType: null | string;
        magicMatches: boolean;
        status: number;
        url: string;
      }> = [];

      for (const asset of assets) {
        const response = await fetch(asset.url);
        const bytes = new Uint8Array(await response.arrayBuffer());
        const magicMatches = asset.magicBytes.every(
          (expectedByte, index) => bytes[index] === expectedByte,
        );
        results.push({
          byteLength: bytes.byteLength,
          contentType: response.headers.get('content-type'),
          magicMatches,
          status: response.status,
          url: asset.url,
        });
      }

      return results;
    }, MEDIAPIPE_OFFLINE_ASSETS);

    for (const [index, asset] of MEDIAPIPE_OFFLINE_ASSETS.entries()) {
      const check = assetChecks[index];
      expect(check).toBeDefined();
      expect(check?.status, `Expected 200 OK for ${asset.url}`).toBe(200);
      expect(
        check?.contentType,
        `Expected ${asset.contentType} for ${asset.url}`,
      ).toContain(asset.contentType);
      expect(
        check?.byteLength ?? 0,
        `Expected payload >= ${String(asset.minByteLength)} bytes for ${asset.url}`,
      ).toBeGreaterThanOrEqual(asset.minByteLength);
      expect(
        check?.magicMatches,
        `Expected valid file signature for ${asset.url}`,
      ).toBe(true);
    }

    const main = page.getByRole('main');
    await main.getByRole('button', { name: 'Start monitoring' }).click();

    await expect(
      main.getByRole('button', { name: 'Calibrate (3s)' }),
    ).toBeVisible({ timeout: 20_000 });
    await expect(main.getByRole('button', { name: 'Stop' })).toBeVisible();
    await expect(
      main.getByText('Ready to calibrate', { exact: true }),
    ).toBeVisible();
    await expect(main.getByText(/^Local (?:GPU|CPU)$/u)).toBeVisible();
    await expect(page.getByLabel('Live posture camera preview')).toBeVisible();

    await main.getByRole('button', { name: 'Hide preview' }).click();
    await expect(main.getByText('Preview hidden')).toBeVisible();
    await expect(
      main.getByText(
        'Posture detection continues privately in the background.',
      ),
    ).toBeVisible();

    await main.getByRole('button', { name: 'Show preview' }).first().click();
    await expect(main.getByText('Preview hidden')).toBeHidden();
    await expect(page.getByLabel('Live posture camera preview')).toBeVisible();

    await main.getByRole('button', { name: 'Stop' }).click();
    await expect(
      main.getByRole('button', { name: 'Start monitoring' }),
    ).toBeVisible();
    await expect(main.getByText('Camera is off')).toBeVisible();
    await expect(page.locator('video')).toHaveCount(0);

    const externalResources = await page.evaluate(() =>
      performance
        .getEntriesByType('resource')
        .map((entry) => entry.name)
        .filter((name) => /^https?:/iu.test(name)),
    );

    expect(
      externalRequests,
      'Expected zero external HTTP/HTTPS requests during offline MediaPipe monitoring',
    ).toEqual([]);
    expect(
      externalResources,
      'Expected zero external HTTP/HTTPS resource entries during offline MediaPipe monitoring',
    ).toEqual([]);
  });
});

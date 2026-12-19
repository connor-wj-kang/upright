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
  test('renders 4-route floating sidebar, starts privacy-first without video, and opens Show All Data sheet', async ({
    page,
  }) => {
    await expect(page).toHaveTitle('Upright');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Overview' }),
    ).toBeVisible();

    await expect(
      page.getByRole('link', { exact: true, name: 'Overview' }),
    ).toBeVisible();
    await expect(
      page.getByRole('link', { exact: true, name: 'Calibration' }),
    ).toBeVisible();
    await expect(
      page.getByRole('link', { exact: true, name: 'Reminders' }),
    ).toBeVisible();
    await expect(
      page.getByRole('link', { exact: true, name: 'Privacy' }),
    ).toBeVisible();

    await expect(page.locator('video')).toHaveCount(0);

    const main = page.getByRole('main');
    await expect(main.getByText('Live Alignment')).toBeVisible();
    await expect(main.getByText('Posture & Cervical Activity')).toBeVisible();
    await expect(main.getByText('Cervical Angle & Neck Strain')).toBeVisible();
    await expect(main.getByText('Screen Distance')).toBeVisible();
    await expect(main.getByText('Stand & Neck Breaks')).toBeVisible();
    await expect(
      main.getByRole('button', { name: 'Start monitoring' }),
    ).toBeVisible();

    await main.getByRole('button', { name: '+ Log Break' }).click();
    await expect(main.getByText('1 of 7')).toBeVisible();

    await main.getByRole('button', { name: 'Show All Data' }).first().click();
    await expect(
      page.getByRole('heading', { name: 'All Posture Data' }),
    ).toBeVisible();
    await page.getByRole('tab', { name: 'Session Events' }).click();
    await expect(page.getByText('No session activity yet')).toBeVisible();
    await page.getByRole('button', { name: 'Done' }).click();

    await page.getByRole('link', { exact: true, name: 'Calibration' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Calibration' }),
    ).toBeVisible();
    await expect(main.getByText('Baseline & Sensitivity')).toBeVisible();
    await expect(main.getByText('On-device calibration')).toBeVisible();

    await page.getByRole('link', { exact: true, name: 'Reminders' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Reminders' }),
    ).toBeVisible();
    await expect(main.getByText('Ambient Edge Glow')).toBeVisible();
    await expect(main.getByText('Timing & Pacing')).toBeVisible();

    await page.getByRole('link', { exact: true, name: 'Privacy' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Privacy' }),
    ).toBeVisible();
    await expect(main.getByText('100% On-Device Processing')).toBeVisible();
    await expect(main.getByText('Local Only')).toBeVisible();
    await expect(main.getByText('Camera & Sensor')).toBeVisible();
    await expect(main.getByText('Local Data', { exact: true })).toBeVisible();
  });

  test('validates and persists profile settings in Account Sheet across app restarts', async ({
    electronApp,
    launchElectron,
    page,
    userDataDir,
  }) => {
    await page.getByRole('button', { name: /Account & preferences/i }).click();
    await expect(
      page.getByRole('heading', { name: 'Account & Preferences' }),
    ).toBeVisible();

    const displayNameInput = page.getByLabel('Display name');
    const saveButton = page.getByRole('button', { name: 'Save settings' });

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
    await expect(saveButton).toBeEnabled();
    await saveButton.click();
    await expect(page.getByText('Settings saved.')).toBeVisible();

    await electronApp.close();

    const restartedApp = await launchElectron(userDataDir);
    const restartedPage = await restartedApp.firstWindow();
    await restartedPage.waitForLoadState('domcontentloaded');

    await restartedPage.getByRole('button', { name: /Connor/i }).click();
    await expect(restartedPage.getByLabel('Display name')).toHaveValue(
      'Connor',
    );
  });

  test('persists Calibration sensitivity, Reminders preferences, and Privacy retention across app restarts', async ({
    electronApp,
    launchElectron,
    page,
    userDataDir,
  }) => {
    await page.getByRole('link', { exact: true, name: 'Calibration' }).click();
    await page.getByRole('button', { name: 'Strict' }).click();

    await page.getByRole('link', { exact: true, name: 'Reminders' }).click();
    await page.getByText('Edge Glow + Chime').click();
    await page.getByRole('button', { name: '30s' }).click();
    await page.getByRole('button', { name: '5m' }).click();
    await expect(page.getByText('Reminder preferences saved.')).toBeVisible();

    const quietSwitch = page.getByRole('switch', {
      name: 'Quiet During Full-Screen & Calls',
    });
    await expect(quietSwitch).toBeChecked();
    await quietSwitch.click();
    await expect(quietSwitch).not.toBeChecked();

    await page.getByRole('link', { exact: true, name: 'Privacy' }).click();
    await page.getByRole('combobox', { name: 'History Retention' }).click();
    await page.getByRole('option', { name: '90 Days' }).click();

    await electronApp.close();

    const restartedApp = await launchElectron(userDataDir);
    const restartedPage = await restartedApp.firstWindow();
    await restartedPage.waitForLoadState('domcontentloaded');

    await restartedPage
      .getByRole('link', { exact: true, name: 'Calibration' })
      .click();
    await expect(
      restartedPage.getByRole('button', { name: 'Strict' }),
    ).toHaveAttribute('aria-pressed', 'true');

    await restartedPage
      .getByRole('link', { exact: true, name: 'Reminders' })
      .click();
    await expect(
      restartedPage.getByRole('button', { name: '30s' }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
      restartedPage.getByRole('button', { name: '5m' }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
      restartedPage.getByRole('switch', {
        name: 'Quiet During Full-Screen & Calls',
      }),
    ).not.toBeChecked();

    await restartedPage
      .getByRole('link', { exact: true, name: 'Privacy' })
      .click();
    await expect(
      restartedPage.getByRole('combobox', { name: 'History Retention' }),
    ).toContainText('90 Days');
  });

  test('switches language reactively across routes and persists locale across app restarts', async ({
    electronApp,
    launchElectron,
    page,
    userDataDir,
  }) => {
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Overview' }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Switch language' }).click();
    await expect(page.getByRole('menu')).toBeVisible();
    await page.getByRole('menuitemradio', { name: '简体中文' }).click();
    await expect(page.getByRole('menu')).toBeHidden();

    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
    await expect(
      page.getByRole('heading', { level: 1, name: '概览' }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: '开始监测' })).toBeVisible();

    await page.getByRole('link', { exact: true, name: '提醒' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: '提醒' }),
    ).toBeVisible();
    await expect(page.getByText('屏幕边缘柔光')).toBeVisible();

    await page.getByRole('link', { exact: true, name: '隐私' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: '隐私' }),
    ).toBeVisible();
    await expect(page.getByText('100% 本地离线处理')).toBeVisible();

    await electronApp.close();

    const restartedApp = await launchElectron(userDataDir);
    const restartedPage = await restartedApp.firstWindow();
    await restartedPage.waitForLoadState('domcontentloaded');

    await expect(restartedPage.locator('html')).toHaveAttribute(
      'lang',
      'zh-CN',
    );
    await expect(
      restartedPage.getByRole('heading', { level: 1, name: '概览' }),
    ).toBeVisible();

    await restartedPage.getByRole('button', { name: '切换语言' }).click();
    await expect(restartedPage.getByRole('menu')).toBeVisible();
    await restartedPage.getByRole('menuitemradio', { name: 'English' }).click();
    await expect(restartedPage.getByRole('menu')).toBeHidden();
    await expect(restartedPage.locator('html')).toHaveAttribute('lang', 'en');
    await expect(
      restartedPage.getByRole('heading', { level: 1, name: 'Overview' }),
    ).toBeVisible();
  });

  test('switches theme in sidebar and persists it across app restarts', async ({
    electronApp,
    launchElectron,
    page,
    userDataDir,
  }) => {
    await page.getByRole('button', { name: 'Toggle theme' }).click();
    await expect(page.getByRole('menu')).toBeVisible();
    await page.getByRole('menuitemradio', { name: 'Dark' }).click();
    await expect(page.getByRole('menu')).toBeHidden();
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);

    await electronApp.close();

    const darkApp = await launchElectron(userDataDir);
    const darkPage = await darkApp.firstWindow();
    await darkPage.waitForLoadState('domcontentloaded');
    await expect(darkPage.locator('html')).toHaveClass(/\bdark\b/);

    await darkPage.getByRole('button', { name: 'Toggle theme' }).click();
    await expect(darkPage.getByRole('menu')).toBeVisible();
    await darkPage.getByRole('menuitemradio', { name: 'Light' }).click();
    await expect(darkPage.getByRole('menu')).toBeHidden();
    await expect(darkPage.locator('html')).toHaveClass(/\blight\b/);
    await expect(darkPage.locator('html')).not.toHaveClass(/\bdark\b/);

    await darkApp.close();

    const lightApp = await launchElectron(userDataDir);
    const lightPage = await lightApp.firstWindow();
    await lightPage.waitForLoadState('domcontentloaded');
    await expect(lightPage.locator('html')).toHaveClass(/\blight\b/);
    await expect(lightPage.locator('html')).not.toHaveClass(/\bdark\b/);
  });

  test('serves offline MediaPipe assets locally and starts privacy-first monitoring with fake camera without external network calls', async ({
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
      page.getByRole('heading', { level: 1, name: 'Overview' }),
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

    await expect(main.getByRole('button', { name: 'Stop' })).toBeVisible({
      timeout: 20_000,
    });
    await expect(
      main.getByText('Ready to calibrate', { exact: true }),
    ).toBeVisible();
    await expect(page.locator('video')).toHaveCount(0);

    await main.getByRole('button', { name: 'Stop' }).click();
    await expect(
      main.getByRole('button', { name: 'Start monitoring' }),
    ).toBeVisible();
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

import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  DEFAULT_POSTURE_CONFIG,
  type PostureSnapshot,
} from '@/lib/posture/types';
import { routeTree } from '@/routeTree.gen';
import { defaultPostureHistory, type TrayStatePayload } from '@/shared/history';
import { type AppSettings, defaultSettings } from '@/shared/settings';
import { syncParaglideLocale, useAppStore } from '@/stores/use-app-store';
import { usePostureStore } from '@/stores/use-posture-store';

vi.mock('@/lib/convex', () => ({
  isConvexConfigured: false,
}));

const createSnapshot = (
  overrides: Partial<PostureSnapshot> = {},
): PostureSnapshot => ({
  activeFlags: {
    earToShoulderExpansion: false,
    headTilt: false,
    shoulderTilt: false,
    shoulderWidthExpansion: false,
    slouch: false,
  },
  activeViolations: [],
  badDurationMs: 0,
  baseline: null,
  calibrationProgress: 0,
  deviations: null,
  errorMessage: null,
  estimatedCervicalLeanDeg: null,
  estimatedScreenDistanceCm: null,
  graceElapsedMs: 0,
  gracePeriodMs: DEFAULT_POSTURE_CONFIG.gracePeriodMs,
  graceRemainingMs: DEFAULT_POSTURE_CONFIG.gracePeriodMs,
  hasCorePresence: false,
  hasEarPresence: false,
  landmarks: null,
  metrics: null,
  state: 'stopped',
  updatedAtMs: 0,
  ...overrides,
});

const renderAtRoute = async (initialPath: string) => {
  const router = createRouter({
    history: createMemoryHistory({ initialEntries: [initialPath] }),
    routeTree,
  });
  const renderResult = render(<RouterProvider router={router} />);
  await router.load();
  return { router, unmount: renderResult.unmount };
};

describe('App routes, floating sidebar shell, and standalone utility windows', () => {
  const bindTrayActionsMock = vi.fn(() => () => undefined);
  const clearHistoryMock = vi.fn(async () => defaultPostureHistory);
  const loadHistoryMock = vi.fn(async () => defaultPostureHistory);
  const logBreakMock = vi.fn(async () => ({
    breaks: [{ completedCount: 1, dateKey: '2026-12-19', goalCount: 7 }],
    buckets: [],
  }));
  const pauseForMinutesMock = vi.fn(async () => undefined);
  const previewReminderMock = vi.fn();
  const refreshCamerasMock = vi.fn(async () => []);
  const resumeFromPauseMock = vi.fn(async () => undefined);
  const saveSettingsMock = vi.fn(
    async (next: AppSettings): Promise<AppSettings> => next,
  );
  const startCalibrationMock = vi.fn();
  const startMonitoringMock = vi.fn(async () => undefined);
  const stopMonitoringMock = vi.fn(async () => undefined);
  const syncFromAppSettingsMock = vi.fn();

  beforeEach(() => {
    bindTrayActionsMock.mockClear();
    clearHistoryMock.mockClear();
    loadHistoryMock.mockClear();
    logBreakMock.mockClear();
    pauseForMinutesMock.mockClear();
    previewReminderMock.mockClear();
    refreshCamerasMock.mockClear();
    resumeFromPauseMock.mockClear();
    saveSettingsMock.mockClear();
    startCalibrationMock.mockClear();
    startMonitoringMock.mockClear();
    stopMonitoringMock.mockClear();
    syncFromAppSettingsMock.mockClear();
    delete window.electronAPI;
    syncParaglideLocale('en');

    useAppStore.setState({
      loadSettings: async () => useAppStore.getState().settings,
      saveSettings: async (next) => {
        const persisted = await saveSettingsMock(next);
        useAppStore.setState({ settings: persisted, settingsLoaded: true });
        return persisted;
      },
      settings: defaultSettings,
      settingsLoaded: true,
    });

    usePostureStore.setState({
      activeDelegate: null,
      activityLog: [],
      availableCameras: [{ deviceId: 'cam-usb', label: 'USB Desk Camera' }],
      bindTrayActions: bindTrayActionsMock,
      cameraPermission: 'granted',
      cameraStream: null,
      clearHistory: clearHistoryMock,
      history: defaultPostureHistory,
      lastError: null,
      loadHistory: loadHistoryMock,
      logBreak: logBreakMock,
      overlayVisible: true,
      pausedUntilMs: null,
      pauseForMinutes: pauseForMinutesMock,
      previewReminder: previewReminderMock,
      previewVisible: false,
      refreshCameras: refreshCamerasMock,
      reminderGlowActive: false,
      resumeFromPause: resumeFromPauseMock,
      selectedCameraId: '',
      sessionStats: {
        badDurationMs: 0,
        badEpisodeCount: 0,
        currentGoodStreakMs: 0,
        goodDurationMs: 0,
        idleDurationMs: 0,
        longestGoodStreakMs: 0,
        postureScorePercent: null,
        startedAtMs: null,
        warningDurationMs: 0,
      },
      snapshot: createSnapshot(),
      startCalibration: startCalibrationMock,
      startMonitoring: startMonitoringMock,
      stopMonitoring: stopMonitoringMock,
      syncFromAppSettings: syncFromAppSettingsMock,
    });
  });

  it('navigates across Overview, Calibration, Reminders, and Privacy while preserving live status and tray popover', async () => {
    const user = userEvent.setup();
    usePostureStore.setState({
      snapshot: createSnapshot({
        estimatedCervicalLeanDeg: 18,
        state: 'warning',
      }),
    });

    await renderAtRoute('/');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Overview' }),
    ).toBeVisible();
    expect(screen.getByText('Leaning · 18°')).toBeVisible();
    expect(loadHistoryMock).toHaveBeenCalledTimes(1);
    expect(bindTrayActionsMock).toHaveBeenCalledTimes(1);
    expect(document.querySelector('video')).toBeNull();

    await user.click(screen.getByRole('link', { name: 'Calibration' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Calibration' }),
    ).toBeVisible();
    expect(screen.getByText('Baseline & Sensitivity')).toBeVisible();

    await user.click(screen.getByRole('link', { name: 'Reminders' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Reminders' }),
    ).toBeVisible();
    expect(screen.getByText('Ambient Edge Glow')).toBeVisible();

    await user.click(screen.getByRole('link', { name: 'Privacy' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Privacy' }),
    ).toBeVisible();
    expect(screen.getByText('100% On-Device Processing')).toBeVisible();
    expect(screen.getByText('Local Only')).toBeVisible();
  });

  it('opens Show All Data Sheet and logs breaks on Overview', async () => {
    const user = userEvent.setup();
    await renderAtRoute('/');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Overview' }),
    ).toBeVisible();

    await user.click(screen.getByRole('button', { name: '+ Log Break' }));
    expect(logBreakMock).toHaveBeenCalledTimes(1);

    await user.click(
      screen.getAllByRole('button', { name: 'Show All Data' })[0]!,
    );
    expect(
      await screen.findByRole('heading', { name: 'All Posture Data' }),
    ).toBeVisible();
    expect(screen.getByRole('tab', { name: 'Hourly Samples' })).toBeVisible();
    expect(screen.getByRole('tab', { name: 'Session Events' })).toBeVisible();
  });

  it('updates sensitivity on Calibration and persists reminder settings on Reminders', async () => {
    const user = userEvent.setup();
    await renderAtRoute('/calibration');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Calibration' }),
    ).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Strict' }));
    await waitFor(() => {
      expect(saveSettingsMock).toHaveBeenCalledWith(
        expect.objectContaining({ postureSensitivity: 'strict' }),
      );
    });

    await user.click(screen.getByRole('link', { name: 'Reminders' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Reminders' }),
    ).toBeVisible();

    await user.click(screen.getByText('Gentle Chime'));
    await waitFor(() => {
      expect(saveSettingsMock).toHaveBeenCalledWith(
        expect.objectContaining({ reminderDelivery: 'chime' }),
      );
    });

    await user.click(screen.getByRole('button', { name: 'Preview Reminder' }));
    expect(previewReminderMock).toHaveBeenCalledWith('chime');

    await user.click(screen.getByRole('button', { name: '30s' }));
    await waitFor(() => {
      expect(saveSettingsMock).toHaveBeenCalledWith(
        expect.objectContaining({ gracePeriodSeconds: 30 }),
      );
    });

    await user.click(screen.getByRole('button', { name: '5m' }));
    await waitFor(() => {
      expect(saveSettingsMock).toHaveBeenCalledWith(
        expect.objectContaining({ reminderCooldownSeconds: 300 }),
      );
    });
  });

  it('manages camera permission request and local data actions on Privacy', async () => {
    const user = userEvent.setup();
    const requestCameraPermission = vi.fn(async () => true);
    window.electronAPI = {
      requestCameraPermission,
    } as unknown as NonNullable<Window['electronAPI']>;

    usePostureStore.setState({
      cameraPermission: 'not-determined',
    });

    await renderAtRoute('/privacy');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Privacy' }),
    ).toBeVisible();
    expect(screen.getByText('Permission Needed')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Request Access' }));
    await waitFor(() => {
      expect(requestCameraPermission).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByText('Camera Allowed')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Clear Local Data' }));
    await waitFor(() => {
      expect(clearHistoryMock).toHaveBeenCalledTimes(1);
    });
    expect(
      await screen.findByText('Local posture summaries cleared.'),
    ).toBeVisible();
  });

  it('renders standalone /tray and /edge-glow routes without sidebar chrome', async () => {
    const user = userEvent.setup();
    const dispatchTrayAction = vi.fn(async () => true);
    const openMainRoute = vi.fn(async () => true);
    const trayPayload: TrayStatePayload = {
      goalPercent: 72,
      leanDeg: 13,
      pausedUntilMs: null,
      state: 'good',
      uprightDurationMs: 12_960_000,
    };

    window.electronAPI = {
      dispatchTrayAction,
      getTrayState: vi.fn(async () => trayPayload),
      onTrayStateChange: vi.fn(() => () => undefined),
      openMainRoute,
    } as unknown as NonNullable<Window['electronAPI']>;

    const { unmount } = await renderAtRoute('/tray');

    expect(await screen.findByText('Posture Looks Good')).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Overview' })).toBeNull();
    expect(bindTrayActionsMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Pause 30 min' }));
    expect(dispatchTrayAction).toHaveBeenCalledWith('pause-30');

    await user.click(screen.getByRole('button', { name: 'Open Settings…' }));
    expect(openMainRoute).toHaveBeenCalledWith({ route: '/reminders' });

    unmount();

    await renderAtRoute('/edge-glow');
    expect(screen.queryByRole('link', { name: 'Overview' })).toBeNull();
    expect(document.querySelector('[data-active="true"]')).not.toBeNull();
  });
});

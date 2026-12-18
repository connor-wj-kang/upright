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
  render(<RouterProvider router={router} />);
  await router.load();
  return router;
};

describe('App routes & sidebar navigation', () => {
  const saveSettingsMock = vi.fn(
    async (next: AppSettings): Promise<AppSettings> => next,
  );
  const refreshCamerasMock = vi.fn(async () => []);
  const syncFromAppSettingsMock = vi.fn();

  beforeEach(() => {
    saveSettingsMock.mockClear();
    refreshCamerasMock.mockClear();
    syncFromAppSettingsMock.mockClear();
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
      cameraStream: null,
      lastError: null,
      overlayVisible: true,
      previewVisible: true,
      refreshCameras: refreshCamerasMock,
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
      syncFromAppSettings: syncFromAppSettingsMock,
    });
  });

  it('navigates across Monitor, Session Log, and Settings while preserving sidebar live status', async () => {
    const user = userEvent.setup();
    usePostureStore.setState({
      snapshot: createSnapshot({
        graceRemainingMs: 6000,
        state: 'warning',
      }),
    });

    await renderAtRoute('/');

    expect(
      await screen.findByRole('heading', { name: 'Monitor' }),
    ).toBeVisible();
    expect(screen.getByText('Alert in 6s')).toBeVisible();

    await user.click(screen.getByRole('link', { name: 'Session Log' }));
    expect(
      await screen.findByRole('heading', { name: 'Session Log' }),
    ).toBeVisible();
    expect(screen.getByText('No session activity yet')).toBeVisible();
    expect(screen.getByText('Alert in 6s')).toBeVisible();

    await user.click(screen.getByRole('link', { name: 'Settings' }));
    expect(
      await screen.findByRole('heading', { name: 'Settings' }),
    ).toBeVisible();
    expect(screen.getByText('Local-first mode')).toBeVisible();
    expect(screen.getByText('Alert in 6s')).toBeVisible();
  });

  it('renders Session Log KPIs and timeline events and clears the log on click', async () => {
    const user = userEvent.setup();
    usePostureStore.setState({
      activityLog: [
        {
          durationMs: 18_000,
          id: 'evt-3',
          kind: 'posture-recovered',
          timestampMs: 1_700_000_060_000,
        },
        {
          id: 'evt-2',
          isReminder: false,
          kind: 'bad-posture',
          reasons: ['slouch', 'head-tilt'],
          timestampMs: 1_700_000_042_000,
        },
        {
          id: 'evt-1',
          kind: 'calibration-complete',
          timestampMs: 1_700_000_000_000,
        },
      ],
      sessionStats: {
        badDurationMs: 18_000,
        badEpisodeCount: 1,
        currentGoodStreakMs: 120_000,
        goodDurationMs: 180_000,
        idleDurationMs: 15_000,
        longestGoodStreakMs: 120_000,
        postureScorePercent: 91,
        startedAtMs: 1_700_000_000_000,
        warningDurationMs: 0,
      },
    });

    await renderAtRoute('/activity');

    expect(await screen.findByText('91%')).toBeVisible();
    expect(screen.getByText('3m 0s')).toBeVisible();
    expect(screen.getByText('2m 0s')).toBeVisible();
    expect(screen.getByText('15s')).toBeVisible();
    expect(screen.getByText('Baseline calibrated')).toBeVisible();
    expect(screen.getByText('Bad posture alert')).toBeVisible();
    expect(screen.getByText('Slouching')).toBeVisible();
    expect(screen.getByText('Head tilt')).toBeVisible();
    expect(screen.getByText('Returned to upright posture')).toBeVisible();
    expect(screen.getByText('18s')).toBeVisible();

    await user.click(screen.getByRole('tab', { name: 'Calibrations' }));
    expect(screen.getByText('Baseline calibrated')).toBeVisible();
    expect(screen.queryByText('Bad posture alert')).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'All' }));
    expect(screen.getByText('Bad posture alert')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Clear log' }));
    expect(await screen.findByText('No session activity yet')).toBeVisible();
  });

  it('validates and saves posture and general settings on the Settings route', async () => {
    const user = userEvent.setup();
    await renderAtRoute('/settings');

    const graceInput = await screen.findByLabelText('Grace period (seconds)');
    const cooldownInput = screen.getByLabelText('Reminder cooldown (seconds)');
    const displayNameInput = screen.getByLabelText('Display name');
    const notificationsSwitch = screen.getByRole('switch', {
      name: 'Desktop notifications',
    });

    await user.clear(graceInput);
    await user.type(graceInput, '90');
    await user.tab();

    expect(
      await screen.findByText(
        'Grace period must be an integer between 1 and 60 seconds',
      ),
    ).toBeVisible();

    await user.clear(graceInput);
    await user.type(graceInput, '12');
    await user.clear(cooldownInput);
    await user.type(cooldownInput, '0');
    await user.clear(displayNameInput);
    await user.type(displayNameInput, 'Taylor');
    await user.click(notificationsSwitch);

    await user.click(screen.getByRole('button', { name: 'Save settings' }));

    await waitFor(() => {
      expect(saveSettingsMock).toHaveBeenCalledTimes(1);
    });
    expect(saveSettingsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        displayName: 'Taylor',
        gracePeriodSeconds: 12,
        notificationsEnabled: false,
        reminderCooldownSeconds: 0,
      }),
    );
    expect(await screen.findByText('Settings saved.')).toBeVisible();
    expect(syncFromAppSettingsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        gracePeriodSeconds: 12,
        reminderCooldownSeconds: 0,
      }),
    );
  });
});

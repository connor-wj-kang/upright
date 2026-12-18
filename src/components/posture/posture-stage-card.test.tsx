import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  DEFAULT_POSTURE_CONFIG,
  POSTURE_ERROR_CODES,
  type PostureSnapshot,
} from '@/lib/posture/types';
import { defaultSettings } from '@/shared/settings';
import { syncParaglideLocale, useAppStore } from '@/stores/use-app-store';
import { usePostureStore } from '@/stores/use-posture-store';

import PostureStageCard from './posture-stage-card';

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

describe('PostureStageCard', () => {
  const startMonitoring = vi.fn(async () => undefined);
  const stopMonitoring = vi.fn(async () => undefined);
  const startCalibration = vi.fn();
  const setSelectedCameraId = vi.fn(async () => undefined);

  beforeEach(() => {
    startMonitoring.mockClear();
    stopMonitoring.mockClear();
    startCalibration.mockClear();
    setSelectedCameraId.mockClear();
    syncParaglideLocale('en');
    useAppStore.setState({
      settings: defaultSettings,
      settingsLoaded: true,
    });
    usePostureStore.setState({
      activeDelegate: null,
      availableCameras: [{ deviceId: 'cam-1', label: 'Studio Webcam' }],
      cameraStream: null,
      lastError: null,
      overlayVisible: true,
      previewVisible: true,
      selectedCameraId: '',
      setSelectedCameraId,
      snapshot: createSnapshot(),
      startCalibration,
      startMonitoring,
      stopMonitoring,
    });
  });

  it('starts in manual camera-off state and triggers startMonitoring on click', async () => {
    const user = userEvent.setup();
    render(<PostureStageCard />);

    expect(screen.getByText('Camera is off')).toBeVisible();
    expect(startMonitoring).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Start monitoring' }));
    expect(startMonitoring).toHaveBeenCalledTimes(1);
  });

  it('supports uncalibrated framing, calibration start, and privacy preview hide/show', async () => {
    const user = userEvent.setup();
    usePostureStore.setState({
      activeDelegate: 'GPU',
      snapshot: createSnapshot({
        hasCorePresence: true,
        state: 'uncalibrated',
      }),
    });

    render(<PostureStageCard />);

    expect(screen.getByText('Local GPU')).toBeVisible();
    expect(
      screen.getByText(
        'Center your head and shoulders in frame, sit upright, then calibrate.',
      ),
    ).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Calibrate (3s)' }));
    expect(startCalibration).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Hide preview' }));
    expect(screen.getByText('Preview hidden')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Hide guides' })).toBeDisabled();

    const [showPreviewButton] = screen.getAllByRole('button', {
      name: 'Show preview',
    });
    expect(showPreviewButton).toBeDefined();
    if (showPreviewButton) {
      await user.click(showPreviewButton);
    }
    expect(screen.queryByText('Preview hidden')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Stop' }));
    expect(stopMonitoring).toHaveBeenCalledTimes(1);
  });

  it('renders warning countdown, bad-posture alert, and localized camera errors', () => {
    usePostureStore.setState({
      activeDelegate: 'CPU',
      snapshot: createSnapshot({
        activeViolations: ['slouch', 'forward-head'],
        graceElapsedMs: 3000,
        gracePeriodMs: 8000,
        graceRemainingMs: 5000,
        hasCorePresence: true,
        state: 'warning',
      }),
    });

    render(<PostureStageCard />);

    expect(screen.getByText('Local CPU')).toBeVisible();
    expect(screen.getByText('Posture slipping · Alert in 5s')).toBeVisible();
    expect(
      screen.getByRole('progressbar', { name: 'Check posture' }),
    ).toBeVisible();
    expect(screen.getByText('Slouching')).toBeVisible();
    expect(screen.getByText('Forward head')).toBeVisible();

    act(() => {
      usePostureStore.setState({
        snapshot: createSnapshot({
          activeViolations: ['shoulder-tilt'],
          badDurationMs: 14_000,
          hasCorePresence: true,
          state: 'bad',
        }),
      });
    });

    expect(screen.getByText('Bad posture · 14s')).toBeVisible();
    expect(screen.getByText('Shoulder tilt')).toBeVisible();

    act(() => {
      syncParaglideLocale('zh-CN');
      useAppStore.setState((state) => ({
        settings: { ...state.settings, locale: 'zh-CN' },
      }));
      usePostureStore.setState({
        lastError: POSTURE_ERROR_CODES.cameraPermissionDenied,
        snapshot: createSnapshot({
          errorMessage: POSTURE_ERROR_CODES.cameraPermissionDenied,
          state: 'error',
        }),
      });
    });

    expect(
      screen.getByText(
        '摄像头权限已被拒绝。请在系统设置中允许访问摄像头后重试。',
      ),
    ).toBeVisible();
  });
});

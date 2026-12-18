import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  DEFAULT_POSTURE_CONFIG,
  type PostureSnapshot,
} from '@/lib/posture/types';
import { defaultSettings } from '@/shared/settings';
import { syncParaglideLocale, useAppStore } from '@/stores/use-app-store';
import { usePostureStore } from '@/stores/use-posture-store';

import PostureTelemetryCard from './posture-telemetry-card';

const createCalibratedSnapshot = (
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
  baseline: {
    calibratedAtMs: 1000,
    earToShoulderRatio: 0.42,
    headTiltDeg: 0,
    sampleCount: 15,
    shoulderTiltDeg: 0,
    shoulderWidth: 100,
    slouchRatio: 0.9,
  },
  calibrationProgress: 1,
  deviations: {
    earToShoulderExpansion: 0.04,
    headTiltDeltaDeg: 2.4,
    shoulderTiltDeltaDeg: 1.5,
    shoulderWidthExpansion: 0.03,
    slouchDropRatio: 0.05,
  },
  errorMessage: null,
  graceElapsedMs: 0,
  gracePeriodMs: DEFAULT_POSTURE_CONFIG.gracePeriodMs,
  graceRemainingMs: DEFAULT_POSTURE_CONFIG.gracePeriodMs,
  hasCorePresence: true,
  hasEarPresence: true,
  landmarks: null,
  metrics: null,
  state: 'good',
  updatedAtMs: 5000,
  ...overrides,
});

describe('PostureTelemetryCard', () => {
  beforeEach(() => {
    syncParaglideLocale('en');
    useAppStore.setState({
      settings: defaultSettings,
      settingsLoaded: true,
    });
    usePostureStore.setState({
      sessionStats: {
        badDurationMs: 0,
        badEpisodeCount: 0,
        currentGoodStreakMs: 60_000,
        goodDurationMs: 60_000,
        idleDurationMs: 0,
        longestGoodStreakMs: 60_000,
        postureScorePercent: 96,
        startedAtMs: 1000,
        warningDurationMs: 2500,
      },
      snapshot: createCalibratedSnapshot(),
    });
  });

  it('displays all four metric readouts, threshold comparisons, and session score', () => {
    render(<PostureTelemetryCard />);

    expect(screen.getByText('Upper body tracked')).toBeVisible();
    expect(screen.getByText('Balanced')).toBeVisible();
    expect(screen.getByText('Slouch')).toBeVisible();
    expect(screen.getByText('Forward head')).toBeVisible();
    expect(screen.getByText('Head tilt')).toBeVisible();
    expect(screen.getByText('Shoulder tilt')).toBeVisible();
    expect(screen.getByRole('progressbar', { name: 'Slouch' })).toBeVisible();
    expect(
      screen.getByRole('progressbar', { name: 'Forward head' }),
    ).toBeVisible();
    expect(
      screen.getByRole('progressbar', { name: 'Head tilt' }),
    ).toBeVisible();
    expect(
      screen.getByRole('progressbar', { name: 'Shoulder tilt' }),
    ).toBeVisible();
    expect(screen.getByText('5% / 15%')).toBeVisible();
    expect(screen.getByText('2.4° / 10°')).toBeVisible();
    expect(screen.getByText('1.5° / 8°')).toBeVisible();
    expect(screen.getByText('Session score: 96%')).toBeVisible();
  });

  it('shows graceful ear-occlusion pause indicator and active violation badges', () => {
    usePostureStore.setState({
      snapshot: createCalibratedSnapshot({
        activeFlags: {
          earToShoulderExpansion: false,
          headTilt: false,
          shoulderTilt: true,
          shoulderWidthExpansion: false,
          slouch: true,
        },
        activeViolations: ['slouch', 'shoulder-tilt'],
        deviations: {
          earToShoulderExpansion: null,
          headTiltDeltaDeg: null,
          shoulderTiltDeltaDeg: 9.2,
          shoulderWidthExpansion: 0.06,
          slouchDropRatio: 0.21,
        },
        hasEarPresence: false,
        state: 'warning',
      }),
    });

    render(<PostureTelemetryCard />);

    expect(
      screen.getByText(
        'Ears are partially hidden. Head tilt and ear-distance checks are paused while slouch and shoulder tilt remain active.',
      ),
    ).toBeVisible();
    expect(screen.getByText('Paused')).toBeVisible();
    expect(screen.getAllByText('Over threshold')).toHaveLength(2);

    act(() => {
      syncParaglideLocale('zh-CN');
      useAppStore.setState((state) => ({
        settings: { ...state.settings, locale: 'zh-CN' },
      }));
    });

    expect(screen.getByText('实时姿态指标')).toBeVisible();
    expect(screen.getByText('已暂停')).toBeVisible();
  });
});

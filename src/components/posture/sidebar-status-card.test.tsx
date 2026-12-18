import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { SidebarProvider } from '@/components/ui/sidebar';
import { TooltipProvider } from '@/components/ui/tooltip';
import {
  DEFAULT_POSTURE_CONFIG,
  type PostureSnapshot,
} from '@/lib/posture/types';
import { defaultSettings } from '@/shared/settings';
import { syncParaglideLocale, useAppStore } from '@/stores/use-app-store';
import { usePostureStore } from '@/stores/use-posture-store';

import SidebarStatusCard from './sidebar-status-card';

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

describe('SidebarStatusCard', () => {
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
        currentGoodStreakMs: 0,
        goodDurationMs: 0,
        idleDurationMs: 0,
        longestGoodStreakMs: 0,
        postureScorePercent: null,
        startedAtMs: null,
        warningDurationMs: 0,
      },
      snapshot: createSnapshot(),
    });
  });

  it('displays live posture states including warning countdown and upright score', () => {
    render(
      <TooltipProvider>
        <SidebarProvider>
          <SidebarStatusCard />
        </SidebarProvider>
      </TooltipProvider>,
    );

    expect(screen.getByText('Stopped')).toBeVisible();
    expect(screen.getByText('Camera is off')).toBeVisible();

    act(() => {
      usePostureStore.setState({
        snapshot: createSnapshot({
          graceRemainingMs: 4200,
          state: 'warning',
        }),
      });
    });

    expect(screen.getByText('Check posture')).toBeVisible();
    expect(screen.getByText('Alert in 5s')).toBeVisible();

    act(() => {
      usePostureStore.setState({
        sessionStats: {
          badDurationMs: 0,
          badEpisodeCount: 0,
          currentGoodStreakMs: 30_000,
          goodDurationMs: 30_000,
          idleDurationMs: 0,
          longestGoodStreakMs: 30_000,
          postureScorePercent: 98,
          startedAtMs: 1000,
          warningDurationMs: 500,
        },
        snapshot: createSnapshot({ state: 'good' }),
      });
    });

    expect(screen.getByText('Upright')).toBeVisible();
    expect(screen.getByText('Session score 98%')).toBeVisible();
  });

  it('renders an accessible collapsed status trigger when sidebar is collapsed', () => {
    render(
      <TooltipProvider>
        <SidebarProvider defaultOpen={false}>
          <SidebarStatusCard />
        </SidebarProvider>
      </TooltipProvider>,
    );

    expect(
      screen.getByRole('button', { name: 'Stopped: Camera is off' }),
    ).toBeVisible();
  });
});

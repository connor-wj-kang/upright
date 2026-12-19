import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { defaultPostureHistory } from '@/shared/history';
import { defaultSettings } from '@/shared/settings';
import { syncParaglideLocale, useAppStore } from '@/stores/use-app-store';
import { usePostureStore } from '@/stores/use-posture-store';

import AllDataSheet from './all-data-sheet';

describe('AllDataSheet', () => {
  const clearHistoryMock = vi.fn(async () => defaultPostureHistory);
  const clearSessionLogMock = vi.fn();

  beforeEach(() => {
    clearHistoryMock.mockClear();
    clearSessionLogMock.mockClear();
    syncParaglideLocale('en');
    useAppStore.setState({
      settings: defaultSettings,
      settingsLoaded: true,
    });
    usePostureStore.setState({
      activityLog: [],
      clearHistory: clearHistoryMock,
      clearSessionLog: clearSessionLogMock,
      history: defaultPostureHistory,
    });
  });

  it('renders empty state for samples and events when no data exists', async () => {
    const user = userEvent.setup();
    render(<AllDataSheet onOpenChange={vi.fn()} open />);

    expect(
      await screen.findByRole('heading', { name: 'All Posture Data' }),
    ).toBeVisible();
    expect(screen.getByText('No hourly summaries yet')).toBeVisible();

    await user.click(screen.getByRole('tab', { name: 'Session Events' }));
    expect(await screen.findByText('No session activity yet')).toBeVisible();
  });

  it('renders hourly samples table, session events timeline, and clear actions', async () => {
    const user = userEvent.setup();
    const nowHour = Math.floor(Date.now() / 3_600_000) * 3_600_000;
    usePostureStore.setState({
      activityLog: [
        {
          durationMs: 18_000,
          id: 'evt-2',
          kind: 'posture-recovered',
          timestampMs: nowHour + 60_000,
        },
        {
          id: 'evt-1',
          isReminder: false,
          kind: 'bad-posture',
          reasons: ['slouch', 'forward-head'],
          timestampMs: nowHour + 42_000,
        },
      ],
      history: {
        breaks: [],
        buckets: [
          {
            avgDistanceCm: 61,
            avgLeanDeg: 13.4,
            badMs: 100_000,
            hourStartMs: nowHour,
            idleMs: 0,
            sampleCount: 20,
            uprightMs: 1_900_000,
            warningMs: 0,
          },
          {
            avgDistanceCm: 54,
            avgLeanDeg: 17.8,
            badMs: 800_000,
            hourStartMs: nowHour - 3_600_000,
            idleMs: 0,
            sampleCount: 15,
            uprightMs: 600_000,
            warningMs: 200_000,
          },
        ],
      },
    });

    render(<AllDataSheet onOpenChange={vi.fn()} open />);

    expect(await screen.findByText('95%')).toBeVisible();
    expect(screen.getByText('13.4°')).toBeVisible();
    expect(screen.getByText('61 cm')).toBeVisible();
    expect(screen.getByText('Optimal')).toBeVisible();
    expect(screen.getByText('Elevated')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Clear Data' }));
    expect(clearHistoryMock).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('tab', { name: 'Session Events' }));
    expect(await screen.findByText('Bad posture alert')).toBeVisible();
    expect(screen.getByText('Slouching')).toBeVisible();
    expect(screen.getByText('Returned to upright posture')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Clear log' }));
    expect(clearSessionLogMock).toHaveBeenCalledTimes(1);
  });
});

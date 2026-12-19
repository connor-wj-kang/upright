import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { defaultSettings } from '@/shared/settings';
import { syncParaglideLocale, useAppStore } from '@/stores/use-app-store';

import TrayStatusCard from './tray-status-card';

describe('TrayStatusCard', () => {
  beforeEach(() => {
    syncParaglideLocale('en');
    useAppStore.setState({
      settings: defaultSettings,
      settingsLoaded: true,
    });
  });

  it('renders live upright status, goal summary, and triggers callbacks', async () => {
    const user = userEvent.setup();
    const onOpenSettings = vi.fn();
    const onPauseToggle = vi.fn();
    const onPreviewReminder = vi.fn();
    const onRecalibrate = vi.fn();
    const onToggleMonitoring = vi.fn();

    render(
      <TrayStatusCard
        breaksDone={4}
        breaksGoal={6}
        dailyGoalMinutes={300}
        goalPercent={86}
        leanDeg={12.4}
        onOpenSettings={onOpenSettings}
        onPauseToggle={onPauseToggle}
        onPreviewReminder={onPreviewReminder}
        onRecalibrate={onRecalibrate}
        onToggleMonitoring={onToggleMonitoring}
        pausedUntilMs={null}
        state="good"
        uprightDurationMs={15_600_000}
      />,
    );

    expect(screen.getByText('Posture Looks Good')).toBeVisible();
    expect(screen.getByText('12° lean · Neutral alignment')).toBeVisible();
    expect(screen.getByText('4h 20m')).toBeVisible();
    expect(screen.getByText('86%')).toBeVisible();
    expect(screen.getByText('86% of 5h 0m · 4/6 breaks')).toBeVisible();

    await user.click(
      screen.getByRole('switch', { name: 'Toggle posture monitoring' }),
    );
    expect(onToggleMonitoring).toHaveBeenCalledWith(false);

    await user.click(screen.getByRole('button', { name: 'Pause 30 min' }));
    expect(onPauseToggle).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Test Nudge' }));
    expect(onPreviewReminder).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Recalibrate' }));
    expect(onRecalibrate).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Open Settings…' }));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });

  it('renders paused state with Resume Now action and supports zh-CN', () => {
    syncParaglideLocale('zh-CN');
    useAppStore.setState({
      settings: { ...defaultSettings, locale: 'zh-CN' },
      settingsLoaded: true,
    });

    render(
      <TrayStatusCard
        breaksDone={1}
        breaksGoal={6}
        dailyGoalMinutes={300}
        goalPercent={25}
        leanDeg={null}
        onOpenSettings={vi.fn()}
        onPauseToggle={vi.fn()}
        onPreviewReminder={vi.fn()}
        onRecalibrate={vi.fn()}
        onToggleMonitoring={vi.fn()}
        pausedUntilMs={Date.now() + 25 * 60_000}
        state="stopped"
        uprightDurationMs={4_500_000}
      />,
    );

    expect(screen.getByText('已暂停 25 分钟')).toBeVisible();
    expect(screen.getByRole('button', { name: '立即恢复' })).toBeEnabled();
  });
});

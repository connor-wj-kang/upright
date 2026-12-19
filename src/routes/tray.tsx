import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';

import TrayStatusCard from '@/components/posture/tray-status-card';
import { selectTodayBreaks } from '@/lib/posture/history-selectors';
import {
  DEFAULT_DAILY_BREAK_GOAL,
  defaultTrayState,
  type TrayStatePayload,
} from '@/shared/history';
import { useAppStore } from '@/stores/use-app-store';
import { usePostureStore } from '@/stores/use-posture-store';

const TrayPage = () => {
  const settings = useAppStore((state) => state.settings);
  const history = usePostureStore((state) => state.history);
  const [trayState, setTrayState] =
    useState<TrayStatePayload>(defaultTrayState);
  const [mountNowMs] = useState(() => Date.now());

  useEffect(() => {
    let active = true;
    void usePostureStore.getState().loadHistory();

    if (window.electronAPI?.getTrayState) {
      void window.electronAPI
        .getTrayState()
        .then((initial) => {
          if (active) {
            setTrayState(initial);
          }
        })
        .catch(() => undefined);
    }

    const unsubscribe = window.electronAPI?.onTrayStateChange?.((next) => {
      setTrayState(next);
    });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  const defaultBreakGoal =
    settings.breakIntervalMinutes > 0
      ? Math.max(
          1,
          Math.round(
            settings.dailyUprightGoalMinutes / settings.breakIntervalMinutes,
          ),
        )
      : DEFAULT_DAILY_BREAK_GOAL;

  const todayBreaks = useMemo(
    () => selectTodayBreaks(history, mountNowMs, defaultBreakGoal),
    [defaultBreakGoal, history, mountNowMs],
  );

  const isPaused = trayState.pausedUntilMs !== null;

  return (
    <div className="min-h-screen bg-popover p-4 text-popover-foreground">
      <TrayStatusCard
        breaksDone={todayBreaks.completedCount}
        breaksGoal={todayBreaks.goalCount}
        dailyGoalMinutes={settings.dailyUprightGoalMinutes}
        goalPercent={trayState.goalPercent}
        leanDeg={trayState.leanDeg}
        onOpenSettings={() => {
          void window.electronAPI?.openMainRoute({ route: '/reminders' });
        }}
        onPauseToggle={() => {
          void window.electronAPI?.dispatchTrayAction(
            isPaused ? 'resume' : 'pause-30',
          );
        }}
        onPreviewReminder={() => {
          void window.electronAPI?.dispatchTrayAction('preview-reminder');
        }}
        onRecalibrate={() => {
          void window.electronAPI?.openMainRoute({
            route: '/calibration',
            startCalibration: true,
          });
        }}
        onToggleMonitoring={() => {
          void window.electronAPI?.dispatchTrayAction('toggle-monitoring');
        }}
        pausedUntilMs={trayState.pausedUntilMs}
        pauseQuickEnabled={settings.trayQuickPauseEnabled}
        state={trayState.state}
        uprightDurationMs={trayState.uprightDurationMs}
      />
    </div>
  );
};

export const Route = createFileRoute('/tray')({
  component: TrayPage,
});

import { cn } from 'cn';
import { useEffect, useState } from 'react';

import type { PostureState } from '@/lib/posture';

import { getPostureStatusDotClass } from '@/components/posture/posture-status-styles';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { useLocale } from '@/hooks/use-locale';
import { formatDuration } from '@/lib/i18n-labels';
import { m } from '@/paraglide/messages';

type TrayStatusCardProps = {
  breaksDone: number;
  breaksGoal: number;
  className?: string;
  dailyGoalMinutes: number;
  goalPercent: number;
  leanDeg: null | number;
  onOpenSettings: () => void;
  onPauseToggle: () => void;
  onPreviewReminder: () => void;
  onRecalibrate: () => void;
  onToggleMonitoring: (enabled: boolean) => void;
  pausedUntilMs: null | number;
  pauseQuickEnabled?: boolean;
  state: PostureState;
  uprightDurationMs: number;
};

const isActiveState = (state: PostureState): boolean =>
  state !== 'stopped' && state !== 'error';

const TrayStatusCard = ({
  breaksDone,
  breaksGoal,
  className,
  dailyGoalMinutes,
  goalPercent,
  leanDeg,
  onOpenSettings,
  onPauseToggle,
  onPreviewReminder,
  onRecalibrate,
  onToggleMonitoring,
  pausedUntilMs,
  pauseQuickEnabled = true,
  state,
  uprightDurationMs,
}: TrayStatusCardProps) => {
  const { locale, t } = useLocale();
  const [clockMs, setClockMs] = useState(() => Date.now());
  const isPaused = pausedUntilMs !== null;

  useEffect(() => {
    if (pausedUntilMs === null) {
      return;
    }
    const timer = setInterval(() => {
      setClockMs(Date.now());
    }, 30_000);
    return () => {
      clearInterval(timer);
    };
  }, [pausedUntilMs]);

  const isMonitoring = isActiveState(state);
  const clampedGoal = Math.min(100, Math.max(0, Math.round(goalPercent)));
  const pauseMinutes = isPaused
    ? Math.max(1, Math.ceil((pausedUntilMs - clockMs) / 60_000))
    : 30;
  const roundedAngle =
    leanDeg !== null && Number.isFinite(leanDeg) ? Math.round(leanDeg) : null;

  const getStatusCopy = (): { subtitle: string; title: string } => {
    if (isPaused) {
      return {
        subtitle: t(m.tray_status_paused_sub),
        title: t(m.tray_status_paused_title, { minutes: pauseMinutes }),
      };
    }

    switch (state) {
      case 'bad':
      case 'warning':
        return {
          subtitle:
            roundedAngle !== null
              ? t(m.tray_status_leaning_sub, { degrees: roundedAngle })
              : t(m.tray_status_leaning_sub_no_angle),
          title: t(m.tray_status_leaning_title),
        };
      case 'calibrating':
      case 'initializing':
        return {
          subtitle: t(m.tray_status_calibrating_sub),
          title: t(m.tray_status_calibrating_title),
        };
      case 'error':
      case 'stopped':
        return {
          subtitle: t(m.tray_status_off_sub),
          title: t(m.tray_status_off_title),
        };
      case 'good':
        return {
          subtitle:
            roundedAngle !== null
              ? t(m.tray_status_good_sub, { degrees: roundedAngle })
              : t(m.tray_status_good_sub_no_angle),
          title: t(m.tray_status_good_title),
        };
      case 'idle':
        return {
          subtitle: t(m.tray_status_idle_sub),
          title: t(m.tray_status_idle_title),
        };
      case 'uncalibrated':
        return {
          subtitle: t(m.tray_status_uncalibrated_sub),
          title: t(m.tray_status_uncalibrated_title),
        };
    }
  };

  const statusCopy = getStatusCopy();
  const dotClass = isPaused
    ? 'bg-muted-foreground'
    : getPostureStatusDotClass(state);

  return (
    <div className={cn('flex flex-col gap-3.5', className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <span className={cn('size-2 shrink-0 rounded-full', dotClass)} />
            <span className="truncate text-sm font-medium text-foreground">
              {statusCopy.title}
            </span>
          </div>
          <span className="text-xs text-muted-foreground">
            {statusCopy.subtitle}
          </span>
        </div>

        <Switch
          aria-label={t(m.tray_monitoring_switch_aria)}
          checked={isMonitoring}
          onCheckedChange={(checked) => {
            onToggleMonitoring(checked);
          }}
        />
      </div>

      <div className="flex items-center gap-2">
        {pauseQuickEnabled ? (
          <Button
            className="flex-1"
            disabled={!isMonitoring && !isPaused}
            onClick={onPauseToggle}
            size="sm"
            type="button"
            variant="secondary"
          >
            {isPaused ? t(m.tray_action_resume) : t(m.tray_action_pause_30)}
          </Button>
        ) : null}
        <Button
          className={pauseQuickEnabled ? undefined : 'flex-1'}
          onClick={onPreviewReminder}
          size="sm"
          type="button"
          variant="outline"
        >
          {t(m.tray_action_test_nudge)}
        </Button>
      </div>

      <div className="flex flex-col gap-2 rounded-2xl border border-border bg-background p-3.5">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-xs text-muted-foreground">
            {t(m.tray_goal_title)}
          </span>
          <span className="text-xs font-medium text-foreground tabular-nums">
            {`${String(clampedGoal)}%`}
          </span>
        </div>
        <span className="text-lg font-semibold tracking-tight text-foreground tabular-nums">
          {formatDuration(uprightDurationMs, locale)}
        </span>
        <Progress aria-label={t(m.tray_goal_title)} value={clampedGoal} />
        <span className="text-xs text-muted-foreground tabular-nums">
          {t(m.tray_goal_summary, {
            done: breaksDone,
            goal: formatDuration(dailyGoalMinutes * 60_000, locale),
            percent: clampedGoal,
            total: breaksGoal,
          })}
        </span>
      </div>

      <Separator />

      <div className="flex items-center justify-between gap-2">
        <Button onClick={onRecalibrate} size="sm" type="button" variant="ghost">
          {t(m.tray_action_recalibrate)}
        </Button>
        <Button
          onClick={onOpenSettings}
          size="sm"
          type="button"
          variant="ghost"
        >
          {t(m.tray_action_open_settings)}
        </Button>
      </div>
    </div>
  );
};

export default TrayStatusCard;

import { createFileRoute, Link } from '@tanstack/react-router';
import { cn } from 'cn';
import {
  AlertCircleIcon,
  ArrowRightIcon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
  SquareIcon,
} from 'lucide-react';
import { useMemo, useState } from 'react';

import ActivityCharts from '@/components/posture/activity-charts';
import AllDataSheet from '@/components/posture/all-data-sheet';
import CervicalAreaChart from '@/components/posture/cervical-area-chart';
import LiveAlignmentVisual from '@/components/posture/live-alignment-visual';
import { getPostureStatusDotClass } from '@/components/posture/posture-status-styles';
import TrendSparkline from '@/components/posture/trend-sparklines';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Progress,
  ProgressLabel,
  ProgressValue,
} from '@/components/ui/progress';
import { Spinner } from '@/components/ui/spinner';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useLocale } from '@/hooks/use-locale';
import {
  formatDuration,
  formatPostureError,
  getPostureStateLabel,
} from '@/lib/i18n-labels';
import {
  type HistoryRange,
  selectActivityBars,
  selectCervicalSeries,
  selectRangeSummary,
  selectRecentTrends,
  selectTodayBreaks,
} from '@/lib/posture/history-selectors';
import { m } from '@/paraglide/messages';
import { DAY_MS, DEFAULT_DAILY_BREAK_GOAL } from '@/shared/history';
import { useAppStore } from '@/stores/use-app-store';
import { usePostureStore } from '@/stores/use-posture-store';

const DISTANCE_MIN_CM = 45;
const DISTANCE_MAX_CM = 80;
const DISTANCE_TARGET_MIN_CM = 55;
const DISTANCE_TARGET_MAX_CM = 70;
const DISTANCE_REFERENCE_CM = 60;

const clampPercent = (value: number): number =>
  Math.min(100, Math.max(0, value));

const formatDateSubtitle = (
  range: HistoryRange,
  locale: string,
  nowMs: number,
  t: ReturnType<typeof useLocale>['t'],
): string => {
  const formatter = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
  });
  const endDate = new Date(nowMs);
  if (range === 'today') {
    return t(m.overview_date_today, { date: formatter.format(endDate) });
  }
  const daysBack = range === 'week' ? 6 : 29;
  const startDate = new Date(nowMs - daysBack * DAY_MS);
  const rangeLabel = `${formatter.format(startDate)}–${formatter.format(endDate)}`;
  return range === 'week'
    ? t(m.overview_date_week, { range: rangeLabel })
    : t(m.overview_date_month, { range: rangeLabel });
};

const OverviewPage = () => {
  const { locale, t } = useLocale();
  const settings = useAppStore((state) => state.settings);
  const history = usePostureStore((state) => state.history);
  const lastError = usePostureStore((state) => state.lastError);
  const logBreak = usePostureStore((state) => state.logBreak);
  const pausedUntilMs = usePostureStore((state) => state.pausedUntilMs);
  const pauseForMinutes = usePostureStore((state) => state.pauseForMinutes);
  const resumeFromPause = usePostureStore((state) => state.resumeFromPause);
  const sessionStats = usePostureStore((state) => state.sessionStats);
  const snapshot = usePostureStore((state) => state.snapshot);
  const startMonitoring = usePostureStore((state) => state.startMonitoring);
  const stopMonitoring = usePostureStore((state) => state.stopMonitoring);

  const [range, setRange] = useState<HistoryRange>('today');
  const [allDataOpen, setAllDataOpen] = useState(false);
  const [mountNowMs] = useState(() => Date.now());

  const nowMs = snapshot.updatedAtMs > 0 ? snapshot.updatedAtMs : mountNowMs;
  const isPaused = pausedUntilMs !== null;
  const isInitializing = snapshot.state === 'initializing';
  const isMonitoring =
    snapshot.state !== 'stopped' && snapshot.state !== 'error';
  const isAlert =
    !isPaused && (snapshot.state === 'warning' || snapshot.state === 'bad');
  const isPausedOrStopped = isPaused || !isMonitoring;

  const defaultBreakGoal =
    settings.breakIntervalMinutes > 0
      ? Math.max(
          1,
          Math.round(
            settings.dailyUprightGoalMinutes / settings.breakIntervalMinutes,
          ),
        )
      : DEFAULT_DAILY_BREAK_GOAL;

  const activityBars = useMemo(
    () => selectActivityBars(history, range, nowMs, locale),
    [history, locale, nowMs, range],
  );
  const cervicalSeries = useMemo(
    () => selectCervicalSeries(history, range, nowMs, locale),
    [history, locale, nowMs, range],
  );
  const rangeSummary = useMemo(
    () =>
      selectRangeSummary(
        history,
        sessionStats,
        settings.dailyUprightGoalMinutes,
        range,
        nowMs,
      ),
    [history, nowMs, range, sessionStats, settings.dailyUprightGoalMinutes],
  );
  const recentTrends = useMemo(
    () => selectRecentTrends(history, nowMs, locale),
    [history, locale, nowMs],
  );
  const todayBreaks = useMemo(
    () => selectTodayBreaks(history, nowMs, defaultBreakGoal),
    [defaultBreakGoal, history, nowMs],
  );

  const liveLeanDeg = snapshot.estimatedCervicalLeanDeg ?? null;
  const roundedLiveLean =
    liveLeanDeg !== null && Number.isFinite(liveLeanDeg)
      ? Math.round(liveLeanDeg)
      : null;

  const liveStatusLabel = isPaused
    ? t(m.overview_live_paused_value)
    : getPostureStateLabel(snapshot.state, locale);

  const liveHeadline = isPaused
    ? t(m.overview_live_paused_value)
    : !isMonitoring || roundedLiveLean === null
      ? t(m.overview_live_standby_value)
      : t(m.overview_live_angle_value, { degrees: roundedLiveLean });

  const getLiveDescription = (): string => {
    if (isPaused) {
      return t(m.overview_live_desc_paused);
    }
    switch (snapshot.state) {
      case 'bad':
      case 'warning':
        return t(m.overview_live_desc_leaning);
      case 'calibrating':
        return t(m.calibration_orb_calibrating_sub);
      case 'error':
      case 'initializing':
      case 'stopped':
        return t(m.overview_live_desc_stopped);
      case 'good':
        return t(m.overview_live_desc_good);
      case 'idle':
        return t(m.overview_live_desc_idle);
      case 'uncalibrated':
        return t(m.overview_live_desc_uncalibrated);
    }
  };

  const liveDotClass = isPaused
    ? 'bg-muted-foreground'
    : getPostureStatusDotClass(snapshot.state);

  const goalDurationText = formatDuration(
    settings.dailyUprightGoalMinutes * 60_000,
    locale,
  );

  const activityTrendBadge =
    rangeSummary.weeklyDeltaPercent !== null
      ? t(m.overview_activity_badge_delta, {
          delta: `${rangeSummary.weeklyDeltaPercent >= 0 ? '+' : ''}${String(rangeSummary.weeklyDeltaPercent)}%`,
        })
      : rangeSummary.goalPercent >= 80
        ? t(m.overview_activity_badge_optimal)
        : t(m.overview_activity_badge_building);

  const avgLeanDeg = rangeSummary.avgLeanDeg ?? liveLeanDeg;
  const isCervicalElevated = avgLeanDeg !== null && avgLeanDeg > 15;

  const measuredDistanceCm =
    snapshot.estimatedScreenDistanceCm ?? rangeSummary.avgDistanceCm;
  const displayDistanceCm =
    measuredDistanceCm !== null
      ? Math.round(measuredDistanceCm)
      : DISTANCE_REFERENCE_CM;
  const distancePercent = clampPercent(
    ((displayDistanceCm - DISTANCE_MIN_CM) /
      (DISTANCE_MAX_CM - DISTANCE_MIN_CM)) *
      100,
  );
  const distanceBadgeLabel =
    measuredDistanceCm === null
      ? t(m.overview_distance_badge_standby)
      : displayDistanceCm < DISTANCE_TARGET_MIN_CM
        ? t(m.overview_distance_badge_close)
        : displayDistanceCm <= DISTANCE_TARGET_MAX_CM
          ? t(m.overview_distance_badge_stable)
          : t(m.overview_distance_badge_standby);

  const breaksReached = todayBreaks.completedCount >= todayBreaks.goalCount;

  const weeklyUprightData = recentTrends.uprightDays.map((item) => ({
    label: item.label,
    value: item.uprightPercent,
  }));
  const weeklyUprightAvg =
    weeklyUprightData.length > 0
      ? Math.round(
          weeklyUprightData.reduce((sum, item) => sum + item.value, 0) /
            weeklyUprightData.length,
        )
      : null;

  const flexionData = recentTrends.flexionDays.map((item) => ({
    label: item.label,
    value: item.leanDeg,
  }));
  const flexionAvg =
    flexionData.length > 0
      ? Math.round(
          (flexionData.reduce((sum, item) => sum + item.value, 0) /
            flexionData.length) *
            10,
        ) / 10
      : null;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h1 className="font-heading text-2xl font-semibold tracking-tight text-foreground">
            {t(m.overview_title)}
          </h1>
          <p className="text-sm text-muted-foreground">
            {formatDateSubtitle(range, locale, nowMs, t)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Tabs
            onValueChange={(value: unknown) => {
              if (value === 'today' || value === 'week' || value === 'month') {
                setRange(value);
              }
            }}
            value={range}
          >
            <TabsList aria-label={t(m.overview_range_aria)}>
              <TabsTrigger value="today">
                {t(m.overview_range_today)}
              </TabsTrigger>
              <TabsTrigger value="week">{t(m.overview_range_week)}</TabsTrigger>
              <TabsTrigger value="month">
                {t(m.overview_range_month)}
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <Button
            onClick={() => setAllDataOpen(true)}
            size="sm"
            type="button"
            variant="outline"
          >
            {t(m.all_data_button)}
          </Button>
        </div>
      </div>

      {snapshot.state === 'error' && lastError ? (
        <Alert variant="destructive">
          <AlertCircleIcon />
          <AlertDescription>
            {formatPostureError(lastError, locale)}
          </AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2">
            <span>{t(m.overview_live_title)}</span>
            <Badge variant="outline">
              <span className={cn('size-1.5 rounded-full', liveDotClass)} />
              {liveStatusLabel}
            </Badge>
          </CardTitle>
          <CardDescription>{t(m.overview_live_description)}</CardDescription>
          <CardAction>
            <div className="flex flex-wrap items-center justify-end gap-2">
              {isPaused ? (
                <Button
                  onClick={() => void resumeFromPause()}
                  size="sm"
                  type="button"
                >
                  <PlayIcon data-icon="inline-start" />
                  {t(m.overview_live_action_resume)}
                </Button>
              ) : isInitializing ? (
                <Button disabled size="sm" type="button">
                  <Spinner data-icon="inline-start" />
                  {t(m.monitor_action_starting)}
                </Button>
              ) : isMonitoring ? (
                <>
                  {settings.trayQuickPauseEnabled ? (
                    <Button
                      onClick={() => void pauseForMinutes(30)}
                      size="sm"
                      type="button"
                      variant="secondary"
                    >
                      <PauseIcon data-icon="inline-start" />
                      {t(m.overview_live_action_pause)}
                    </Button>
                  ) : null}
                  <Button
                    onClick={() => void stopMonitoring()}
                    size="sm"
                    type="button"
                    variant="outline"
                  >
                    <SquareIcon data-icon="inline-start" />
                    {t(m.monitor_action_stop)}
                  </Button>
                </>
              ) : (
                <Button
                  onClick={() => void startMonitoring()}
                  size="sm"
                  type="button"
                >
                  <PlayIcon data-icon="inline-start" />
                  {t(m.monitor_action_start)}
                </Button>
              )}

              <Button
                nativeButton={false}
                render={<Link to="/calibration" />}
                size="sm"
                variant="outline"
              >
                {t(m.monitor_action_recalibrate)}
              </Button>
            </div>
          </CardAction>
        </CardHeader>

        <CardContent>
          <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-[auto_minmax(0,1fr)]">
            <div className="flex justify-center md:justify-start">
              <LiveAlignmentVisual
                ariaLabel={t(m.overview_live_visual_aria)}
                isAlert={isAlert}
                isPaused={isPausedOrStopped}
                leanDeg={liveLeanDeg}
              />
            </div>

            <div className="flex min-w-0 flex-col gap-1.5">
              <span className="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
                {liveHeadline}
              </span>
              <p className="max-w-prose text-sm text-muted-foreground">
                {getLiveDescription()}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t(m.overview_activity_title)}</CardTitle>
          <CardDescription>
            {range === 'today'
              ? t(m.overview_activity_sub_today, {
                  goal: goalDurationText,
                  percent: rangeSummary.goalPercent,
                })
              : t(m.overview_activity_sub_range, {
                  percent: rangeSummary.goalPercent,
                })}
          </CardDescription>
          <CardAction>
            <Badge variant="secondary">
              {isMonitoring && !isPaused
                ? t(m.overview_activity_badge_active)
                : t(m.overview_activity_badge_standby)}
            </Badge>
          </CardAction>
        </CardHeader>

        <CardContent>
          <div className="grid grid-cols-1 items-end gap-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.35fr)]">
            <div className="flex flex-col gap-2">
              <span className="text-3xl font-semibold tracking-tight text-foreground tabular-nums">
                {formatDuration(rangeSummary.totalUprightMs, locale)}
              </span>
              <div>
                <Badge variant="outline">{activityTrendBadge}</Badge>
              </div>
            </div>

            <ActivityCharts
              bars={activityBars}
              goalPercent={rangeSummary.goalPercent}
              labels={{
                barAriaLabel: t(m.overview_activity_title),
                emptyTitle: t(m.overview_activity_empty),
                goalLabel: t(m.overview_activity_goal_label),
                minutesUnit: 'm',
                radialAriaLabel: t(m.tray_goal_title),
                uprightSeriesLabel: t(m.overview_activity_chart_label),
              }}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t(m.overview_cervical_title)}</CardTitle>
          <CardDescription>{t(m.overview_cervical_sub)}</CardDescription>
          <CardAction>
            <Badge variant="secondary">
              {t(m.overview_cervical_badge_tag)}
            </Badge>
          </CardAction>
        </CardHeader>

        <CardContent>
          <div className="grid grid-cols-1 items-end gap-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.25fr)]">
            <div className="flex flex-col gap-2">
              <span className="text-3xl font-semibold tracking-tight text-foreground tabular-nums">
                {avgLeanDeg !== null
                  ? t(m.overview_cervical_value, {
                      degrees: avgLeanDeg.toFixed(1),
                    })
                  : t(m.overview_cervical_value_empty)}
              </span>
              <div>
                <Badge variant="outline">
                  <span
                    className={cn(
                      'size-1.5 rounded-full',
                      avgLeanDeg === null
                        ? 'bg-muted-foreground'
                        : isCervicalElevated
                          ? 'bg-amber-500'
                          : 'bg-emerald-500',
                    )}
                  />
                  {avgLeanDeg === null
                    ? t(m.overview_cervical_status_no_data)
                    : isCervicalElevated
                      ? t(m.overview_cervical_status_elevated)
                      : t(m.overview_cervical_status_balanced)}
                </Badge>
              </div>
            </div>

            <CervicalAreaChart
              labels={{
                ariaLabel: t(m.overview_cervical_title),
                emptyTitle: t(m.overview_cervical_empty),
                leanSeriesLabel: t(m.overview_cervical_chart_label),
                optimalRangeLabel: '10°–15°',
              }}
              points={cervicalSeries}
            />
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card size="sm">
          <CardHeader>
            <CardTitle>{t(m.overview_distance_title)}</CardTitle>
            <CardDescription className="text-xs">
              {t(m.overview_distance_sub)}
            </CardDescription>
            <CardAction>
              <Badge variant="secondary">{distanceBadgeLabel}</Badge>
            </CardAction>
          </CardHeader>

          <CardContent className="flex flex-col gap-3">
            <span className="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
              {t(m.overview_distance_value, { cm: displayDistanceCm })}
            </span>

            <div className="flex flex-col gap-1.5">
              <div className="relative h-3 w-full rounded-full bg-secondary">
                <div
                  className="absolute inset-y-0 rounded-full bg-foreground/15"
                  style={{ left: '28.57%', width: '42.86%' }}
                />
                <div
                  className={cn(
                    'absolute top-1/2 size-4 -translate-1/2 rounded-full border-2 border-background shadow-sm',
                    measuredDistanceCm === null
                      ? 'bg-muted-foreground'
                      : 'bg-primary',
                  )}
                  style={{ left: `${distancePercent.toFixed(1)}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
                <span>{t(m.overview_distance_min)}</span>
                <span className="font-medium text-foreground">
                  {t(m.overview_distance_target)}
                </span>
                <span>{t(m.overview_distance_max)}</span>
              </div>
            </div>

            <p className="text-xs text-muted-foreground">
              {t(m.overview_distance_note)}
            </p>
          </CardContent>
        </Card>

        <Card size="sm">
          <CardHeader>
            <CardTitle>{t(m.overview_breaks_title)}</CardTitle>
            <CardDescription className="text-xs">
              {breaksReached
                ? t(m.overview_breaks_sub_reached)
                : t(m.overview_breaks_sub_interval, {
                    minutes: settings.breakIntervalMinutes,
                  })}
            </CardDescription>
            <CardAction>
              <Button
                onClick={() =>
                  void logBreak({
                    action: breaksReached ? 'reset' : 'increment',
                    goalCount: todayBreaks.goalCount,
                  })
                }
                size="sm"
                type="button"
                variant="outline"
              >
                {breaksReached ? (
                  <RotateCcwIcon data-icon="inline-start" />
                ) : null}
                {breaksReached
                  ? t(m.overview_breaks_action_reset)
                  : t(m.overview_breaks_action_log)}
              </Button>
            </CardAction>
          </CardHeader>

          <CardContent className="flex flex-col gap-3">
            <span className="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
              {t(m.overview_breaks_count, {
                done: todayBreaks.completedCount,
                goal: todayBreaks.goalCount,
              })}
            </span>

            <Progress value={todayBreaks.percent}>
              <ProgressLabel className="text-xs text-muted-foreground">
                {t(m.overview_breaks_progress_label)}
              </ProgressLabel>
              <ProgressValue className="text-xs font-medium">
                {() => `${String(todayBreaks.percent)}%`}
              </ProgressValue>
            </Progress>
          </CardContent>
        </Card>
      </div>

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-heading text-sm font-medium text-foreground">
            {t(m.overview_trends_heading)}
          </h2>
          <Button
            onClick={() => setAllDataOpen(true)}
            size="sm"
            type="button"
            variant="ghost"
          >
            {t(m.all_data_button)}
            <ArrowRightIcon data-icon="inline-end" />
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Card size="sm">
            <CardContent className="flex items-center justify-between gap-4">
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-xs font-medium text-muted-foreground">
                  {t(m.overview_trends_weekly_title)}
                </span>
                <span className="text-xl font-semibold tracking-tight text-foreground tabular-nums">
                  {weeklyUprightAvg !== null
                    ? t(m.overview_trends_weekly_value, {
                        percent: weeklyUprightAvg,
                      })
                    : t(m.overview_trends_weekly_empty)}
                </span>
                <span className="text-xs text-muted-foreground">
                  {t(m.overview_trends_weekly_sub)}
                </span>
              </div>

              <TrendSparkline
                ariaLabel={t(m.overview_trends_weekly_title)}
                data={weeklyUprightData}
                emptyLabel={t(m.overview_trends_weekly_empty)}
                seriesLabel={t(m.overview_activity_chart_label)}
                unit="%"
                variant="bars"
              />
            </CardContent>
          </Card>

          <Card size="sm">
            <CardContent className="flex items-center justify-between gap-4">
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-xs font-medium text-muted-foreground">
                  {t(m.overview_trends_flexion_title)}
                </span>
                <span className="text-xl font-semibold tracking-tight text-foreground tabular-nums">
                  {flexionAvg !== null
                    ? t(m.overview_trends_flexion_value, {
                        degrees: flexionAvg.toFixed(1),
                      })
                    : t(m.overview_trends_flexion_empty)}
                </span>
                <span className="text-xs text-muted-foreground">
                  {t(m.overview_trends_flexion_sub)}
                </span>
              </div>

              <TrendSparkline
                ariaLabel={t(m.overview_trends_flexion_title)}
                data={flexionData}
                emptyLabel={t(m.overview_trends_flexion_empty)}
                seriesLabel={t(m.overview_cervical_chart_label)}
                unit="°"
                variant="line"
              />
            </CardContent>
          </Card>
        </div>
      </section>

      <AllDataSheet onOpenChange={setAllDataOpen} open={allDataOpen} />
    </div>
  );
};

export const Route = createFileRoute('/')({
  component: OverviewPage,
});

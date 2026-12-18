import { ParaglideMessage } from '@inlang/paraglide-js-react';
import { createFileRoute, Link } from '@tanstack/react-router';
import {
  ActivityIcon,
  AlertCircleIcon,
  CheckCircle2Icon,
  ClockIcon,
  HistoryIcon,
  RotateCcwIcon,
  TargetIcon,
  Trash2Icon,
  XCircleIcon,
} from 'lucide-react';
import { Fragment, useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useLocale } from '@/hooks/use-locale';
import { formatDuration, getPostureViolationLabel } from '@/lib/i18n-labels';
import { m } from '@/paraglide/messages';
import {
  type PostureActivityEvent,
  usePostureStore,
} from '@/stores/use-posture-store';

type ActivityFilter = 'alerts' | 'all' | 'calibrations';

const formatEventTime = (timestampMs: number, locale: string): string =>
  new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(timestampMs));

const matchesFilter = (
  entry: PostureActivityEvent,
  filter: ActivityFilter,
): boolean => {
  switch (filter) {
    case 'alerts':
      return entry.kind === 'bad-posture' || entry.kind === 'posture-recovered';
    case 'all':
      return true;
    case 'calibrations':
      return (
        entry.kind === 'calibration-complete' ||
        entry.kind === 'calibration-failed'
      );
  }
};

const ActivityPage = () => {
  const { locale, t } = useLocale();
  const activityLog = usePostureStore((state) => state.activityLog);
  const clearSessionLog = usePostureStore((state) => state.clearSessionLog);
  const sessionStats = usePostureStore((state) => state.sessionStats);
  const [filter, setFilter] = useState<ActivityFilter>('all');

  const canClear = activityLog.length > 0 || sessionStats.startedAtMs !== null;

  const renderEventIcon = (kind: PostureActivityEvent['kind']) => {
    switch (kind) {
      case 'bad-posture':
        return (
          <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
            <AlertCircleIcon className="size-4" />
          </div>
        );
      case 'calibration-complete':
        return (
          <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
            <TargetIcon className="size-4" />
          </div>
        );
      case 'calibration-failed':
        return (
          <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-700 dark:text-amber-400">
            <XCircleIcon className="size-4" />
          </div>
        );
      case 'posture-recovered':
        return (
          <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
            <CheckCircle2Icon className="size-4" />
          </div>
        );
    }
  };

  const renderEventContent = (entry: PostureActivityEvent) => {
    switch (entry.kind) {
      case 'bad-posture':
        return (
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-foreground">
              {entry.isReminder
                ? t(m.activity_event_bad_posture_reminder)
                : t(m.activity_event_bad_posture)}
            </span>
            {entry.reasons && entry.reasons.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {entry.reasons.map((reason) => (
                  <Badge key={reason} variant="destructive">
                    {getPostureViolationLabel(reason, locale)}
                  </Badge>
                ))}
              </div>
            ) : null}
          </div>
        );
      case 'calibration-complete':
        return (
          <div className="flex flex-col gap-0.5">
            <span className="text-sm font-medium text-foreground">
              {t(m.activity_event_calibration_complete)}
            </span>
            <span className="text-xs text-muted-foreground">
              {t(m.activity_event_calibration_complete_detail)}
            </span>
          </div>
        );
      case 'calibration-failed':
        return (
          <div className="flex flex-col gap-0.5">
            <span className="text-sm font-medium text-foreground">
              {t(m.activity_event_calibration_failed)}
            </span>
            <span className="text-xs text-muted-foreground">
              {t(m.activity_event_calibration_failed_detail)}
            </span>
          </div>
        );
      case 'posture-recovered':
        return (
          <div className="flex flex-col gap-0.5">
            <span className="text-sm font-medium text-foreground">
              {t(m.activity_event_recovered)}
            </span>
            {entry.durationMs !== undefined ? (
              <span className="text-xs text-muted-foreground">
                <ParaglideMessage
                  inputs={{
                    duration: formatDuration(entry.durationMs, locale),
                  }}
                  markup={{
                    duration: ({ children }) => (
                      <span className="font-medium text-foreground tabular-nums">
                        {children}
                      </span>
                    ),
                  }}
                  message={m.activity_event_recovered_detail}
                  options={{ locale }}
                />
              </span>
            ) : null}
          </div>
        );
    }
  };

  const renderEventList = (activeFilter: ActivityFilter) => {
    const entries = activityLog.filter((entry) =>
      matchesFilter(entry, activeFilter),
    );
    if (entries.length === 0) {
      return (
        <p className="py-8 text-center text-sm text-muted-foreground">
          {t(m.activity_filter_empty)}
        </p>
      );
    }

    return (
      <div className="flex flex-col">
        {entries.map((entry, index) => (
          <Fragment key={entry.id}>
            {index > 0 ? <Separator /> : null}
            <div className="flex items-start justify-between gap-4 py-3.5 first:pt-2 last:pb-0">
              <div className="flex min-w-0 items-start gap-3">
                {renderEventIcon(entry.kind)}
                <div className="min-w-0">{renderEventContent(entry)}</div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
                {entry.kind === 'posture-recovered' ? (
                  <RotateCcwIcon className="size-3.5" />
                ) : (
                  <ClockIcon className="size-3.5" />
                )}
                <span>{formatEventTime(entry.timestampMs, locale)}</span>
              </div>
            </div>
          </Fragment>
        ))}
      </div>
    );
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <p className="max-w-prose text-sm text-muted-foreground">
        {t(m.activity_page_description)}
      </p>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        <Card size="sm">
          <CardHeader>
            <CardDescription className="text-xs font-medium">
              {t(m.activity_kpi_score)}
            </CardDescription>
            <CardTitle className="text-2xl font-semibold tracking-tight tabular-nums">
              {sessionStats.postureScorePercent !== null
                ? `${String(sessionStats.postureScorePercent)}%`
                : t(m.telemetry_standby_value)}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card size="sm">
          <CardHeader>
            <CardDescription className="text-xs font-medium">
              {t(m.activity_kpi_upright)}
            </CardDescription>
            <CardTitle className="text-2xl font-semibold tracking-tight tabular-nums">
              {formatDuration(sessionStats.goodDurationMs, locale)}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card size="sm">
          <CardHeader>
            <CardDescription className="text-xs font-medium">
              {t(m.activity_kpi_episodes)}
            </CardDescription>
            <CardTitle className="text-2xl font-semibold tracking-tight tabular-nums">
              {sessionStats.badEpisodeCount}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card size="sm">
          <CardHeader>
            <CardDescription className="text-xs font-medium">
              {t(m.activity_kpi_streak)}
            </CardDescription>
            <CardTitle className="text-2xl font-semibold tracking-tight tabular-nums">
              {formatDuration(sessionStats.longestGoodStreakMs, locale)}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card size="sm">
          <CardHeader>
            <CardDescription className="text-xs font-medium">
              {t(m.activity_kpi_idle)}
            </CardDescription>
            <CardTitle className="text-2xl font-semibold tracking-tight tabular-nums">
              {formatDuration(sessionStats.idleDurationMs, locale)}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            {t(m.activity_timeline_title)}
          </CardTitle>
          <CardDescription>
            {activityLog.length > 0
              ? t(m.activity_timeline_count, { count: activityLog.length })
              : t(m.activity_timeline_description)}
          </CardDescription>
          <CardAction>
            <Button
              disabled={!canClear}
              onClick={clearSessionLog}
              size="sm"
              type="button"
              variant="outline"
            >
              <Trash2Icon data-icon="inline-start" />
              {t(m.activity_clear_log)}
            </Button>
          </CardAction>
        </CardHeader>

        <CardContent>
          {activityLog.length === 0 ? (
            <Empty className="border border-border">
              <EmptyMedia variant="icon">
                <HistoryIcon />
              </EmptyMedia>
              <EmptyHeader>
                <EmptyTitle>{t(m.activity_empty_title)}</EmptyTitle>
                <EmptyDescription>
                  {t(m.activity_empty_description)}
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Link className={buttonVariants({ size: 'sm' })} to="/">
                  <ActivityIcon data-icon="inline-start" />
                  {t(m.activity_empty_cta)}
                </Link>
              </EmptyContent>
            </Empty>
          ) : (
            <Tabs
              className="gap-4"
              onValueChange={(value: unknown) => {
                if (
                  value === 'all' ||
                  value === 'alerts' ||
                  value === 'calibrations'
                ) {
                  setFilter(value);
                }
              }}
              value={filter}
            >
              <TabsList>
                <TabsTrigger value="all">
                  {t(m.activity_filter_all)}
                </TabsTrigger>
                <TabsTrigger value="alerts">
                  {t(m.activity_filter_alerts)}
                </TabsTrigger>
                <TabsTrigger value="calibrations">
                  {t(m.activity_filter_calibrations)}
                </TabsTrigger>
              </TabsList>
              <TabsContent value="all">{renderEventList('all')}</TabsContent>
              <TabsContent value="alerts">
                {renderEventList('alerts')}
              </TabsContent>
              <TabsContent value="calibrations">
                {renderEventList('calibrations')}
              </TabsContent>
            </Tabs>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export const Route = createFileRoute('/activity')({
  component: ActivityPage,
});

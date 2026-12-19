import { ParaglideMessage } from '@inlang/paraglide-js-react';
import {
  AlertCircleIcon,
  BarChart3Icon,
  CheckCircle2Icon,
  ClockIcon,
  HistoryIcon,
  RotateCcwIcon,
  TargetIcon,
  Trash2Icon,
  XCircleIcon,
} from 'lucide-react';
import { Fragment, useMemo, useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useLocale } from '@/hooks/use-locale';
import { formatDuration, getPostureViolationLabel } from '@/lib/i18n-labels';
import {
  type SampleTableRowStatus,
  selectAllSamplesTableRows,
} from '@/lib/posture/history-selectors';
import { m } from '@/paraglide/messages';
import { HOUR_MS } from '@/shared/history';
import {
  type PostureActivityEvent,
  usePostureStore,
} from '@/stores/use-posture-store';

type ActivityFilter = 'alerts' | 'all' | 'calibrations';
type AllDataSheetProps = {
  onOpenChange: (open: boolean) => void;
  open: boolean;
};
type AllDataTab = 'events' | 'samples';

const formatIntervalLabel = (hourStartMs: number, locale: string): string => {
  const start = new Date(hourStartMs);
  const end = new Date(hourStartMs + HOUR_MS);
  const timeFormatter = new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
  });
  const now = new Date();
  const isToday =
    start.getFullYear() === now.getFullYear() &&
    start.getMonth() === now.getMonth() &&
    start.getDate() === now.getDate();

  if (isToday) {
    return `${timeFormatter.format(start)} – ${timeFormatter.format(end)}`;
  }

  const dateFormatter = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
  });
  return `${dateFormatter.format(start)} · ${timeFormatter.format(start)}`;
};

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

const AllDataSheet = ({ onOpenChange, open }: AllDataSheetProps) => {
  const { locale, t } = useLocale();
  const history = usePostureStore((state) => state.history);
  const activityLog = usePostureStore((state) => state.activityLog);
  const clearHistory = usePostureStore((state) => state.clearHistory);
  const clearSessionLog = usePostureStore((state) => state.clearSessionLog);
  const [activeTab, setActiveTab] = useState<AllDataTab>('samples');
  const [filter, setFilter] = useState<ActivityFilter>('all');

  const sampleRows = useMemo(
    () => selectAllSamplesTableRows(history),
    [history],
  );

  const filteredEvents = useMemo(
    () => activityLog.filter((entry) => matchesFilter(entry, filter)),
    [activityLog, filter],
  );

  const getStatusBadgeProps = (
    status: SampleTableRowStatus,
  ): { label: string; variant: 'destructive' | 'outline' | 'secondary' } => {
    switch (status) {
      case 'elevated':
        return {
          label: t(m.all_data_status_elevated),
          variant: 'destructive',
        };
      case 'idle':
        return {
          label: t(m.all_data_status_idle),
          variant: 'secondary',
        };
      case 'optimal':
        return {
          label: t(m.all_data_status_optimal),
          variant: 'outline',
        };
    }
  };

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
          <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground">
            <TargetIcon className="size-4" />
          </div>
        );
      case 'calibration-failed':
        return (
          <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-secondary text-muted-foreground">
            <XCircleIcon className="size-4" />
          </div>
        );
      case 'posture-recovered':
        return (
          <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground">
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

  return (
    <Sheet onOpenChange={onOpenChange} open={open}>
      <SheetContent
        className="flex w-full flex-col gap-0 p-0 sm:max-w-xl"
        side="right"
      >
        <SheetHeader className="border-b border-border pb-4">
          <SheetTitle>{t(m.all_data_sheet_title)}</SheetTitle>
          <SheetDescription>{t(m.all_data_sheet_description)}</SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          <Tabs
            className="gap-4"
            onValueChange={(value: unknown) => {
              if (value === 'samples' || value === 'events') {
                setActiveTab(value);
              }
            }}
            value={activeTab}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <TabsList>
                <TabsTrigger value="samples">
                  {t(m.all_data_tab_samples)}
                </TabsTrigger>
                <TabsTrigger value="events">
                  {t(m.all_data_tab_events)}
                </TabsTrigger>
              </TabsList>

              {activeTab === 'events' && activityLog.length > 0 ? (
                <Button
                  onClick={clearSessionLog}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  <Trash2Icon data-icon="inline-start" />
                  {t(m.activity_clear_log)}
                </Button>
              ) : null}
            </div>

            <TabsContent value="samples">
              {sampleRows.length === 0 ? (
                <Empty className="border border-border">
                  <EmptyMedia variant="icon">
                    <BarChart3Icon />
                  </EmptyMedia>
                  <EmptyHeader>
                    <EmptyTitle>{t(m.all_data_samples_empty_title)}</EmptyTitle>
                    <EmptyDescription>
                      {t(m.all_data_samples_empty_description)}
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <div className="overflow-hidden rounded-2xl border border-border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t(m.all_data_col_interval)}</TableHead>
                        <TableHead className="text-right">
                          {t(m.all_data_col_upright)}
                        </TableHead>
                        <TableHead className="text-right">
                          {t(m.all_data_col_lean)}
                        </TableHead>
                        <TableHead className="text-right">
                          {t(m.all_data_col_distance)}
                        </TableHead>
                        <TableHead>{t(m.all_data_col_status)}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {sampleRows.map((row) => {
                        const badge = getStatusBadgeProps(row.status);
                        return (
                          <TableRow key={row.hourStartMs}>
                            <TableCell className="font-medium tabular-nums">
                              {formatIntervalLabel(row.hourStartMs, locale)}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {`${String(row.uprightPercent)}%`}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {row.avgLeanDeg !== null
                                ? `${row.avgLeanDeg.toFixed(1)}°`
                                : '—'}
                            </TableCell>
                            <TableCell className="text-right text-muted-foreground tabular-nums">
                              {row.avgDistanceCm !== null
                                ? `${String(Math.round(row.avgDistanceCm))} cm`
                                : '—'}
                            </TableCell>
                            <TableCell>
                              <Badge variant={badge.variant}>
                                {badge.label}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </TabsContent>

            <TabsContent className="flex flex-col gap-4" value="events">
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
                </Empty>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Tabs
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
                    </Tabs>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {t(m.activity_timeline_count, {
                        count: activityLog.length,
                      })}
                    </span>
                  </div>

                  {filteredEvents.length === 0 ? (
                    <p className="py-8 text-center text-sm text-muted-foreground">
                      {t(m.activity_filter_empty)}
                    </p>
                  ) : (
                    <div className="flex flex-col">
                      {filteredEvents.map((entry, index) => (
                        <Fragment key={entry.id}>
                          {index > 0 ? <Separator /> : null}
                          <div className="flex items-start justify-between gap-4 py-3.5 first:pt-1 last:pb-0">
                            <div className="flex min-w-0 items-start gap-3">
                              {renderEventIcon(entry.kind)}
                              <div className="min-w-0">
                                {renderEventContent(entry)}
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
                              {entry.kind === 'posture-recovered' ? (
                                <RotateCcwIcon className="size-3.5" />
                              ) : (
                                <ClockIcon className="size-3.5" />
                              )}
                              <span>
                                {formatEventTime(entry.timestampMs, locale)}
                              </span>
                            </div>
                          </div>
                        </Fragment>
                      ))}
                    </div>
                  )}
                </>
              )}
            </TabsContent>
          </Tabs>
        </div>

        <SheetFooter className="flex-row items-center justify-between gap-3 border-t border-border pt-4">
          <span className="text-xs text-muted-foreground tabular-nums">
            {t(m.all_data_footer_summary, { count: sampleRows.length })}
          </span>
          <div className="flex items-center gap-2">
            {sampleRows.length > 0 ? (
              <Button
                className="text-red-700 dark:text-destructive"
                onClick={() => void clearHistory()}
                size="sm"
                type="button"
                variant="destructive"
              >
                {t(m.all_data_clear_history)}
              </Button>
            ) : null}
            <Button onClick={() => onOpenChange(false)} size="sm" type="button">
              {t(m.all_data_done)}
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
};

export default AllDataSheet;

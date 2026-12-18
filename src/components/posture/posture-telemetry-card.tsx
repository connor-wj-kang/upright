import type { ReactNode } from 'react';

import {
  CheckCircle2Icon,
  InfoIcon,
  ScanFaceIcon,
  UserXIcon,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { useLocale } from '@/hooks/use-locale';
import { getPostureSensitivityLabel } from '@/lib/i18n-labels';
import { getPostureThresholds } from '@/lib/posture';
import { m } from '@/paraglide/messages';
import { useAppStore } from '@/stores/use-app-store';
import { usePostureStore } from '@/stores/use-posture-store';

type MetricStatus = 'alert' | 'ok' | 'paused' | 'standby';

type PostureTelemetryCardProps = {
  footerActions?: ReactNode;
};

const clampPercent = (value: number): number =>
  Math.min(100, Math.max(0, Math.round(value)));

const toRatioProgress = (value: number, enterThreshold: number): number =>
  enterThreshold > 0
    ? clampPercent((Math.max(0, value) / enterThreshold) * 100)
    : 0;

const toDisplayPercent = (ratio: number): number =>
  Math.max(0, Math.round(ratio * 100));

const toDisplayDegrees = (degrees: number): string =>
  Math.max(0, degrees).toFixed(1);

const PostureTelemetryCard = ({ footerActions }: PostureTelemetryCardProps) => {
  const { locale, t } = useLocale();
  const sensitivity = useAppStore((state) => state.settings.postureSensitivity);
  const snapshot = usePostureStore((state) => state.snapshot);
  const postureScorePercent = usePostureStore(
    (state) => state.sessionStats.postureScorePercent,
  );

  const thresholds = getPostureThresholds(sensitivity);
  const deviations = snapshot.deviations;
  const isCalibrated = snapshot.baseline !== null && deviations !== null;
  const isRunning = snapshot.state !== 'stopped' && snapshot.state !== 'error';
  const showEarsOccludedNotice =
    isRunning &&
    snapshot.state !== 'initializing' &&
    snapshot.hasCorePresence &&
    !snapshot.hasEarPresence;

  const renderStatusBadge = (status: MetricStatus) => {
    switch (status) {
      case 'alert':
        return (
          <Badge variant="destructive">{t(m.telemetry_status_alert)}</Badge>
        );
      case 'ok':
        return (
          <Badge
            className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
            variant="outline"
          >
            {t(m.telemetry_status_ok)}
          </Badge>
        );
      case 'paused':
        return (
          <Badge variant="secondary">{t(m.telemetry_status_paused)}</Badge>
        );
      case 'standby':
        return <Badge variant="outline">{t(m.telemetry_status_standby)}</Badge>;
    }
  };

  const slouchStatus: MetricStatus = !isCalibrated
    ? 'standby'
    : snapshot.activeFlags.slouch
      ? 'alert'
      : 'ok';
  const slouchProgress =
    isCalibrated && deviations
      ? toRatioProgress(deviations.slouchDropRatio, thresholds.slouchDrop.enter)
      : 0;
  const slouchValueText =
    isCalibrated && deviations
      ? t(m.telemetry_threshold_percent, {
          limit: Math.round(thresholds.slouchDrop.enter * 100),
          value: toDisplayPercent(deviations.slouchDropRatio),
        })
      : t(m.telemetry_standby_value);

  const forwardHeadActive =
    snapshot.activeFlags.earToShoulderExpansion ||
    snapshot.activeFlags.shoulderWidthExpansion;
  const forwardHeadStatus: MetricStatus = !isCalibrated
    ? 'standby'
    : forwardHeadActive
      ? 'alert'
      : 'ok';
  const earExpansionProgress =
    isCalibrated && deviations?.earToShoulderExpansion !== null && deviations
      ? toRatioProgress(
          deviations.earToShoulderExpansion,
          thresholds.earToShoulderExpansion.enter,
        )
      : 0;
  const shoulderExpansionProgress =
    isCalibrated && deviations
      ? toRatioProgress(
          deviations.shoulderWidthExpansion,
          thresholds.shoulderWidthExpansion.enter,
        )
      : 0;
  const forwardHeadProgress = Math.max(
    earExpansionProgress,
    shoulderExpansionProgress,
  );

  const headTiltPaused =
    isCalibrated &&
    (deviations?.headTiltDeltaDeg === null || !snapshot.hasEarPresence);
  const headTiltStatus: MetricStatus = !isCalibrated
    ? 'standby'
    : headTiltPaused
      ? 'paused'
      : snapshot.activeFlags.headTilt
        ? 'alert'
        : 'ok';
  const headTiltProgress =
    isCalibrated &&
    !headTiltPaused &&
    deviations &&
    deviations.headTiltDeltaDeg !== null
      ? toRatioProgress(
          deviations.headTiltDeltaDeg,
          thresholds.headTiltDeg.enter,
        )
      : 0;
  const headTiltValueText = !isCalibrated
    ? t(m.telemetry_standby_value)
    : headTiltPaused || deviations?.headTiltDeltaDeg === null
      ? t(m.telemetry_threshold_paused_value, {
          limit: `${String(thresholds.headTiltDeg.enter)}°`,
        })
      : t(m.telemetry_threshold_degrees, {
          limit: thresholds.headTiltDeg.enter,
          value: toDisplayDegrees(deviations.headTiltDeltaDeg),
        });

  const shoulderTiltStatus: MetricStatus = !isCalibrated
    ? 'standby'
    : snapshot.activeFlags.shoulderTilt
      ? 'alert'
      : 'ok';
  const shoulderTiltProgress =
    isCalibrated && deviations
      ? toRatioProgress(
          deviations.shoulderTiltDeltaDeg,
          thresholds.shoulderTiltDeg.enter,
        )
      : 0;
  const shoulderTiltValueText =
    isCalibrated && deviations
      ? t(m.telemetry_threshold_degrees, {
          limit: thresholds.shoulderTiltDeg.enter,
          value: toDisplayDegrees(deviations.shoulderTiltDeltaDeg),
        })
      : t(m.telemetry_standby_value);

  const earExpansionText = !isCalibrated
    ? t(m.telemetry_standby_value)
    : deviations?.earToShoulderExpansion === null
      ? t(m.telemetry_threshold_paused_value, {
          limit: `${String(Math.round(thresholds.earToShoulderExpansion.enter * 100))}%`,
        })
      : t(m.telemetry_threshold_percent, {
          limit: Math.round(thresholds.earToShoulderExpansion.enter * 100),
          value: toDisplayPercent(deviations.earToShoulderExpansion),
        });

  const shoulderExpansionText =
    isCalibrated && deviations
      ? t(m.telemetry_threshold_percent, {
          limit: Math.round(thresholds.shoulderWidthExpansion.enter * 100),
          value: toDisplayPercent(deviations.shoulderWidthExpansion),
        })
      : t(m.telemetry_standby_value);

  return (
    <Card className="flex flex-col">
      <CardHeader>
        <CardTitle className="text-lg">{t(m.telemetry_title)}</CardTitle>
        <CardDescription>{t(m.telemetry_description)}</CardDescription>
        <CardAction>
          <Badge variant="outline">
            {getPostureSensitivityLabel(sensitivity, locale)}
          </Badge>
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {!isRunning ? (
            <Badge variant="secondary">
              <ScanFaceIcon data-icon="inline-start" />
              {t(m.telemetry_presence_off)}
            </Badge>
          ) : snapshot.hasCorePresence ? (
            <Badge
              className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
              variant="outline"
            >
              <CheckCircle2Icon data-icon="inline-start" />
              {t(m.telemetry_presence_tracked)}
            </Badge>
          ) : (
            <Badge variant="secondary">
              <UserXIcon data-icon="inline-start" />
              {t(m.telemetry_presence_missing)}
            </Badge>
          )}
        </div>

        {showEarsOccludedNotice ? (
          <div className="flex items-start gap-2.5 rounded-2xl border border-border bg-background px-3.5 py-2.5 text-xs text-foreground/75">
            <InfoIcon className="mt-0.5 size-3.5 shrink-0 text-foreground" />
            <span>{t(m.telemetry_ears_occluded_notice)}</span>
          </div>
        ) : null}

        <Separator />

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-foreground">
                  {t(m.telemetry_metric_slouch)}
                </span>
                {renderStatusBadge(slouchStatus)}
              </div>
              <span className="text-xs font-medium text-muted-foreground tabular-nums">
                {slouchValueText}
              </span>
            </div>
            <Progress
              aria-label={t(m.telemetry_metric_slouch)}
              max={100}
              value={slouchProgress}
            />
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-foreground">
                  {t(m.telemetry_metric_forward_head)}
                </span>
                {renderStatusBadge(forwardHeadStatus)}
              </div>
              <span className="text-xs font-medium text-muted-foreground tabular-nums">
                {isCalibrated
                  ? `${String(forwardHeadProgress)}%`
                  : t(m.telemetry_standby_value)}
              </span>
            </div>
            <Progress
              aria-label={t(m.telemetry_metric_forward_head)}
              max={100}
              value={forwardHeadProgress}
            />
            <div className="grid grid-cols-1 gap-1 pt-0.5 text-xs text-foreground/75 sm:grid-cols-2">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-background px-2.5 py-1.5">
                <span>{t(m.telemetry_metric_forward_head_ear)}</span>
                <span className="font-medium text-foreground tabular-nums">
                  {earExpansionText}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-background px-2.5 py-1.5">
                <span>{t(m.telemetry_metric_forward_head_shoulder)}</span>
                <span className="font-medium text-foreground tabular-nums">
                  {shoulderExpansionText}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-foreground">
                  {t(m.telemetry_metric_head_tilt)}
                </span>
                {renderStatusBadge(headTiltStatus)}
              </div>
              <span className="text-xs font-medium text-muted-foreground tabular-nums">
                {headTiltValueText}
              </span>
            </div>
            <Progress
              aria-label={t(m.telemetry_metric_head_tilt)}
              max={100}
              value={headTiltProgress}
            />
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-foreground">
                  {t(m.telemetry_metric_shoulder_tilt)}
                </span>
                {renderStatusBadge(shoulderTiltStatus)}
              </div>
              <span className="text-xs font-medium text-muted-foreground tabular-nums">
                {shoulderTiltValueText}
              </span>
            </div>
            <Progress
              aria-label={t(m.telemetry_metric_shoulder_tilt)}
              max={100}
              value={shoulderTiltProgress}
            />
          </div>
        </div>
      </CardContent>

      <CardFooter className="flex flex-wrap items-center justify-between gap-3 border-t border-border">
        <span className="text-xs font-medium text-muted-foreground tabular-nums">
          {postureScorePercent !== null
            ? t(m.telemetry_session_score, { score: postureScorePercent })
            : t(m.telemetry_session_score_empty)}
        </span>
        {footerActions ? (
          <div className="flex items-center gap-2">{footerActions}</div>
        ) : null}
      </CardFooter>
    </Card>
  );
};

export default PostureTelemetryCard;

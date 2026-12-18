import {
  AlertCircleIcon,
  AlertTriangleIcon,
  CameraIcon,
  CameraOffIcon,
  CpuIcon,
  EyeIcon,
  EyeOffIcon,
  LayersIcon,
  PlayIcon,
  RefreshCwIcon,
  SquareIcon,
  TargetIcon,
  UserMinusIcon,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { useLocale } from '@/hooks/use-locale';
import {
  formatDuration,
  formatPostureError,
  getPostureStateLabel,
  getPostureViolationLabel,
} from '@/lib/i18n-labels';
import { cn } from '@/lib/utils';
import { m } from '@/paraglide/messages';
import { usePostureStore } from '@/stores/use-posture-store';

import { drawPostureOverlay } from './overlay-drawing';
import {
  fromCameraSelectValue,
  getPostureBadgeClass,
  getPostureStatusDotClass,
  toCameraSelectItems,
  toCameraSelectValue,
} from './posture-status-styles';

type StageSize = {
  height: number;
  width: number;
};

const PostureStageCard = () => {
  const { locale, t } = useLocale();
  const snapshot = usePostureStore((state) => state.snapshot);
  const activeDelegate = usePostureStore((state) => state.activeDelegate);
  const availableCameras = usePostureStore((state) => state.availableCameras);
  const cameraStream = usePostureStore((state) => state.cameraStream);
  const lastError = usePostureStore((state) => state.lastError);
  const overlayVisible = usePostureStore((state) => state.overlayVisible);
  const previewVisible = usePostureStore((state) => state.previewVisible);
  const selectedCameraId = usePostureStore((state) => state.selectedCameraId);
  const setOverlayVisible = usePostureStore((state) => state.setOverlayVisible);
  const setPreviewVisible = usePostureStore((state) => state.setPreviewVisible);
  const setSelectedCameraId = usePostureStore(
    (state) => state.setSelectedCameraId,
  );
  const startCalibration = usePostureStore((state) => state.startCalibration);
  const startMonitoring = usePostureStore((state) => state.startMonitoring);
  const stopMonitoring = usePostureStore((state) => state.stopMonitoring);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [stageSize, setStageSize] = useState<StageSize>({
    height: 360,
    width: 480,
  });

  useEffect(() => {
    const video = videoRef.current;
    if (!video) {
      return;
    }
    video.srcObject = cameraStream;
    if (cameraStream) {
      void video.play().catch(() => undefined);
    }
  }, [cameraStream]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || typeof ResizeObserver === 'undefined') {
      return;
    }

    const updateSize = () => {
      const rect = stage.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({
          height: Math.round(rect.height),
          width: Math.round(rect.width),
        });
      }
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(stage);
    return () => {
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    if (!cameraStream || !previewVisible || !overlayVisible) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    const video = videoRef.current;
    drawPostureOverlay(ctx, snapshot.landmarks, snapshot.state, {
      canvasHeight: canvas.height,
      canvasWidth: canvas.width,
      videoHeight: video?.videoHeight ?? 0,
      videoWidth: video?.videoWidth ?? 0,
    });
  }, [
    cameraStream,
    overlayVisible,
    previewVisible,
    snapshot.landmarks,
    snapshot.state,
    stageSize.height,
    stageSize.width,
  ]);

  const cameraItems = toCameraSelectItems(
    availableCameras,
    t(m.monitor_camera_system_default),
  );

  const activeError =
    snapshot.state === 'error'
      ? (snapshot.errorMessage ?? lastError)
      : lastError;

  const isRunning = snapshot.state !== 'stopped' && snapshot.state !== 'error';
  const isCalibrated =
    snapshot.state === 'good' ||
    snapshot.state === 'warning' ||
    snapshot.state === 'bad' ||
    snapshot.state === 'idle';
  const calibrationPercent = Math.round(snapshot.calibrationProgress * 100);
  const warningSecondsRemaining = Math.max(
    1,
    Math.ceil(snapshot.graceRemainingMs / 1000),
  );
  const warningProgressPercent =
    snapshot.gracePeriodMs > 0
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round(
              (snapshot.graceElapsedMs / snapshot.gracePeriodMs) * 100,
            ),
          ),
        )
      : 0;

  return (
    <Card className="flex flex-col">
      <CardHeader>
        <CardTitle className="text-lg">{t(m.monitor_stage_title)}</CardTitle>
        <CardDescription className="max-w-prose">
          {t(m.monitor_stage_description)}
        </CardDescription>
        <CardAction className="flex items-center gap-2">
          {activeDelegate ? (
            <Badge className="tabular-nums" variant="outline">
              <CpuIcon data-icon="inline-start" />
              {activeDelegate === 'GPU'
                ? t(m.monitor_delegate_gpu)
                : t(m.monitor_delegate_cpu)}
            </Badge>
          ) : null}
          <Badge
            className={getPostureBadgeClass(snapshot.state)}
            variant="outline"
          >
            <span
              aria-hidden="true"
              className={cn(
                'size-1.5 rounded-full',
                getPostureStatusDotClass(snapshot.state),
              )}
            />
            {getPostureStateLabel(snapshot.state, locale)}
          </Badge>
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <div
          className="relative aspect-4/3 w-full overflow-hidden rounded-3xl border border-border bg-muted/50"
          ref={stageRef}
        >
          {cameraStream ? (
            <video
              aria-label={t(m.monitor_video_aria)}
              autoPlay
              className={cn(
                'size-full -scale-x-100 object-cover',
                !previewVisible && 'invisible',
              )}
              muted
              playsInline
              ref={videoRef}
            />
          ) : null}

          {cameraStream && previewVisible && overlayVisible ? (
            <canvas
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 size-full"
              height={stageSize.height}
              ref={canvasRef}
              width={stageSize.width}
            />
          ) : null}

          {snapshot.state === 'stopped' || snapshot.state === 'error' ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
              <div className="flex size-12 items-center justify-center rounded-2xl bg-background text-muted-foreground shadow-xs ring-1 ring-border">
                <CameraOffIcon className="size-5" />
              </div>
              <div className="flex max-w-sm flex-col gap-1">
                <p className="font-heading text-base font-medium text-foreground">
                  {t(m.monitor_camera_off_title)}
                </p>
                <p className="text-sm text-foreground/70">
                  {t(m.monitor_camera_off_description)}
                </p>
              </div>
            </div>
          ) : null}

          {snapshot.state === 'initializing' ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-muted/80 p-6 text-center">
              <Spinner className="size-5" />
              <p className="text-sm font-medium text-foreground">
                {t(m.monitor_starting)}
              </p>
            </div>
          ) : null}

          {isRunning && snapshot.state !== 'initializing' && !previewVisible ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-card p-6 text-center">
              <div className="flex size-12 items-center justify-center rounded-2xl bg-muted text-foreground ring-1 ring-border">
                <EyeOffIcon className="size-5" />
              </div>
              <div className="flex max-w-sm flex-col gap-1">
                <p className="font-heading text-base font-medium text-foreground">
                  {t(m.monitor_privacy_hidden_title)}
                </p>
                <p className="text-sm text-muted-foreground">
                  {t(m.monitor_privacy_hidden_description)}
                </p>
              </div>
              <Button
                onClick={() => setPreviewVisible(true)}
                size="sm"
                type="button"
                variant="outline"
              >
                <EyeIcon data-icon="inline-start" />
                {t(m.monitor_toggle_show_preview)}
              </Button>
            </div>
          ) : null}

          {snapshot.state === 'uncalibrated' && previewVisible ? (
            <div className="pointer-events-none absolute inset-x-4 bottom-4 flex justify-center">
              <div className="rounded-2xl border border-border bg-background/90 px-4 py-2 text-center text-xs font-medium text-foreground shadow-sm">
                {snapshot.hasCorePresence
                  ? t(m.monitor_framing_hint)
                  : t(m.monitor_framing_no_person)}
              </div>
            </div>
          ) : null}

          {snapshot.state === 'calibrating' ? (
            <div className="absolute inset-x-4 bottom-4 rounded-2xl border border-border bg-background/95 p-4 shadow-sm">
              <div className="mb-2 flex items-center justify-between gap-3">
                <span className="text-sm font-medium text-foreground">
                  {snapshot.hasCorePresence
                    ? t(m.monitor_calibrating_title)
                    : t(m.monitor_calibrating_waiting)}
                </span>
                <span className="text-sm font-semibold text-foreground tabular-nums">
                  {calibrationPercent}%
                </span>
              </div>
              <Progress
                aria-label={t(m.posture_state_calibrating)}
                max={100}
                value={calibrationPercent}
              />
            </div>
          ) : null}
        </div>

        {snapshot.state === 'warning' ? (
          <div className="flex flex-col gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-medium text-amber-800 dark:text-amber-300">
                <AlertTriangleIcon className="size-4 shrink-0" />
                <span className="tabular-nums">
                  {t(m.monitor_warning_banner_title, {
                    seconds: warningSecondsRemaining,
                  })}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {snapshot.activeViolations.map((reason) => (
                  <Badge key={reason} variant="secondary">
                    {getPostureViolationLabel(reason, locale)}
                  </Badge>
                ))}
              </div>
            </div>
            <Progress
              aria-label={t(m.posture_state_warning)}
              max={100}
              value={warningProgressPercent}
            />
          </div>
        ) : null}

        {snapshot.state === 'bad' ? (
          <Alert variant="destructive">
            <AlertCircleIcon />
            <AlertTitle className="tabular-nums">
              {t(m.monitor_bad_banner_title, {
                duration: formatDuration(snapshot.badDurationMs, locale),
              })}
            </AlertTitle>
            <AlertDescription className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {snapshot.activeViolations.map((reason) => (
                <Badge key={reason} variant="destructive">
                  {getPostureViolationLabel(reason, locale)}
                </Badge>
              ))}
            </AlertDescription>
          </Alert>
        ) : null}

        {snapshot.state === 'idle' ? (
          <Alert>
            <UserMinusIcon />
            <AlertDescription>
              {t(m.monitor_idle_banner_description)}
            </AlertDescription>
          </Alert>
        ) : null}

        {activeError ? (
          <Alert variant="destructive">
            <AlertCircleIcon />
            <AlertDescription>
              {formatPostureError(activeError, locale)}
            </AlertDescription>
          </Alert>
        ) : null}
      </CardContent>

      <CardFooter className="flex flex-wrap items-center justify-between gap-3 border-t border-border">
        <div className="flex flex-wrap items-center gap-2">
          {snapshot.state === 'stopped' || snapshot.state === 'error' ? (
            <Button
              onClick={() => void startMonitoring()}
              size="sm"
              type="button"
            >
              <PlayIcon data-icon="inline-start" />
              {snapshot.state === 'error'
                ? t(m.monitor_action_retry)
                : t(m.monitor_action_start)}
            </Button>
          ) : null}

          {snapshot.state === 'initializing' ? (
            <Button disabled size="sm" type="button">
              <Spinner data-icon="inline-start" />
              {t(m.monitor_action_starting)}
            </Button>
          ) : null}

          {snapshot.state === 'uncalibrated' ? (
            <Button onClick={startCalibration} size="sm" type="button">
              <TargetIcon data-icon="inline-start" />
              {t(m.monitor_action_calibrate)}
            </Button>
          ) : null}

          {snapshot.state === 'calibrating' ? (
            <Button disabled size="sm" type="button">
              <Spinner data-icon="inline-start" />
              {t(m.monitor_action_calibrating)}
            </Button>
          ) : null}

          {isCalibrated ? (
            <Button
              onClick={startCalibration}
              size="sm"
              type="button"
              variant="secondary"
            >
              <RefreshCwIcon data-icon="inline-start" />
              {t(m.monitor_action_recalibrate)}
            </Button>
          ) : null}

          {isRunning ? (
            <Button
              onClick={() => void stopMonitoring()}
              size="sm"
              type="button"
              variant="outline"
            >
              <SquareIcon data-icon="inline-start" />
              {t(m.monitor_action_stop)}
            </Button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            items={cameraItems}
            onValueChange={(value) => {
              if (value) {
                void setSelectedCameraId(fromCameraSelectValue(value));
              }
            }}
            value={toCameraSelectValue(selectedCameraId)}
          >
            <SelectTrigger
              aria-label={t(m.monitor_camera_select_aria)}
              className="max-w-60 *:data-[slot=select-value]:block *:data-[slot=select-value]:min-w-0 *:data-[slot=select-value]:truncate"
              size="sm"
            >
              <CameraIcon className="text-muted-foreground" />
              <SelectValue className="block min-w-0 truncate" />
            </SelectTrigger>
            <SelectContent align="end">
              <SelectGroup>
                {cameraItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>

          <Button
            aria-pressed={!previewVisible}
            onClick={() => setPreviewVisible(!previewVisible)}
            size="sm"
            type="button"
            variant="outline"
          >
            {previewVisible ? (
              <EyeOffIcon data-icon="inline-start" />
            ) : (
              <EyeIcon data-icon="inline-start" />
            )}
            {previewVisible
              ? t(m.monitor_toggle_hide_preview)
              : t(m.monitor_toggle_show_preview)}
          </Button>

          <Button
            aria-pressed={overlayVisible}
            disabled={!previewVisible}
            onClick={() => setOverlayVisible(!overlayVisible)}
            size="sm"
            type="button"
            variant="outline"
          >
            <LayersIcon data-icon="inline-start" />
            {overlayVisible
              ? t(m.monitor_toggle_overlay_on)
              : t(m.monitor_toggle_overlay_off)}
          </Button>
        </div>
      </CardFooter>
    </Card>
  );
};

export default PostureStageCard;

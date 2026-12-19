import { createFileRoute } from '@tanstack/react-router';
import { AlertCircleIcon, ShieldCheckIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import CircularCalibrationOrb, {
  type CalibrationOrbPhase,
} from '@/components/posture/circular-calibration-orb';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useLocale } from '@/hooks/use-locale';
import {
  formatPostureError,
  getPostureSensitivityLabel,
} from '@/lib/i18n-labels';
import { DEFAULT_CALIBRATION_DURATION_MS } from '@/lib/posture/types';
import { m } from '@/paraglide/messages';
import {
  postureSensitivitySchema,
  settingsSchema,
  SUPPORTED_POSTURE_SENSITIVITIES,
} from '@/shared/settings';
import { useAppStore } from '@/stores/use-app-store';
import { usePostureStore } from '@/stores/use-posture-store';

const DONE_AUTO_DISMISS_MS = 1200;

const formatCalibratedTime = (timestampMs: number, locale: string): string =>
  new Intl.DateTimeFormat(locale, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(timestampMs));

const CalibrationPage = () => {
  const { locale, t } = useLocale();
  const settings = useAppStore((state) => state.settings);
  const saveSettings = useAppStore((state) => state.saveSettings);
  const cameraStream = usePostureStore((state) => state.cameraStream);
  const lastError = usePostureStore((state) => state.lastError);
  const snapshot = usePostureStore((state) => state.snapshot);
  const startCalibration = usePostureStore((state) => state.startCalibration);
  const startMonitoring = usePostureStore((state) => state.startMonitoring);
  const stopMonitoring = usePostureStore((state) => state.stopMonitoring);

  const [startingCalibration, setStartingCalibration] = useState(false);
  const [showDoneState, setShowDoneState] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const previousStateRef = useRef(snapshot.state);
  const dismissTimerRef = useRef<null | ReturnType<typeof setTimeout>>(null);

  useEffect(() => {
    const previousState = previousStateRef.current;
    previousStateRef.current = snapshot.state;

    if (
      previousState === 'calibrating' &&
      (snapshot.state === 'good' ||
        snapshot.state === 'warning' ||
        snapshot.state === 'bad' ||
        snapshot.state === 'idle')
    ) {
      setShowDoneState(true);
      if (dismissTimerRef.current !== null) {
        clearTimeout(dismissTimerRef.current);
      }
      dismissTimerRef.current = setTimeout(() => {
        dismissTimerRef.current = null;
        setShowDoneState(false);
      }, DONE_AUTO_DISMISS_MS);
    }
  }, [snapshot.state]);

  useEffect(
    () => () => {
      if (dismissTimerRef.current !== null) {
        clearTimeout(dismissTimerRef.current);
      }
    },
    [],
  );

  const isCalibrating =
    startingCalibration ||
    snapshot.state === 'calibrating' ||
    snapshot.state === 'initializing';

  const phase: CalibrationOrbPhase = isCalibrating
    ? 'calibrating'
    : showDoneState
      ? 'done'
      : 'idle';

  const progressPercent = isCalibrating
    ? Math.max(4, Math.min(100, Math.round(snapshot.calibrationProgress * 100)))
    : phase === 'done'
      ? 100
      : 0;

  const remainingSeconds = Math.max(
    1,
    Math.ceil(
      ((1 - Math.min(1, Math.max(0, snapshot.calibrationProgress))) *
        DEFAULT_CALIBRATION_DURATION_MS) /
        1000,
    ),
  );

  const handleStartCalibration = async (): Promise<void> => {
    setShowDoneState(false);
    setStartingCalibration(true);
    try {
      const currentState = usePostureStore.getState().snapshot.state;
      if (currentState === 'stopped' || currentState === 'error') {
        await startMonitoring();
      }
      const nextState = usePostureStore.getState().snapshot.state;
      if (nextState !== 'stopped' && nextState !== 'error') {
        startCalibration();
      }
    } finally {
      setStartingCalibration(false);
    }
  };

  const handleCancelCalibration = (): void => {
    setStartingCalibration(false);
    setShowDoneState(false);
    void stopMonitoring();
  };

  const handleSensitivityChange = async (values: string[]): Promise<void> => {
    const selected = values[values.length - 1];
    if (!selected) {
      return;
    }
    const parsed = postureSensitivitySchema.safeParse(selected);
    if (!parsed.success) {
      return;
    }
    setSaveError(false);
    try {
      const nextSettings = settingsSchema.parse({
        ...useAppStore.getState().settings,
        postureSensitivity: parsed.data,
      });
      await saveSettings(nextSettings);
    } catch (cause) {
      console.error('Failed to save sensitivity setting:', cause);
      setSaveError(true);
    }
  };

  const calibratedSubtitle = snapshot.baseline
    ? t(m.calibration_orb_idle_sub_last, {
        time: formatCalibratedTime(snapshot.baseline.calibratedAtMs, locale),
      })
    : t(m.calibration_orb_idle_sub_never);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <div className="flex flex-col gap-0.5">
        <h1 className="font-heading text-2xl font-semibold tracking-tight text-foreground">
          {t(m.calibration_title)}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t(m.calibration_description)}
        </p>
      </div>

      {snapshot.state === 'error' && lastError ? (
        <Alert variant="destructive">
          <AlertCircleIcon />
          <AlertDescription>
            {formatPostureError(lastError, locale)}
          </AlertDescription>
        </Alert>
      ) : null}

      {saveError ? (
        <Alert variant="destructive">
          <AlertCircleIcon />
          <AlertDescription>{t(m.settings_save_error)}</AlertDescription>
        </Alert>
      ) : null}

      <Card className="px-6 py-9">
        <CardContent className="flex flex-col items-center justify-center gap-6 px-0 text-center">
          <CircularCalibrationOrb
            cameraStream={phase === 'calibrating' ? cameraStream : null}
            labels={{
              calibratingAriaLabel: t(m.calibration_orb_aria),
              doneAriaLabel: t(m.calibration_orb_done_title),
              idleAriaLabel: t(m.calibration_orb_idle_title),
              secondsRemaining:
                phase === 'calibrating'
                  ? t(m.reminders_preset_seconds, { seconds: remainingSeconds })
                  : undefined,
              videoAriaLabel: t(m.calibration_orb_aria),
            }}
            phase={phase}
            progress={progressPercent}
          />

          <div className="flex max-w-sm flex-col items-center gap-1.5">
            <h2 className="font-heading text-base font-medium text-foreground">
              {phase === 'idle'
                ? t(m.calibration_orb_idle_title)
                : phase === 'calibrating'
                  ? t(m.calibration_orb_calibrating_title)
                  : t(m.calibration_orb_done_title)}
            </h2>
            <p className="text-sm text-muted-foreground">
              {phase === 'idle'
                ? calibratedSubtitle
                : phase === 'calibrating'
                  ? t(m.calibration_orb_calibrating_sub)
                  : t(m.calibration_orb_done_sub)}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {phase === 'idle' ? (
              <Button
                onClick={() => void handleStartCalibration()}
                type="button"
              >
                {t(m.calibration_action_start)}
              </Button>
            ) : phase === 'calibrating' ? (
              <Button
                onClick={handleCancelCalibration}
                type="button"
                variant="outline"
              >
                {t(m.calibration_action_cancel)}
              </Button>
            ) : (
              <Badge variant="outline">
                <span className="size-1.5 rounded-full bg-emerald-500" />
                {t(m.calibration_status_ready)}
              </Badge>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t(m.calibration_sensitivity_card_title)}</CardTitle>
          <CardDescription>
            {t(m.calibration_sensitivity_card_description)}
          </CardDescription>
        </CardHeader>

        <CardContent className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-medium text-foreground">
                {t(m.calibration_sensitivity_label)}
              </span>
              <span className="text-xs text-muted-foreground">
                {t(m.calibration_sensitivity_hint)}
              </span>
            </div>
            <ToggleGroup
              aria-label={t(m.calibration_sensitivity_label)}
              onValueChange={(values) => void handleSensitivityChange(values)}
              size="sm"
              spacing={0}
              value={[settings.postureSensitivity]}
              variant="outline"
            >
              {SUPPORTED_POSTURE_SENSITIVITIES.map((sensitivity) => (
                <ToggleGroupItem key={sensitivity} value={sensitivity}>
                  {getPostureSensitivityLabel(sensitivity, locale)}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>

          <Separator />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="flex flex-col gap-0.5 rounded-2xl border border-border bg-background p-3.5">
              <span className="text-xs text-muted-foreground">
                {t(m.calibration_metric_neutral_angle)}
              </span>
              <span className="text-base font-semibold text-foreground tabular-nums">
                12°
              </span>
            </div>
            <div className="flex flex-col gap-0.5 rounded-2xl border border-border bg-background p-3.5">
              <span className="text-xs text-muted-foreground">
                {t(m.calibration_metric_target_distance)}
              </span>
              <span className="text-base font-semibold text-foreground tabular-nums">
                60 cm
              </span>
            </div>
            <div className="flex flex-col gap-0.5 rounded-2xl border border-border bg-background p-3.5">
              <span className="text-xs text-muted-foreground">
                {t(m.calibration_metric_shoulder_tilt)}
              </span>
              <span className="text-base font-semibold text-foreground tabular-nums">
                {snapshot.baseline
                  ? `±${Math.abs(snapshot.baseline.shoulderTiltDeg).toFixed(1)}°`
                  : '—'}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      <Alert>
        <ShieldCheckIcon />
        <AlertTitle>{t(m.calibration_privacy_title)}</AlertTitle>
        <AlertDescription>
          {t(m.calibration_privacy_description)}
        </AlertDescription>
      </Alert>
    </div>
  );
};

export const Route = createFileRoute('/calibration')({
  component: CalibrationPage,
});

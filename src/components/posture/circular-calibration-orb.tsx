import { CheckIcon, UserRoundIcon } from 'lucide-react';
import { useEffect, useRef } from 'react';

import { cn } from '@/lib/utils';

export type CalibrationOrbPhase = 'calibrating' | 'done' | 'idle';

export type CircularCalibrationOrbLabels = {
  calibratingAriaLabel: string;
  doneAriaLabel: string;
  idleAriaLabel: string;
  secondsRemaining?: string;
  videoAriaLabel?: string;
};

type CircularCalibrationOrbProps = {
  cameraStream: MediaStream | null;
  className?: string;
  labels: CircularCalibrationOrbLabels;
  phase: CalibrationOrbPhase;
  progress: number;
};

const ORB_RING_RADIUS = 82;
const ORB_RING_CIRCUMFERENCE = 2 * Math.PI * ORB_RING_RADIUS;

const clampProgress = (progress: number): number =>
  Number.isFinite(progress) ? Math.min(100, Math.max(0, progress)) : 0;

const CircularCalibrationOrb = ({
  cameraStream,
  className,
  labels,
  phase,
  progress,
}: CircularCalibrationOrbProps) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const clampedProgress = phase === 'done' ? 100 : clampProgress(progress);
  const dashOffset = ORB_RING_CIRCUMFERENCE * (1 - clampedProgress / 100);
  const isCalibrating = phase === 'calibrating';

  useEffect(() => {
    const video = videoRef.current;
    if (!isCalibrating || !video) {
      return;
    }

    video.srcObject = cameraStream;
    if (cameraStream) {
      void video.play().catch(() => undefined);
    }

    return () => {
      video.srcObject = null;
    };
  }, [cameraStream, isCalibrating]);

  const activeAriaLabel =
    phase === 'calibrating'
      ? labels.calibratingAriaLabel
      : phase === 'done'
        ? labels.doneAriaLabel
        : labels.idleAriaLabel;

  return (
    <div
      aria-label={activeAriaLabel}
      aria-valuemax={isCalibrating ? 100 : undefined}
      aria-valuemin={isCalibrating ? 0 : undefined}
      aria-valuenow={isCalibrating ? Math.round(clampedProgress) : undefined}
      className={cn(
        'relative flex size-[190px] shrink-0 items-center justify-center',
        className,
      )}
      data-phase={phase}
      role={isCalibrating ? 'progressbar' : 'img'}
    >
      <svg
        aria-hidden="true"
        className="absolute inset-0 size-full"
        height={190}
        viewBox="0 0 190 190"
        width={190}
      >
        <circle
          className="stroke-secondary"
          cx={95}
          cy={95}
          fill="none"
          r={ORB_RING_RADIUS}
          strokeWidth={5}
        />
        {phase !== 'idle' ? (
          <circle
            className={cn(
              'transition-all duration-150 ease-linear motion-reduce:transition-none',
              phase === 'done' ? 'stroke-emerald-500' : 'stroke-primary',
            )}
            cx={95}
            cy={95}
            data-testid="calibration-progress-arc"
            fill="none"
            r={ORB_RING_RADIUS}
            strokeDasharray={ORB_RING_CIRCUMFERENCE.toFixed(2)}
            strokeDashoffset={dashOffset.toFixed(2)}
            strokeLinecap="round"
            strokeWidth={5}
            transform="rotate(-90 95 95)"
          />
        ) : null}
      </svg>

      <div className="relative flex size-[148px] items-center justify-center overflow-hidden rounded-full border border-border bg-secondary">
        {phase === 'idle' ? (
          <UserRoundIcon
            aria-hidden="true"
            className="size-10 text-muted-foreground"
            data-testid="calibration-idle-icon"
            strokeWidth={1.6}
          />
        ) : null}

        {isCalibrating ? (
          <>
            {cameraStream ? (
              <video
                aria-label={
                  labels.videoAriaLabel ?? labels.calibratingAriaLabel
                }
                autoPlay
                className="size-full -scale-x-100 object-cover"
                muted
                playsInline
                ref={videoRef}
              />
            ) : (
              <UserRoundIcon
                aria-hidden="true"
                className="size-11 text-foreground"
                data-testid="calibration-fallback-icon"
                strokeWidth={1.6}
              />
            )}
            {labels.secondsRemaining ? (
              <span className="absolute bottom-2.5 rounded-full bg-background/85 px-2 py-0.5 text-xs font-semibold text-foreground tabular-nums shadow-xs ring-1 ring-border">
                {labels.secondsRemaining}
              </span>
            ) : null}
          </>
        ) : null}

        {phase === 'done' ? (
          <CheckIcon
            aria-hidden="true"
            className="size-11 text-emerald-500"
            data-testid="calibration-done-icon"
            strokeWidth={2.5}
          />
        ) : null}
      </div>
    </div>
  );
};

export default CircularCalibrationOrb;

import { cn } from '@/lib/utils';

type LiveAlignmentVisualProps = {
  ariaLabel: string;
  className?: string;
  isAlert?: boolean;
  isPaused?: boolean;
  leanDeg: null | number;
};

const NEUTRAL_REFERENCE_DEG = 10;
const TILT_SCALE = 1.45;
const MIN_TILT_DEG = -6;
const MAX_TILT_DEG = 26;

const computeTiltDeg = (leanDeg: null | number, isPaused: boolean): number => {
  if (isPaused || leanDeg === null || !Number.isFinite(leanDeg)) {
    return 0;
  }
  const raw = (leanDeg - NEUTRAL_REFERENCE_DEG) * TILT_SCALE;
  const clamped = Math.min(MAX_TILT_DEG, Math.max(MIN_TILT_DEG, raw));
  return Math.round(clamped * 10) / 10;
};

const LiveAlignmentVisual = ({
  ariaLabel,
  className,
  isAlert = false,
  isPaused = false,
  leanDeg,
}: LiveAlignmentVisualProps) => {
  const tiltDeg = computeTiltDeg(leanDeg, isPaused);
  const visualState = isPaused ? 'paused' : isAlert ? 'alert' : 'aligned';
  const strokeClass =
    visualState === 'paused'
      ? 'stroke-muted-foreground'
      : visualState === 'alert'
        ? 'stroke-amber-500'
        : 'stroke-foreground';
  const ringClass =
    visualState === 'alert'
      ? 'fill-amber-500/10 stroke-amber-500/35'
      : 'fill-secondary stroke-border';

  return (
    <svg
      aria-label={ariaLabel}
      className={cn('size-32 shrink-0 overflow-visible', className)}
      data-state={visualState}
      data-tilt-deg={tiltDeg.toFixed(1)}
      role="img"
      viewBox="0 0 136 136"
    >
      <circle className={ringClass} cx={68} cy={68} r={56} strokeWidth={1} />
      <circle
        className="fill-none stroke-border"
        cx={68}
        cy={68}
        r={40}
        strokeDasharray="3 4"
        strokeWidth={1}
      />
      <line
        className="stroke-border"
        strokeWidth={1}
        x1={68}
        x2={68}
        y1={18}
        y2={112}
      />
      <g
        className="transition-transform duration-300 ease-out motion-reduce:transition-none"
        data-testid="alignment-silhouette"
        style={{
          transform: `rotate(${tiltDeg.toFixed(1)}deg)`,
          transformOrigin: '68px 106px',
        }}
      >
        <path
          className={cn('fill-card', strokeClass)}
          d="M48 106 C48 86, 55 76, 68 76 C81 76, 88 86, 88 106"
          strokeLinecap="round"
          strokeWidth={2}
        />
        <line
          className={strokeClass}
          strokeLinecap="round"
          strokeOpacity={0.55}
          strokeWidth={1.8}
          x1={68}
          x2={68}
          y1={102}
          y2={66}
        />
        <circle
          className={cn('fill-card', strokeClass)}
          cx={68}
          cy={52}
          r={12.5}
          strokeWidth={2}
        />
      </g>
    </svg>
  );
};

export default LiveAlignmentVisual;

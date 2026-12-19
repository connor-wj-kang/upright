import { cn } from '@/lib/utils';

type EdgeGlowCanvasProps = {
  active: boolean;
  className?: string;
  tone?: EdgeGlowTone;
};

type EdgeGlowTone = 'neutral' | 'warning';

const EdgeGlowCanvas = ({
  active,
  className,
  tone = 'warning',
}: EdgeGlowCanvasProps) => {
  const isWarning = tone === 'warning';
  const outerRingClass = isWarning
    ? 'ring-4 ring-inset ring-amber-500/35 shadow-inner'
    : 'ring-4 ring-inset ring-primary/25 shadow-inner';
  const innerRingClass = isWarning
    ? 'ring-8 ring-inset ring-amber-500/15'
    : 'ring-8 ring-inset ring-primary/10';
  const topEdgeClass = isWarning
    ? 'bg-linear-to-b from-amber-500/20 to-transparent'
    : 'bg-linear-to-b from-primary/15 to-transparent';
  const bottomEdgeClass = isWarning
    ? 'bg-linear-to-t from-amber-500/20 to-transparent'
    : 'bg-linear-to-t from-primary/15 to-transparent';
  const leftEdgeClass = isWarning
    ? 'bg-linear-to-r from-amber-500/20 to-transparent'
    : 'bg-linear-to-r from-primary/15 to-transparent';
  const rightEdgeClass = isWarning
    ? 'bg-linear-to-l from-amber-500/20 to-transparent'
    : 'bg-linear-to-l from-primary/15 to-transparent';

  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none fixed inset-0 z-50 transition-opacity duration-500 motion-reduce:transition-none',
        outerRingClass,
        active ? 'opacity-100' : 'opacity-0',
        className,
      )}
      data-active={active ? 'true' : 'false'}
      data-testid="edge-glow-canvas"
      data-tone={tone}
    >
      <div className={cn('absolute inset-0', innerRingClass)} />
      <div className={cn('absolute inset-x-0 top-0 h-12', topEdgeClass)} />
      <div
        className={cn('absolute inset-x-0 bottom-0 h-12', bottomEdgeClass)}
      />
      <div className={cn('absolute inset-y-0 left-0 w-12', leftEdgeClass)} />
      <div className={cn('absolute inset-y-0 right-0 w-12', rightEdgeClass)} />
    </div>
  );
};

export default EdgeGlowCanvas;

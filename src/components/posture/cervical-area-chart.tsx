import { ActivityIcon } from 'lucide-react';
import { useId } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceArea,
  ReferenceLine,
  XAxis,
  YAxis,
} from 'recharts';

import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '@/components/ui/chart';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { type CervicalSeriesPoint } from '@/lib/posture/history-selectors';
import { cn } from '@/lib/utils';

export type CervicalAreaChartLabels = {
  ariaLabel: string;
  emptyDescription?: string;
  emptyTitle: string;
  leanSeriesLabel: string;
  optimalRangeLabel?: string;
};

type CervicalAreaChartProps = {
  className?: string;
  labels: CervicalAreaChartLabels;
  points: readonly CervicalSeriesPoint[];
};

const OPTIMAL_LEAN_MIN_DEG = 10;
const OPTIMAL_LEAN_MAX_DEG = 15;
const DEFAULT_Y_MIN_DEG = 8;
const DEFAULT_Y_MAX_DEG = 22;

const CervicalAreaChart = ({
  className,
  labels,
  points,
}: CervicalAreaChartProps) => {
  const uniqueId = useId();
  const gradientId = `cervical-gradient-${uniqueId.replace(/:/g, '')}`;

  if (points.length === 0) {
    return (
      <Empty
        className={cn(
          'min-h-32 w-full rounded-2xl border border-dashed border-border p-4',
          className,
        )}
      >
        <EmptyHeader className="gap-1.5">
          <EmptyMedia className="mb-0" variant="icon">
            <ActivityIcon aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle className="text-sm">{labels.emptyTitle}</EmptyTitle>
          {labels.emptyDescription ? (
            <EmptyDescription className="text-xs">
              {labels.emptyDescription}
            </EmptyDescription>
          ) : null}
        </EmptyHeader>
      </Empty>
    );
  }

  const chartData = points.map((point) => ({ ...point }));
  const values = chartData.map((point) => point.leanDeg);
  const minValue = Math.min(...values);
  const maxValue = Math.max(...values);
  const domainMin = Math.min(DEFAULT_Y_MIN_DEG, Math.floor(minValue - 1));
  const domainMax = Math.max(
    DEFAULT_Y_MAX_DEG,
    Math.ceil((maxValue + 2) / 5) * 5,
  );

  const chartConfig: ChartConfig = {
    leanDeg: {
      color: 'var(--primary)',
      label: labels.leanSeriesLabel,
    },
  };

  return (
    <div className={cn('flex w-full min-w-0 flex-col gap-1.5', className)}>
      <ChartContainer
        aria-label={labels.ariaLabel}
        className="aspect-auto h-32 w-full min-w-0"
        config={chartConfig}
        initialDimension={{ height: 128, width: 340 }}
        role="img"
      >
        <AreaChart
          accessibilityLayer
          data={chartData}
          margin={{ bottom: 0, left: 4, right: 8, top: 8 }}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.2} />
              <stop
                offset="100%"
                stopColor="var(--primary)"
                stopOpacity={0.01}
              />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="2 3" vertical={false} />
          <XAxis
            axisLine={false}
            dataKey="label"
            interval="preserveStartEnd"
            tickLine={false}
            tickMargin={6}
          />
          <YAxis domain={[domainMin, domainMax]} hide />
          <ReferenceArea
            fill="var(--secondary)"
            fillOpacity={0.65}
            ifOverflow="extendDomain"
            y1={OPTIMAL_LEAN_MIN_DEG}
            y2={OPTIMAL_LEAN_MAX_DEG}
          />
          <ReferenceLine
            stroke="var(--border)"
            strokeDasharray="3 3"
            y={OPTIMAL_LEAN_MIN_DEG}
          />
          <ReferenceLine
            stroke="var(--border)"
            strokeDasharray="3 3"
            y={OPTIMAL_LEAN_MAX_DEG}
          />
          <ChartTooltip
            content={
              <ChartTooltipContent
                formatter={(value) => {
                  const lean = typeof value === 'number' ? value : 0;
                  return (
                    <div className="flex flex-1 items-center justify-between gap-3 leading-none">
                      <span className="text-muted-foreground">
                        {labels.leanSeriesLabel}
                      </span>
                      <span className="font-mono font-medium text-foreground tabular-nums">
                        {lean.toFixed(1)}°
                      </span>
                    </div>
                  );
                }}
                indicator="line"
              />
            }
          />
          <Area
            activeDot={{
              fill: 'var(--card)',
              r: 4,
              stroke: 'var(--primary)',
              strokeWidth: 2,
            }}
            dataKey="leanDeg"
            dot={{
              fill: 'var(--card)',
              r: 3,
              stroke: 'var(--primary)',
              strokeWidth: 1.75,
            }}
            fill={`url(#${gradientId})`}
            isAnimationActive={false}
            stroke="var(--primary)"
            strokeWidth={2}
            type="monotone"
          />
        </AreaChart>
      </ChartContainer>
      {labels.optimalRangeLabel ? (
        <div className="flex items-center justify-end gap-1.5 text-xs text-muted-foreground">
          <span
            aria-hidden="true"
            className="inline-block w-3 border-t border-dashed border-muted-foreground/60"
          />
          <span>{labels.optimalRangeLabel}</span>
        </div>
      ) : null}
    </div>
  );
};

export default CervicalAreaChart;

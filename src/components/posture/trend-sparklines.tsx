import { useId } from 'react';
import { Area, AreaChart, Bar, BarChart, Cell, YAxis } from 'recharts';

import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '@/components/ui/chart';
import { cn } from '@/lib/utils';

type TrendSparklinePoint = {
  label: string;
  value: number;
};

type TrendSparklineProps = {
  ariaLabel: string;
  className?: string;
  data: readonly TrendSparklinePoint[];
  emptyLabel?: string;
  seriesLabel: string;
  unit?: string;
  variant: TrendSparklineVariant;
};

type TrendSparklineVariant = 'bars' | 'line';

const HIGH_UPRIGHT_THRESHOLD = 75;

const formatPointValue = (value: number, unit: string): string => {
  const formatted = Number.isInteger(value) ? String(value) : value.toFixed(1);
  return `${formatted}${unit}`;
};

const TrendSparkline = ({
  ariaLabel,
  className,
  data,
  emptyLabel = '—',
  seriesLabel,
  unit = '',
  variant,
}: TrendSparklineProps) => {
  const uniqueId = useId();
  const gradientId = `sparkline-gradient-${uniqueId.replace(/:/g, '')}`;

  if (data.length === 0) {
    return (
      <div
        aria-label={ariaLabel}
        className={cn(
          'flex h-12 w-36 shrink-0 items-center justify-center rounded-xl border border-dashed border-border bg-muted/30 text-xs text-muted-foreground',
          className,
        )}
        role="img"
      >
        {emptyLabel}
      </div>
    );
  }

  const chartData = data.map((point) => ({ ...point }));
  const chartConfig: ChartConfig = {
    value: {
      color: 'var(--primary)',
      label: seriesLabel,
    },
  };

  if (variant === 'bars') {
    return (
      <ChartContainer
        aria-label={ariaLabel}
        className={cn('aspect-auto h-12 w-36 shrink-0', className)}
        config={chartConfig}
        initialDimension={{ height: 48, width: 144 }}
        role="img"
      >
        <BarChart
          accessibilityLayer
          data={chartData}
          margin={{ bottom: 2, left: 2, right: 2, top: 4 }}
        >
          <YAxis domain={[0, 100]} hide />
          <ChartTooltip
            content={
              <ChartTooltipContent
                formatter={(value) => {
                  const numeric = typeof value === 'number' ? value : 0;
                  return (
                    <div className="flex flex-1 items-center justify-between gap-3 leading-none">
                      <span className="text-muted-foreground">
                        {seriesLabel}
                      </span>
                      <span className="font-mono font-medium text-foreground tabular-nums">
                        {formatPointValue(numeric, unit)}
                      </span>
                    </div>
                  );
                }}
                indicator="dot"
                labelKey="label"
              />
            }
            cursor={{ fill: 'var(--muted)', opacity: 0.45 }}
          />
          <Bar
            dataKey="value"
            isAnimationActive={false}
            maxBarSize={14}
            radius={[3, 3, 3, 3]}
          >
            {chartData.map((entry, index) => {
              const isHigh = entry.value >= HIGH_UPRIGHT_THRESHOLD;
              return (
                <Cell
                  fill={isHigh ? 'var(--primary)' : 'var(--muted-foreground)'}
                  fillOpacity={isHigh ? 1 : 0.32}
                  key={`${entry.label}-${index}`}
                />
              );
            })}
          </Bar>
        </BarChart>
      </ChartContainer>
    );
  }

  const values = chartData.map((point) => point.value);
  const minValue = Math.min(...values);
  const maxValue = Math.max(...values);
  const padding = Math.max(1.5, (maxValue - minValue) * 0.25);

  return (
    <ChartContainer
      aria-label={ariaLabel}
      className={cn('aspect-auto h-12 w-36 shrink-0', className)}
      config={chartConfig}
      initialDimension={{ height: 48, width: 144 }}
      role="img"
    >
      <AreaChart
        accessibilityLayer
        data={chartData}
        margin={{ bottom: 4, left: 4, right: 4, top: 4 }}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.18} />
            <stop offset="100%" stopColor="var(--primary)" stopOpacity={0.01} />
          </linearGradient>
        </defs>
        <YAxis domain={[minValue - padding, maxValue + padding]} hide />
        <ChartTooltip
          content={
            <ChartTooltipContent
              formatter={(value) => {
                const numeric = typeof value === 'number' ? value : 0;
                return (
                  <div className="flex flex-1 items-center justify-between gap-3 leading-none">
                    <span className="text-muted-foreground">{seriesLabel}</span>
                    <span className="font-mono font-medium text-foreground tabular-nums">
                      {formatPointValue(numeric, unit)}
                    </span>
                  </div>
                );
              }}
              indicator="line"
              labelKey="label"
            />
          }
        />
        <Area
          dataKey="value"
          dot={{
            fill: 'var(--card)',
            r: 2.25,
            stroke: 'var(--primary)',
            strokeWidth: 1.5,
          }}
          fill={`url(#${gradientId})`}
          isAnimationActive={false}
          stroke="var(--primary)"
          strokeWidth={1.75}
          type="monotone"
        />
      </AreaChart>
    </ChartContainer>
  );
};

export default TrendSparkline;

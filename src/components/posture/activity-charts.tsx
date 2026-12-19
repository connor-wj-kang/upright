import { BarChart3Icon } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Label,
  PolarAngleAxis,
  PolarRadiusAxis,
  RadialBar,
  RadialBarChart,
  XAxis,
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
import { type ActivityBarPoint } from '@/lib/posture/history-selectors';
import { cn } from '@/lib/utils';

export type ActivityChartsLabels = {
  barAriaLabel: string;
  emptyDescription?: string;
  emptyTitle: string;
  goalLabel: string;
  minutesUnit: string;
  radialAriaLabel: string;
  uprightSeriesLabel: string;
};

type ActivityChartsProps = {
  bars: readonly ActivityBarPoint[];
  className?: string;
  goalPercent: number;
  labels: ActivityChartsLabels;
};

const extractMinutesFromPayload = (payload: unknown): null | number => {
  if (
    typeof payload !== 'object' ||
    payload === null ||
    !('minutes' in payload)
  ) {
    return null;
  }
  const value = (payload as { minutes?: unknown }).minutes;
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
};

const clampGoalPercent = (goalPercent: number): number =>
  Number.isFinite(goalPercent)
    ? Math.min(100, Math.max(0, Math.round(goalPercent)))
    : 0;

const ActivityCharts = ({
  bars,
  className,
  goalPercent,
  labels,
}: ActivityChartsProps) => {
  const clampedGoal = clampGoalPercent(goalPercent);
  const barData = bars.map((bar) => ({ ...bar }));
  const radialData = [
    {
      fill: 'var(--color-goal)',
      name: 'goal',
      value: clampedGoal,
    },
  ];

  const barConfig: ChartConfig = {
    uprightPercent: {
      color: 'var(--primary)',
      label: labels.uprightSeriesLabel,
    },
  };

  const radialConfig: ChartConfig = {
    goal: {
      color: 'var(--primary)',
      label: labels.goalLabel,
    },
  };

  return (
    <div
      className={cn(
        'flex w-full min-w-0 flex-wrap items-center justify-between gap-6 sm:flex-nowrap',
        className,
      )}
    >
      {barData.length === 0 ? (
        <Empty className="min-h-32 flex-1 rounded-2xl border border-dashed border-border p-4">
          <EmptyHeader className="gap-1.5">
            <EmptyMedia className="mb-0" variant="icon">
              <BarChart3Icon aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle className="text-sm">{labels.emptyTitle}</EmptyTitle>
            {labels.emptyDescription ? (
              <EmptyDescription className="text-xs">
                {labels.emptyDescription}
              </EmptyDescription>
            ) : null}
          </EmptyHeader>
        </Empty>
      ) : (
        <ChartContainer
          aria-label={labels.barAriaLabel}
          className="aspect-auto h-32 min-w-0 flex-1"
          config={barConfig}
          initialDimension={{ height: 128, width: 280 }}
          role="img"
        >
          <BarChart
            accessibilityLayer
            data={barData}
            margin={{ bottom: 0, left: 0, right: 0, top: 8 }}
          >
            <CartesianGrid strokeDasharray="2 3" vertical={false} />
            <XAxis
              axisLine={false}
              dataKey="label"
              interval="preserveStartEnd"
              tickLine={false}
              tickMargin={6}
            />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  formatter={(value, _name, item) => {
                    const percent = typeof value === 'number' ? value : 0;
                    const minutes = extractMinutesFromPayload(item.payload);
                    return (
                      <div className="flex flex-1 items-center justify-between gap-3 leading-none">
                        <span className="text-muted-foreground">
                          {labels.uprightSeriesLabel}
                        </span>
                        <span className="font-mono font-medium text-foreground tabular-nums">
                          {minutes !== null
                            ? `${percent}% (${minutes} ${labels.minutesUnit})`
                            : `${percent}%`}
                        </span>
                      </div>
                    );
                  }}
                  indicator="dot"
                />
              }
              cursor={{ fill: 'var(--muted)', opacity: 0.5 }}
            />
            <Bar
              dataKey="uprightPercent"
              isAnimationActive={false}
              maxBarSize={24}
              radius={[4, 4, 4, 4]}
            >
              {barData.map((entry, index) => (
                <Cell
                  fill={
                    entry.active ? 'var(--primary)' : 'var(--muted-foreground)'
                  }
                  fillOpacity={entry.active ? 1 : 0.32}
                  key={`${entry.label}-${index}`}
                />
              ))}
            </Bar>
          </BarChart>
        </ChartContainer>
      )}

      <ChartContainer
        aria-label={labels.radialAriaLabel}
        className="aspect-square size-24 shrink-0"
        config={radialConfig}
        initialDimension={{ height: 96, width: 96 }}
        role="img"
      >
        <RadialBarChart
          data={radialData}
          endAngle={-270}
          innerRadius={32}
          outerRadius={44}
          startAngle={90}
        >
          <PolarAngleAxis
            angleAxisId={0}
            domain={[0, 100]}
            tick={false}
            type="number"
          />
          <RadialBar
            background={{ fill: 'var(--secondary)' }}
            cornerRadius={8}
            dataKey="value"
            isAnimationActive={false}
          />
          <PolarRadiusAxis axisLine={false} tick={false} tickLine={false}>
            <Label
              content={({ viewBox }) => {
                if (
                  viewBox &&
                  'cx' in viewBox &&
                  'cy' in viewBox &&
                  typeof viewBox.cx === 'number' &&
                  typeof viewBox.cy === 'number'
                ) {
                  return (
                    <text
                      dominantBaseline="middle"
                      textAnchor="middle"
                      x={viewBox.cx}
                      y={viewBox.cy}
                    >
                      <tspan
                        className="fill-foreground text-sm font-semibold tabular-nums"
                        x={viewBox.cx}
                        y={viewBox.cy}
                      >
                        {clampedGoal}%
                      </tspan>
                    </text>
                  );
                }
                return null;
              }}
            />
          </PolarRadiusAxis>
        </RadialBarChart>
      </ChartContainer>
    </div>
  );
};

export default ActivityCharts;

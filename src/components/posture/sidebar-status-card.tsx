import { Button } from '@/components/ui/button';
import { useSidebar } from '@/components/ui/sidebar';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useLocale } from '@/hooks/use-locale';
import { getPostureStateLabel } from '@/lib/i18n-labels';
import { cn } from '@/lib/utils';
import { m } from '@/paraglide/messages';
import { usePostureStore } from '@/stores/use-posture-store';

import { getPostureStatusDotClass } from './posture-status-styles';

const SidebarStatusCard = () => {
  const { locale, t } = useLocale();
  const { isMobile, state: sidebarState } = useSidebar();
  const snapshot = usePostureStore((state) => state.snapshot);
  const postureScorePercent = usePostureStore(
    (state) => state.sessionStats.postureScorePercent,
  );

  const stateLabel = getPostureStateLabel(snapshot.state, locale);
  const dotClass = getPostureStatusDotClass(snapshot.state);

  const getDetailText = (): string => {
    switch (snapshot.state) {
      case 'bad':
        return t(m.sidebar_status_bad);
      case 'calibrating':
        return t(m.sidebar_status_calibrating, {
          percent: Math.round(snapshot.calibrationProgress * 100),
        });
      case 'error':
        return t(m.sidebar_status_error);
      case 'good':
        return postureScorePercent !== null
          ? t(m.sidebar_status_good_score, { score: postureScorePercent })
          : t(m.sidebar_status_good);
      case 'idle':
        return t(m.sidebar_status_idle);
      case 'initializing':
        return t(m.sidebar_status_starting);
      case 'stopped':
        return t(m.sidebar_status_camera_off);
      case 'uncalibrated':
        return t(m.sidebar_status_ready);
      case 'warning':
        return t(m.sidebar_status_warning, {
          seconds: Math.max(1, Math.ceil(snapshot.graceRemainingMs / 1000)),
        });
    }
  };

  const detailText = getDetailText();

  if (sidebarState === 'collapsed' && !isMobile) {
    return (
      <div className="flex justify-center py-1" role="status">
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                aria-label={`${stateLabel}: ${detailText}`}
                className="size-8"
                size="icon-sm"
                type="button"
                variant="ghost"
              />
            }
          >
            <span
              aria-hidden="true"
              className={cn('size-2.5 rounded-full', dotClass)}
            />
          </TooltipTrigger>
          <TooltipContent align="center" side="right">
            <div className="flex flex-col gap-0.5">
              <span className="font-medium">{stateLabel}</span>
              <span className="opacity-80">{detailText}</span>
            </div>
          </TooltipContent>
        </Tooltip>
      </div>
    );
  }

  return (
    <div
      aria-live="polite"
      className="flex flex-col gap-1.5 rounded-2xl border border-sidebar-border bg-background p-3"
      role="status"
    >
      <span className="text-xs font-medium text-foreground/70">
        {t(m.sidebar_status_heading)}
      </span>
      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className={cn('size-2 shrink-0 rounded-full', dotClass)}
        />
        <span className="truncate text-sm font-medium text-foreground">
          {stateLabel}
        </span>
      </div>
      <p className="truncate text-xs text-foreground/70 tabular-nums">
        {detailText}
      </p>
    </div>
  );
};

export default SidebarStatusCard;

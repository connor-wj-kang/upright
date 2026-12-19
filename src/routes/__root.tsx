import {
  createRootRoute,
  Link,
  Outlet,
  useNavigate,
  useRouterState,
} from '@tanstack/react-router';
import { cn } from 'cn';
import {
  ActivityIcon,
  BellIcon,
  ScanFaceIcon,
  ShieldCheckIcon,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import AccountMenu from '@/components/account-menu';
import LanguageToggle from '@/components/language-toggle';
import ModeToggle from '@/components/mode-toggle';
import EdgeGlowCanvas from '@/components/posture/edge-glow-canvas';
import { getPostureStatusDotClass } from '@/components/posture/posture-status-styles';
import TrayStatusCard from '@/components/posture/tray-status-card';
import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarSeparator,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar';
import { TooltipProvider } from '@/components/ui/tooltip';
import { useLocale } from '@/hooks/use-locale';
import {
  formatDuration,
  formatPostureNotification,
  getPostureStateLabel,
} from '@/lib/i18n-labels';
import {
  selectRangeSummary,
  selectTodayBreaks,
} from '@/lib/posture/history-selectors';
import { m } from '@/paraglide/messages';
import { DEFAULT_DAILY_BREAK_GOAL } from '@/shared/history';
import { useAppStore } from '@/stores/use-app-store';
import {
  type PostureNotificationFormatter,
  usePostureStore,
} from '@/stores/use-posture-store';

const SidebarAccountMenu = () => {
  const { isMobile, state } = useSidebar();
  return <AccountMenu compact={state === 'collapsed' && !isMobile} />;
};

const MainAppShell = ({ pathname }: { pathname: string }) => {
  const { locale, t } = useLocale();
  const navigate = useNavigate();
  const settings = useAppStore((state) => state.settings);
  const history = usePostureStore((state) => state.history);
  const pausedUntilMs = usePostureStore((state) => state.pausedUntilMs);
  const pauseForMinutes = usePostureStore((state) => state.pauseForMinutes);
  const previewReminder = usePostureStore((state) => state.previewReminder);
  const reminderGlowActive = usePostureStore(
    (state) => state.reminderGlowActive,
  );
  const resumeFromPause = usePostureStore((state) => state.resumeFromPause);
  const sessionStats = usePostureStore((state) => state.sessionStats);
  const snapshot = usePostureStore((state) => state.snapshot);
  const startCalibration = usePostureStore((state) => state.startCalibration);
  const startMonitoring = usePostureStore((state) => state.startMonitoring);
  const stopMonitoring = usePostureStore((state) => state.stopMonitoring);
  const [trayPopoverOpen, setTrayPopoverOpen] = useState(false);
  const [mountNowMs] = useState(() => Date.now());

  useEffect(() => {
    usePostureStore.getState().syncFromAppSettings(settings);
  }, [settings]);

  useEffect(() => {
    const formatter: PostureNotificationFormatter = (payload) =>
      formatPostureNotification(payload, locale);
    usePostureStore.getState().setNotificationFormatter(formatter);
    return () => {
      usePostureStore.getState().setNotificationFormatter(null);
    };
  }, [locale]);

  useEffect(() => {
    void usePostureStore.getState().refreshCameras();
    void usePostureStore.getState().loadHistory();
    const unbindTrayActions = usePostureStore.getState().bindTrayActions();
    return () => {
      unbindTrayActions();
    };
  }, []);

  useEffect(() => {
    const unsubscribe = window.electronAPI?.onMainNavigate?.((payload) => {
      void navigate({ to: payload.route }).then(async () => {
        if (!payload.startCalibration) {
          return;
        }
        const store = usePostureStore.getState();
        if (
          store.snapshot.state === 'stopped' ||
          store.snapshot.state === 'error'
        ) {
          await store.startMonitoring();
        }
        const nextState = usePostureStore.getState().snapshot.state;
        if (nextState !== 'stopped' && nextState !== 'error') {
          usePostureStore.getState().startCalibration();
        }
      });
    });
    return () => {
      unsubscribe?.();
    };
  }, [navigate]);

  const nowMs = snapshot.updatedAtMs > 0 ? snapshot.updatedAtMs : mountNowMs;
  const isPaused = pausedUntilMs !== null;
  const isMonitoring =
    snapshot.state !== 'stopped' && snapshot.state !== 'error';
  const isLeaning =
    !isPaused && (snapshot.state === 'warning' || snapshot.state === 'bad');

  const defaultBreakGoal =
    settings.breakIntervalMinutes > 0
      ? Math.max(
          1,
          Math.round(
            settings.dailyUprightGoalMinutes / settings.breakIntervalMinutes,
          ),
        )
      : DEFAULT_DAILY_BREAK_GOAL;

  const todaySummary = useMemo(
    () =>
      selectRangeSummary(
        history,
        sessionStats,
        settings.dailyUprightGoalMinutes,
        'today',
        nowMs,
      ),
    [history, nowMs, sessionStats, settings.dailyUprightGoalMinutes],
  );
  const todayBreaks = useMemo(
    () => selectTodayBreaks(history, nowMs, defaultBreakGoal),
    [defaultBreakGoal, history, nowMs],
  );

  const liveLeanDeg = snapshot.estimatedCervicalLeanDeg ?? null;
  const roundedLean =
    liveLeanDeg !== null && Number.isFinite(liveLeanDeg)
      ? Math.round(liveLeanDeg)
      : null;

  const pauseMinutes = isPaused
    ? Math.max(1, Math.ceil((pausedUntilMs - nowMs) / 60_000))
    : 30;

  const statusDotClass = isPaused
    ? 'bg-muted-foreground'
    : getPostureStatusDotClass(snapshot.state);

  const sidebarStatusLabel = isPaused
    ? t(m.sidebar_status_paused, { minutes: pauseMinutes })
    : isLeaning && roundedLean !== null
      ? t(m.sidebar_status_leaning, { degrees: roundedLean })
      : snapshot.state === 'good'
        ? t(m.sidebar_status_good_goal, { percent: todaySummary.goalPercent })
        : snapshot.state === 'stopped'
          ? t(m.sidebar_status_off)
          : getPostureStateLabel(snapshot.state, locale);

  const trayTriggerLabel = isPaused
    ? t(m.shell_tray_trigger_paused)
    : !isMonitoring
      ? t(m.shell_tray_trigger_off)
      : isLeaning && roundedLean !== null
        ? t(m.shell_tray_trigger_leaning, { degrees: roundedLean })
        : t(m.shell_tray_trigger_active, {
            duration: formatDuration(todaySummary.totalUprightMs, locale),
          });

  const currentPageTitle =
    pathname === '/calibration'
      ? t(m.nav_calibration)
      : pathname === '/reminders'
        ? t(m.nav_reminders)
        : pathname === '/privacy'
          ? t(m.nav_privacy)
          : t(m.nav_overview);

  const handleTrayRecalibrate = (): void => {
    setTrayPopoverOpen(false);
    void navigate({ to: '/calibration' }).then(async () => {
      const currentState = usePostureStore.getState().snapshot.state;
      if (currentState === 'stopped' || currentState === 'error') {
        await startMonitoring();
      }
      const nextState = usePostureStore.getState().snapshot.state;
      if (nextState !== 'stopped' && nextState !== 'error') {
        startCalibration();
      }
    });
  };

  const handleTrayOpenSettings = (): void => {
    setTrayPopoverOpen(false);
    void navigate({ to: '/reminders' });
  };

  return (
    <TooltipProvider>
      <SidebarProvider>
        <Sidebar collapsible="icon" variant="floating">
          <SidebarHeader>
            <div className="flex items-center gap-2.5 px-2 py-1.5 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                <ActivityIcon className="size-4" />
              </div>
              <div className="flex min-w-0 flex-col group-data-[collapsible=icon]:hidden">
                <span className="truncate font-heading text-sm font-semibold tracking-tight text-sidebar-foreground">
                  {t(m.app_title)}
                </span>
                <span className="truncate text-xs text-muted-foreground">
                  {t(m.app_tagline)}
                </span>
              </div>
            </div>
          </SidebarHeader>

          <SidebarContent>
            <SidebarGroup>
              <SidebarGroupLabel>{t(m.nav_group_workspace)}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu className="group-data-[collapsible=icon]:items-center">
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      isActive={pathname === '/'}
                      render={<Link to="/" />}
                      tooltip={t(m.nav_overview)}
                    >
                      <ActivityIcon />
                      <span>{t(m.nav_overview)}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>

                  <SidebarMenuItem>
                    <SidebarMenuButton
                      isActive={pathname === '/calibration'}
                      render={<Link to="/calibration" />}
                      tooltip={t(m.nav_calibration)}
                    >
                      <ScanFaceIcon />
                      <span>{t(m.nav_calibration)}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>

                  <SidebarMenuItem>
                    <SidebarMenuButton
                      isActive={pathname === '/reminders'}
                      render={<Link to="/reminders" />}
                      tooltip={t(m.nav_reminders)}
                    >
                      <BellIcon />
                      <span>{t(m.nav_reminders)}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>

                  <SidebarMenuItem>
                    <SidebarMenuButton
                      isActive={pathname === '/privacy'}
                      render={<Link to="/privacy" />}
                      tooltip={t(m.nav_privacy)}
                    >
                      <ShieldCheckIcon />
                      <span>{t(m.nav_privacy)}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>

          <SidebarFooter>
            <div className="flex flex-col gap-1.5 rounded-2xl border border-border bg-background p-3 group-data-[collapsible=icon]:hidden">
              <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                <ShieldCheckIcon className="size-3.5 shrink-0 text-muted-foreground" />
                <span>{t(m.sidebar_local_title)}</span>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {t(m.sidebar_local_description)}
              </p>
            </div>

            <SidebarSeparator className="mx-0" />

            <div className="flex items-center justify-between gap-2 px-1.5 py-0.5 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
              <div
                className="flex min-w-0 items-center gap-2 group-data-[collapsible=icon]:hidden"
                role="status"
              >
                <span
                  className={cn('size-2 shrink-0 rounded-full', statusDotClass)}
                />
                <span className="truncate text-xs text-muted-foreground tabular-nums">
                  {sidebarStatusLabel}
                </span>
              </div>
              <SidebarTrigger
                aria-label={t(m.sidebar_toggle_label)}
                className="hidden md:inline-flex"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-1 py-0.5 group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:px-0">
              <SidebarAccountMenu />
              <div className="flex items-center gap-1.5 group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:gap-2">
                <LanguageToggle />
                <ModeToggle />
              </div>
            </div>
          </SidebarFooter>
        </Sidebar>

        <SidebarInset className="min-w-0 bg-background">
          <header className="shrink-0 px-4 pt-4 sm:px-8">
            <div className="mx-auto flex min-h-10 w-full max-w-4xl items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2">
                <SidebarTrigger
                  aria-label={t(m.sidebar_toggle_label)}
                  className="md:hidden"
                />
                <span className="truncate text-sm font-medium text-muted-foreground">
                  {currentPageTitle}
                </span>
              </div>

              <Popover onOpenChange={setTrayPopoverOpen} open={trayPopoverOpen}>
                <PopoverTrigger
                  render={
                    <Button
                      size="sm"
                      title={t(m.shell_tray_trigger_aria)}
                      type="button"
                      variant="outline"
                    >
                      <span
                        className={cn(
                          'size-2 shrink-0 rounded-full',
                          statusDotClass,
                        )}
                      />
                      <span className="text-xs font-medium tabular-nums">
                        {trayTriggerLabel}
                      </span>
                    </Button>
                  }
                />
                <PopoverContent align="end" className="w-80 p-4">
                  <TrayStatusCard
                    breaksDone={todayBreaks.completedCount}
                    breaksGoal={todayBreaks.goalCount}
                    dailyGoalMinutes={settings.dailyUprightGoalMinutes}
                    goalPercent={todaySummary.goalPercent}
                    leanDeg={liveLeanDeg}
                    onOpenSettings={handleTrayOpenSettings}
                    onPauseToggle={() => {
                      if (isPaused) {
                        void resumeFromPause();
                      } else {
                        void pauseForMinutes(30);
                      }
                    }}
                    onPreviewReminder={() => {
                      previewReminder();
                    }}
                    onRecalibrate={handleTrayRecalibrate}
                    onToggleMonitoring={(enabled) => {
                      if (enabled) {
                        void startMonitoring();
                      } else {
                        void stopMonitoring();
                      }
                    }}
                    pausedUntilMs={pausedUntilMs}
                    pauseQuickEnabled={settings.trayQuickPauseEnabled}
                    state={snapshot.state}
                    uprightDurationMs={todaySummary.totalUprightMs}
                  />
                </PopoverContent>
              </Popover>
            </div>
          </header>

          <div className="flex-1 overflow-y-auto px-4 pt-5 pb-10 sm:px-8">
            <Outlet />
          </div>
        </SidebarInset>
      </SidebarProvider>

      <EdgeGlowCanvas active={reminderGlowActive} tone="warning" />
    </TooltipProvider>
  );
};

const RootLayout = () => {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });

  if (pathname === '/tray' || pathname === '/edge-glow') {
    return <Outlet />;
  }

  return <MainAppShell pathname={pathname} />;
};

export const Route = createRootRoute({
  loader: () => useAppStore.getState().loadSettings(),
  component: RootLayout,
});

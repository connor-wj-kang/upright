import {
  createRootRoute,
  Link,
  Outlet,
  useRouterState,
} from '@tanstack/react-router';
import {
  ActivityIcon,
  HistoryIcon,
  SettingsIcon,
  SlidersHorizontalIcon,
} from 'lucide-react';
import { useEffect } from 'react';

import AccountMenu from '@/components/account-menu';
import LanguageToggle from '@/components/language-toggle';
import ModeToggle from '@/components/mode-toggle';
import SidebarStatusCard from '@/components/posture/sidebar-status-card';
import { Separator } from '@/components/ui/separator';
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
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarSeparator,
  SidebarTrigger,
} from '@/components/ui/sidebar';
import { TooltipProvider } from '@/components/ui/tooltip';
import { useLocale } from '@/hooks/use-locale';
import { formatPostureNotification } from '@/lib/i18n-labels';
import { m } from '@/paraglide/messages';
import { useAppStore } from '@/stores/use-app-store';
import {
  type PostureNotificationFormatter,
  usePostureStore,
} from '@/stores/use-posture-store';

const RootLayout = () => {
  const { locale, t } = useLocale();
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const cameraDeviceId = useAppStore((state) => state.settings.cameraDeviceId);
  const gracePeriodSeconds = useAppStore(
    (state) => state.settings.gracePeriodSeconds,
  );
  const postureSensitivity = useAppStore(
    (state) => state.settings.postureSensitivity,
  );
  const reminderCooldownSeconds = useAppStore(
    (state) => state.settings.reminderCooldownSeconds,
  );
  const activityCount = usePostureStore((state) => state.activityLog.length);

  useEffect(() => {
    usePostureStore
      .getState()
      .syncFromAppSettings(useAppStore.getState().settings);
  }, [
    cameraDeviceId,
    gracePeriodSeconds,
    postureSensitivity,
    reminderCooldownSeconds,
  ]);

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
  }, []);

  const currentPageTitle =
    pathname === '/activity'
      ? t(m.nav_activity)
      : pathname === '/settings'
        ? t(m.nav_settings)
        : t(m.nav_monitor);

  return (
    <TooltipProvider>
      <SidebarProvider>
        <Sidebar collapsible="icon" variant="inset">
          <SidebarHeader>
            <div className="flex items-center gap-2.5 px-2 py-1.5 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                <SlidersHorizontalIcon className="size-4" />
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
                <SidebarMenu>
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      isActive={pathname === '/'}
                      render={<Link to="/" />}
                      tooltip={t(m.nav_monitor)}
                    >
                      <ActivityIcon />
                      <span>{t(m.nav_monitor)}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>

                  <SidebarMenuItem>
                    <SidebarMenuButton
                      isActive={pathname === '/activity'}
                      render={<Link to="/activity" />}
                      tooltip={t(m.nav_activity)}
                    >
                      <HistoryIcon />
                      <span>{t(m.nav_activity)}</span>
                    </SidebarMenuButton>
                    {activityCount > 0 ? (
                      <SidebarMenuBadge>{activityCount}</SidebarMenuBadge>
                    ) : null}
                  </SidebarMenuItem>

                  <SidebarMenuItem>
                    <SidebarMenuButton
                      isActive={pathname === '/settings'}
                      render={<Link to="/settings" />}
                      tooltip={t(m.nav_settings)}
                    >
                      <SettingsIcon />
                      <span>{t(m.nav_settings)}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>

            <SidebarGroup className="mt-auto">
              <SidebarGroupContent>
                <SidebarStatusCard />
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>

          <SidebarSeparator />

          <SidebarFooter>
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 py-0.5 group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:px-0">
              <AccountMenu />
              <div className="flex items-center gap-1.5 group-data-[collapsible=icon]:flex-col">
                <LanguageToggle />
                <ModeToggle />
              </div>
            </div>
          </SidebarFooter>
        </Sidebar>

        <SidebarInset className="min-w-0">
          <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border/70 px-6">
            <SidebarTrigger />
            <Separator className="h-4" orientation="vertical" />
            <h1 className="truncate font-heading text-base font-semibold tracking-tight text-foreground">
              {currentPageTitle}
            </h1>
          </header>

          <div className="flex-1 overflow-y-auto p-6">
            <Outlet />
          </div>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
};

export const Route = createRootRoute({
  loader: () => useAppStore.getState().loadSettings(),
  component: RootLayout,
});

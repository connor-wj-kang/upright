import { createRootRoute, Link, Outlet } from '@tanstack/react-router';
import { HomeIcon, SettingsIcon } from 'lucide-react';

import AccountMenu from '@/components/account-menu';
import LanguageToggle from '@/components/language-toggle';
import ModeToggle from '@/components/mode-toggle';
import { buttonVariants } from '@/components/ui/button';
import { useLocale } from '@/hooks/use-locale';
import { cn } from '@/lib/utils';
import { m } from '@/paraglide/messages';
import { useAppStore } from '@/stores/use-app-store';

const RootLayout = () => {
  const { t } = useLocale();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card/80 backdrop-blur-sm">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-6 py-4">
          <span className="font-heading text-base font-semibold tracking-tight">
            {t(m.app_title)}
          </span>
          <div className="flex items-center gap-2">
            <nav className="flex items-center gap-2">
              <Link
                activeOptions={{ exact: true }}
                activeProps={{
                  className: cn(
                    buttonVariants({ size: 'sm', variant: 'default' }),
                  ),
                }}
                inactiveProps={{
                  className: cn(
                    buttonVariants({ size: 'sm', variant: 'ghost' }),
                  ),
                }}
                to="/"
              >
                <HomeIcon data-icon="inline-start" />
                {t(m.nav_home)}
              </Link>
              <Link
                activeProps={{
                  className: cn(
                    buttonVariants({ size: 'sm', variant: 'default' }),
                  ),
                }}
                inactiveProps={{
                  className: cn(
                    buttonVariants({ size: 'sm', variant: 'ghost' }),
                  ),
                }}
                to="/settings"
              >
                <SettingsIcon data-icon="inline-start" />
                {t(m.nav_settings)}
              </Link>
            </nav>
            <AccountMenu />
            <LanguageToggle />
            <ModeToggle />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-6 py-8">
        <Outlet />
      </main>
    </div>
  );
};

export const Route = createRootRoute({
  loader: () => useAppStore.getState().loadSettings(),
  component: RootLayout,
});

import { createRootRoute, Link, Outlet } from '@tanstack/react-router';
import { HomeIcon, SettingsIcon } from 'lucide-react';
import { useEffect } from 'react';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/stores/use-app-store';

const RootLayout = () => {
  const theme = useAppStore((state) => state.settings.theme);

  useEffect(() => {
    const root = document.documentElement;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

    const applyTheme = () => {
      const isDark =
        theme === 'dark' || (theme === 'system' && mediaQuery.matches);
      root.classList.toggle('dark', isDark);
    };

    applyTheme();

    if (theme === 'system') {
      mediaQuery.addEventListener('change', applyTheme);
      return () => mediaQuery.removeEventListener('change', applyTheme);
    }

    return undefined;
  }, [theme]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card/80 backdrop-blur-sm">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-6 py-4">
          <span className="font-heading text-base font-semibold tracking-tight">
            Upright
          </span>
          <nav className="flex items-center gap-2">
            <Link
              to="/"
              activeOptions={{ exact: true }}
              activeProps={{
                className: cn(
                  buttonVariants({ variant: 'default', size: 'sm' }),
                ),
              }}
              inactiveProps={{
                className: cn(buttonVariants({ variant: 'ghost', size: 'sm' })),
              }}
            >
              <HomeIcon />
              Home
            </Link>
            <Link
              to="/settings"
              activeProps={{
                className: cn(
                  buttonVariants({ variant: 'default', size: 'sm' }),
                ),
              }}
              inactiveProps={{
                className: cn(buttonVariants({ variant: 'ghost', size: 'sm' })),
              }}
            >
              <SettingsIcon />
              Settings
            </Link>
          </nav>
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

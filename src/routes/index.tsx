import { ParaglideMessage } from '@inlang/paraglide-js-react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { PlusIcon, RotateCcwIcon, SettingsIcon } from 'lucide-react';

import ConvexTasksSection from '@/components/convex-tasks-section';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { useLocale } from '@/hooks/use-locale';
import { getThemeLabel } from '@/lib/i18n-labels';
import { cn } from '@/lib/utils';
import { m } from '@/paraglide/messages';
import { useAppStore } from '@/stores/use-app-store';

const HomePage = () => {
  const { locale, t } = useLocale();
  const count = useAppStore((state) => state.count);
  const settings = useAppStore((state) => state.settings);
  const increment = useAppStore((state) => state.increment);
  const resetCount = useAppStore((state) => state.resetCount);

  return (
    <div className="flex flex-col gap-6">
      <ConvexTasksSection />

      <Card size="sm">
        <CardHeader>
          <CardTitle className="text-lg">
            {t(m.home_welcome, { displayName: settings.displayName })}
          </CardTitle>
          <CardDescription>
            <ParaglideMessage
              inputs={{
                notifications: settings.notificationsEnabled
                  ? t(m.home_notifications_on)
                  : t(m.home_notifications_off),
                theme: getThemeLabel(settings.theme, locale),
              }}
              markup={{
                value: ({ children }) => (
                  <span className="font-medium text-foreground">
                    {children}
                  </span>
                ),
              }}
              message={m.home_summary}
              options={{ locale }}
            />
          </CardDescription>
        </CardHeader>

        <CardContent>
          <div className="flex items-center justify-between gap-4 rounded-3xl bg-muted/60 px-4 py-3">
            <div className="flex flex-col">
              <span className="text-xs text-muted-foreground">
                {t(m.home_counter_label)}
              </span>
              <span className="text-lg font-semibold tabular-nums">
                {count}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Button onClick={increment} size="sm" type="button">
                <PlusIcon data-icon="inline-start" />
                {t(m.home_counter_increment)}
              </Button>
              <Button
                onClick={resetCount}
                size="sm"
                type="button"
                variant="outline"
              >
                <RotateCcwIcon data-icon="inline-start" />
                {t(m.home_counter_reset)}
              </Button>
            </div>
          </div>
        </CardContent>

        <CardFooter className="border-t border-border">
          <Link
            className={cn(buttonVariants({ size: 'sm', variant: 'secondary' }))}
            to="/settings"
          >
            <SettingsIcon data-icon="inline-start" />
            {t(m.home_manage_settings)}
          </Link>
        </CardFooter>
      </Card>
    </div>
  );
};

export const Route = createFileRoute('/')({
  component: HomePage,
});

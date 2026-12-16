import { createFileRoute, Link } from '@tanstack/react-router';
import { PlusIcon, RotateCcwIcon, SettingsIcon } from 'lucide-react';

import { Button, buttonVariants } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/stores/use-app-store';

const HomePage = () => {
  const count = useAppStore((state) => state.count);
  const settings = useAppStore((state) => state.settings);
  const increment = useAppStore((state) => state.increment);
  const resetCount = useAppStore((state) => state.resetCount);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">
          Welcome, {settings.displayName}
        </CardTitle>
        <CardDescription>
          Theme:{' '}
          <span className="font-medium text-foreground">{settings.theme}</span>{' '}
          · Notifications:{' '}
          <span className="font-medium text-foreground">
            {settings.notificationsEnabled ? 'On' : 'Off'}
          </span>
        </CardDescription>
      </CardHeader>

      <CardContent>
        <div className="flex items-center justify-between gap-4 rounded-3xl bg-muted/60 px-4 py-3">
          <div className="flex flex-col">
            <span className="text-xs text-muted-foreground">
              Zustand counter
            </span>
            <span className="text-lg font-semibold tabular-nums">{count}</span>
          </div>
          <div className="flex items-center gap-2">
            <Button onClick={increment} type="button">
              <PlusIcon />
              Increment
            </Button>
            <Button onClick={resetCount} type="button" variant="outline">
              <RotateCcwIcon />
              Reset
            </Button>
          </div>
        </div>
      </CardContent>

      <CardFooter className="border-t border-border">
        <Link
          className={cn(buttonVariants({ size: 'sm', variant: 'secondary' }))}
          to="/settings"
        >
          <SettingsIcon />
          Manage settings
        </Link>
      </CardFooter>
    </Card>
  );
};

export const Route = createFileRoute('/')({
  component: HomePage,
});

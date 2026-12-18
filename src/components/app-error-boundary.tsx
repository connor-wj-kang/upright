import { AlertTriangleIcon, RefreshCwIcon, RotateCcwIcon } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { useLocale } from '@/hooks/use-locale';
import { m } from '@/paraglide/messages';

type AppErrorBoundaryProps = {
  children: ReactNode;
  onReload?: () => void;
};

type AppErrorBoundaryState = {
  hasError: boolean;
};

type ErrorFallbackProps = {
  onReload: () => void;
  onReset: () => void;
};

const defaultReload = (): void => {
  window.location.reload();
};

const ErrorFallback = ({ onReload, onReset }: ErrorFallbackProps) => {
  const { t } = useLocale();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
      <Card className="w-full max-w-md" role="alert">
        <CardHeader className="gap-3">
          <div className="flex size-10 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
            <AlertTriangleIcon aria-hidden="true" className="size-5" />
          </div>
          <div className="flex flex-col gap-1.5">
            <CardTitle className="text-xl">
              {t(m.error_boundary_title)}
            </CardTitle>
            <CardDescription className="leading-relaxed">
              {t(m.error_boundary_description)}
            </CardDescription>
          </div>
        </CardHeader>

        <CardFooter className="gap-2 border-t border-border">
          <Button onClick={onReset} type="button">
            <RotateCcwIcon data-icon="inline-start" />
            {t(m.error_boundary_try_again)}
          </Button>
          <Button onClick={onReload} type="button" variant="outline">
            <RefreshCwIcon data-icon="inline-start" />
            {t(m.error_boundary_reload)}
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
};

class AppErrorBoundary extends Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  override state: AppErrorBoundaryState = {
    hasError: false,
  };

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true };
  }

  override componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('Unhandled renderer error:', error, errorInfo);
  }

  override render(): ReactNode {
    if (this.state.hasError) {
      return (
        <ErrorFallback
          onReload={this.handleReload}
          onReset={this.handleReset}
        />
      );
    }

    return this.props.children;
  }

  private readonly handleReload = (): void => {
    const reload = this.props.onReload ?? defaultReload;
    reload();
  };

  private readonly handleReset = (): void => {
    this.setState({ hasError: false });
  };
}

export default AppErrorBoundary;

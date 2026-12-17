import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { defaultSettings } from '@/shared/settings';
import { syncParaglideLocale, useAppStore } from '@/stores/use-app-store';

import AppErrorBoundary from './app-error-boundary';

type ThrowingChildProps = {
  shouldThrow: boolean;
};

const ThrowingChild = ({ shouldThrow }: ThrowingChildProps) => {
  if (shouldThrow) {
    throw new Error('Synthetic render explosion');
  }
  return <div>Recovered view</div>;
};

describe('AppErrorBoundary', () => {
  beforeEach(() => {
    syncParaglideLocale('en');
    useAppStore.setState({
      count: 0,
      settings: defaultSettings,
      settingsLoaded: true,
    });
  });

  it('renders children normally when no error is thrown', () => {
    render(
      <AppErrorBoundary>
        <div>Healthy app content</div>
      </AppErrorBoundary>,
    );

    expect(screen.getByText('Healthy app content')).toBeVisible();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('renders localized fallback UI, logs via componentDidCatch, and recovers on Try again', async () => {
    const user = userEvent.setup();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const state = { shouldThrow: true };

    const DynamicChild = () => (
      <ThrowingChild shouldThrow={state.shouldThrow} />
    );

    try {
      render(
        <AppErrorBoundary>
          <DynamicChild />
        </AppErrorBoundary>,
      );

      expect(screen.getByRole('alert')).toBeVisible();
      expect(screen.getByText('Something went wrong')).toBeVisible();
      expect(
        screen.getByText(
          'Upright ran into an unexpected error. Try again, or reload the app to recover.',
        ),
      ).toBeVisible();

      const caughtCall = errorSpy.mock.calls.find(
        (args) => args[0] === 'Unhandled renderer error:',
      );
      expect(caughtCall).toBeDefined();
      expect(caughtCall?.[1]).toBeInstanceOf(Error);
      expect((caughtCall?.[1] as Error).message).toBe(
        'Synthetic render explosion',
      );
      expect(caughtCall?.[2]).toEqual(
        expect.objectContaining({
          componentStack: expect.stringContaining('ThrowingChild') as unknown,
        }),
      );

      act(() => {
        useAppStore.setState((current) => ({
          settings: { ...current.settings, locale: 'zh-CN' },
        }));
      });

      expect(screen.getByText('发生意外错误')).toBeVisible();
      expect(screen.getByRole('button', { name: '重试' })).toBeVisible();
      expect(screen.getByRole('button', { name: '重新加载' })).toBeVisible();

      state.shouldThrow = false;
      await user.click(screen.getByRole('button', { name: '重试' }));

      expect(screen.getByText('Recovered view')).toBeVisible();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('invokes custom onReload and default window.location.reload when Reload is clicked', async () => {
    const user = userEvent.setup();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onReload = vi.fn();

    try {
      const { unmount } = render(
        <AppErrorBoundary onReload={onReload}>
          <ThrowingChild shouldThrow />
        </AppErrorBoundary>,
      );

      await user.click(screen.getByRole('button', { name: 'Reload' }));
      expect(onReload).toHaveBeenCalledTimes(1);

      unmount();

      const reloadMock = vi.fn();
      vi.stubGlobal('location', {
        ...window.location,
        reload: reloadMock,
      });

      render(
        <AppErrorBoundary>
          <ThrowingChild shouldThrow />
        </AppErrorBoundary>,
      );

      await user.click(screen.getByRole('button', { name: 'Reload' }));
      expect(reloadMock).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
      errorSpy.mockRestore();
    }
  });
});

import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Button } from '@/components/ui/button';
import { defaultSettings } from '@/shared/settings';
import { THEME_STORAGE_KEY, useAppStore } from '@/stores/use-app-store';

import ThemeProvider from './theme-provider';

const ThemeHarness = () => {
  const setTheme = useAppStore((state) => state.setTheme);
  const theme = useAppStore((state) => state.settings.theme);
  return (
    <div>
      <span data-testid="current-theme">{theme}</span>
      <Button onClick={() => void setTheme('dark')} type="button">
        Switch to dark
      </Button>
      <Button onClick={() => void setTheme('light')} type="button">
        Switch to light
      </Button>
      <Button onClick={() => void setTheme('system')} type="button">
        Switch to system
      </Button>
    </div>
  );
};

describe('ThemeProvider', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove('light', 'dark');
    delete window.electronAPI;
    useAppStore.setState({
      count: 0,
      settings: {
        ...defaultSettings,
        theme: 'light',
      },
      settingsLoaded: false,
    });
  });

  it('applies and persists theme changes when toggled by the user', async () => {
    const user = userEvent.setup();

    render(
      <ThemeProvider>
        <ThemeHarness />
      </ThemeProvider>,
    );

    expect(screen.getByTestId('current-theme')).toHaveTextContent('light');
    expect(document.documentElement).toHaveClass('light');

    await user.click(screen.getByRole('button', { name: 'Switch to dark' }));

    expect(screen.getByTestId('current-theme')).toHaveTextContent('dark');
    expect(document.documentElement).toHaveClass('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    await user.click(screen.getByRole('button', { name: 'Switch to light' }));

    expect(screen.getByTestId('current-theme')).toHaveTextContent('light');
    expect(document.documentElement).toHaveClass('light');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
  });

  it('follows system color scheme changes when theme is set to system', async () => {
    const user = userEvent.setup();
    const listeners = new Set<() => void>();
    let prefersDark = true;

    const matchMediaSpy = vi
      .spyOn(window, 'matchMedia')
      .mockImplementation((query: string): MediaQueryList => ({
        addEventListener: (
          _event: string,
          listener: EventListenerOrEventListenerObject,
        ) => {
          if (typeof listener === 'function') {
            listeners.add(listener as () => void);
          }
        },
        addListener: vi.fn(),
        dispatchEvent: vi.fn(() => false),
        get matches() {
          return prefersDark;
        },
        media: query,
        onchange: null,
        removeEventListener: (
          _event: string,
          listener: EventListenerOrEventListenerObject,
        ) => {
          if (typeof listener === 'function') {
            listeners.delete(listener as () => void);
          }
        },
        removeListener: vi.fn(),
      }));

    render(
      <ThemeProvider>
        <ThemeHarness />
      </ThemeProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Switch to system' }));
    expect(document.documentElement).toHaveClass('dark');

    prefersDark = false;
    act(() => {
      for (const listener of listeners) {
        listener();
      }
    });
    expect(document.documentElement).toHaveClass('light');

    matchMediaSpy.mockRestore();
  });
});

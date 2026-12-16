import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';

import { THEME_STORAGE_KEY, useTheme } from '@/hooks/use-theme';
import { defaultSettings } from '@/shared/settings';
import { useAppStore } from '@/stores/use-app-store';

import ThemeProvider from './theme-provider';

const ThemeHarness = () => {
  const { setTheme, theme } = useTheme();
  return (
    <div>
      <span data-testid="current-theme">{theme}</span>
      <button onClick={() => setTheme('dark')} type="button">
        Switch to dark
      </button>
      <button onClick={() => setTheme('light')} type="button">
        Switch to light
      </button>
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
      settings: defaultSettings,
      settingsLoaded: false,
    });
  });

  it('applies and persists theme changes when toggled by the user', async () => {
    const user = userEvent.setup();

    render(
      <ThemeProvider defaultTheme="light" storageKey={THEME_STORAGE_KEY}>
        <ThemeHarness />
      </ThemeProvider>,
    );

    expect(screen.getByTestId('current-theme')).toHaveTextContent('light');
    expect(document.documentElement).toHaveClass('light');

    await user.click(screen.getByRole('button', { name: 'Switch to dark' }));

    expect(screen.getByTestId('current-theme')).toHaveTextContent('dark');
    expect(document.documentElement).toHaveClass('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
  });
});

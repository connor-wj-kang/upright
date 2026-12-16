import { createContext, useContext } from 'react';

import { type Theme, themeSchema } from '@/shared/settings';

export type { Theme };

export const THEME_STORAGE_KEY = 'vite-ui-theme';

export type ThemeProviderState = {
  setTheme: (theme: Theme) => void;
  theme: Theme;
};

export const ThemeProviderContext = createContext<
  ThemeProviderState | undefined
>(undefined);

export const getStoredTheme = (
  storageKey: string,
  defaultTheme: Theme,
): Theme => {
  try {
    const parsed = themeSchema.safeParse(
      window.localStorage.getItem(storageKey),
    );
    return parsed.success ? parsed.data : defaultTheme;
  } catch {
    return defaultTheme;
  }
};

export const persistThemeToStorage = (
  storageKey: string,
  theme: Theme,
): void => {
  try {
    window.localStorage.setItem(storageKey, theme);
  } catch {
    // WHY: Ignore storage write errors in restricted environments.
  }
};

export const useTheme = (): ThemeProviderState => {
  const context = useContext(ThemeProviderContext);

  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }

  return context;
};

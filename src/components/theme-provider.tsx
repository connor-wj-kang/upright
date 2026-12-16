import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
  getStoredTheme,
  persistThemeToStorage,
  type Theme,
  THEME_STORAGE_KEY,
  ThemeProviderContext,
  type ThemeProviderState,
} from '@/hooks/use-theme';
import { useAppStore } from '@/stores/use-app-store';

type ThemeProviderProps = {
  children: ReactNode;
  defaultTheme?: Theme;
  storageKey?: string;
};

const ThemeProvider = ({
  children,
  defaultTheme = 'system',
  storageKey = THEME_STORAGE_KEY,
}: ThemeProviderProps) => {
  const storeTheme = useAppStore((state) => state.settings.theme);
  const settingsLoaded = useAppStore((state) => state.settingsLoaded);
  const setStoreTheme = useAppStore((state) => state.setTheme);
  const [fallbackTheme, setFallbackTheme] = useState<Theme>(() =>
    getStoredTheme(storageKey, defaultTheme),
  );

  const theme = settingsLoaded ? storeTheme : fallbackTheme;

  useEffect(() => {
    if (settingsLoaded) {
      persistThemeToStorage(storageKey, storeTheme);
    }
  }, [settingsLoaded, storageKey, storeTheme]);

  useEffect(() => {
    const root = window.document.documentElement;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

    const applyTheme = () => {
      root.classList.remove('light', 'dark');

      if (theme === 'system') {
        const systemTheme = mediaQuery.matches ? 'dark' : 'light';
        root.classList.add(systemTheme);
        return;
      }

      root.classList.add(theme);
    };

    applyTheme();

    if (theme === 'system') {
      mediaQuery.addEventListener('change', applyTheme);
      return () => mediaQuery.removeEventListener('change', applyTheme);
    }

    return undefined;
  }, [theme]);

  const setTheme = useCallback(
    (nextTheme: Theme) => {
      persistThemeToStorage(storageKey, nextTheme);
      setFallbackTheme(nextTheme);
      void setStoreTheme(nextTheme);
    },
    [setStoreTheme, storageKey],
  );

  const value = useMemo<ThemeProviderState>(
    () => ({
      setTheme,
      theme,
    }),
    [setTheme, theme],
  );

  return (
    <ThemeProviderContext.Provider value={value}>
      {children}
    </ThemeProviderContext.Provider>
  );
};

export default ThemeProvider;

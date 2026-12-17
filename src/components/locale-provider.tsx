import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
  type AppLocale,
  getStoredLocale,
  LocaleProviderContext,
  type LocaleProviderState,
  syncParaglideLocale,
  type TranslateFn,
} from '@/hooks/use-locale';
import { m } from '@/paraglide/messages';
import {
  baseLocale,
  getTextDirection,
  locales,
  type LocalizedString,
} from '@/paraglide/runtime';
import { useAppStore } from '@/stores/use-app-store';

type LocaleProviderProps = {
  children: ReactNode;
  defaultLocale?: AppLocale;
};

const LocaleProvider = ({
  children,
  defaultLocale = baseLocale,
}: LocaleProviderProps) => {
  const storeLocale = useAppStore((state) => state.settings.locale);
  const settingsLoaded = useAppStore((state) => state.settingsLoaded);
  const setStoreLocale = useAppStore((state) => state.setLocale);
  const [fallbackLocale, setFallbackLocale] = useState<AppLocale>(() => {
    const initialLocale = getStoredLocale(defaultLocale);
    syncParaglideLocale(initialLocale);
    return initialLocale;
  });

  const locale = settingsLoaded ? storeLocale : fallbackLocale;

  useEffect(() => {
    syncParaglideLocale(locale);
    const root = window.document.documentElement;
    root.lang = locale;
    root.dir = getTextDirection(locale);
    window.document.title = m.app_title(undefined, { locale });
  }, [locale]);

  const setLocale = useCallback(
    (nextLocale: AppLocale) => {
      syncParaglideLocale(nextLocale);
      setFallbackLocale(nextLocale);
      void setStoreLocale(nextLocale);
    },
    [setStoreLocale],
  );

  const t = useCallback<TranslateFn>(
    <TInputs,>(
      message: (
        inputs: TInputs,
        options?: { locale?: AppLocale },
      ) => LocalizedString,
      inputs?: TInputs,
    ) => message(inputs as TInputs, { locale }),
    [locale],
  );

  const value = useMemo<LocaleProviderState>(
    () => ({
      locale,
      locales,
      setLocale,
      t,
    }),
    [locale, setLocale, t],
  );

  return (
    <LocaleProviderContext.Provider value={value}>
      {children}
    </LocaleProviderContext.Provider>
  );
};

export default LocaleProvider;

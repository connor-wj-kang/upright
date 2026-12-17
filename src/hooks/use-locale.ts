import { createContext, useContext } from 'react';

import {
  baseLocale,
  type Locale,
  type LocalizedString,
  localStorageKey,
  setLocale as setParaglideLocale,
} from '@/paraglide/runtime';
import { type AppLocale, localeSchema } from '@/shared/settings';

export type { AppLocale };

export const LOCALE_STORAGE_KEY = localStorageKey;

export const LOCALE_LABELS: Record<AppLocale, string> = {
  en: 'English',
  'zh-CN': '简体中文',
};

export type LocaleProviderState = {
  locale: AppLocale;
  locales: readonly AppLocale[];
  setLocale: (locale: AppLocale) => void;
  t: TranslateFn;
};

export type TranslateFn = {
  (
    message: (
      inputs?: Record<string, never>,
      options?: { locale?: AppLocale },
    ) => LocalizedString,
  ): LocalizedString;
  <TInputs>(
    message: (
      inputs: TInputs,
      options?: { locale?: AppLocale },
    ) => LocalizedString,
    inputs: TInputs,
  ): LocalizedString;
};

export const LocaleProviderContext = createContext<
  LocaleProviderState | undefined
>(undefined);

export const getStoredLocale = (
  defaultLocale: AppLocale = baseLocale,
): AppLocale => {
  try {
    const parsed = localeSchema.safeParse(
      window.localStorage.getItem(LOCALE_STORAGE_KEY),
    );
    return parsed.success ? parsed.data : defaultLocale;
  } catch {
    return defaultLocale;
  }
};

export const syncParaglideLocale = (locale: AppLocale & Locale): void => {
  void setParaglideLocale(locale, { reload: false });
};

export const useLocale = (): LocaleProviderState => {
  const context = useContext(LocaleProviderContext);

  if (context === undefined) {
    throw new Error('useLocale must be used within a LocaleProvider');
  }

  return context;
};

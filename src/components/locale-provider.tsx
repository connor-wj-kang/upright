import { type ReactNode, useEffect } from 'react';

import { m } from '@/paraglide/messages';
import { getTextDirection } from '@/paraglide/runtime';
import { syncParaglideLocale, useAppStore } from '@/stores/use-app-store';

type LocaleProviderProps = {
  children: ReactNode;
};

const LocaleProvider = ({ children }: LocaleProviderProps) => {
  const locale = useAppStore((state) => state.settings.locale);

  useEffect(() => {
    syncParaglideLocale(locale);
    const root = window.document.documentElement;
    root.lang = locale;
    root.dir = getTextDirection(locale);
    window.document.title = m.app_title(undefined, { locale });
  }, [locale]);

  return children;
};

export default LocaleProvider;

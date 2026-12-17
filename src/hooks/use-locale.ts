import { locales, type LocalizedString } from '@/paraglide/runtime';
import { type AppLocale } from '@/shared/settings';
import { useAppStore } from '@/stores/use-app-store';

type TranslateFn = {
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

export const useLocale = () => {
  const locale = useAppStore((state) => state.settings.locale);
  const setLocale = useAppStore((state) => state.setLocale);

  const t: TranslateFn = <TInputs>(
    message: (
      inputs: TInputs,
      options?: { locale?: AppLocale },
    ) => LocalizedString,
    inputs?: TInputs,
  ) => message(inputs as TInputs, { locale });

  return {
    locale,
    locales,
    setLocale,
    t,
  };
};

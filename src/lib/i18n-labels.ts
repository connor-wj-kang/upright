import { m } from '@/paraglide/messages';
import {
  type AppLocale,
  DISPLAY_NAME_MAX_LENGTH,
  SETTINGS_VALIDATION_ERRORS,
  type Theme,
} from '@/shared/settings';

export const LOCALE_LABELS: Record<AppLocale, string> = {
  en: 'English',
  'zh-CN': '简体中文',
};

export const getThemeLabel = (theme: Theme, locale: AppLocale): string => {
  const options = { locale };
  switch (theme) {
    case 'dark':
      return m.theme_dark(undefined, options);
    case 'light':
      return m.theme_light(undefined, options);
    case 'system':
      return m.theme_system(undefined, options);
  }
};

export const localizeFieldErrors = (
  errors: readonly (undefined | { message?: string })[],
  format: (message: string) => string,
) =>
  errors.map((issue) =>
    issue?.message ? { message: format(issue.message) } : undefined,
  );

export const formatSettingsValidationError = (
  message: string,
  locale: AppLocale,
): string => {
  const options = { locale };
  switch (message) {
    case SETTINGS_VALIDATION_ERRORS.displayNameRequired:
      return m.settings_validation_display_name_required(undefined, options);
    case SETTINGS_VALIDATION_ERRORS.displayNameTooLong:
      return m.settings_validation_display_name_too_long(
        { max: DISPLAY_NAME_MAX_LENGTH },
        options,
      );
    default:
      return message;
  }
};

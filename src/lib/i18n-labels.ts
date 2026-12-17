import { m } from '@/paraglide/messages';
import {
  DISPLAY_NAME_MAX_LENGTH,
  SETTINGS_VALIDATION_ERRORS,
  type Theme,
} from '@/shared/settings';

export const getThemeLabel = (theme: Theme): string => {
  switch (theme) {
    case 'dark':
      return m.theme_dark();
    case 'light':
      return m.theme_light();
    case 'system':
      return m.theme_system();
  }
};

export const formatSettingsValidationError = (message: string): string => {
  switch (message) {
    case SETTINGS_VALIDATION_ERRORS.displayNameRequired:
      return m.settings_validation_display_name_required();
    case SETTINGS_VALIDATION_ERRORS.displayNameTooLong:
      return m.settings_validation_display_name_too_long({
        max: DISPLAY_NAME_MAX_LENGTH,
      });
    default:
      return message;
  }
};

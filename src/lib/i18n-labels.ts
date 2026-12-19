import type { CameraPermissionStatus } from '@/shared/ipc';

import {
  POSTURE_ERROR_CODES,
  type PostureState,
  type PostureViolationReason,
} from '@/lib/posture';
import { m } from '@/paraglide/messages';
import {
  type AppLocale,
  BREAK_INTERVAL_MAX_MINUTES,
  BREAK_INTERVAL_MIN_MINUTES,
  CAMERA_DEVICE_ID_MAX_LENGTH,
  DAILY_UPRIGHT_GOAL_MAX_MINUTES,
  DAILY_UPRIGHT_GOAL_MIN_MINUTES,
  DISPLAY_NAME_MAX_LENGTH,
  GRACE_PERIOD_MAX_SECONDS,
  GRACE_PERIOD_MIN_SECONDS,
  type HistoryRetentionDays,
  type PostureSensitivity,
  REMINDER_COOLDOWN_MAX_SECONDS,
  REMINDER_COOLDOWN_MIN_SECONDS,
  type ReminderDelivery,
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

export const getPostureSensitivityLabel = (
  sensitivity: PostureSensitivity,
  locale: AppLocale,
): string => {
  const options = { locale };
  switch (sensitivity) {
    case 'balanced':
      return m.sensitivity_balanced(undefined, options);
    case 'relaxed':
      return m.sensitivity_relaxed(undefined, options);
    case 'strict':
      return m.sensitivity_strict(undefined, options);
  }
};

export const getReminderDeliveryLabel = (
  delivery: ReminderDelivery,
  locale: AppLocale,
): string => {
  const options = { locale };
  switch (delivery) {
    case 'both':
      return m.reminders_delivery_both_title(undefined, options);
    case 'chime':
      return m.reminders_delivery_chime_title(undefined, options);
    case 'glow':
      return m.reminders_delivery_glow_title(undefined, options);
    case 'notification':
      return m.reminders_delivery_notification_title(undefined, options);
  }
};

export const getHistoryRetentionLabel = (
  days: HistoryRetentionDays,
  locale: AppLocale,
): string => {
  const options = { locale };
  switch (days) {
    case 30:
      return m.privacy_retention_30(undefined, options);
    case 90:
      return m.privacy_retention_90(undefined, options);
    case 365:
      return m.privacy_retention_365(undefined, options);
  }
};

export const getCameraPermissionLabel = (
  status: CameraPermissionStatus,
  locale: AppLocale,
): string => {
  const options = { locale };
  switch (status) {
    case 'denied':
      return m.privacy_permission_denied(undefined, options);
    case 'granted':
      return m.privacy_permission_granted(undefined, options);
    case 'not-determined':
      return m.privacy_permission_not_determined(undefined, options);
    case 'restricted':
      return m.privacy_permission_restricted(undefined, options);
    case 'unknown':
      return m.privacy_permission_unknown(undefined, options);
  }
};

export const getPostureStateLabel = (
  state: PostureState,
  locale: AppLocale,
): string => {
  const options = { locale };
  switch (state) {
    case 'bad':
      return m.posture_state_bad(undefined, options);
    case 'calibrating':
      return m.posture_state_calibrating(undefined, options);
    case 'error':
      return m.posture_state_error(undefined, options);
    case 'good':
      return m.posture_state_good(undefined, options);
    case 'idle':
      return m.posture_state_idle(undefined, options);
    case 'initializing':
      return m.posture_state_initializing(undefined, options);
    case 'stopped':
      return m.posture_state_stopped(undefined, options);
    case 'uncalibrated':
      return m.posture_state_uncalibrated(undefined, options);
    case 'warning':
      return m.posture_state_warning(undefined, options);
  }
};

export const getPostureViolationLabel = (
  reason: PostureViolationReason,
  locale: AppLocale,
): string => {
  const options = { locale };
  switch (reason) {
    case 'forward-head':
      return m.posture_violation_forward_head(undefined, options);
    case 'head-tilt':
      return m.posture_violation_head_tilt(undefined, options);
    case 'shoulder-tilt':
      return m.posture_violation_shoulder_tilt(undefined, options);
    case 'slouch':
      return m.posture_violation_slouch(undefined, options);
  }
};

export const formatPostureError = (
  errorCodeOrMessage: string,
  locale: AppLocale,
): string => {
  const options = { locale };
  switch (errorCodeOrMessage) {
    case POSTURE_ERROR_CODES.cameraDisconnected:
      return m.posture_error_camera_disconnected(undefined, options);
    case POSTURE_ERROR_CODES.cameraNotFound:
      return m.posture_error_camera_not_found(undefined, options);
    case POSTURE_ERROR_CODES.cameraPermissionDenied:
      return m.posture_error_camera_permission_denied(undefined, options);
    case POSTURE_ERROR_CODES.cameraPermissionRestricted:
      return m.posture_error_camera_permission_restricted(undefined, options);
    case POSTURE_ERROR_CODES.cameraUnavailable:
      return m.posture_error_camera_unavailable(undefined, options);
    case POSTURE_ERROR_CODES.landmarkerInitFailed:
      return m.posture_error_landmarker_init_failed(undefined, options);
    case POSTURE_ERROR_CODES.landmarkerRuntimeFailed:
      return m.posture_error_landmarker_runtime_failed(undefined, options);
    default:
      return errorCodeOrMessage;
  }
};

export const formatPostureNotification = (
  payload: {
    isReminder: boolean;
    reasons: readonly PostureViolationReason[];
  },
  locale: AppLocale,
): { body: string; title: string } => {
  const options = { locale };
  const title = payload.isReminder
    ? m.posture_notification_reminder_title(undefined, options)
    : m.posture_notification_title(undefined, options);

  if (payload.reasons.length === 0) {
    return {
      body: m.posture_notification_body_generic(undefined, options),
      title,
    };
  }

  const separator = locale === 'zh-CN' ? '、' : ', ';
  const reasons = payload.reasons
    .map((reason) => getPostureViolationLabel(reason, locale))
    .join(separator);

  return {
    body: m.posture_notification_body({ reasons }, options),
    title,
  };
};

export const formatDuration = (
  durationMs: number,
  locale: AppLocale,
): string => {
  const options = { locale };
  const totalSeconds = Math.max(0, Math.round(durationMs / 1000));
  if (totalSeconds < 60) {
    return m.duration_seconds({ seconds: totalSeconds }, options);
  }
  const totalMinutes = Math.floor(totalSeconds / 60);
  if (totalMinutes < 60) {
    return m.duration_minutes_seconds(
      { minutes: totalMinutes, seconds: totalSeconds % 60 },
      options,
    );
  }
  const hours = Math.floor(totalMinutes / 60);
  return m.duration_hours_minutes(
    { hours, minutes: totalMinutes % 60 },
    options,
  );
};

export const localizeFieldErrors = (
  errors: readonly (undefined | { message?: string })[],
  format: (message: string) => string,
) =>
  errors.map((issue) =>
    issue?.message ? { message: format(issue.message) } : undefined,
  );

type SettingsNumericField =
  | 'breakIntervalMinutes'
  | 'dailyUprightGoalMinutes'
  | 'gracePeriodSeconds'
  | 'reminderCooldownSeconds';

export const formatSettingsValidationError = (
  message: string,
  locale: AppLocale,
  numericField?: SettingsNumericField,
): string => {
  const options = { locale };
  switch (message) {
    case SETTINGS_VALIDATION_ERRORS.breakIntervalOutOfRange:
      return m.settings_validation_break_interval_range(
        { max: BREAK_INTERVAL_MAX_MINUTES, min: BREAK_INTERVAL_MIN_MINUTES },
        options,
      );
    case SETTINGS_VALIDATION_ERRORS.cameraDeviceIdTooLong:
      return m.settings_validation_camera_device_id_too_long(
        { max: CAMERA_DEVICE_ID_MAX_LENGTH },
        options,
      );
    case SETTINGS_VALIDATION_ERRORS.dailyUprightGoalOutOfRange:
      return m.settings_validation_daily_goal_range(
        {
          max: DAILY_UPRIGHT_GOAL_MAX_MINUTES,
          min: DAILY_UPRIGHT_GOAL_MIN_MINUTES,
        },
        options,
      );
    case SETTINGS_VALIDATION_ERRORS.displayNameRequired:
      return m.settings_validation_display_name_required(undefined, options);
    case SETTINGS_VALIDATION_ERRORS.displayNameTooLong:
      return m.settings_validation_display_name_too_long(
        { max: DISPLAY_NAME_MAX_LENGTH },
        options,
      );
    case SETTINGS_VALIDATION_ERRORS.gracePeriodOutOfRange:
      return m.settings_validation_grace_period_range(
        { max: GRACE_PERIOD_MAX_SECONDS, min: GRACE_PERIOD_MIN_SECONDS },
        options,
      );
    case SETTINGS_VALIDATION_ERRORS.reminderCooldownOutOfRange:
      return m.settings_validation_reminder_cooldown_range(
        {
          max: REMINDER_COOLDOWN_MAX_SECONDS,
          min: REMINDER_COOLDOWN_MIN_SECONDS,
        },
        options,
      );
    default:
      if (numericField === 'breakIntervalMinutes') {
        return m.settings_validation_break_interval_range(
          { max: BREAK_INTERVAL_MAX_MINUTES, min: BREAK_INTERVAL_MIN_MINUTES },
          options,
        );
      }
      if (numericField === 'dailyUprightGoalMinutes') {
        return m.settings_validation_daily_goal_range(
          {
            max: DAILY_UPRIGHT_GOAL_MAX_MINUTES,
            min: DAILY_UPRIGHT_GOAL_MIN_MINUTES,
          },
          options,
        );
      }
      if (numericField === 'gracePeriodSeconds') {
        return m.settings_validation_grace_period_range(
          { max: GRACE_PERIOD_MAX_SECONDS, min: GRACE_PERIOD_MIN_SECONDS },
          options,
        );
      }
      if (numericField === 'reminderCooldownSeconds') {
        return m.settings_validation_reminder_cooldown_range(
          {
            max: REMINDER_COOLDOWN_MAX_SECONDS,
            min: REMINDER_COOLDOWN_MIN_SECONDS,
          },
          options,
        );
      }
      return message;
  }
};

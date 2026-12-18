import { useForm } from '@tanstack/react-form';
import { createFileRoute } from '@tanstack/react-router';
import { AlertCircleIcon, CheckCircle2Icon } from 'lucide-react';
import { useEffect, useState } from 'react';

import AccountSettingsSection from '@/components/account-settings-section';
import {
  fromCameraSelectValue,
  toCameraSelectItems,
  toCameraSelectValue,
} from '@/components/posture/posture-status-styles';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { useLocale } from '@/hooks/use-locale';
import {
  formatSettingsValidationError,
  getPostureSensitivityLabel,
  getThemeLabel,
  LOCALE_LABELS,
  localizeFieldErrors,
} from '@/lib/i18n-labels';
import { m } from '@/paraglide/messages';
import {
  type AppLocale,
  type AppSettings,
  GRACE_PERIOD_MAX_SECONDS,
  GRACE_PERIOD_MIN_SECONDS,
  type PostureSensitivity,
  postureSensitivitySchema,
  REMINDER_COOLDOWN_MAX_SECONDS,
  REMINDER_COOLDOWN_MIN_SECONDS,
  settingsSchema,
  SUPPORTED_POSTURE_SENSITIVITIES,
  SUPPORTED_THEMES,
  type Theme,
} from '@/shared/settings';
import { useAppStore } from '@/stores/use-app-store';
import { usePostureStore } from '@/stores/use-posture-store';

const parseNumberInput = (raw: string): number =>
  raw.trim().length === 0 ? Number.NaN : Number(raw);

const SettingsPage = () => {
  const { locale, locales, t } = useLocale();
  const settings = useAppStore((state) => state.settings);
  const saveSettings = useAppStore((state) => state.saveSettings);
  const availableCameras = usePostureStore((state) => state.availableCameras);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState(false);

  const clearStatus = () => {
    setSaveError(false);
    setSaved(false);
  };

  const sensitivityItems: Array<{ label: string; value: PostureSensitivity }> =
    SUPPORTED_POSTURE_SENSITIVITIES.map((value) => ({
      label: getPostureSensitivityLabel(value, locale),
      value,
    }));

  const cameraItems = toCameraSelectItems(
    availableCameras,
    t(m.monitor_camera_system_default),
  );

  const localeItems: Array<{ label: string; value: AppLocale }> = locales.map(
    (value) => ({
      label: LOCALE_LABELS[value],
      value,
    }),
  );

  const themeItems: Array<{ label: string; value: Theme }> =
    SUPPORTED_THEMES.map((value) => ({
      label: getThemeLabel(value, locale),
      value,
    }));

  const form = useForm({
    defaultValues: settings satisfies AppSettings,
    onSubmit: async ({ value }) => {
      clearStatus();
      try {
        const persisted = await saveSettings(settingsSchema.parse(value));
        form.reset(persisted);
        setSaved(true);
      } catch (cause) {
        console.error('Failed to save settings:', cause);
        setSaveError(true);
      }
    },
    validators: {
      onChange: settingsSchema,
    },
  });

  useEffect(() => {
    if (form.getFieldValue('theme') !== settings.theme) {
      form.setFieldValue('theme', settings.theme);
    }
  }, [form, settings.theme]);

  useEffect(() => {
    if (form.getFieldValue('locale') !== settings.locale) {
      form.setFieldValue('locale', settings.locale);
    }
  }, [form, settings.locale]);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">{t(m.settings_title)}</CardTitle>
          <CardDescription className="max-w-prose">
            {t(m.settings_description)}
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form
            className="flex flex-col gap-6"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              event.stopPropagation();
              void form.handleSubmit();
            }}
          >
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <h2 className="font-heading text-base font-medium text-foreground">
                  {t(m.settings_section_posture_title)}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {t(m.settings_section_posture_description)}
                </p>
              </div>

              <FieldGroup className="gap-5">
                <form.Field name="postureSensitivity">
                  {(field) => (
                    <Field>
                      <FieldLabel htmlFor={field.name}>
                        {t(m.settings_sensitivity_label)}
                      </FieldLabel>
                      <Select
                        items={sensitivityItems}
                        onValueChange={(value) => {
                          const parsed =
                            postureSensitivitySchema.safeParse(value);
                          if (parsed.success) {
                            clearStatus();
                            field.handleChange(parsed.data);
                          }
                        }}
                        value={field.state.value}
                      >
                        <SelectTrigger
                          className="w-full"
                          id={field.name}
                          onBlur={field.handleBlur}
                        >
                          <SelectValue
                            placeholder={t(m.settings_sensitivity_placeholder)}
                          />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            {sensitivityItems.map((item) => (
                              <SelectItem key={item.value} value={item.value}>
                                {item.label}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                      <FieldDescription className="text-xs">
                        {t(m.settings_sensitivity_description)}
                      </FieldDescription>
                    </Field>
                  )}
                </form.Field>

                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <form.Field name="gracePeriodSeconds">
                    {(field) => {
                      const isInvalid =
                        field.state.meta.isTouched && !field.state.meta.isValid;
                      const errorId = `${field.name}-error`;
                      return (
                        <Field data-invalid={isInvalid}>
                          <FieldLabel htmlFor={field.name}>
                            {t(m.settings_grace_period_label)}
                          </FieldLabel>
                          <Input
                            aria-describedby={isInvalid ? errorId : undefined}
                            aria-invalid={isInvalid}
                            className="tabular-nums"
                            id={field.name}
                            max={GRACE_PERIOD_MAX_SECONDS}
                            min={GRACE_PERIOD_MIN_SECONDS}
                            name={field.name}
                            onBlur={field.handleBlur}
                            onChange={(event) => {
                              clearStatus();
                              field.handleChange(
                                parseNumberInput(event.target.value),
                              );
                            }}
                            step={1}
                            type="number"
                            value={
                              Number.isFinite(field.state.value)
                                ? String(field.state.value)
                                : ''
                            }
                          />
                          {isInvalid ? (
                            <FieldError
                              errors={localizeFieldErrors(
                                field.state.meta.errors,
                                (message) =>
                                  formatSettingsValidationError(
                                    message,
                                    locale,
                                    'gracePeriodSeconds',
                                  ),
                              )}
                              id={errorId}
                            />
                          ) : (
                            <FieldDescription className="text-xs">
                              {t(m.settings_grace_period_description, {
                                max: GRACE_PERIOD_MAX_SECONDS,
                                min: GRACE_PERIOD_MIN_SECONDS,
                              })}
                            </FieldDescription>
                          )}
                        </Field>
                      );
                    }}
                  </form.Field>

                  <form.Field name="reminderCooldownSeconds">
                    {(field) => {
                      const isInvalid =
                        field.state.meta.isTouched && !field.state.meta.isValid;
                      const errorId = `${field.name}-error`;
                      return (
                        <Field data-invalid={isInvalid}>
                          <FieldLabel htmlFor={field.name}>
                            {t(m.settings_reminder_cooldown_label)}
                          </FieldLabel>
                          <Input
                            aria-describedby={isInvalid ? errorId : undefined}
                            aria-invalid={isInvalid}
                            className="tabular-nums"
                            id={field.name}
                            max={REMINDER_COOLDOWN_MAX_SECONDS}
                            min={REMINDER_COOLDOWN_MIN_SECONDS}
                            name={field.name}
                            onBlur={field.handleBlur}
                            onChange={(event) => {
                              clearStatus();
                              field.handleChange(
                                parseNumberInput(event.target.value),
                              );
                            }}
                            step={1}
                            type="number"
                            value={
                              Number.isFinite(field.state.value)
                                ? String(field.state.value)
                                : ''
                            }
                          />
                          {isInvalid ? (
                            <FieldError
                              errors={localizeFieldErrors(
                                field.state.meta.errors,
                                (message) =>
                                  formatSettingsValidationError(
                                    message,
                                    locale,
                                    'reminderCooldownSeconds',
                                  ),
                              )}
                              id={errorId}
                            />
                          ) : (
                            <FieldDescription className="text-xs">
                              {t(m.settings_reminder_cooldown_description, {
                                max: REMINDER_COOLDOWN_MAX_SECONDS,
                                min: REMINDER_COOLDOWN_MIN_SECONDS,
                              })}
                            </FieldDescription>
                          )}
                        </Field>
                      );
                    }}
                  </form.Field>
                </div>

                <form.Field name="cameraDeviceId">
                  {(field) => (
                    <Field>
                      <FieldLabel htmlFor={field.name}>
                        {t(m.settings_camera_label)}
                      </FieldLabel>
                      <Select
                        items={cameraItems}
                        onValueChange={(value) => {
                          if (value) {
                            clearStatus();
                            field.handleChange(fromCameraSelectValue(value));
                          }
                        }}
                        value={toCameraSelectValue(field.state.value)}
                      >
                        <SelectTrigger
                          className="w-full *:data-[slot=select-value]:block *:data-[slot=select-value]:min-w-0 *:data-[slot=select-value]:truncate"
                          id={field.name}
                          onBlur={field.handleBlur}
                        >
                          <SelectValue
                            className="block min-w-0 truncate"
                            placeholder={t(m.settings_camera_placeholder)}
                          />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            {cameraItems.map((item) => (
                              <SelectItem key={item.value} value={item.value}>
                                {item.label}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                      <FieldDescription className="text-xs">
                        {t(m.settings_camera_description)}
                      </FieldDescription>
                    </Field>
                  )}
                </form.Field>

                <form.Field name="notificationsEnabled">
                  {(field) => (
                    <Field
                      className="justify-between rounded-2xl border border-border bg-background px-4 py-3"
                      orientation="horizontal"
                    >
                      <FieldContent>
                        <FieldLabel htmlFor={field.name}>
                          {t(m.settings_notifications_label)}
                        </FieldLabel>
                        <FieldDescription className="text-xs">
                          {t(m.settings_notifications_description)}
                        </FieldDescription>
                      </FieldContent>
                      <Switch
                        checked={field.state.value}
                        id={field.name}
                        name={field.name}
                        onBlur={field.handleBlur}
                        onCheckedChange={(checked) => {
                          clearStatus();
                          field.handleChange(checked);
                        }}
                      />
                    </Field>
                  )}
                </form.Field>
              </FieldGroup>
            </div>

            <Separator />

            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <h2 className="font-heading text-base font-medium text-foreground">
                  {t(m.settings_section_general_title)}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {t(m.settings_section_general_description)}
                </p>
              </div>

              <FieldGroup className="gap-5">
                <form.Field name="displayName">
                  {(field) => {
                    const isInvalid =
                      field.state.meta.isTouched && !field.state.meta.isValid;
                    const errorId = `${field.name}-error`;
                    return (
                      <Field data-invalid={isInvalid}>
                        <FieldLabel htmlFor={field.name}>
                          {t(m.settings_display_name_label)}
                        </FieldLabel>
                        <Input
                          aria-describedby={isInvalid ? errorId : undefined}
                          aria-invalid={isInvalid}
                          id={field.name}
                          name={field.name}
                          onBlur={field.handleBlur}
                          onChange={(event) => {
                            clearStatus();
                            field.handleChange(event.target.value);
                          }}
                          value={field.state.value}
                        />
                        {isInvalid ? (
                          <FieldError
                            errors={localizeFieldErrors(
                              field.state.meta.errors,
                              (message) =>
                                formatSettingsValidationError(message, locale),
                            )}
                            id={errorId}
                          />
                        ) : null}
                      </Field>
                    );
                  }}
                </form.Field>

                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <form.Field name="locale">
                    {(field) => (
                      <Field>
                        <FieldLabel htmlFor={field.name}>
                          {t(m.settings_language_label)}
                        </FieldLabel>
                        <Select
                          items={localeItems}
                          onValueChange={(value) => {
                            if (value) {
                              clearStatus();
                              field.handleChange(value);
                            }
                          }}
                          value={field.state.value}
                        >
                          <SelectTrigger
                            className="w-full"
                            id={field.name}
                            onBlur={field.handleBlur}
                          >
                            <SelectValue
                              placeholder={t(m.settings_language_placeholder)}
                            />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              {localeItems.map((item) => (
                                <SelectItem key={item.value} value={item.value}>
                                  {item.label}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </Field>
                    )}
                  </form.Field>

                  <form.Field name="theme">
                    {(field) => (
                      <Field>
                        <FieldLabel htmlFor={field.name}>
                          {t(m.settings_theme_label)}
                        </FieldLabel>
                        <Select
                          items={themeItems}
                          onValueChange={(value) => {
                            if (value) {
                              clearStatus();
                              field.handleChange(value);
                            }
                          }}
                          value={field.state.value}
                        >
                          <SelectTrigger
                            className="w-full"
                            id={field.name}
                            onBlur={field.handleBlur}
                          >
                            <SelectValue
                              placeholder={t(m.settings_theme_placeholder)}
                            />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              {themeItems.map((item) => (
                                <SelectItem key={item.value} value={item.value}>
                                  {item.label}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </Field>
                    )}
                  </form.Field>
                </div>
              </FieldGroup>
            </div>

            {saveError ? (
              <Alert variant="destructive">
                <AlertCircleIcon />
                <AlertDescription>{t(m.settings_save_error)}</AlertDescription>
              </Alert>
            ) : null}

            <form.Subscribe
              selector={(state) => [state.canSubmit, state.isSubmitting]}
            >
              {([canSubmit, isSubmitting]) => (
                <div className="flex items-center gap-3 pt-1">
                  <Button disabled={!canSubmit || isSubmitting} type="submit">
                    {isSubmitting ? <Spinner data-icon="inline-start" /> : null}
                    {isSubmitting ? t(m.settings_saving) : t(m.settings_save)}
                  </Button>
                  {saved ? (
                    <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                      <CheckCircle2Icon className="size-4 text-primary" />
                      {t(m.settings_saved)}
                    </p>
                  ) : null}
                </div>
              )}
            </form.Subscribe>
          </form>
        </CardContent>
      </Card>

      <AccountSettingsSection />
    </div>
  );
};

export const Route = createFileRoute('/settings')({
  component: SettingsPage,
});

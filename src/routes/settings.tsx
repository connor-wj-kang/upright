import { useForm } from '@tanstack/react-form';
import { createFileRoute } from '@tanstack/react-router';
import { AlertCircleIcon, CheckCircle2Icon } from 'lucide-react';
import { useEffect, useState } from 'react';

import PasswordSettingsCard from '@/components/password-settings-card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Field,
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
import { Spinner } from '@/components/ui/spinner';
import { useLocale } from '@/hooks/use-locale';
import {
  formatSettingsValidationError,
  getThemeLabel,
  LOCALE_LABELS,
  localizeFieldErrors,
} from '@/lib/i18n-labels';
import { m } from '@/paraglide/messages';
import {
  type AppLocale,
  type AppSettings,
  settingsSchema,
  SUPPORTED_THEMES,
  type Theme,
} from '@/shared/settings';
import { useAppStore } from '@/stores/use-app-store';

const SettingsPage = () => {
  const { locale, locales, t } = useLocale();
  const settings = useAppStore((state) => state.settings);
  const saveSettings = useAppStore((state) => state.saveSettings);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState(false);

  const clearStatus = () => {
    setSaveError(false);
    setSaved(false);
  };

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
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">{t(m.settings_title)}</CardTitle>
          <CardDescription>{t(m.settings_description)}</CardDescription>
        </CardHeader>

        <CardContent>
          <form
            className="flex flex-col gap-5"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              event.stopPropagation();
              void form.handleSubmit();
            }}
          >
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

              <form.Field name="notificationsEnabled">
                {(field) => (
                  <Field orientation="horizontal">
                    <Checkbox
                      checked={field.state.value}
                      id={field.name}
                      name={field.name}
                      onBlur={field.handleBlur}
                      onCheckedChange={(checked) => {
                        clearStatus();
                        field.handleChange(checked);
                      }}
                    />
                    <FieldLabel htmlFor={field.name}>
                      {t(m.settings_notifications_label)}
                    </FieldLabel>
                  </Field>
                )}
              </form.Field>
            </FieldGroup>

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

      <PasswordSettingsCard />
    </div>
  );
};

export const Route = createFileRoute('/settings')({
  component: SettingsPage,
});

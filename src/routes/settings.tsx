import { useForm } from '@tanstack/react-form';
import { createFileRoute } from '@tanstack/react-router';
import { CheckCircle2Icon } from 'lucide-react';
import { useEffect, useState } from 'react';

import PasswordSettingsCard from '@/components/password-settings-card';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { LOCALE_LABELS, useLocale } from '@/hooks/use-locale';
import {
  formatSettingsValidationError,
  getThemeLabel,
} from '@/lib/i18n-labels';
import { m } from '@/paraglide/messages';
import {
  type AppLocale,
  type AppSettings,
  settingsSchema,
  type Theme,
} from '@/shared/settings';
import { useAppStore } from '@/stores/use-app-store';

const THEME_VALUES: readonly Theme[] = ['system', 'light', 'dark'];

const SettingsPage = () => {
  const { locale, locales, t } = useLocale();
  const settings = useAppStore((state) => state.settings);
  const saveSettings = useAppStore((state) => state.saveSettings);
  const [saved, setSaved] = useState(false);

  const localeItems: Array<{ label: string; value: AppLocale }> = locales.map(
    (value) => ({
      label: LOCALE_LABELS[value],
      value,
    }),
  );

  const themeItems: Array<{ label: string; value: Theme }> = THEME_VALUES.map(
    (value) => ({
      label: getThemeLabel(value, locale),
      value,
    }),
  );

  const form = useForm({
    defaultValues: settings satisfies AppSettings,
    onSubmit: async ({ value }) => {
      setSaved(false);
      await saveSettings(settingsSchema.parse(value));
      setSaved(true);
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
            onSubmit={(event) => {
              event.preventDefault();
              event.stopPropagation();
              void form.handleSubmit();
            }}
          >
            <form.Field name="displayName">
              {(field) => {
                const hasErrors = field.state.meta.errors.length > 0;
                return (
                  <div className="flex flex-col gap-2">
                    <Label htmlFor={field.name}>
                      {t(m.settings_display_name_label)}
                    </Label>
                    <Input
                      aria-invalid={hasErrors}
                      id={field.name}
                      name={field.name}
                      onBlur={field.handleBlur}
                      onChange={(event) => {
                        setSaved(false);
                        field.handleChange(event.target.value);
                      }}
                      value={field.state.value}
                    />
                    {hasErrors && (
                      <p className="text-xs text-destructive">
                        {field.state.meta.errors
                          .map((error) =>
                            error?.message
                              ? formatSettingsValidationError(
                                  error.message,
                                  locale,
                                )
                              : undefined,
                          )
                          .filter(Boolean)
                          .join(', ')}
                      </p>
                    )}
                  </div>
                );
              }}
            </form.Field>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <form.Field name="locale">
                {(field) => (
                  <div className="flex flex-col gap-2">
                    <Label htmlFor={field.name}>
                      {t(m.settings_language_label)}
                    </Label>
                    <Select
                      items={localeItems}
                      onValueChange={(value) => {
                        if (value) {
                          setSaved(false);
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
                  </div>
                )}
              </form.Field>

              <form.Field name="theme">
                {(field) => (
                  <div className="flex flex-col gap-2">
                    <Label htmlFor={field.name}>
                      {t(m.settings_theme_label)}
                    </Label>
                    <Select
                      items={themeItems}
                      onValueChange={(value) => {
                        if (value) {
                          setSaved(false);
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
                  </div>
                )}
              </form.Field>
            </div>

            <form.Field name="notificationsEnabled">
              {(field) => (
                <div className="flex items-center gap-2.5">
                  <Checkbox
                    checked={field.state.value}
                    id={field.name}
                    name={field.name}
                    onBlur={field.handleBlur}
                    onCheckedChange={(checked) => {
                      setSaved(false);
                      field.handleChange(checked);
                    }}
                  />
                  <Label htmlFor={field.name}>
                    {t(m.settings_notifications_label)}
                  </Label>
                </div>
              )}
            </form.Field>

            <form.Subscribe
              selector={(state) => [state.canSubmit, state.isSubmitting]}
            >
              {([canSubmit, isSubmitting]) => (
                <div className="flex items-center gap-3 pt-1">
                  <Button disabled={!canSubmit || isSubmitting} type="submit">
                    {isSubmitting ? t(m.settings_saving) : t(m.settings_save)}
                  </Button>
                  {saved && (
                    <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                      <CheckCircle2Icon className="size-4 text-primary" />
                      {t(m.settings_saved)}
                    </p>
                  )}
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

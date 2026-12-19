import { useAuthActions } from '@convex-dev/auth/react';
import { api } from '@convex/_generated/api';
import { useForm } from '@tanstack/react-form';
import { Authenticated, useQuery } from 'convex/react';
import { AlertCircleIcon, CheckCircle2Icon, LogOutIcon } from 'lucide-react';
import { useEffect, useState } from 'react';

import AccountSettingsSection from '@/components/account-settings-section';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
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
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Spinner } from '@/components/ui/spinner';
import { useLocale } from '@/hooks/use-locale';
import { isConvexConfigured } from '@/lib/convex';
import {
  formatSettingsValidationError,
  getThemeLabel,
  LOCALE_LABELS,
  localizeFieldErrors,
} from '@/lib/i18n-labels';
import { m } from '@/paraglide/messages';
import {
  type AppLocale,
  settingsSchema,
  SUPPORTED_THEMES,
  type Theme,
} from '@/shared/settings';
import { useAppStore } from '@/stores/use-app-store';

type AccountSheetProps = {
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

const profileSettingsSchema = settingsSchema.pick({
  displayName: true,
  locale: true,
  theme: true,
});

const SignedInSessionCard = () => {
  const { t } = useLocale();
  const user = useQuery(api.users.current);
  const { signOut } = useAuthActions();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState(false);

  const handleSignOut = async () => {
    setSignOutError(false);
    setSigningOut(true);
    try {
      await signOut();
    } catch (cause) {
      console.error('Failed to sign out:', cause);
      setSignOutError(true);
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <Card size="sm">
        <CardHeader>
          <CardTitle className="text-sm">
            {user?.username
              ? t(m.account_signed_in_as, { username: user.username })
              : t(m.account_signed_in)}
          </CardTitle>
          <CardDescription>{t(m.account_cloud_section_title)}</CardDescription>
          <CardAction>
            <Button
              className="text-red-700 dark:text-destructive"
              disabled={signingOut}
              onClick={() => void handleSignOut()}
              size="sm"
              type="button"
              variant="destructive"
            >
              <LogOutIcon data-icon="inline-start" />
              {signingOut ? t(m.account_signing_out) : t(m.account_sign_out)}
            </Button>
          </CardAction>
        </CardHeader>
      </Card>
      {signOutError ? (
        <Alert variant="destructive">
          <AlertCircleIcon />
          <AlertDescription>{t(m.account_sign_out_error)}</AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
};

const AccountSheet = ({ onOpenChange, open }: AccountSheetProps) => {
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
    defaultValues: {
      displayName: settings.displayName,
      locale: settings.locale,
      theme: settings.theme,
    },
    onSubmit: async ({ value }) => {
      clearStatus();
      try {
        const nextSettings = settingsSchema.parse({
          ...useAppStore.getState().settings,
          displayName: value.displayName,
          locale: value.locale,
          theme: value.theme,
        });
        const persisted = await saveSettings(nextSettings);
        form.reset({
          displayName: persisted.displayName,
          locale: persisted.locale,
          theme: persisted.theme,
        });
        setSaved(true);
      } catch (cause) {
        console.error('Failed to save profile settings:', cause);
        setSaveError(true);
      }
    },
    validators: {
      onChange: profileSettingsSchema,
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

  useEffect(() => {
    if (open) {
      form.reset({
        displayName: settings.displayName,
        locale: settings.locale,
        theme: settings.theme,
      });
    }
  }, [form, open, settings.displayName, settings.locale, settings.theme]);

  return (
    <Sheet onOpenChange={onOpenChange} open={open}>
      <SheetContent
        className="flex w-full flex-col gap-0 p-0 sm:max-w-md"
        side="right"
      >
        <SheetHeader className="border-b border-border pb-4">
          <SheetTitle>{t(m.account_sheet_title)}</SheetTitle>
          <SheetDescription>{t(m.account_sheet_description)}</SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          <div className="flex flex-col gap-6">
            <form
              className="flex flex-col gap-5"
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                event.stopPropagation();
                void form.handleSubmit();
              }}
            >
              <div className="flex flex-col gap-0.5">
                <h3 className="font-heading text-sm font-medium text-foreground">
                  {t(m.account_profile_section_title)}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {t(m.account_profile_section_description)}
                </p>
              </div>

              <FieldGroup className="gap-4">
                <form.Field name="displayName">
                  {(field) => {
                    const isInvalid =
                      field.state.meta.isTouched && !field.state.meta.isValid;
                    const errorId = `account-${field.name}-error`;
                    return (
                      <Field data-invalid={isInvalid}>
                        <FieldLabel htmlFor={`account-${field.name}`}>
                          {t(m.settings_display_name_label)}
                        </FieldLabel>
                        <Input
                          aria-describedby={isInvalid ? errorId : undefined}
                          aria-invalid={isInvalid}
                          id={`account-${field.name}`}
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

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <form.Field name="locale">
                    {(field) => (
                      <Field>
                        <FieldLabel htmlFor={`account-${field.name}`}>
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
                            id={`account-${field.name}`}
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
                        <FieldLabel htmlFor={`account-${field.name}`}>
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
                            id={`account-${field.name}`}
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

              {saveError ? (
                <Alert variant="destructive">
                  <AlertCircleIcon />
                  <AlertDescription>
                    {t(m.settings_save_error)}
                  </AlertDescription>
                </Alert>
              ) : null}

              <form.Subscribe
                selector={(state) => [state.canSubmit, state.isSubmitting]}
              >
                {([canSubmit, isSubmitting]) => (
                  <div className="flex flex-wrap items-center gap-3">
                    <Button
                      disabled={!canSubmit || isSubmitting}
                      size="sm"
                      type="submit"
                    >
                      {isSubmitting ? (
                        <Spinner data-icon="inline-start" />
                      ) : null}
                      {isSubmitting ? t(m.settings_saving) : t(m.settings_save)}
                    </Button>
                    {saved ? (
                      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <CheckCircle2Icon className="size-3.5 text-primary" />
                        {t(m.settings_saved)}
                      </p>
                    ) : null}
                  </div>
                )}
              </form.Subscribe>
            </form>

            <Separator />

            <div className="flex flex-col gap-4">
              {isConvexConfigured ? (
                <Authenticated>
                  <SignedInSessionCard />
                </Authenticated>
              ) : null}
              <AccountSettingsSection />
            </div>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default AccountSheet;

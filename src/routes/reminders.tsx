import { useForm } from '@tanstack/react-form';
import { createFileRoute } from '@tanstack/react-router';
import { AlertCircleIcon, BellRingIcon, CheckCircle2Icon } from 'lucide-react';
import { useState } from 'react';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from '@/components/ui/field';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useLocale } from '@/hooks/use-locale';
import { getReminderDeliveryLabel } from '@/lib/i18n-labels';
import { m } from '@/paraglide/messages';
import {
  type AppSettings,
  type ReminderDelivery,
  reminderDeliverySchema,
  settingsSchema,
} from '@/shared/settings';
import { useAppStore } from '@/stores/use-app-store';
import { usePostureStore } from '@/stores/use-posture-store';

const GRACE_PRESET_SECONDS = [15, 30, 45, 60] as const;
const COOLDOWN_PRESET_MINUTES = [1, 3, 5, 10] as const;

const REMINDER_DELIVERY_OPTIONS: readonly ReminderDelivery[] = [
  'glow',
  'chime',
  'both',
  'notification',
];

const RemindersPage = () => {
  const { locale, t } = useLocale();
  const settings = useAppStore((state) => state.settings);
  const saveSettings = useAppStore((state) => state.saveSettings);
  const previewReminder = usePostureStore((state) => state.previewReminder);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState(false);

  const persistPatch = async (patch: Partial<AppSettings>): Promise<void> => {
    setSaveError(false);
    try {
      const nextSettings = settingsSchema.parse({
        ...useAppStore.getState().settings,
        ...patch,
      });
      await saveSettings(nextSettings);
      setSaved(true);
    } catch (cause) {
      console.error('Failed to save reminder settings:', cause);
      setSaveError(true);
      setSaved(false);
    }
  };

  const form = useForm({
    defaultValues: {
      breakRemindersEnabled: settings.breakRemindersEnabled,
      gracePeriodSeconds: settings.gracePeriodSeconds,
      notificationsEnabled: settings.notificationsEnabled,
      quietDuringFullscreen: settings.quietDuringFullscreen,
      reminderCooldownSeconds: settings.reminderCooldownSeconds,
      reminderDelivery: settings.reminderDelivery,
    },
    onSubmit: async ({ value }) => {
      await persistPatch(value);
    },
  });

  const getDeliveryDescription = (delivery: ReminderDelivery): string => {
    switch (delivery) {
      case 'both':
        return t(m.reminders_delivery_both_desc);
      case 'chime':
        return t(m.reminders_delivery_chime_desc);
      case 'glow':
        return t(m.reminders_delivery_glow_desc);
      case 'notification':
        return t(m.reminders_delivery_notification_desc);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h1 className="font-heading text-2xl font-semibold tracking-tight text-foreground">
            {t(m.reminders_title)}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t(m.reminders_description)}
          </p>
        </div>

        {saved ? (
          <p
            className="flex items-center gap-1.5 text-xs text-muted-foreground"
            role="status"
          >
            <CheckCircle2Icon className="size-3.5 text-primary" />
            {t(m.reminders_saved_notice)}
          </p>
        ) : null}
      </div>

      {saveError ? (
        <Alert variant="destructive">
          <AlertCircleIcon />
          <AlertDescription>{t(m.settings_save_error)}</AlertDescription>
        </Alert>
      ) : null}

      <form
        className="flex flex-col gap-6"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          void form.handleSubmit();
        }}
      >
        <Card>
          <CardHeader>
            <CardTitle>{t(m.reminders_delivery_card_title)}</CardTitle>
            <CardDescription>
              {t(m.reminders_delivery_card_description)}
            </CardDescription>
            <CardAction>
              <Button
                onClick={() => previewReminder(settings.reminderDelivery)}
                size="sm"
                type="button"
                variant="secondary"
              >
                <BellRingIcon data-icon="inline-start" />
                {t(m.reminders_preview_action)}
              </Button>
            </CardAction>
          </CardHeader>

          <CardContent>
            <form.Field name="reminderDelivery">
              {(field) => (
                <RadioGroup
                  aria-label={t(m.reminders_delivery_card_title)}
                  onValueChange={(value) => {
                    const parsed = reminderDeliverySchema.safeParse(value);
                    if (parsed.success) {
                      field.handleChange(parsed.data);
                      void persistPatch({ reminderDelivery: parsed.data });
                    }
                  }}
                  value={field.state.value}
                >
                  {REMINDER_DELIVERY_OPTIONS.map((option) => {
                    const itemId = `reminder-delivery-${option}`;
                    return (
                      <FieldLabel htmlFor={itemId} key={option}>
                        <Field orientation="horizontal">
                          <FieldContent>
                            <FieldTitle>
                              {getReminderDeliveryLabel(option, locale)}
                            </FieldTitle>
                            <FieldDescription className="text-xs text-foreground/75">
                              {getDeliveryDescription(option)}
                            </FieldDescription>
                          </FieldContent>
                          <RadioGroupItem id={itemId} value={option} />
                        </Field>
                      </FieldLabel>
                    );
                  })}
                </RadioGroup>
              )}
            </form.Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t(m.reminders_timing_card_title)}</CardTitle>
            <CardDescription>
              {t(m.reminders_timing_card_description)}
            </CardDescription>
          </CardHeader>

          <CardContent>
            <FieldGroup className="gap-5">
              <form.Field name="gracePeriodSeconds">
                {(field) => (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-sm font-medium text-foreground">
                        {t(m.reminders_grace_label)}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {t(m.reminders_grace_desc)}
                      </span>
                    </div>
                    <ToggleGroup
                      aria-label={t(m.reminders_grace_label)}
                      onValueChange={(values) => {
                        const selected = values[values.length - 1];
                        if (!selected) {
                          return;
                        }
                        const seconds = Number(selected);
                        if (Number.isInteger(seconds)) {
                          field.handleChange(seconds);
                          void persistPatch({ gracePeriodSeconds: seconds });
                        }
                      }}
                      size="sm"
                      spacing={0}
                      value={[String(field.state.value)]}
                      variant="outline"
                    >
                      {GRACE_PRESET_SECONDS.map((seconds) => (
                        <ToggleGroupItem
                          className="tabular-nums"
                          key={seconds}
                          value={String(seconds)}
                        >
                          {t(m.reminders_preset_seconds, { seconds })}
                        </ToggleGroupItem>
                      ))}
                    </ToggleGroup>
                  </div>
                )}
              </form.Field>

              <form.Field name="reminderCooldownSeconds">
                {(field) => (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-sm font-medium text-foreground">
                        {t(m.reminders_cooldown_label)}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {t(m.reminders_cooldown_desc)}
                      </span>
                    </div>
                    <ToggleGroup
                      aria-label={t(m.reminders_cooldown_label)}
                      onValueChange={(values) => {
                        const selected = values[values.length - 1];
                        if (!selected) {
                          return;
                        }
                        const seconds = Number(selected);
                        if (Number.isInteger(seconds)) {
                          field.handleChange(seconds);
                          void persistPatch({
                            reminderCooldownSeconds: seconds,
                          });
                        }
                      }}
                      size="sm"
                      spacing={0}
                      value={[String(field.state.value)]}
                      variant="outline"
                    >
                      {COOLDOWN_PRESET_MINUTES.map((minutes) => (
                        <ToggleGroupItem
                          className="tabular-nums"
                          key={minutes}
                          value={String(minutes * 60)}
                        >
                          {t(m.reminders_preset_minutes, { minutes })}
                        </ToggleGroupItem>
                      ))}
                    </ToggleGroup>
                  </div>
                )}
              </form.Field>

              <Separator />

              <form.Field name="notificationsEnabled">
                {(field) => (
                  <Field
                    className="justify-between rounded-2xl border border-border bg-background px-4 py-3"
                    orientation="horizontal"
                  >
                    <FieldContent>
                      <FieldLabel htmlFor="reminders-enabled-switch">
                        {t(m.reminders_enabled_label)}
                      </FieldLabel>
                      <FieldDescription className="text-xs">
                        {t(m.reminders_enabled_desc)}
                      </FieldDescription>
                    </FieldContent>
                    <Switch
                      checked={field.state.value}
                      id="reminders-enabled-switch"
                      onCheckedChange={(checked) => {
                        field.handleChange(checked);
                        void persistPatch({ notificationsEnabled: checked });
                      }}
                    />
                  </Field>
                )}
              </form.Field>

              <form.Field name="breakRemindersEnabled">
                {(field) => (
                  <Field
                    className="justify-between rounded-2xl border border-border bg-background px-4 py-3"
                    orientation="horizontal"
                  >
                    <FieldContent>
                      <FieldLabel htmlFor="reminders-breaks-switch">
                        {t(m.reminders_breaks_label)}
                      </FieldLabel>
                      <FieldDescription className="text-xs">
                        {t(m.reminders_breaks_desc, {
                          minutes: settings.breakIntervalMinutes,
                        })}
                      </FieldDescription>
                    </FieldContent>
                    <Switch
                      checked={field.state.value}
                      id="reminders-breaks-switch"
                      onCheckedChange={(checked) => {
                        field.handleChange(checked);
                        void persistPatch({ breakRemindersEnabled: checked });
                      }}
                    />
                  </Field>
                )}
              </form.Field>

              <form.Field name="quietDuringFullscreen">
                {(field) => (
                  <Field
                    className="justify-between rounded-2xl border border-border bg-background px-4 py-3"
                    orientation="horizontal"
                  >
                    <FieldContent>
                      <FieldLabel htmlFor="reminders-quiet-switch">
                        {t(m.reminders_quiet_label)}
                      </FieldLabel>
                      <FieldDescription className="text-xs">
                        {t(m.reminders_quiet_desc)}
                      </FieldDescription>
                    </FieldContent>
                    <Switch
                      checked={field.state.value}
                      id="reminders-quiet-switch"
                      onCheckedChange={(checked) => {
                        field.handleChange(checked);
                        void persistPatch({ quietDuringFullscreen: checked });
                      }}
                    />
                  </Field>
                )}
              </form.Field>
            </FieldGroup>
          </CardContent>
        </Card>
      </form>
    </div>
  );
};

export const Route = createFileRoute('/reminders')({
  component: RemindersPage,
});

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
import {
  type AppSettings,
  settingsSchema,
  type Theme,
} from '@/shared/settings';
import { useAppStore } from '@/stores/use-app-store';

const THEME_ITEMS: Array<{ label: string; value: Theme }> = [
  { label: 'System', value: 'system' },
  { label: 'Light', value: 'light' },
  { label: 'Dark', value: 'dark' },
];

const SettingsPage = () => {
  const settings = useAppStore((state) => state.settings);
  const saveSettings = useAppStore((state) => state.saveSettings);
  const [savedMessage, setSavedMessage] = useState<null | string>(null);

  const form = useForm({
    defaultValues: settings satisfies AppSettings,
    onSubmit: async ({ value }) => {
      setSavedMessage(null);
      await saveSettings(settingsSchema.parse(value));
      setSavedMessage('Settings saved to electron-store.');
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

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Settings</CardTitle>
          <CardDescription>
            Validated with Zod + TanStack Form and persisted via electron-store.
          </CardDescription>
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
                    <Label htmlFor={field.name}>Display name</Label>
                    <Input
                      aria-invalid={hasErrors}
                      id={field.name}
                      name={field.name}
                      onBlur={field.handleBlur}
                      onChange={(event) => {
                        setSavedMessage(null);
                        field.handleChange(event.target.value);
                      }}
                      value={field.state.value}
                    />
                    {hasErrors && (
                      <p className="text-xs text-destructive">
                        {field.state.meta.errors
                          .map((error) => error?.message)
                          .filter(Boolean)
                          .join(', ')}
                      </p>
                    )}
                  </div>
                );
              }}
            </form.Field>

            <form.Field name="theme">
              {(field) => (
                <div className="flex flex-col gap-2">
                  <Label htmlFor={field.name}>Theme</Label>
                  <Select
                    items={THEME_ITEMS}
                    onValueChange={(value) => {
                      if (value) {
                        setSavedMessage(null);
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
                      <SelectValue placeholder="Select a theme" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {THEME_ITEMS.map((item) => (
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

            <form.Field name="notificationsEnabled">
              {(field) => (
                <div className="flex items-center gap-2.5">
                  <Checkbox
                    checked={field.state.value}
                    id={field.name}
                    name={field.name}
                    onBlur={field.handleBlur}
                    onCheckedChange={(checked) => {
                      setSavedMessage(null);
                      field.handleChange(checked);
                    }}
                  />
                  <Label htmlFor={field.name}>Enable notifications</Label>
                </div>
              )}
            </form.Field>

            <form.Subscribe
              selector={(state) => [state.canSubmit, state.isSubmitting]}
            >
              {([canSubmit, isSubmitting]) => (
                <div className="flex items-center gap-3 pt-1">
                  <Button disabled={!canSubmit || isSubmitting} type="submit">
                    {isSubmitting ? 'Saving...' : 'Save settings'}
                  </Button>
                  {savedMessage && (
                    <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                      <CheckCircle2Icon className="size-4 text-primary" />
                      {savedMessage}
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

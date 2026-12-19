import { createFileRoute } from '@tanstack/react-router';
import {
  AlertCircleIcon,
  CheckCircle2Icon,
  ShieldCheckIcon,
} from 'lucide-react';
import { useState } from 'react';

import type { CameraPermissionStatus } from '@/shared/ipc';

import AllDataSheet from '@/components/posture/all-data-sheet';
import {
  fromCameraSelectValue,
  toCameraSelectItems,
  toCameraSelectValue,
} from '@/components/posture/posture-status-styles';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useLocale } from '@/hooks/use-locale';
import {
  getCameraPermissionLabel,
  getHistoryRetentionLabel,
} from '@/lib/i18n-labels';
import { m } from '@/paraglide/messages';
import {
  type AppSettings,
  historyRetentionDaysSchema,
  settingsSchema,
  SUPPORTED_HISTORY_RETENTION_DAYS,
} from '@/shared/settings';
import { useAppStore } from '@/stores/use-app-store';
import { usePostureStore } from '@/stores/use-posture-store';

const getPermissionDotClass = (status: CameraPermissionStatus): string => {
  switch (status) {
    case 'denied':
    case 'restricted':
      return 'bg-destructive';
    case 'granted':
      return 'bg-emerald-500';
    case 'not-determined':
      return 'bg-amber-500';
    case 'unknown':
      return 'bg-muted-foreground';
  }
};

const PrivacyPage = () => {
  const { locale, t } = useLocale();
  const settings = useAppStore((state) => state.settings);
  const saveSettings = useAppStore((state) => state.saveSettings);
  const availableCameras = usePostureStore((state) => state.availableCameras);
  const cameraPermission = usePostureStore((state) => state.cameraPermission);
  const clearHistory = usePostureStore((state) => state.clearHistory);
  const history = usePostureStore((state) => state.history);
  const refreshCameras = usePostureStore((state) => state.refreshCameras);
  const [allDataOpen, setAllDataOpen] = useState(false);
  const [clearedNotice, setClearedNotice] = useState(false);
  const [requestingAccess, setRequestingAccess] = useState(false);
  const [saveError, setSaveError] = useState(false);

  const cameraItems = toCameraSelectItems(
    availableCameras,
    t(m.monitor_camera_system_default),
  );

  const retentionItems = SUPPORTED_HISTORY_RETENTION_DAYS.map((days) => ({
    label: getHistoryRetentionLabel(days, locale),
    value: String(days),
  }));

  const persistPatch = async (patch: Partial<AppSettings>): Promise<void> => {
    setSaveError(false);
    try {
      const nextSettings = settingsSchema.parse({
        ...useAppStore.getState().settings,
        ...patch,
      });
      await saveSettings(nextSettings);
    } catch (cause) {
      console.error('Failed to save privacy settings:', cause);
      setSaveError(true);
    }
  };

  const handleRequestCameraAccess = async (): Promise<void> => {
    if (!window.electronAPI?.requestCameraPermission) {
      return;
    }
    setRequestingAccess(true);
    try {
      const granted = await window.electronAPI.requestCameraPermission();
      usePostureStore.setState({
        cameraPermission: granted ? 'granted' : 'denied',
      });
      if (granted) {
        await refreshCameras();
      }
    } catch (cause) {
      console.error('Failed to request camera permission:', cause);
    } finally {
      setRequestingAccess(false);
    }
  };

  const handleClearData = async (): Promise<void> => {
    try {
      await clearHistory();
      setClearedNotice(true);
    } catch (cause) {
      console.error('Failed to clear local history:', cause);
      setSaveError(true);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <div className="flex flex-col gap-0.5">
        <h1 className="font-heading text-2xl font-semibold tracking-tight text-foreground">
          {t(m.privacy_title)}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t(m.privacy_description)}
        </p>
      </div>

      <Alert>
        <ShieldCheckIcon />
        <AlertTitle className="flex flex-wrap items-center gap-2">
          <span>{t(m.privacy_alert_title)}</span>
          <Badge variant="secondary">{t(m.privacy_alert_badge)}</Badge>
        </AlertTitle>
        <AlertDescription>{t(m.privacy_alert_description)}</AlertDescription>
      </Alert>

      {saveError ? (
        <Alert variant="destructive">
          <AlertCircleIcon />
          <AlertDescription>{t(m.settings_save_error)}</AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>{t(m.privacy_camera_card_title)}</CardTitle>
          <CardDescription>
            {t(m.privacy_camera_card_description)}
          </CardDescription>
          <CardAction>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">
                <span
                  className={`size-1.5 rounded-full ${getPermissionDotClass(cameraPermission)}`}
                />
                {getCameraPermissionLabel(cameraPermission, locale)}
              </Badge>
              {cameraPermission === 'not-determined' ? (
                <Button
                  disabled={requestingAccess}
                  onClick={() => void handleRequestCameraAccess()}
                  size="sm"
                  type="button"
                  variant="secondary"
                >
                  {t(m.privacy_permission_request)}
                </Button>
              ) : null}
            </div>
          </CardAction>
        </CardHeader>

        <CardContent>
          <FieldGroup className="gap-4">
            <Field>
              <FieldLabel htmlFor="privacy-camera-device">
                {t(m.privacy_camera_device_label)}
              </FieldLabel>
              <Select
                items={cameraItems}
                onValueChange={(value) => {
                  if (value) {
                    void persistPatch({
                      cameraDeviceId: fromCameraSelectValue(value),
                    });
                  }
                }}
                value={toCameraSelectValue(settings.cameraDeviceId)}
              >
                <SelectTrigger
                  className="w-full sm:max-w-sm"
                  id="privacy-camera-device"
                >
                  <SelectValue placeholder={t(m.settings_camera_placeholder)} />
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
                {t(m.privacy_camera_device_desc)}
              </FieldDescription>
            </Field>

            <Field
              className="justify-between rounded-2xl border border-border bg-background px-4 py-3"
              orientation="horizontal"
            >
              <FieldContent>
                <FieldLabel htmlFor="privacy-tray-pause">
                  {t(m.privacy_tray_pause_label)}
                </FieldLabel>
                <FieldDescription className="text-xs">
                  {t(m.privacy_tray_pause_desc)}
                </FieldDescription>
              </FieldContent>
              <Switch
                checked={settings.trayQuickPauseEnabled}
                id="privacy-tray-pause"
                onCheckedChange={(checked) => {
                  void persistPatch({ trayQuickPauseEnabled: checked });
                }}
              />
            </Field>
          </FieldGroup>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t(m.privacy_data_card_title)}</CardTitle>
          <CardDescription>
            {t(m.privacy_data_card_description)}
          </CardDescription>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          <Field>
            <FieldLabel htmlFor="privacy-history-retention">
              {t(m.privacy_retention_label)}
            </FieldLabel>
            <Select
              items={retentionItems}
              onValueChange={(value) => {
                if (!value) {
                  return;
                }
                const parsed = historyRetentionDaysSchema.safeParse(
                  Number(value),
                );
                if (parsed.success) {
                  void persistPatch({ historyRetentionDays: parsed.data });
                }
              }}
              value={String(settings.historyRetentionDays)}
            >
              <SelectTrigger
                className="w-full sm:max-w-xs"
                id="privacy-history-retention"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {retentionItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            <FieldDescription className="text-xs">
              {t(m.privacy_retention_desc)}
            </FieldDescription>
          </Field>

          {clearedNotice ? (
            <p
              className="flex items-center gap-1.5 text-xs text-muted-foreground"
              role="status"
            >
              <CheckCircle2Icon className="size-3.5 text-primary" />
              {t(m.privacy_cleared_notice)}
            </p>
          ) : null}
        </CardContent>

        <CardFooter className="flex flex-wrap items-center justify-between gap-3 border-t border-border">
          <span className="text-xs text-muted-foreground tabular-nums">
            {t(m.privacy_data_count_summary, {
              count: history.buckets.length,
            })}
          </span>
          <div className="flex items-center gap-2">
            <Button
              onClick={() => setAllDataOpen(true)}
              size="sm"
              type="button"
              variant="outline"
            >
              {t(m.privacy_action_inspect)}
            </Button>
            <Button
              className="text-red-700 dark:text-destructive"
              onClick={() => void handleClearData()}
              size="sm"
              type="button"
              variant="destructive"
            >
              {t(m.privacy_action_clear)}
            </Button>
          </div>
        </CardFooter>
      </Card>

      <AllDataSheet onOpenChange={setAllDataOpen} open={allDataOpen} />
    </div>
  );
};

export const Route = createFileRoute('/privacy')({
  component: PrivacyPage,
});

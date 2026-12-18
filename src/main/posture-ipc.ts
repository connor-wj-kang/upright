import { ipcMain, Notification, systemPreferences } from 'electron';

import {
  type CameraPermissionStatus,
  cameraPermissionStatusSchema,
  POSTURE_IPC_CHANNELS,
  postureNotificationPayloadSchema,
} from '../shared/ipc';

type RegisterPostureIpcOptions = {
  platform?: NodeJS.Platform;
};

export const registerPostureIpc = (
  options: RegisterPostureIpcOptions = {},
): void => {
  const platform = options.platform ?? process.platform;

  ipcMain.handle(
    POSTURE_IPC_CHANNELS.notify,
    (_event, rawPayload: unknown): boolean => {
      const parsed = postureNotificationPayloadSchema.parse(rawPayload);
      if (!Notification.isSupported()) {
        return false;
      }
      const notification = new Notification({
        body: parsed.body,
        title: parsed.title,
      });
      notification.show();
      return true;
    },
  );

  ipcMain.handle(
    POSTURE_IPC_CHANNELS.getCameraPermission,
    (): CameraPermissionStatus => {
      if (platform !== 'darwin') {
        return 'granted';
      }
      const rawStatus = systemPreferences.getMediaAccessStatus('camera');
      const parsed = cameraPermissionStatusSchema.safeParse(rawStatus);
      return parsed.success ? parsed.data : 'unknown';
    },
  );

  ipcMain.handle(
    POSTURE_IPC_CHANNELS.requestCameraPermission,
    async (): Promise<boolean> => {
      if (platform !== 'darwin') {
        return true;
      }
      return await systemPreferences.askForMediaAccess('camera');
    },
  );
};

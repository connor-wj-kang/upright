import { z } from 'zod';

import type { AppSettings } from './settings';

import {
  type LogBreakInput,
  type PostureHistoryData,
  type PostureHistorySampleInput,
  type TrayAction,
  trayActionSchema,
  type TrayNavigatePayload,
  trayNavigatePayloadSchema,
  type TrayStatePayload,
  trayStatePayloadSchema,
} from './history';

export { trayActionSchema, trayNavigatePayloadSchema, trayStatePayloadSchema };

export const MEDIAPIPE_ASSET_SCHEME = 'upright-asset';
export const MEDIAPIPE_ASSET_HOST = 'mediapipe';

export const resolveMediaPipeBaseUrl = (
  protocol: string = globalThis.location?.protocol ?? 'file:',
): string =>
  protocol === 'http:' || protocol === 'https:'
    ? `/${MEDIAPIPE_ASSET_HOST}`
    : `${MEDIAPIPE_ASSET_SCHEME}://${MEDIAPIPE_ASSET_HOST}`;

export const POSTURE_NOTIFICATION_TITLE_MAX_LENGTH = 120;
export const POSTURE_NOTIFICATION_BODY_MAX_LENGTH = 500;

export const postureNotificationPayloadSchema = z.object({
  body: z.string().trim().min(1).max(POSTURE_NOTIFICATION_BODY_MAX_LENGTH),
  title: z.string().trim().min(1).max(POSTURE_NOTIFICATION_TITLE_MAX_LENGTH),
});

export type PostureNotificationPayload = z.infer<
  typeof postureNotificationPayloadSchema
>;

export const CAMERA_PERMISSION_STATUSES = [
  'denied',
  'granted',
  'not-determined',
  'restricted',
  'unknown',
] as const;

export const cameraPermissionStatusSchema = z.enum(CAMERA_PERMISSION_STATUSES);

export type CameraPermissionStatus = z.infer<
  typeof cameraPermissionStatusSchema
>;

export const HISTORY_IPC_CHANNELS = {
  clear: 'history:clear',
  get: 'history:get',
  logBreak: 'history:log-break',
  recordSample: 'history:record-sample',
} as const;

export const POSTURE_IPC_CHANNELS = {
  getCameraPermission: 'posture:camera-permission-get',
  notify: 'posture:notify',
  requestCameraPermission: 'posture:camera-permission-request',
} as const;

export const REMINDER_IPC_CHANNELS = {
  setEdgeGlow: 'reminder:set-edge-glow',
} as const;

export const SETTINGS_IPC_CHANNELS = {
  get: 'settings:get',
  save: 'settings:save',
} as const;

export const TRAY_IPC_CHANNELS = {
  dispatchAction: 'tray:dispatch-action',
  getState: 'tray:get-state',
  onMainAction: 'tray:main-action',
  onMainNavigate: 'tray:main-navigate',
  onStateChange: 'tray:state-changed',
  openMainRoute: 'tray:open-main-route',
  updateState: 'tray:update-state',
} as const;

export type ElectronAPI = {
  clearHistory: () => Promise<PostureHistoryData>;
  dispatchTrayAction: (action: TrayAction) => Promise<boolean>;
  getCameraPermission: () => Promise<CameraPermissionStatus>;
  getHistory: () => Promise<PostureHistoryData>;
  getSettings: () => Promise<AppSettings>;
  getTrayState: () => Promise<TrayStatePayload>;
  logBreak: (input?: LogBreakInput) => Promise<PostureHistoryData>;
  onMainAction: (listener: (action: TrayAction) => void) => () => void;
  onMainNavigate: (
    listener: (payload: TrayNavigatePayload) => void,
  ) => () => void;
  onTrayStateChange: (
    listener: (state: TrayStatePayload) => void,
  ) => () => void;
  openMainRoute: (payload: TrayNavigatePayload) => Promise<boolean>;
  recordHistorySample: (
    sample: PostureHistorySampleInput,
  ) => Promise<PostureHistoryData>;
  requestCameraPermission: () => Promise<boolean>;
  saveSettings: (settings: AppSettings) => Promise<AppSettings>;
  setEdgeGlow: (active: boolean) => Promise<boolean>;
  showPostureNotification: (
    payload: PostureNotificationPayload,
  ) => Promise<boolean>;
  updateTrayState: (payload: TrayStatePayload) => Promise<boolean>;
};

declare global {
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- Required for global Window declaration merging.
  interface Window {
    electronAPI?: ElectronAPI;
  }
}

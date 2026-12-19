// @vitest-environment node
import { describe, expect, it } from 'vitest';

import {
  CAMERA_PERMISSION_STATUSES,
  cameraPermissionStatusSchema,
  HISTORY_IPC_CHANNELS,
  MEDIAPIPE_ASSET_HOST,
  MEDIAPIPE_ASSET_SCHEME,
  POSTURE_NOTIFICATION_BODY_MAX_LENGTH,
  POSTURE_NOTIFICATION_TITLE_MAX_LENGTH,
  postureNotificationPayloadSchema,
  REMINDER_IPC_CHANNELS,
  resolveMediaPipeBaseUrl,
  TRAY_IPC_CHANNELS,
  trayActionSchema,
  trayNavigatePayloadSchema,
  trayStatePayloadSchema,
} from './ipc';

describe('shared ipc contracts', () => {
  it('resolves MediaPipe base URL for HTTP dev server vs packaged file protocol', () => {
    expect(resolveMediaPipeBaseUrl('http:')).toBe(`/${MEDIAPIPE_ASSET_HOST}`);
    expect(resolveMediaPipeBaseUrl('https:')).toBe(`/${MEDIAPIPE_ASSET_HOST}`);
    expect(resolveMediaPipeBaseUrl('file:')).toBe(
      `${MEDIAPIPE_ASSET_SCHEME}://${MEDIAPIPE_ASSET_HOST}`,
    );
    expect(resolveMediaPipeBaseUrl()).toBe(
      `${MEDIAPIPE_ASSET_SCHEME}://${MEDIAPIPE_ASSET_HOST}`,
    );
  });

  it('validates postureNotificationPayloadSchema and trims values', () => {
    expect(
      postureNotificationPayloadSchema.parse({
        body: '  Sit tall and relax your shoulders.  ',
        title: '  Posture Check  ',
      }),
    ).toEqual({
      body: 'Sit tall and relax your shoulders.',
      title: 'Posture Check',
    });

    for (const invalidPayload of [
      null,
      {},
      { body: 'Sit tall', title: '   ' },
      { body: '   ', title: 'Posture Check' },
      {
        body: 'Sit tall',
        title: 't'.repeat(POSTURE_NOTIFICATION_TITLE_MAX_LENGTH + 1),
      },
      {
        body: 'b'.repeat(POSTURE_NOTIFICATION_BODY_MAX_LENGTH + 1),
        title: 'Posture Check',
      },
    ]) {
      expect(
        postureNotificationPayloadSchema.safeParse(invalidPayload).success,
      ).toBe(false);
    }
  });

  it('validates all supported camera permission statuses', () => {
    for (const status of CAMERA_PERMISSION_STATUSES) {
      expect(cameraPermissionStatusSchema.parse(status)).toBe(status);
    }

    expect(cameraPermissionStatusSchema.safeParse('prompt').success).toBe(
      false,
    );
  });

  it('defines history, tray, and reminder IPC channel constants and re-exports Zod tray schemas', () => {
    expect(HISTORY_IPC_CHANNELS).toEqual({
      clear: 'history:clear',
      get: 'history:get',
      logBreak: 'history:log-break',
      recordSample: 'history:record-sample',
    });
    expect(TRAY_IPC_CHANNELS).toEqual({
      dispatchAction: 'tray:dispatch-action',
      getState: 'tray:get-state',
      onMainAction: 'tray:main-action',
      onMainNavigate: 'tray:main-navigate',
      onStateChange: 'tray:state-changed',
      openMainRoute: 'tray:open-main-route',
      updateState: 'tray:update-state',
    });
    expect(REMINDER_IPC_CHANNELS).toEqual({
      setEdgeGlow: 'reminder:set-edge-glow',
    });

    expect(
      trayNavigatePayloadSchema.safeParse({
        route: '/calibration',
        startCalibration: true,
      }).success,
    ).toBe(true);
    expect(
      trayNavigatePayloadSchema.safeParse({ route: '/settings' }).success,
    ).toBe(false);
    expect(trayActionSchema.safeParse('pause-30').success).toBe(true);
    expect(trayActionSchema.safeParse('invalid').success).toBe(false);
    expect(
      trayStatePayloadSchema.safeParse({
        goalPercent: 50,
        leanDeg: 14,
        pausedUntilMs: null,
        state: 'good',
        uprightDurationMs: 120_000,
      }).success,
    ).toBe(true);
  });
});

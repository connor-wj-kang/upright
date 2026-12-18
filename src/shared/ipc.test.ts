// @vitest-environment node
import { describe, expect, it } from 'vitest';

import {
  CAMERA_PERMISSION_STATUSES,
  cameraPermissionStatusSchema,
  MEDIAPIPE_ASSET_HOST,
  MEDIAPIPE_ASSET_SCHEME,
  POSTURE_NOTIFICATION_BODY_MAX_LENGTH,
  POSTURE_NOTIFICATION_TITLE_MAX_LENGTH,
  postureNotificationPayloadSchema,
  resolveMediaPipeBaseUrl,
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
});

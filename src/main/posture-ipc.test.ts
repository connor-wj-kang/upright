import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ZodError } from 'zod';

import {
  CAMERA_PERMISSION_STATUSES,
  POSTURE_IPC_CHANNELS,
  POSTURE_NOTIFICATION_BODY_MAX_LENGTH,
  POSTURE_NOTIFICATION_TITLE_MAX_LENGTH,
} from '../shared/ipc';
import { registerPostureIpc } from './posture-ipc';

type IpcHandler = (_event: unknown, ...args: unknown[]) => unknown;

type MockNotificationOptions = {
  body: string;
  title: string;
};

const electronMocks = vi.hoisted(() => {
  const handlers = new Map<string, IpcHandler>();
  const notifications: Array<{
    options: MockNotificationOptions;
    show: ReturnType<typeof vi.fn>;
  }> = [];

  const handle = vi.fn((channel: string, listener: IpcHandler) => {
    handlers.set(channel, listener);
  });
  const isSupported = vi.fn(() => true);
  const getMediaAccessStatus = vi.fn<(mediaType: string) => string>(
    () => 'granted',
  );
  const askForMediaAccess = vi.fn<(mediaType: string) => Promise<boolean>>(
    async () => true,
  );

  class MockNotification {
    static isSupported = isSupported;
    options: MockNotificationOptions;
    show = vi.fn();

    constructor(options: MockNotificationOptions) {
      this.options = options;
      notifications.push({ options, show: this.show });
    }
  }

  return {
    askForMediaAccess,
    getMediaAccessStatus,
    handle,
    handlers,
    isSupported,
    MockNotification,
    notifications,
  };
});

vi.mock('electron', () => ({
  ipcMain: {
    handle: electronMocks.handle,
  },
  Notification: electronMocks.MockNotification,
  systemPreferences: {
    askForMediaAccess: electronMocks.askForMediaAccess,
    getMediaAccessStatus: electronMocks.getMediaAccessStatus,
  },
}));

const getHandler = (channel: string): IpcHandler => {
  const handler = electronMocks.handlers.get(channel);
  if (!handler) {
    throw new Error(`Expected IPC handler for channel "${channel}"`);
  }
  return handler;
};

describe('registerPostureIpc', () => {
  beforeEach(() => {
    electronMocks.handlers.clear();
    electronMocks.notifications.length = 0;
    electronMocks.handle.mockClear();
    electronMocks.isSupported.mockReset().mockReturnValue(true);
    electronMocks.getMediaAccessStatus.mockReset().mockReturnValue('granted');
    electronMocks.askForMediaAccess.mockReset().mockResolvedValue(true);
  });

  it('registers all posture IPC handlers and shows native notifications when supported', () => {
    registerPostureIpc({ platform: 'linux' });

    expect(electronMocks.handle).toHaveBeenCalledTimes(3);

    const notify = getHandler(POSTURE_IPC_CHANNELS.notify);
    const shown = notify(
      {},
      {
        body: '  Lift your head and relax your shoulders.  ',
        title: '  Posture Check  ',
      },
    );

    expect(shown).toBe(true);
    expect(electronMocks.notifications).toHaveLength(1);
    expect(electronMocks.notifications[0]?.options).toEqual({
      body: 'Lift your head and relax your shoulders.',
      title: 'Posture Check',
    });
    expect(electronMocks.notifications[0]?.show).toHaveBeenCalledTimes(1);
  });

  it('returns false without constructing a Notification when unsupported', () => {
    electronMocks.isSupported.mockReturnValue(false);
    registerPostureIpc({ platform: 'linux' });

    const notify = getHandler(POSTURE_IPC_CHANNELS.notify);
    expect(
      notify({}, { body: 'Straighten your back.', title: 'Upright' }),
    ).toBe(false);
    expect(electronMocks.notifications).toHaveLength(0);
  });

  it('rejects invalid notification payloads with ZodError without showing notifications', () => {
    registerPostureIpc({ platform: 'linux' });
    const notify = getHandler(POSTURE_IPC_CHANNELS.notify);

    for (const invalidPayload of [
      null,
      {},
      { body: 'Sit tall', title: '   ' },
      { body: '   ', title: 'Posture' },
      {
        body: 'Sit tall',
        title: 'a'.repeat(POSTURE_NOTIFICATION_TITLE_MAX_LENGTH + 1),
      },
      {
        body: 'b'.repeat(POSTURE_NOTIFICATION_BODY_MAX_LENGTH + 1),
        title: 'Posture',
      },
    ]) {
      expect(() => notify({}, invalidPayload)).toThrow(ZodError);
    }

    expect(electronMocks.notifications).toHaveLength(0);
  });

  it('returns granted/true for camera permissions on non-darwin platforms without querying systemPreferences', async () => {
    registerPostureIpc({ platform: 'linux' });

    const getCameraPermission = getHandler(
      POSTURE_IPC_CHANNELS.getCameraPermission,
    );
    const requestCameraPermission = getHandler(
      POSTURE_IPC_CHANNELS.requestCameraPermission,
    );

    expect(getCameraPermission({})).toBe('granted');
    await expect(requestCameraPermission({})).resolves.toBe(true);
    expect(electronMocks.getMediaAccessStatus).not.toHaveBeenCalled();
    expect(electronMocks.askForMediaAccess).not.toHaveBeenCalled();
  });

  it('delegates camera permission checks and requests to systemPreferences on darwin', async () => {
    registerPostureIpc({ platform: 'darwin' });

    const getCameraPermission = getHandler(
      POSTURE_IPC_CHANNELS.getCameraPermission,
    );
    const requestCameraPermission = getHandler(
      POSTURE_IPC_CHANNELS.requestCameraPermission,
    );

    for (const status of CAMERA_PERMISSION_STATUSES) {
      electronMocks.getMediaAccessStatus.mockReturnValueOnce(status);
      expect(getCameraPermission({})).toBe(status);
    }

    electronMocks.getMediaAccessStatus.mockReturnValueOnce('unexpected-status');
    expect(getCameraPermission({})).toBe('unknown');
    expect(electronMocks.getMediaAccessStatus).toHaveBeenCalledWith('camera');

    electronMocks.askForMediaAccess
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);
    await expect(requestCameraPermission({})).resolves.toBe(true);
    await expect(requestCameraPermission({})).resolves.toBe(false);
    expect(electronMocks.askForMediaAccess).toHaveBeenCalledWith('camera');
  });

  it('defaults to process.platform when options are omitted', async () => {
    registerPostureIpc();

    const getCameraPermission = getHandler(
      POSTURE_IPC_CHANNELS.getCameraPermission,
    );
    const requestCameraPermission = getHandler(
      POSTURE_IPC_CHANNELS.requestCameraPermission,
    );

    expect(getCameraPermission({})).toBe('granted');
    await expect(requestCameraPermission({})).resolves.toBe(true);
  });
});

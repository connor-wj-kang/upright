// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';

import {
  type FrameSampler,
  type FrameSamplerStartOptions,
} from './frame-sampler';
import {
  type MediaPipeLandmarker,
  type PostureDelegate,
} from './mediapipe-landmarker';
import { createPostureEngine } from './posture-engine';
import {
  type NormalizedLandmark,
  POSE_LANDMARK_INDEX,
  POSTURE_ERROR_CODES,
  type PostureEvent,
  type PostureSnapshot,
} from './types';

const buildPose = (noseY = 0.35): NormalizedLandmark[] => {
  const landmarks: NormalizedLandmark[] = Array.from({ length: 13 }, () => ({
    visibility: 0,
    x: 0,
    y: 0,
  }));
  landmarks[POSE_LANDMARK_INDEX.NOSE] = { visibility: 0.95, x: 0.5, y: noseY };
  landmarks[POSE_LANDMARK_INDEX.LEFT_EAR] = {
    visibility: 0.95,
    x: 0.58,
    y: noseY - 0.02,
  };
  landmarks[POSE_LANDMARK_INDEX.RIGHT_EAR] = {
    visibility: 0.95,
    x: 0.42,
    y: noseY - 0.02,
  };
  landmarks[POSE_LANDMARK_INDEX.LEFT_SHOULDER] = {
    visibility: 0.95,
    x: 0.7,
    y: 0.7,
  };
  landmarks[POSE_LANDMARK_INDEX.RIGHT_SHOULDER] = {
    visibility: 0.95,
    x: 0.3,
    y: 0.7,
  };
  return landmarks;
};

const createTestHarness = () => {
  let currentDelegate: null | PostureDelegate = null;
  let activeStream: MediaStream | null = null;
  let running = false;
  let startOptions: FrameSamplerStartOptions | null = null;
  let nowMs = 1000;

  const landmarker: MediaPipeLandmarker = {
    close: vi.fn(() => {
      currentDelegate = null;
    }),
    detect: vi.fn(async () => buildPose()),
    getActiveDelegate: () => currentDelegate,
    initialize: vi.fn(async (): Promise<PostureDelegate> => {
      currentDelegate = 'GPU';
      return 'GPU';
    }),
  };

  const sampler: FrameSampler = {
    getStream: () => activeStream,
    isRunning: () => running,
    start: vi.fn(async (options: FrameSamplerStartOptions) => {
      startOptions = options;
      running = true;
      activeStream = { id: options.deviceId ?? 'default' } as MediaStream;
      return activeStream;
    }),
    stop: vi.fn(() => {
      running = false;
      activeStream = null;
      startOptions = null;
    }),
  };

  const engine = createPostureEngine({
    createLandmarker: () => landmarker,
    createSampler: () => sampler,
    initialConfig: { emaAlpha: 1 },
    now: () => nowMs,
  });

  return {
    advanceClock: (deltaMs: number) => {
      nowMs += deltaMs;
    },
    emitFrame: async (timestampMs: number) => {
      nowMs = timestampMs;
      await startOptions?.onFrame({} as HTMLCanvasElement, timestampMs);
    },
    engine,
    landmarker,
    sampler,
    setDelegate: (delegate: null | PostureDelegate) => {
      currentDelegate = delegate;
    },
    triggerDisconnect: () => {
      startOptions?.onTrackEnded?.();
    },
  };
};

describe('createPostureEngine', () => {
  it('starts into uncalibrated preview, calibrates explicitly, monitors, and stops cleanly', async () => {
    const harness = createTestHarness();
    const snapshots: PostureSnapshot[] = [];
    const events: PostureEvent[] = [];

    const unsubSnap = harness.engine.onSnapshot((s) => snapshots.push(s));
    const unsubEvent = harness.engine.onEvent((e) => events.push(e));

    await harness.engine.start({ deviceId: 'cam-a' });
    expect(harness.engine.getSnapshot().state).toBe('uncalibrated');
    expect(harness.engine.getActiveDelegate()).toBe('GPU');
    expect(harness.engine.getMediaStream()).toEqual({ id: 'cam-a' });

    harness.engine.startCalibration();
    expect(harness.engine.getSnapshot().state).toBe('calibrating');

    for (let t = 2000; t <= 5000; t += 200) {
      await harness.emitFrame(t);
    }
    expect(harness.engine.getSnapshot().state).toBe('good');
    expect(events.some((event) => event.type === 'calibration-complete')).toBe(
      true,
    );

    vi.mocked(harness.landmarker.detect).mockResolvedValue(buildPose(0.46));
    await harness.emitFrame(6000);
    expect(harness.engine.getSnapshot().state).toBe('warning');

    await harness.emitFrame(14_000);
    expect(harness.engine.getSnapshot().state).toBe('bad');
    expect(events.some((event) => event.type === 'bad-posture')).toBe(true);

    harness.engine.stop();
    expect(harness.engine.getSnapshot().state).toBe('stopped');
    expect(harness.engine.getActiveDelegate()).toBeNull();
    expect(harness.engine.getMediaStream()).toBeNull();
    expect(harness.sampler.stop).toHaveBeenCalled();
    expect(harness.landmarker.close).toHaveBeenCalled();
    expect(snapshots.length).toBeGreaterThan(0);

    unsubSnap();
    unsubEvent();
  });

  it('switches cameras without reinitializing landmarker and resets calibration to uncalibrated', async () => {
    const harness = createTestHarness();

    await harness.engine.switchCamera('ignored-when-stopped');
    expect(harness.sampler.start).not.toHaveBeenCalled();

    await harness.engine.start({ deviceId: 'cam-1' });
    harness.engine.startCalibration();
    for (let t = 2000; t <= 5000; t += 200) {
      await harness.emitFrame(t);
    }
    expect(harness.engine.getSnapshot().state).toBe('good');

    await harness.engine.switchCamera('cam-2');
    expect(harness.landmarker.initialize).toHaveBeenCalledTimes(1);
    expect(harness.engine.getSnapshot().state).toBe('uncalibrated');
    expect(harness.engine.getSnapshot().baseline).toBeNull();
    expect(harness.engine.getMediaStream()).toEqual({ id: 'cam-2' });
  });

  it('updates activeDelegate after first-frame GPU->CPU fallback and supports live sensitivity updates', async () => {
    const harness = createTestHarness();
    await harness.engine.start();

    vi.mocked(harness.landmarker.detect).mockImplementationOnce(async () => {
      harness.setDelegate('CPU');
      return buildPose();
    });

    await harness.emitFrame(2000);
    expect(harness.engine.getActiveDelegate()).toBe('CPU');

    const updated = harness.engine.setSensitivity('strict');
    expect(updated.state).toBe('uncalibrated');

    const withGrace = harness.engine.updateConfig({ gracePeriodMs: 4000 });
    expect(withGrace.gracePeriodMs).toBe(4000);
  });

  it('classifies camera permission, disconnect, and landmarker errors into POSTURE_ERROR_CODES', async () => {
    const harness = createTestHarness();
    const events: PostureEvent[] = [];
    harness.engine.onEvent((event) => events.push(event));

    vi.mocked(harness.sampler.start).mockRejectedValueOnce(
      Object.assign(new Error('Permission denied'), {
        name: 'NotAllowedError',
      }),
    );
    await harness.engine.start();
    expect(harness.engine.getSnapshot().state).toBe('error');
    expect(harness.engine.getSnapshot().errorMessage).toBe(
      POSTURE_ERROR_CODES.cameraPermissionDenied,
    );

    vi.mocked(harness.sampler.start).mockRejectedValueOnce(
      Object.assign(new Error('No device'), { name: 'NotFoundError' }),
    );
    await harness.engine.start();
    expect(harness.engine.getSnapshot().errorMessage).toBe(
      POSTURE_ERROR_CODES.cameraNotFound,
    );

    await harness.engine.start();
    harness.triggerDisconnect();
    expect(harness.engine.getSnapshot().state).toBe('error');
    expect(harness.engine.getSnapshot().errorMessage).toBe(
      POSTURE_ERROR_CODES.cameraDisconnected,
    );
    expect(harness.landmarker.close).toHaveBeenCalled();

    harness.engine.reportError(POSTURE_ERROR_CODES.cameraPermissionRestricted);
    expect(harness.engine.getSnapshot().errorMessage).toBe(
      POSTURE_ERROR_CODES.cameraPermissionRestricted,
    );
    expect(events.some((e) => e.type === 'error')).toBe(true);
  });

  it('aborts cleanly if stop() is called while start() is awaiting landmarker initialization', async () => {
    const harness = createTestHarness();
    let resolveInit!: (delegate: PostureDelegate) => void;
    vi.mocked(harness.landmarker.initialize).mockImplementationOnce(
      () =>
        new Promise<PostureDelegate>((resolve) => {
          resolveInit = resolve;
        }),
    );

    const startPromise = harness.engine.start();
    expect(harness.engine.getSnapshot().state).toBe('initializing');

    harness.engine.stop();
    expect(harness.engine.getSnapshot().state).toBe('stopped');

    resolveInit('GPU');
    await startPromise;
    expect(harness.engine.getSnapshot().state).toBe('stopped');
    expect(harness.sampler.start).not.toHaveBeenCalled();
  });
});

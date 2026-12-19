import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  createFrameSampler,
  DEFAULT_SAMPLE_INTERVAL_MS,
  enumerateCameras,
} from './frame-sampler';
import { POSTURE_ERROR_CODES } from './types';

type MockTrack = {
  addEventListener: ReturnType<typeof vi.fn>;
  dispatchEnded: () => void;
  removeEventListener: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
};

const createMockStream = () => {
  const listeners = new Set<() => void>();
  const track: MockTrack = {
    addEventListener: vi.fn((event: string, cb: () => void) => {
      if (event === 'ended') {
        listeners.add(cb);
      }
    }),
    dispatchEnded: () => {
      for (const listener of [...listeners]) {
        listener();
      }
    },
    removeEventListener: vi.fn((event: string, cb: () => void) => {
      if (event === 'ended') {
        listeners.delete(cb);
      }
    }),
    stop: vi.fn(),
  };

  const stream = {
    getTracks: () => [track],
    getVideoTracks: () => [track],
  } as unknown as MediaStream;

  return { stream, track };
};

const createMockCanvas = () => {
  const drawImage = vi.fn();
  const canvas = {
    getContext: vi.fn(() => ({ drawImage })),
    height: 0,
    width: 0,
  } as unknown as HTMLCanvasElement;
  return { canvas, drawImage };
};

const createMockVideo = (overrides?: Partial<HTMLVideoElement>) => {
  const video = {
    autoplay: false,
    muted: false,
    pause: vi.fn(),
    play: vi.fn(async () => undefined),
    playsInline: false,
    readyState: 4,
    srcObject: null as MediaProvider | null,
    videoHeight: 480,
    videoWidth: 640,
    ...overrides,
  } as unknown as HTMLVideoElement;
  return video;
};

describe('enumerateCameras', () => {
  it('filters videoinput devices and trims labels', async () => {
    const cameras = await enumerateCameras({
      enumerateDevices: vi.fn(async (): Promise<MediaDeviceInfo[]> => [
        {
          deviceId: 'mic-1',
          groupId: 'g1',
          kind: 'audioinput' as const,
          label: 'Built-in Mic',
          toJSON: () => ({}),
        },
        {
          deviceId: 'cam-1',
          groupId: 'g2',
          kind: 'videoinput' as const,
          label: '  FaceTime HD Camera  ',
          toJSON: () => ({}),
        },
        {
          deviceId: 'cam-2',
          groupId: 'g3',
          kind: 'videoinput' as const,
          label: '',
          toJSON: () => ({}),
        },
      ]),
    });

    expect(cameras).toEqual([
      { deviceId: 'cam-1', label: 'FaceTime HD Camera' },
      { deviceId: 'cam-2', label: '' },
    ]);
  });

  it('returns an empty list when enumerateDevices is unavailable', async () => {
    expect(
      await enumerateCameras(
        {} as unknown as Pick<MediaDevices, 'enumerateDevices'>,
      ),
    ).toEqual([]);
  });
});

describe('createFrameSampler', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('acquires camera, downscales to 320x240 at 5 FPS with monotonic timestamps and in-flight guard', async () => {
    vi.useFakeTimers();

    const { stream, track } = createMockStream();
    const { canvas, drawImage } = createMockCanvas();
    const video = createMockVideo();
    const getUserMedia = vi.fn(async () => stream);
    const clockValues = [1000, 1000, 995];
    let clockIdx = 0;

    let releaseFirstFrame!: () => void;
    const seenTimestamps: number[] = [];
    const onFrame = vi.fn(async (_canvas: HTMLCanvasElement, ts: number) => {
      seenTimestamps.push(ts);
      if (seenTimestamps.length === 1) {
        await new Promise<void>((resolve) => {
          releaseFirstFrame = resolve;
        });
      }
    });

    const sampler = createFrameSampler({
      dependencies: {
        createCanvas: () => canvas,
        createVideo: () => video,
        mediaDevices: {
          enumerateDevices: vi.fn(async () => []),
          getUserMedia,
        },
        now: () => clockValues[clockIdx++] ?? 1200,
      },
    });

    const returnedStream = await sampler.start({
      deviceId: 'cam-1',
      onFrame,
    });
    expect(returnedStream).toBe(stream);
    expect(sampler.isRunning()).toBe(true);
    expect(sampler.getStream()).toBe(stream);
    expect(getUserMedia).toHaveBeenCalledWith({
      audio: false,
      video: {
        deviceId: { exact: 'cam-1' },
        frameRate: { ideal: 15, max: 30 },
        height: { ideal: 480 },
        width: { ideal: 640 },
      },
    });
    expect(video.muted).toBe(true);
    expect(video.playsInline).toBe(true);
    expect(video.autoplay).toBe(true);
    expect(video.srcObject).toBe(stream);
    expect(canvas.width).toBe(320);
    expect(canvas.height).toBe(240);

    await vi.advanceTimersByTimeAsync(DEFAULT_SAMPLE_INTERVAL_MS);
    expect(onFrame).toHaveBeenCalledTimes(1);
    expect(drawImage).toHaveBeenCalledWith(video, 0, 0, 320, 240);

    await vi.advanceTimersByTimeAsync(DEFAULT_SAMPLE_INTERVAL_MS);
    expect(onFrame).toHaveBeenCalledTimes(1);

    releaseFirstFrame();
    await Promise.resolve();
    await Promise.resolve();

    await vi.advanceTimersByTimeAsync(DEFAULT_SAMPLE_INTERVAL_MS - 1);
    expect(onFrame).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1);
    await vi.advanceTimersByTimeAsync(DEFAULT_SAMPLE_INTERVAL_MS);
    expect(seenTimestamps).toEqual([1000, 1001, 1002]);

    const onTrackEnded = vi.fn();
    sampler.stop();
    expect(sampler.isRunning()).toBe(false);
    expect(sampler.getStream()).toBeNull();
    expect(track.removeEventListener).toHaveBeenCalledWith(
      'ended',
      expect.any(Function),
    );
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(video.srcObject).toBeNull();
    expect(onTrackEnded).not.toHaveBeenCalled();
  });

  it('falls back to default camera when a stale deviceId throws OverconstrainedError', async () => {
    const { stream } = createMockStream();
    const { canvas } = createMockCanvas();
    const video = createMockVideo();
    const staleError = Object.assign(new Error('Device missing'), {
      name: 'OverconstrainedError',
    });
    const getUserMedia = vi
      .fn<MediaDevices['getUserMedia']>()
      .mockRejectedValueOnce(staleError)
      .mockResolvedValueOnce(stream);

    const sampler = createFrameSampler({
      dependencies: {
        createCanvas: () => canvas,
        createVideo: () => video,
        mediaDevices: {
          enumerateDevices: vi.fn(async () => []),
          getUserMedia,
        },
      },
    });

    await sampler.start({ deviceId: 'stale-id', onFrame: vi.fn() });
    expect(getUserMedia).toHaveBeenCalledTimes(2);
    expect(getUserMedia).toHaveBeenNthCalledWith(2, {
      audio: false,
      video: true,
    });
    sampler.stop();
  });

  it('stops and invokes onTrackEnded when the camera disconnects unexpectedly', async () => {
    const { stream, track } = createMockStream();
    const { canvas } = createMockCanvas();
    const video = createMockVideo();
    const onTrackEnded = vi.fn();

    const sampler = createFrameSampler({
      dependencies: {
        createCanvas: () => canvas,
        createVideo: () => video,
        mediaDevices: {
          enumerateDevices: vi.fn(async () => []),
          getUserMedia: vi.fn(async () => stream),
        },
      },
    });

    await sampler.start({ onFrame: vi.fn(), onTrackEnded });
    track.dispatchEnded();

    expect(onTrackEnded).toHaveBeenCalledTimes(1);
    expect(sampler.isRunning()).toBe(false);
    expect(sampler.getStream()).toBeNull();
    expect(track.stop).toHaveBeenCalledTimes(1);
  });

  it('skips ticks before video has frame data and throws coded error when mediaDevices is missing', async () => {
    vi.useFakeTimers();

    const { stream } = createMockStream();
    const { canvas, drawImage } = createMockCanvas();
    const video = createMockVideo({ readyState: 1 });
    const onFrame = vi.fn();

    const sampler = createFrameSampler({
      dependencies: {
        createCanvas: () => canvas,
        createVideo: () => video,
        mediaDevices: {
          enumerateDevices: vi.fn(async () => []),
          getUserMedia: vi.fn(async () => stream),
        },
      },
    });

    await sampler.start({ onFrame });
    await vi.advanceTimersByTimeAsync(DEFAULT_SAMPLE_INTERVAL_MS);
    expect(drawImage).not.toHaveBeenCalled();
    expect(onFrame).not.toHaveBeenCalled();
    sampler.stop();

    const unsupportedSampler = createFrameSampler({
      dependencies: {
        mediaDevices: {} as unknown as Pick<
          MediaDevices,
          'enumerateDevices' | 'getUserMedia'
        >,
      },
    });
    await expect(
      unsupportedSampler.start({ onFrame: vi.fn() }),
    ).rejects.toMatchObject({
      code: POSTURE_ERROR_CODES.cameraUnavailable,
    });
  });
});

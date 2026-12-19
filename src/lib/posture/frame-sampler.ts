import {
  DEFAULT_FRAME_HEIGHT,
  DEFAULT_FRAME_WIDTH,
  POSTURE_ERROR_CODES,
} from './types';

export const DEFAULT_SAMPLE_INTERVAL_MS = 200;

export type CameraDeviceOption = {
  deviceId: string;
  label: string;
};

export type FrameSampler = {
  getStream: () => MediaStream | null;
  isRunning: () => boolean;
  start: (options: FrameSamplerStartOptions) => Promise<MediaStream>;
  stop: () => void;
};

export type FrameSamplerOptions = {
  dependencies?: FrameSamplerDependencies;
  frameHeight?: number;
  frameWidth?: number;
  intervalMs?: number;
};

export type FrameSamplerStartOptions = {
  deviceId?: string;
  onFrame: (
    canvas: HTMLCanvasElement,
    timestampMs: number,
  ) => Promise<void> | void;
  onTrackEnded?: () => void;
};

type FrameSamplerDependencies = {
  createCanvas?: () => HTMLCanvasElement;
  createVideo?: () => HTMLVideoElement;
  mediaDevices?: Pick<MediaDevices, 'enumerateDevices' | 'getUserMedia'>;
  now?: () => number;
};

const isStaleDeviceError = (error: unknown): boolean => {
  if (typeof error !== 'object' || error === null || !('name' in error)) {
    return false;
  }
  const name = (error as { name?: unknown }).name;
  return name === 'NotFoundError' || name === 'OverconstrainedError';
};

const getMediaDevices = (
  override?: Pick<MediaDevices, 'enumerateDevices' | 'getUserMedia'>,
): Pick<MediaDevices, 'enumerateDevices' | 'getUserMedia'> | undefined =>
  override ??
  (typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined);

export const enumerateCameras = async (
  mediaDevicesOverride?: Pick<MediaDevices, 'enumerateDevices'>,
): Promise<CameraDeviceOption[]> => {
  const mediaDevices =
    mediaDevicesOverride ??
    (typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined);
  if (!mediaDevices?.enumerateDevices) {
    return [];
  }
  const devices = await mediaDevices.enumerateDevices();
  return devices
    .filter((device) => device.kind === 'videoinput')
    .map((device) => ({
      deviceId: device.deviceId,
      label: device.label.trim(),
    }));
};

const buildVideoConstraints = (deviceId?: string): MediaStreamConstraints => ({
  audio: false,
  video: {
    ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
    frameRate: { ideal: 15, max: 30 },
    height: { ideal: 480 },
    width: { ideal: 640 },
  },
});

const stopAllTracks = (stream: MediaStream | null): void => {
  if (stream === null) {
    return;
  }
  for (const track of stream.getTracks()) {
    track.stop();
  }
};

export const createFrameSampler = (
  options?: FrameSamplerOptions,
): FrameSampler => {
  const frameWidth = options?.frameWidth ?? DEFAULT_FRAME_WIDTH;
  const frameHeight = options?.frameHeight ?? DEFAULT_FRAME_HEIGHT;
  const intervalMs = options?.intervalMs ?? DEFAULT_SAMPLE_INTERVAL_MS;
  const now = options?.dependencies?.now ?? (() => Date.now());
  const createCanvas =
    options?.dependencies?.createCanvas ??
    (() => document.createElement('canvas'));
  const createVideo =
    options?.dependencies?.createVideo ??
    (() => document.createElement('video'));

  let activeStream: MediaStream | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let context: CanvasRenderingContext2D | null = null;
  let inFlight = false;
  let lastTimestampMs: null | number = null;
  let running = false;
  let startGeneration = 0;
  let timerId: null | ReturnType<typeof setTimeout> = null;
  let trackedCleanup: Array<() => void> = [];
  let video: HTMLVideoElement | null = null;

  const detachTrackListeners = (): void => {
    for (const cleanup of trackedCleanup) {
      cleanup();
    }
    trackedCleanup = [];
  };

  const cleanupResources = (): void => {
    running = false;
    inFlight = false;
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
    detachTrackListeners();
    stopAllTracks(activeStream);
    activeStream = null;
    if (video !== null) {
      video.pause?.();
      video.srcObject = null;
      video = null;
    }
    canvas = null;
    context = null;
  };

  const stop = (): void => {
    startGeneration += 1;
    cleanupResources();
  };

  const acquireStream = async (deviceId?: string): Promise<MediaStream> => {
    const mediaDevices = getMediaDevices(options?.dependencies?.mediaDevices);
    if (!mediaDevices?.getUserMedia) {
      throw Object.assign(
        new Error('Camera access is not supported in this environment.'),
        { code: POSTURE_ERROR_CODES.cameraUnavailable },
      );
    }

    const trimmedDeviceId = deviceId?.trim() || undefined;
    try {
      return await mediaDevices.getUserMedia(
        buildVideoConstraints(trimmedDeviceId),
      );
    } catch (error) {
      if (trimmedDeviceId !== undefined && isStaleDeviceError(error)) {
        return await mediaDevices.getUserMedia({ audio: false, video: true });
      }
      throw error;
    }
  };

  const start = async (
    startOptions: FrameSamplerStartOptions,
  ): Promise<MediaStream> => {
    const myGeneration = ++startGeneration;
    cleanupResources();

    const stream = await acquireStream(startOptions.deviceId);
    if (startGeneration !== myGeneration) {
      stopAllTracks(stream);
      throw new Error('Frame sampler was stopped while starting.');
    }

    const nextCanvas = createCanvas();
    nextCanvas.width = frameWidth;
    nextCanvas.height = frameHeight;
    const nextContext = nextCanvas.getContext('2d');
    if (nextContext === null) {
      stopAllTracks(stream);
      throw Object.assign(
        new Error('Could not initialize 2D canvas context for frame sampling.'),
        { code: POSTURE_ERROR_CODES.cameraUnavailable },
      );
    }

    const nextVideo = createVideo();
    nextVideo.muted = true;
    nextVideo.playsInline = true;
    nextVideo.autoplay = true;
    nextVideo.srcObject = stream;

    try {
      await nextVideo.play();
    } catch (error) {
      stopAllTracks(stream);
      nextVideo.srcObject = null;
      throw error;
    }

    if (startGeneration !== myGeneration) {
      stopAllTracks(stream);
      nextVideo.pause?.();
      nextVideo.srcObject = null;
      throw new Error('Frame sampler was stopped while starting.');
    }

    activeStream = stream;
    canvas = nextCanvas;
    context = nextContext;
    video = nextVideo;
    running = true;

    const handleEnded = (): void => {
      if (!running || startGeneration !== myGeneration) {
        return;
      }
      startGeneration += 1;
      cleanupResources();
      startOptions.onTrackEnded?.();
    };

    for (const track of stream.getVideoTracks()) {
      track.addEventListener('ended', handleEnded);
      trackedCleanup.push(() => {
        track.removeEventListener('ended', handleEnded);
      });
    }

    const scheduleNextTick = (): void => {
      if (!running || startGeneration !== myGeneration) {
        return;
      }
      timerId = setTimeout(runTick, intervalMs);
    };

    const runTick = (): void => {
      timerId = null;
      if (
        !running ||
        inFlight ||
        startGeneration !== myGeneration ||
        video === null ||
        canvas === null ||
        context === null
      ) {
        return;
      }

      if (
        video.readyState < 2 ||
        video.videoWidth <= 0 ||
        video.videoHeight <= 0
      ) {
        scheduleNextTick();
        return;
      }

      context.drawImage(video, 0, 0, frameWidth, frameHeight);
      const rawNow = now();
      const timestampMs =
        lastTimestampMs !== null && rawNow <= lastTimestampMs
          ? lastTimestampMs + 1
          : rawNow;
      lastTimestampMs = timestampMs;

      inFlight = true;
      void Promise.resolve(startOptions.onFrame(canvas, timestampMs)).finally(
        () => {
          if (startGeneration === myGeneration) {
            inFlight = false;
            scheduleNextTick();
          }
        },
      );
    };

    // WHY: Chain setTimeout after each frame settles instead of setInterval so slower inference never starves the UI thread with back-to-back ticks.
    scheduleNextTick();
    return stream;
  };

  return {
    getStream: () => activeStream,
    isRunning: () => running,
    start,
    stop,
  };
};

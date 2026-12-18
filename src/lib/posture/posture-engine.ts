import { createFrameSampler, type FrameSampler } from './frame-sampler';
import {
  createMediaPipeLandmarker,
  type MediaPipeLandmarker,
  type PostureDelegate,
} from './mediapipe-landmarker';
import { getPostureThresholds } from './metrics';
import { createPostureStateMachine } from './state-machine';
import {
  POSTURE_ERROR_CODES,
  type PostureConfigPatch,
  type PostureErrorCode,
  type PostureEvent,
  type PostureSensitivity,
  type PostureSnapshot,
  type PostureStepResult,
} from './types';

export type PostureEngine = {
  getActiveDelegate: () => null | PostureDelegate;
  getMediaStream: () => MediaStream | null;
  getSnapshot: () => PostureSnapshot;
  onEvent: (listener: (event: PostureEvent) => void) => () => void;
  onSnapshot: (listener: (snapshot: PostureSnapshot) => void) => () => void;
  reportError: (message: string) => PostureStepResult;
  setSensitivity: (sensitivity: PostureSensitivity) => PostureSnapshot;
  start: (options?: PostureEngineStartOptions) => Promise<void>;
  startCalibration: () => PostureStepResult;
  stop: () => void;
  switchCamera: (deviceId: string) => Promise<void>;
  updateConfig: (patch: PostureConfigPatch) => PostureSnapshot;
};

export type PostureEngineOptions = {
  createLandmarker?: () => MediaPipeLandmarker;
  createSampler?: () => FrameSampler;
  initialConfig?: PostureConfigPatch;
  now?: () => number;
};

type PostureEngineStartOptions = {
  deviceId?: string;
};

const KNOWN_ERROR_CODES = new Set<string>(Object.values(POSTURE_ERROR_CODES));

const isKnownErrorCode = (value: unknown): value is PostureErrorCode =>
  typeof value === 'string' && KNOWN_ERROR_CODES.has(value);

const classifyEngineError = (error: unknown): string => {
  if (typeof error === 'object' && error !== null) {
    if (
      'code' in error &&
      isKnownErrorCode((error as { code?: unknown }).code)
    ) {
      return (error as { code: PostureErrorCode }).code;
    }
    if (
      'name' in error &&
      typeof (error as { name?: unknown }).name === 'string'
    ) {
      switch ((error as { name: string }).name) {
        case 'AbortError':
        case 'NotReadableError':
          return POSTURE_ERROR_CODES.cameraUnavailable;
        case 'DevicesNotFoundError':
        case 'NotFoundError':
        case 'OverconstrainedError':
          return POSTURE_ERROR_CODES.cameraNotFound;
        case 'NotAllowedError':
        case 'PermissionDeniedError':
        case 'SecurityError':
          return POSTURE_ERROR_CODES.cameraPermissionDenied;
      }
    }
  }
  return error instanceof Error ? error.message : String(error);
};

export const createPostureEngine = (
  options?: PostureEngineOptions,
): PostureEngine => {
  const now = options?.now ?? (() => Date.now());
  const stateMachine = createPostureStateMachine(options?.initialConfig);
  const sampler = options?.createSampler
    ? options.createSampler()
    : createFrameSampler({
        frameHeight: stateMachine.getConfig().frameHeight,
        frameWidth: stateMachine.getConfig().frameWidth,
      });
  const landmarker = options?.createLandmarker
    ? options.createLandmarker()
    : createMediaPipeLandmarker();

  const snapshotListeners = new Set<(snapshot: PostureSnapshot) => void>();
  const eventListeners = new Set<(event: PostureEvent) => void>();

  let activeDelegate: null | PostureDelegate = null;
  let landmarkerReady = false;
  let sessionId = 0;

  const notifySnapshot = (snapshot: PostureSnapshot): void => {
    for (const listener of [...snapshotListeners]) {
      listener(snapshot);
    }
  };

  const emitStepResult = (result: PostureStepResult): PostureStepResult => {
    notifySnapshot(result.snapshot);
    for (const event of result.events) {
      for (const listener of [...eventListeners]) {
        listener(event);
      }
    }
    return result;
  };

  const failSession = (mySession: number, message: string): void => {
    if (sessionId !== mySession) {
      return;
    }
    sessionId += 1;
    sampler.stop();
    landmarker.close();
    landmarkerReady = false;
    activeDelegate = null;
    emitStepResult(stateMachine.setError(message, now()));
  };

  const handleFrame = async (
    mySession: number,
    canvas: HTMLCanvasElement,
    timestampMs: number,
  ): Promise<void> => {
    if (sessionId !== mySession) {
      return;
    }
    try {
      const rawLandmarks = await landmarker.detect(canvas, timestampMs);
      if (sessionId !== mySession) {
        return;
      }
      activeDelegate = landmarker.getActiveDelegate();
      emitStepResult(stateMachine.processFrame(rawLandmarks, timestampMs));
    } catch (error) {
      failSession(mySession, classifyEngineError(error));
    }
  };

  const startSamplerForSession = async (
    mySession: number,
    deviceId?: string,
  ): Promise<void> => {
    await sampler.start({
      deviceId,
      onFrame: async (canvas, timestampMs) => {
        await handleFrame(mySession, canvas, timestampMs);
      },
      onTrackEnded: () => {
        failSession(mySession, POSTURE_ERROR_CODES.cameraDisconnected);
      },
    });
  };

  const start = async (
    startOptions?: PostureEngineStartOptions,
  ): Promise<void> => {
    const mySession = ++sessionId;
    sampler.stop();
    if (landmarkerReady) {
      landmarker.close();
      landmarkerReady = false;
    }
    activeDelegate = null;
    emitStepResult(stateMachine.setInitializing(now()));

    try {
      const delegate = await landmarker.initialize();
      if (sessionId !== mySession) {
        landmarker.close();
        return;
      }
      landmarkerReady = true;
      activeDelegate = delegate;

      await startSamplerForSession(mySession, startOptions?.deviceId);
      if (sessionId !== mySession) {
        sampler.stop();
        return;
      }

      emitStepResult(stateMachine.resetToUncalibrated(now()));
    } catch (error) {
      failSession(mySession, classifyEngineError(error));
    }
  };

  const switchCamera = async (deviceId: string): Promise<void> => {
    const currentState = stateMachine.getSnapshot().state;
    if (currentState === 'stopped' || currentState === 'error') {
      return;
    }

    const mySession = ++sessionId;
    sampler.stop();

    try {
      if (!landmarkerReady) {
        const delegate = await landmarker.initialize();
        if (sessionId !== mySession) {
          landmarker.close();
          return;
        }
        landmarkerReady = true;
        activeDelegate = delegate;
      }

      emitStepResult(stateMachine.resetToUncalibrated(now()));
      await startSamplerForSession(mySession, deviceId);
      if (sessionId !== mySession) {
        sampler.stop();
        return;
      }

      notifySnapshot(stateMachine.getSnapshot());
    } catch (error) {
      failSession(mySession, classifyEngineError(error));
    }
  };

  const startCalibration = (): PostureStepResult =>
    emitStepResult(stateMachine.startCalibration(now()));

  const updateConfig = (patch: PostureConfigPatch): PostureSnapshot => {
    const snapshot = stateMachine.updateConfig(patch);
    notifySnapshot(snapshot);
    return snapshot;
  };

  const setSensitivity = (sensitivity: PostureSensitivity): PostureSnapshot =>
    updateConfig({ thresholds: getPostureThresholds(sensitivity) });

  const stop = (): void => {
    sessionId += 1;
    sampler.stop();
    landmarker.close();
    landmarkerReady = false;
    activeDelegate = null;
    emitStepResult(stateMachine.stop(now()));
  };

  const reportError = (message: string): PostureStepResult => {
    sessionId += 1;
    sampler.stop();
    landmarker.close();
    landmarkerReady = false;
    activeDelegate = null;
    return emitStepResult(stateMachine.setError(message, now()));
  };

  return {
    getActiveDelegate: () => activeDelegate,
    getMediaStream: () => sampler.getStream(),
    getSnapshot: () => stateMachine.getSnapshot(),
    onEvent: (listener) => {
      eventListeners.add(listener);
      return () => {
        eventListeners.delete(listener);
      };
    },
    onSnapshot: (listener) => {
      snapshotListeners.add(listener);
      return () => {
        snapshotListeners.delete(listener);
      };
    },
    reportError,
    setSensitivity,
    start,
    startCalibration,
    stop,
    switchCamera,
    updateConfig,
  };
};

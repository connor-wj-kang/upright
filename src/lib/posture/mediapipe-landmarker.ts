import {
  FilesetResolver,
  PoseLandmarker,
  type PoseLandmarkerOptions,
} from '@mediapipe/tasks-vision';

import { resolveMediaPipeBaseUrl } from '@/shared/ipc';

import {
  type NormalizedLandmark,
  POSTURE_ERROR_CODES,
  type PostureErrorCode,
} from './types';

export type MediaPipeFrameInput =
  HTMLCanvasElement | HTMLVideoElement | ImageBitmap;

export type MediaPipeLandmarker = {
  close: () => void;
  detect: (
    frame: MediaPipeFrameInput,
    timestampMs: number,
  ) => Promise<null | readonly NormalizedLandmark[]>;
  getActiveDelegate: () => null | PostureDelegate;
  initialize: () => Promise<PostureDelegate>;
};

export type MediaPipeLandmarkerOptions = {
  baseUrl?: string;
  loader?: MediaPipeVisionLoader;
  minPoseDetectionConfidence?: number;
  minPosePresenceConfidence?: number;
  minTrackingConfidence?: number;
};

export type MediaPipeVisionLoader = {
  createPoseLandmarker: (
    wasmFileset: unknown,
    options: PoseLandmarkerOptions,
  ) => Promise<PoseLandmarkerInstance>;
  forVisionTasks: (wasmPath: string) => Promise<unknown>;
};

export type PoseLandmarkerInstance = {
  close: () => void;
  detectForVideo: (
    videoFrame: MediaPipeFrameInput,
    timestamp: number,
  ) => { landmarks: readonly (readonly NormalizedLandmark[])[] };
};

export type PostureDelegate = 'CPU' | 'GPU';

const DEFAULT_CONFIDENCE = 0.5;
const MEDIAPIPE_TELEMETRY_ORIGIN = 'https://odml.pa.googleapis.com';

let installedTelemetryFetch: null | typeof fetch = null;

const extractRequestUrl = (input: RequestInfo | URL): null | string => {
  if (typeof input === 'string') {
    return input;
  }
  if (input instanceof URL) {
    return input.href;
  }
  if (typeof input === 'object' && input !== null && 'url' in input) {
    return typeof input.url === 'string' ? input.url : null;
  }
  return null;
};

const isMediaPipeTelemetryRequest = (input: RequestInfo | URL): boolean => {
  const rawUrl = extractRequestUrl(input);
  if (rawUrl === null) {
    return false;
  }
  try {
    return new URL(rawUrl).origin === MEDIAPIPE_TELEMETRY_ORIGIN;
  } catch {
    return false;
  }
};

/* WHY: @mediapipe/tasks-vision unconditionally flushes ODML telemetry to
 * https://odml.pa.googleapis.com/v1/log on a 60s interval and on close(), which
 * triggers CSP connect-src errors in our offline-first renderer. Short-circuiting
 * that exact origin with HTTP 403 causes MediaPipe's logger to clear its interval
 * and stop queuing entries without touching any other network traffic. */
const installMediaPipeTelemetryBlocker = (): void => {
  if (typeof globalThis.fetch !== 'function') {
    return;
  }
  if (
    installedTelemetryFetch !== null &&
    globalThis.fetch === installedTelemetryFetch
  ) {
    return;
  }
  const baseFetch = globalThis.fetch.bind(globalThis);
  const wrappedFetch: typeof fetch = (
    input: RequestInfo | URL,
    init?: RequestInit,
  ) => {
    if (isMediaPipeTelemetryRequest(input)) {
      return Promise.resolve(
        new Response(null, { status: 403, statusText: 'Telemetry Disabled' }),
      );
    }
    return baseFetch(input, init);
  };
  installedTelemetryFetch = wrappedFetch;
  globalThis.fetch = wrappedFetch;
};

const defaultVisionLoader: MediaPipeVisionLoader = {
  createPoseLandmarker: async (wasmFileset, options) =>
    await PoseLandmarker.createFromOptions(
      wasmFileset as Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>,
      options,
    ),
  forVisionTasks: async (wasmPath) =>
    await FilesetResolver.forVisionTasks(wasmPath),
};

const formatCause = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const createCodedError = (code: PostureErrorCode, message: string): Error =>
  Object.assign(new Error(message), { code });

const normalizeBaseUrl = (baseUrl: string): string =>
  baseUrl.replace(/\/+$/, '');

export const createMediaPipeLandmarker = (
  options?: MediaPipeLandmarkerOptions,
): MediaPipeLandmarker => {
  const loader = options?.loader ?? defaultVisionLoader;
  const minPoseDetectionConfidence =
    options?.minPoseDetectionConfidence ?? DEFAULT_CONFIDENCE;
  const minPosePresenceConfidence =
    options?.minPosePresenceConfidence ?? DEFAULT_CONFIDENCE;
  const minTrackingConfidence =
    options?.minTrackingConfidence ?? DEFAULT_CONFIDENCE;

  let activeDelegate: null | PostureDelegate = null;
  let disposed = false;
  let hasSuccessfulInference = false;
  let instance: null | PoseLandmarkerInstance = null;
  let wasmFileset: unknown = null;

  const getAssetPaths = () => {
    const baseUrl = normalizeBaseUrl(
      options?.baseUrl ?? resolveMediaPipeBaseUrl(),
    );
    return {
      modelAssetPath: `${baseUrl}/models/pose_landmarker_lite.task`,
      wasmPath: `${baseUrl}/wasm`,
    };
  };

  const buildLandmarkerOptions = (
    delegate: PostureDelegate,
    modelAssetPath: string,
  ): PoseLandmarkerOptions => ({
    baseOptions: {
      delegate,
      modelAssetPath,
    },
    minPoseDetectionConfidence,
    minPosePresenceConfidence,
    minTrackingConfidence,
    numPoses: 1,
    outputSegmentationMasks: false,
    runningMode: 'VIDEO',
  });

  const safeCloseInstance = (target: null | PoseLandmarkerInstance): void => {
    if (target === null) {
      return;
    }
    try {
      target.close();
    } catch {
      // WHY: Ignore MediaPipe disposal errors during cleanup or fallback.
    }
  };

  const close = (): void => {
    disposed = true;
    safeCloseInstance(instance);
    instance = null;
    wasmFileset = null;
    activeDelegate = null;
    hasSuccessfulInference = false;
  };

  const initialize = async (): Promise<PostureDelegate> => {
    installMediaPipeTelemetryBlocker();
    disposed = false;
    hasSuccessfulInference = false;
    safeCloseInstance(instance);
    instance = null;
    activeDelegate = null;

    const { modelAssetPath, wasmPath } = getAssetPaths();
    let fileset: unknown;
    try {
      fileset = await loader.forVisionTasks(wasmPath);
    } catch (wasmError) {
      throw createCodedError(
        POSTURE_ERROR_CODES.landmarkerInitFailed,
        `Failed to load MediaPipe vision WASM fileset: ${formatCause(wasmError)}`,
      );
    }
    if (disposed) {
      throw new Error(
        'MediaPipe PoseLandmarker was closed during initialization.',
      );
    }
    wasmFileset = fileset;

    let gpuError: unknown;
    try {
      const gpuInstance = await loader.createPoseLandmarker(
        fileset,
        buildLandmarkerOptions('GPU', modelAssetPath),
      );
      if (disposed) {
        safeCloseInstance(gpuInstance);
        throw new Error(
          'MediaPipe PoseLandmarker was closed during initialization.',
        );
      }
      instance = gpuInstance;
      activeDelegate = 'GPU';
      return 'GPU';
    } catch (error) {
      if (disposed) {
        throw error;
      }
      gpuError = error;
    }

    try {
      const cpuInstance = await loader.createPoseLandmarker(
        fileset,
        buildLandmarkerOptions('CPU', modelAssetPath),
      );
      if (disposed) {
        safeCloseInstance(cpuInstance);
        throw new Error(
          'MediaPipe PoseLandmarker was closed during initialization.',
        );
      }
      instance = cpuInstance;
      activeDelegate = 'CPU';
      return 'CPU';
    } catch (cpuError) {
      activeDelegate = null;
      throw createCodedError(
        POSTURE_ERROR_CODES.landmarkerInitFailed,
        `Failed to initialize MediaPipe PoseLandmarker (GPU: ${formatCause(gpuError)}; CPU: ${formatCause(cpuError)})`,
      );
    }
  };

  const detect = async (
    frame: MediaPipeFrameInput,
    timestampMs: number,
  ): Promise<null | readonly NormalizedLandmark[]> => {
    if (disposed || instance === null) {
      return null;
    }

    try {
      const result = instance.detectForVideo(frame, timestampMs);
      hasSuccessfulInference = true;
      return result.landmarks[0] ?? null;
    } catch (gpuError) {
      if (
        disposed ||
        activeDelegate !== 'GPU' ||
        hasSuccessfulInference ||
        wasmFileset === null
      ) {
        throw createCodedError(
          POSTURE_ERROR_CODES.landmarkerRuntimeFailed,
          `MediaPipe inference failed: ${formatCause(gpuError)}`,
        );
      }

      safeCloseInstance(instance);
      instance = null;
      const { modelAssetPath } = getAssetPaths();
      try {
        const cpuInstance = await loader.createPoseLandmarker(
          wasmFileset,
          buildLandmarkerOptions('CPU', modelAssetPath),
        );
        if (disposed) {
          safeCloseInstance(cpuInstance);
          return null;
        }
        instance = cpuInstance;
        activeDelegate = 'CPU';
        const result = cpuInstance.detectForVideo(frame, timestampMs);
        hasSuccessfulInference = true;
        return result.landmarks[0] ?? null;
      } catch (cpuError) {
        activeDelegate = null;
        throw createCodedError(
          POSTURE_ERROR_CODES.landmarkerRuntimeFailed,
          `MediaPipe inference failed on GPU and CPU fallback (GPU: ${formatCause(gpuError)}; CPU: ${formatCause(cpuError)})`,
        );
      }
    }
  };

  return {
    close,
    detect,
    getActiveDelegate: () => activeDelegate,
    initialize,
  };
};

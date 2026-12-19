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
  detectWebGLSupport?: () => WebGLSupportLevel;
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

type WebGLContextLike = {
  getExtension?: (name: string) => unknown;
  getParameter?: (pname: number) => unknown;
  RENDERER?: number;
};

type WebGLDebugRendererInfo = {
  UNMASKED_RENDERER_WEBGL?: number;
};

type WebGLLoseContextExtension = {
  loseContext?: () => void;
};

type WebGLSupportLevel = 'cpu-only' | 'gpu' | 'none';

const DEFAULT_CONFIDENCE = 0.5;
const MEDIAPIPE_TELEMETRY_ORIGIN = 'https://odml.pa.googleapis.com';
const SOFTWARE_WEBGL_RENDERER_PATTERN =
  /swiftshader|llvmpipe|softpipe|lavapipe|software|basic render driver/iu;

const createProbeCanvas = (): HTMLCanvasElement | null | OffscreenCanvas => {
  if (typeof OffscreenCanvas === 'function') {
    return new OffscreenCanvas(1, 1);
  }
  if (
    typeof document !== 'undefined' &&
    typeof document.createElement === 'function'
  ) {
    return document.createElement('canvas');
  }
  return null;
};

const isSoftwareWebGLContext = (context: WebGLContextLike): boolean => {
  try {
    const debugInfo = context.getExtension?.('WEBGL_debug_renderer_info') as
      null | undefined | WebGLDebugRendererInfo;
    const unmaskedRendererParam = debugInfo?.UNMASKED_RENDERER_WEBGL;
    if (typeof unmaskedRendererParam === 'number') {
      const unmaskedRenderer = context.getParameter?.(unmaskedRendererParam);
      if (
        typeof unmaskedRenderer === 'string' &&
        SOFTWARE_WEBGL_RENDERER_PATTERN.test(unmaskedRenderer)
      ) {
        return true;
      }
    }
    if (typeof context.RENDERER === 'number') {
      const renderer = context.getParameter?.(context.RENDERER);
      if (
        typeof renderer === 'string' &&
        SOFTWARE_WEBGL_RENDERER_PATTERN.test(renderer)
      ) {
        return true;
      }
    }
  } catch {
    return false;
  }
  return false;
};

const releaseWebGLContext = (context: WebGLContextLike): void => {
  try {
    const loseContextExt = context.getExtension?.('WEBGL_lose_context') as
      null | undefined | WebGLLoseContextExtension;
    loseContextExt?.loseContext?.();
  } catch {
    // WHY: Ignore context release errors on synthetic or restricted WebGL contexts.
  }
};

const probeWebGLContext = (
  canvas: HTMLCanvasElement | OffscreenCanvas,
  contextId: 'webgl2' | 'webgl',
  contextAttributes?: WebGLContextAttributes,
): { available: false } | { available: true; isSoftware: boolean } => {
  try {
    const context = canvas.getContext(
      contextId,
      contextAttributes,
    ) as null | WebGLContextLike;
    if (context === null) {
      return { available: false };
    }
    const isSoftware = isSoftwareWebGLContext(context);
    releaseWebGLContext(context);
    return { available: true, isSoftware };
  } catch {
    return { available: false };
  }
};

/* WHY: @mediapipe/tasks-vision PoseLandmarker needs hardware-accelerated WebGL2
 * for fast GPU inference (software WebGL like SwiftShader blocks the main
 * thread far longer than XNNPACK CPU), and still requires WebGL for frame
 * texture uploads on the CPU delegate. */
const defaultDetectWebGLSupport = (): WebGLSupportLevel => {
  const hardwareCanvas = createProbeCanvas();
  if (hardwareCanvas === null) {
    return 'gpu';
  }
  const hardwareWebGL2 = probeWebGLContext(hardwareCanvas, 'webgl2', {
    failIfMajorPerformanceCaveat: true,
  });
  if (hardwareWebGL2.available && !hardwareWebGL2.isSoftware) {
    return 'gpu';
  }
  if (hardwareWebGL2.available) {
    return 'cpu-only';
  }
  const fallbackWebGL2Canvas = createProbeCanvas();
  if (
    fallbackWebGL2Canvas !== null &&
    probeWebGLContext(fallbackWebGL2Canvas, 'webgl2').available
  ) {
    return 'cpu-only';
  }
  const fallbackWebGL1Canvas = createProbeCanvas();
  if (
    fallbackWebGL1Canvas !== null &&
    probeWebGLContext(fallbackWebGL1Canvas, 'webgl').available
  ) {
    return 'cpu-only';
  }
  return 'none';
};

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
  const detectWebGLSupport =
    options?.detectWebGLSupport ?? defaultDetectWebGLSupport;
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

    const webglSupport = detectWebGLSupport();
    if (webglSupport === 'none') {
      throw createCodedError(
        POSTURE_ERROR_CODES.landmarkerInitFailed,
        'WebGL context is unavailable for MediaPipe PoseLandmarker.',
      );
    }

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

    let gpuError: unknown = 'Hardware WebGL 2 unavailable';
    if (webglSupport === 'gpu') {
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

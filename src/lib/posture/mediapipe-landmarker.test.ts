// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';

import {
  createMediaPipeLandmarker,
  type MediaPipeFrameInput,
  type MediaPipeVisionLoader,
  type PoseLandmarkerInstance,
} from './mediapipe-landmarker';
import { POSTURE_ERROR_CODES } from './types';

const createMockInstance = (
  overrides: Partial<PoseLandmarkerInstance> = {},
): PoseLandmarkerInstance => ({
  close: vi.fn(),
  detectForVideo: vi.fn(() => ({
    landmarks: [[{ visibility: 0.95, x: 0.5, y: 0.35 }]],
  })),
  ...overrides,
});

const mockFrame = {} as MediaPipeFrameInput;

describe('createMediaPipeLandmarker', () => {
  it('initializes with GPU delegate, offline asset paths, and VIDEO options', async () => {
    const gpuInstance = createMockInstance();
    const loader: MediaPipeVisionLoader = {
      createPoseLandmarker: vi.fn(async () => gpuInstance),
      forVisionTasks: vi.fn(async () => ({ wasm: true })),
    };

    const landmarker = createMediaPipeLandmarker({
      baseUrl: 'upright-asset://mediapipe/',
      loader,
    });

    const delegate = await landmarker.initialize();
    expect(delegate).toBe('GPU');
    expect(landmarker.getActiveDelegate()).toBe('GPU');
    expect(loader.forVisionTasks).toHaveBeenCalledWith(
      'upright-asset://mediapipe/wasm',
    );
    expect(loader.createPoseLandmarker).toHaveBeenCalledWith(
      { wasm: true },
      {
        baseOptions: {
          delegate: 'GPU',
          modelAssetPath:
            'upright-asset://mediapipe/models/pose_landmarker_lite.task',
        },
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
        numPoses: 1,
        outputSegmentationMasks: false,
        runningMode: 'VIDEO',
      },
    );

    const detected = await landmarker.detect(mockFrame, 1000);
    expect(detected).toEqual([{ visibility: 0.95, x: 0.5, y: 0.35 }]);

    landmarker.close();
    expect(gpuInstance.close).toHaveBeenCalledTimes(1);
    expect(landmarker.getActiveDelegate()).toBeNull();
    expect(await landmarker.detect(mockFrame, 1200)).toBeNull();
  });

  it('falls back to CPU when GPU initialization fails', async () => {
    const cpuInstance = createMockInstance({
      detectForVideo: vi.fn(() => ({ landmarks: [] })),
    });
    const createPoseLandmarker = vi
      .fn<MediaPipeVisionLoader['createPoseLandmarker']>()
      .mockRejectedValueOnce(new Error('WebGL unavailable'))
      .mockResolvedValueOnce(cpuInstance);

    const landmarker = createMediaPipeLandmarker({
      baseUrl: '/mediapipe',
      loader: {
        createPoseLandmarker,
        forVisionTasks: vi.fn(async () => ({ wasm: true })),
      },
    });

    const delegate = await landmarker.initialize();
    expect(delegate).toBe('CPU');
    expect(landmarker.getActiveDelegate()).toBe('CPU');
    expect(createPoseLandmarker).toHaveBeenCalledTimes(2);
    expect(createPoseLandmarker.mock.calls[0]?.[1]?.baseOptions?.delegate).toBe(
      'GPU',
    );
    expect(createPoseLandmarker.mock.calls[1]?.[1]?.baseOptions?.delegate).toBe(
      'CPU',
    );

    expect(await landmarker.detect(mockFrame, 1000)).toBeNull();
  });

  it('falls back from GPU to CPU seamlessly when the first inference throws', async () => {
    const gpuInstance = createMockInstance({
      detectForVideo: vi.fn(() => {
        throw new Error('WebGL context lost');
      }),
    });
    const cpuInstance = createMockInstance({
      detectForVideo: vi.fn(() => ({
        landmarks: [[{ visibility: 0.9, x: 0.5, y: 0.3 }]],
      })),
    });

    const createPoseLandmarker = vi
      .fn<MediaPipeVisionLoader['createPoseLandmarker']>()
      .mockResolvedValueOnce(gpuInstance)
      .mockResolvedValueOnce(cpuInstance);

    const landmarker = createMediaPipeLandmarker({
      baseUrl: '/mediapipe',
      loader: {
        createPoseLandmarker,
        forVisionTasks: vi.fn(async () => ({ wasm: true })),
      },
    });

    expect(await landmarker.initialize()).toBe('GPU');

    const result = await landmarker.detect(mockFrame, 200);
    expect(result).toEqual([{ visibility: 0.9, x: 0.5, y: 0.3 }]);
    expect(gpuInstance.close).toHaveBeenCalledTimes(1);
    expect(landmarker.getActiveDelegate()).toBe('CPU');
  });

  it('throws coded landmarkerInitFailed when WASM or both GPU and CPU init fail', async () => {
    const wasmFail = createMediaPipeLandmarker({
      baseUrl: '/mediapipe',
      loader: {
        createPoseLandmarker: vi.fn(),
        forVisionTasks: vi.fn(async () => {
          throw new Error('wasm missing');
        }),
      },
    });
    await expect(wasmFail.initialize()).rejects.toMatchObject({
      code: POSTURE_ERROR_CODES.landmarkerInitFailed,
    });

    const bothFail = createMediaPipeLandmarker({
      baseUrl: '/mediapipe',
      loader: {
        createPoseLandmarker: vi.fn(async () => {
          throw new Error('init error');
        }),
        forVisionTasks: vi.fn(async () => ({ wasm: true })),
      },
    });
    await expect(bothFail.initialize()).rejects.toMatchObject({
      code: POSTURE_ERROR_CODES.landmarkerInitFailed,
    });
    expect(bothFail.getActiveDelegate()).toBeNull();
  });

  it('throws coded landmarkerRuntimeFailed when fallback or post-init inference fails', async () => {
    const gpuInstance = createMockInstance({
      detectForVideo: vi.fn(() => {
        throw new Error('gpu boom');
      }),
    });
    const createPoseLandmarker = vi
      .fn<MediaPipeVisionLoader['createPoseLandmarker']>()
      .mockResolvedValueOnce(gpuInstance)
      .mockRejectedValueOnce(new Error('cpu boom'));

    const landmarker = createMediaPipeLandmarker({
      baseUrl: '/mediapipe',
      loader: {
        createPoseLandmarker,
        forVisionTasks: vi.fn(async () => ({ wasm: true })),
      },
    });
    await landmarker.initialize();

    await expect(landmarker.detect(mockFrame, 200)).rejects.toMatchObject({
      code: POSTURE_ERROR_CODES.landmarkerRuntimeFailed,
    });
    expect(landmarker.getActiveDelegate()).toBeNull();

    const laterFailInstance = createMockInstance({
      detectForVideo: vi
        .fn()
        .mockReturnValueOnce({
          landmarks: [[{ visibility: 0.9, x: 0.5, y: 0.3 }]],
        })
        .mockImplementationOnce(() => {
          throw new Error('later frame failure');
        }),
    });
    const landmarker2 = createMediaPipeLandmarker({
      baseUrl: '/mediapipe',
      loader: {
        createPoseLandmarker: vi.fn(async () => laterFailInstance),
        forVisionTasks: vi.fn(async () => ({ wasm: true })),
      },
    });
    await landmarker2.initialize();
    await landmarker2.detect(mockFrame, 200);
    await expect(landmarker2.detect(mockFrame, 400)).rejects.toMatchObject({
      code: POSTURE_ERROR_CODES.landmarkerRuntimeFailed,
    });
  });

  it('closes cleanly if disposed while initialize is in flight', async () => {
    let resolveCreate!: (instance: PoseLandmarkerInstance) => void;
    const created = createMockInstance();
    const landmarker = createMediaPipeLandmarker({
      baseUrl: '/mediapipe',
      loader: {
        createPoseLandmarker: vi.fn(
          () =>
            new Promise<PoseLandmarkerInstance>((resolve) => {
              resolveCreate = resolve;
            }),
        ),
        forVisionTasks: vi.fn(async () => ({ wasm: true })),
      },
    });

    const initPromise = landmarker.initialize();
    await Promise.resolve();
    landmarker.close();
    resolveCreate(created);

    await expect(initPromise).rejects.toThrow(/closed during initialization/i);
    expect(created.close).toHaveBeenCalledTimes(1);
    expect(landmarker.getActiveDelegate()).toBeNull();
  });

  it('skips GPU init when WebGL is cpu-only and fails fast when WebGL is unavailable', async () => {
    const cpuInstance = createMockInstance();
    const createPoseLandmarker = vi
      .fn<MediaPipeVisionLoader['createPoseLandmarker']>()
      .mockResolvedValueOnce(cpuInstance);
    const forVisionTasks = vi.fn(async () => ({ wasm: true }));

    const cpuOnlyLandmarker = createMediaPipeLandmarker({
      baseUrl: '/mediapipe',
      detectWebGLSupport: () => 'cpu-only',
      loader: {
        createPoseLandmarker,
        forVisionTasks,
      },
    });

    expect(await cpuOnlyLandmarker.initialize()).toBe('CPU');
    expect(cpuOnlyLandmarker.getActiveDelegate()).toBe('CPU');
    expect(createPoseLandmarker).toHaveBeenCalledTimes(1);
    expect(createPoseLandmarker.mock.calls[0]?.[1]?.baseOptions?.delegate).toBe(
      'CPU',
    );

    const noWebGLForVisionTasks = vi.fn(async () => ({ wasm: true }));
    const noWebGLCreatePoseLandmarker = vi.fn();
    const noWebGLLandmarker = createMediaPipeLandmarker({
      baseUrl: '/mediapipe',
      detectWebGLSupport: () => 'none',
      loader: {
        createPoseLandmarker: noWebGLCreatePoseLandmarker,
        forVisionTasks: noWebGLForVisionTasks,
      },
    });

    await expect(noWebGLLandmarker.initialize()).rejects.toMatchObject({
      code: POSTURE_ERROR_CODES.landmarkerInitFailed,
    });
    expect(noWebGLForVisionTasks).not.toHaveBeenCalled();
    expect(noWebGLCreatePoseLandmarker).not.toHaveBeenCalled();
  });

  it('probes OffscreenCanvas WebGL contexts and treats software WebGL renderers as cpu-only', async () => {
    const previousOffscreenCanvas = globalThis.OffscreenCanvas;

    const createMockWebGLContext = (
      renderer: string,
      loseContext = vi.fn(),
    ) => ({
      getExtension: vi.fn((name: string) => {
        if (name === 'WEBGL_debug_renderer_info') {
          return { UNMASKED_RENDERER_WEBGL: 0x9246 };
        }
        if (name === 'WEBGL_lose_context') {
          return { loseContext };
        }
        return null;
      }),
      getParameter: vi.fn((pname: number) =>
        pname === 0x9246 ? renderer : 'WebKit WebGL',
      ),
      RENDERER: 0x1f01,
    });

    try {
      const swiftShaderLoseContext = vi.fn();
      const swiftShaderGetContext = vi.fn(() =>
        createMockWebGLContext(
          'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)',
          swiftShaderLoseContext,
        ),
      );
      globalThis.OffscreenCanvas = class {
        getContext = swiftShaderGetContext;
      } as unknown as typeof OffscreenCanvas;

      const cpuInstance = createMockInstance();
      const createPoseLandmarker = vi
        .fn<MediaPipeVisionLoader['createPoseLandmarker']>()
        .mockResolvedValueOnce(cpuInstance);
      const swiftShaderLandmarker = createMediaPipeLandmarker({
        baseUrl: '/mediapipe',
        loader: {
          createPoseLandmarker,
          forVisionTasks: vi.fn(async () => ({ wasm: true })),
        },
      });

      expect(await swiftShaderLandmarker.initialize()).toBe('CPU');
      expect(createPoseLandmarker).toHaveBeenCalledTimes(1);
      expect(
        createPoseLandmarker.mock.calls[0]?.[1]?.baseOptions?.delegate,
      ).toBe('CPU');
      expect(swiftShaderLoseContext).toHaveBeenCalledTimes(1);

      const hardwareLoseContext = vi.fn();
      const hardwareGetContext = vi.fn(() =>
        createMockWebGLContext('ANGLE (Apple, Apple M2)', hardwareLoseContext),
      );
      globalThis.OffscreenCanvas = class {
        getContext = hardwareGetContext;
      } as unknown as typeof OffscreenCanvas;

      const gpuInstance = createMockInstance();
      const hardwareCreate = vi
        .fn<MediaPipeVisionLoader['createPoseLandmarker']>()
        .mockResolvedValueOnce(gpuInstance);
      const hardwareLandmarker = createMediaPipeLandmarker({
        baseUrl: '/mediapipe',
        loader: {
          createPoseLandmarker: hardwareCreate,
          forVisionTasks: vi.fn(async () => ({ wasm: true })),
        },
      });

      expect(await hardwareLandmarker.initialize()).toBe('GPU');
      expect(hardwareCreate).toHaveBeenCalledTimes(1);
      expect(hardwareCreate.mock.calls[0]?.[1]?.baseOptions?.delegate).toBe(
        'GPU',
      );
      expect(hardwareLoseContext).toHaveBeenCalledTimes(1);

      const noWebGLGetContext = vi
        .fn()
        .mockReturnValueOnce(null)
        .mockReturnValueOnce(null)
        .mockImplementationOnce(() => {
          throw new Error('WebGL disabled');
        });
      globalThis.OffscreenCanvas = class {
        getContext = noWebGLGetContext;
      } as unknown as typeof OffscreenCanvas;

      const noWebGLLandmarker = createMediaPipeLandmarker({
        baseUrl: '/mediapipe',
        loader: {
          createPoseLandmarker: vi.fn(),
          forVisionTasks: vi.fn(),
        },
      });

      await expect(noWebGLLandmarker.initialize()).rejects.toMatchObject({
        code: POSTURE_ERROR_CODES.landmarkerInitFailed,
      });
      expect(noWebGLGetContext).toHaveBeenNthCalledWith(1, 'webgl2', {
        failIfMajorPerformanceCaveat: true,
      });
      expect(noWebGLGetContext).toHaveBeenNthCalledWith(2, 'webgl2', undefined);
      expect(noWebGLGetContext).toHaveBeenNthCalledWith(3, 'webgl', undefined);
    } finally {
      globalThis.OffscreenCanvas = previousOffscreenCanvas;
    }
  });

  it('blocks MediaPipe ODML telemetry fetches without affecting local or app fetches', async () => {
    const previousFetch = globalThis.fetch;
    const underlyingFetch = vi.fn(
      async () => new Response('ok', { status: 200 }),
    );
    globalThis.fetch = underlyingFetch;

    try {
      const landmarker = createMediaPipeLandmarker({
        baseUrl: '/mediapipe',
        loader: {
          createPoseLandmarker: vi.fn(async () => createMockInstance()),
          forVisionTasks: vi.fn(async () => ({ wasm: true })),
        },
      });

      await landmarker.initialize();
      const wrappedOnce = globalThis.fetch;
      await landmarker.initialize();
      expect(globalThis.fetch).toBe(wrappedOnce);

      const blockedString = await globalThis.fetch(
        'https://odml.pa.googleapis.com/v1/log',
        { method: 'POST' },
      );
      expect(blockedString.ok).toBe(false);
      expect(blockedString.status).toBe(403);

      const blockedUrl = await globalThis.fetch(
        new URL('https://odml.pa.googleapis.com/v1/log'),
      );
      expect(blockedUrl.status).toBe(403);

      const blockedRequest = await globalThis.fetch(
        new Request('https://odml.pa.googleapis.com/v1/log', {
          method: 'POST',
        }),
      );
      expect(blockedRequest.status).toBe(403);
      expect(underlyingFetch).not.toHaveBeenCalled();

      const localAsset = await globalThis.fetch(
        '/mediapipe/wasm/vision_wasm_internal.wasm',
      );
      expect(localAsset.status).toBe(200);

      const assetScheme = await globalThis.fetch(
        'upright-asset://mediapipe/models/pose_landmarker_lite.task',
      );
      expect(assetScheme.status).toBe(200);
      expect(underlyingFetch).toHaveBeenCalledTimes(2);
    } finally {
      globalThis.fetch = previousFetch;
    }
  });
});

import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MEDIAPIPE_ASSET_SCHEME } from '../shared/ipc';
import {
  createMediaPipeAssetHandler,
  MEDIAPIPE_PRIVILEGED_SCHEME,
  registerMediaPipeAssetProtocol,
  resolveMediaPipeAssetPath,
} from './mediapipe-assets';

describe('mediapipe-assets', () => {
  let assetsRootDir = '';

  beforeEach(async () => {
    assetsRootDir = await fs.mkdtemp(
      path.join(os.tmpdir(), 'upright-mediapipe-assets-'),
    );
    await fs.mkdir(path.join(assetsRootDir, 'wasm'), { recursive: true });
    await fs.mkdir(path.join(assetsRootDir, 'models'), { recursive: true });
    await fs.writeFile(
      path.join(assetsRootDir, 'wasm', 'vision_wasm_internal.js'),
      'console.log("wasm");',
    );
    await fs.writeFile(
      path.join(assetsRootDir, 'wasm', 'vision_wasm_internal.wasm'),
      Buffer.from([0x00, 0x61, 0x73, 0x6d]),
    );
    await fs.writeFile(
      path.join(assetsRootDir, 'models', 'pose_landmarker_lite.task'),
      Buffer.from([0x50, 0x4b, 0x03, 0x04]),
    );
    await fs.writeFile(path.join(assetsRootDir, 'secret.html'), '<h1>no</h1>');
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    if (assetsRootDir) {
      await fs.rm(assetsRootDir, { force: true, recursive: true });
    }
  });

  it('exports the expected privileged scheme definition', () => {
    expect(MEDIAPIPE_PRIVILEGED_SCHEME).toEqual({
      privileges: {
        corsEnabled: true,
        secure: true,
        standard: true,
        supportFetchAPI: true,
      },
      scheme: MEDIAPIPE_ASSET_SCHEME,
    });
  });

  it('resolves valid allowlisted MediaPipe asset URLs and rejects unsafe or invalid ones', () => {
    expect(
      resolveMediaPipeAssetPath(
        'upright-asset://mediapipe/wasm/vision_wasm_internal.js',
        assetsRootDir,
      ),
    ).toEqual({
      contentType: 'application/javascript',
      filePath: path.join(assetsRootDir, 'wasm', 'vision_wasm_internal.js'),
      ok: true,
    });

    expect(
      resolveMediaPipeAssetPath(
        'upright-asset://mediapipe/wasm/vision_wasm_internal.wasm',
        assetsRootDir,
      ),
    ).toEqual({
      contentType: 'application/wasm',
      filePath: path.join(assetsRootDir, 'wasm', 'vision_wasm_internal.wasm'),
      ok: true,
    });

    expect(
      resolveMediaPipeAssetPath(
        'upright-asset://mediapipe/models/pose_landmarker_lite.task',
        assetsRootDir,
      ),
    ).toEqual({
      contentType: 'application/octet-stream',
      filePath: path.join(assetsRootDir, 'models', 'pose_landmarker_lite.task'),
      ok: true,
    });

    expect(resolveMediaPipeAssetPath('not-a-valid-url', assetsRootDir)).toEqual(
      { ok: false, status: 400 },
    );
    expect(
      resolveMediaPipeAssetPath(
        'upright-asset://mediapipe/wasm/%E0%A4%A.js',
        assetsRootDir,
      ),
    ).toEqual({ ok: false, status: 400 });

    const forbiddenUrls = [
      'https://mediapipe/wasm/vision_wasm_internal.js',
      'upright-asset://other-host/wasm/vision_wasm_internal.js',
      'upright-asset://mediapipe:8080/wasm/vision_wasm_internal.js',
      'upright-asset://mediapipe:/wasm/vision_wasm_internal.js',
      'upright-asset://user:pass@mediapipe/wasm/vision_wasm_internal.js',
      'upright-asset://mediapipe/',
      'upright-asset://mediapipe',
      'upright-asset://mediapipe/wasm//vision_wasm_internal.js',
      'upright-asset://mediapipe/./wasm/vision_wasm_internal.js',
      'upright-asset://mediapipe/../secret.js',
      'upright-asset://mediapipe/wasm/%2e%2e/%2e%2e/secret.js',
      'upright-asset://mediapipe/wasm/..%5csecret.js',
      'upright-asset://mediapipe/wasm/vision%00.js',
      'upright-asset://mediapipe/secret.html',
      'upright-asset://mediapipe/wasm/readme.txt',
      'upright-asset://mediapipe/wasm/noext',
    ];

    for (const url of forbiddenUrls) {
      expect(resolveMediaPipeAssetPath(url, assetsRootDir)).toEqual({
        ok: false,
        status: 403,
      });
    }
  });

  it('serves GET and HEAD requests with proper MIME types and CORS headers', async () => {
    const handler = createMediaPipeAssetHandler({ assetsRootDir });

    const jsResponse = await handler(
      new Request('upright-asset://mediapipe/wasm/vision_wasm_internal.js'),
    );
    expect(jsResponse.status).toBe(200);
    expect(jsResponse.headers.get('Content-Type')).toBe(
      'application/javascript',
    );
    expect(jsResponse.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(jsResponse.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(await jsResponse.text()).toBe('console.log("wasm");');

    const wasmResponse = await handler(
      new Request('upright-asset://mediapipe/wasm/vision_wasm_internal.wasm'),
    );
    expect(wasmResponse.status).toBe(200);
    expect(wasmResponse.headers.get('Content-Type')).toBe('application/wasm');
    expect(new Uint8Array(await wasmResponse.arrayBuffer())).toEqual(
      new Uint8Array([0x00, 0x61, 0x73, 0x6d]),
    );

    const taskResponse = await handler(
      new Request('upright-asset://mediapipe/models/pose_landmarker_lite.task'),
    );
    expect(taskResponse.status).toBe(200);
    expect(taskResponse.headers.get('Content-Type')).toBe(
      'application/octet-stream',
    );
    expect(new Uint8Array(await taskResponse.arrayBuffer())).toEqual(
      new Uint8Array([0x50, 0x4b, 0x03, 0x04]),
    );

    const headResponse = await handler(
      new Request('upright-asset://mediapipe/wasm/vision_wasm_internal.wasm', {
        method: 'HEAD',
      }),
    );
    expect(headResponse.status).toBe(200);
    expect(headResponse.headers.get('Content-Type')).toBe('application/wasm');
    expect(headResponse.headers.get('Content-Length')).toBe('4');
    expect(await headResponse.text()).toBe('');
  });

  it('returns 405, 403, 400, 404, and 500 responses for invalid, missing, or unreadable requests', async () => {
    const handler = createMediaPipeAssetHandler({ assetsRootDir });

    const postResponse = await handler(
      new Request('upright-asset://mediapipe/wasm/vision_wasm_internal.js', {
        method: 'POST',
      }),
    );
    expect(postResponse.status).toBe(405);

    const badUrlResponse = await handler(
      new Request('upright-asset://mediapipe/wasm/%E0%A4%A.js'),
    );
    expect(badUrlResponse.status).toBe(400);

    const forbiddenResponse = await handler(
      new Request('upright-asset://mediapipe/secret.html'),
    );
    expect(forbiddenResponse.status).toBe(403);

    const missingResponse = await handler(
      new Request('upright-asset://mediapipe/wasm/missing.wasm'),
    );
    expect(missingResponse.status).toBe(404);

    await fs.mkdir(path.join(assetsRootDir, 'wasm', 'folder.js'));
    const dirResponse = await handler(
      new Request('upright-asset://mediapipe/wasm/folder.js'),
    );
    expect(dirResponse.status).toBe(404);

    vi.spyOn(fs, 'readFile').mockRejectedValueOnce(
      Object.assign(new Error('permission denied'), { code: 'EACCES' }),
    );
    const errorResponse = await handler(
      new Request('upright-asset://mediapipe/wasm/vision_wasm_internal.js'),
    );
    expect(errorResponse.status).toBe(500);

    vi.spyOn(fs, 'readFile').mockRejectedValueOnce('unknown failure');
    const nonErrorResponse = await handler(
      new Request('upright-asset://mediapipe/wasm/vision_wasm_internal.js'),
    );
    expect(nonErrorResponse.status).toBe(500);
  });

  it('registers the custom protocol handler on the upright-asset scheme', async () => {
    let registeredHandler:
      ((request: Request) => Promise<Response> | Response) | undefined;
    const handle = vi.fn(
      (
        _scheme: string,
        handler: (request: Request) => Promise<Response> | Response,
      ) => {
        registeredHandler = handler;
      },
    );

    registerMediaPipeAssetProtocol({ handle }, { assetsRootDir });

    expect(handle).toHaveBeenCalledTimes(1);
    expect(handle).toHaveBeenCalledWith(
      MEDIAPIPE_ASSET_SCHEME,
      expect.any(Function),
    );
    if (!registeredHandler) {
      throw new Error('Expected protocol handler to be registered');
    }
    const response = await registeredHandler(
      new Request('upright-asset://mediapipe/wasm/vision_wasm_internal.js'),
    );
    expect(response.status).toBe(200);
  });
});

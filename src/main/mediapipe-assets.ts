import type { CustomScheme } from 'electron';

import fs from 'node:fs/promises';
import path from 'node:path';

import { MEDIAPIPE_ASSET_HOST, MEDIAPIPE_ASSET_SCHEME } from '../shared/ipc';

const ALLOWED_ASSET_MIME_TYPES: Record<string, string> = {
  '.js': 'application/javascript',
  '.task': 'application/octet-stream',
  '.wasm': 'application/wasm',
};

type MediaPipeAssetProtocol = {
  handle: (
    scheme: string,
    handler: (request: Request) => Promise<Response> | Response,
  ) => void;
};

type MediaPipeAssetProtocolOptions = {
  assetsRootDir: string;
};

type ResolvedAssetResult =
  | { contentType: string; filePath: string; ok: true }
  | { ok: false; status: 400 | 403 };

export const MEDIAPIPE_PRIVILEGED_SCHEME: CustomScheme = {
  privileges: {
    corsEnabled: true,
    secure: true,
    standard: true,
    supportFetchAPI: true,
  },
  scheme: MEDIAPIPE_ASSET_SCHEME,
};

export const resolveMediaPipeAssetPath = (
  requestUrl: string,
  assetsRootDir: string,
): ResolvedAssetResult => {
  let parsed: URL;
  try {
    parsed = new URL(requestUrl);
  } catch {
    return { ok: false, status: 400 };
  }

  if (
    parsed.protocol !== `${MEDIAPIPE_ASSET_SCHEME}:` ||
    parsed.hostname !== MEDIAPIPE_ASSET_HOST ||
    parsed.port !== '' ||
    parsed.username !== '' ||
    parsed.password !== ''
  ) {
    return { ok: false, status: 403 };
  }

  const authorityPrefix = `${MEDIAPIPE_ASSET_SCHEME}://${MEDIAPIPE_ASSET_HOST}`;
  if (!requestUrl.toLowerCase().startsWith(authorityPrefix)) {
    return { ok: false, status: 403 };
  }

  const rawRemainder = requestUrl.slice(authorityPrefix.length);
  const rawPathPart = rawRemainder.split(/[?#]/u, 1)[0] ?? '';

  let decodedPathname: string;
  let decodedRawPath: string;
  try {
    decodedPathname = decodeURIComponent(parsed.pathname);
    decodedRawPath = decodeURIComponent(rawPathPart);
  } catch {
    return { ok: false, status: 400 };
  }

  if (
    decodedPathname !== decodedRawPath ||
    decodedRawPath.includes('\0') ||
    decodedRawPath.includes('\\')
  ) {
    return { ok: false, status: 403 };
  }

  const rawRelativePath = decodedRawPath.startsWith('/')
    ? decodedRawPath.slice(1)
    : decodedRawPath;
  if (rawRelativePath.length === 0) {
    return { ok: false, status: 403 };
  }

  const segments = rawRelativePath.split('/');
  if (
    segments.some(
      (segment) => segment.length === 0 || segment === '.' || segment === '..',
    )
  ) {
    return { ok: false, status: 403 };
  }

  const extension = path.extname(rawRelativePath).toLowerCase();
  const contentType = ALLOWED_ASSET_MIME_TYPES[extension];
  if (!contentType) {
    return { ok: false, status: 403 };
  }

  const resolvedRoot = path.resolve(assetsRootDir);
  const candidatePath = path.resolve(resolvedRoot, ...segments);
  const relative = path.relative(resolvedRoot, candidatePath);
  if (
    relative.length === 0 ||
    relative === '..' ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  ) {
    return { ok: false, status: 403 };
  }

  return {
    contentType,
    filePath: candidatePath,
    ok: true,
  };
};

export const createMediaPipeAssetHandler =
  ({ assetsRootDir }: MediaPipeAssetProtocolOptions) =>
  async (request: Request): Promise<Response> => {
    const method = request.method.toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') {
      return new Response('Method Not Allowed', { status: 405 });
    }

    const resolved = resolveMediaPipeAssetPath(request.url, assetsRootDir);
    if (!resolved.ok) {
      return new Response(
        resolved.status === 400 ? 'Bad Request' : 'Forbidden',
        { status: resolved.status },
      );
    }

    try {
      const content = await fs.readFile(resolved.filePath);
      return new Response(method === 'HEAD' ? null : new Uint8Array(content), {
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Content-Length': String(content.byteLength),
          'Content-Type': resolved.contentType,
          'X-Content-Type-Options': 'nosniff',
        },
        status: 200,
      });
    } catch (error) {
      const errorCode =
        typeof error === 'object' && error !== null && 'code' in error
          ? (error as NodeJS.ErrnoException).code
          : undefined;
      if (
        errorCode === 'ENOENT' ||
        errorCode === 'EISDIR' ||
        errorCode === 'ENOTDIR'
      ) {
        return new Response('Not Found', { status: 404 });
      }
      return new Response('Internal Server Error', { status: 500 });
    }
  };

export const registerMediaPipeAssetProtocol = (
  targetProtocol: MediaPipeAssetProtocol,
  options: MediaPipeAssetProtocolOptions,
): void => {
  targetProtocol.handle(
    MEDIAPIPE_ASSET_SCHEME,
    createMediaPipeAssetHandler(options),
  );
};

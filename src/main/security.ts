import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { MEDIAPIPE_ASSET_SCHEME } from '../shared/ipc';

const AUTH_SCHEME_PATTERN = /\b(Bearer|Basic)\s+[^\s&;,"'}]+/giu;
const SECRET_KV_PATTERN =
  /(['"]?)\b(authorization|api[_-]?key|passwd|password|secret|token)\1\s*([:=])\s*(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|(?:\b(?:Bearer|Basic)\s+)?["']?[^\s&;,"'}]+)/giu;

type ChildProcessGoneDetails = {
  exitCode: number;
  name?: string;
  reason: string;
  serviceName?: string;
  type: string;
};

type ContentSecurityPolicyOptions = {
  convexUrl?: string;
  devServerUrl?: string;
};

type CrashHandlerApp = {
  getVersion: () => string;
  on: {
    (
      event: 'render-process-gone',
      listener: (
        event: unknown,
        webContents: RenderProcessWebContents,
        details: RenderProcessGoneDetails,
      ) => void,
    ): unknown;
    (
      event: 'child-process-gone',
      listener: (event: unknown, details: ChildProcessGoneDetails) => void,
    ): unknown;
  };
};

type CrashHandlerProcess = {
  on: {
    (
      event: 'uncaughtException',
      listener: (error: Error, origin?: string) => void,
    ): unknown;
    (
      event: 'unhandledRejection',
      listener: (reason: unknown, promise?: Promise<unknown>) => void,
    ): unknown;
  };
};

type CspHeadersReceivedDetails = {
  resourceType?: string;
  responseHeaders?: Record<string, string[]>;
  url: string;
};

type CspHeadersReceivedResponse = {
  responseHeaders?: Record<string, string | string[]>;
};

type CspSession = {
  webRequest: {
    onHeadersReceived: (
      listener: (
        details: CspHeadersReceivedDetails,
        callback: (response: CspHeadersReceivedResponse) => void,
      ) => void,
    ) => void;
  };
};

type HardenedWebContents = {
  on: {
    (
      event: 'will-navigate',
      listener: (event: WillNavigateEvent, url: string) => void,
    ): unknown;
    (
      event: 'will-redirect',
      listener: (event: WillNavigateEvent, url: string) => void,
    ): unknown;
  };
  setWindowOpenHandler: (handler: () => { action: 'deny' }) => void;
};

type HardenWebContentsOptions = {
  devServerUrl?: string;
  platform?: NodeJS.Platform;
  rendererHtmlPath?: string;
};

type InstallCrashHandlersOptions = {
  app: CrashHandlerApp;
  logError?: (entry: string) => void;
  processObj?: CrashHandlerProcess;
};

type PermissionCheckDetails = {
  isMainFrame?: boolean;
  requestingUrl?: string;
  securityOrigin?: string;
};

type PermissionHandlerOptions = {
  devServerUrl?: string;
  platform?: NodeJS.Platform;
  rendererHtmlPath?: string;
};

type PermissionRequestDetails = {
  isMainFrame?: boolean;
  requestingUrl?: string;
  securityOrigin?: string;
};

type PermissionSession = {
  setPermissionCheckHandler: (
    handler:
      | ((
          webContents: null | PermissionWebContents,
          permission: string,
          requestingOrigin: string,
          details: PermissionCheckDetails,
        ) => boolean)
      | null,
  ) => void;
  setPermissionRequestHandler: (
    handler:
      | ((
          webContents: PermissionWebContents,
          permission: string,
          callback: (permissionGranted: boolean) => void,
          details: PermissionRequestDetails,
        ) => void)
      | null,
  ) => void;
};

type PermissionWebContents = {
  getURL: () => string;
};

type RenderProcessGoneDetails = {
  exitCode: number;
  reason: string;
};

type RenderProcessWebContents = {
  id: number;
};

type SerializedError = {
  message: string;
  name: string;
  stack?: string;
};

type WillNavigateEvent = {
  preventDefault: () => void;
  url?: string;
};

const uniqueValues = (values: readonly string[]): string[] => [
  ...new Set(values),
];

const parseHttpOrigin = (rawUrl: string | undefined): null | string => {
  const trimmed = rawUrl?.trim();
  if (!trimmed) {
    return null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
};

const deriveConvexConnectOrigins = (
  convexUrl: string | undefined,
): string[] => {
  const trimmed = convexUrl?.trim();
  if (!trimmed) {
    return [];
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return [parsed.origin, `wss://${parsed.host}`];
    }
    if (parsed.protocol === 'http:') {
      return [parsed.origin, `ws://${parsed.host}`];
    }
    return [];
  } catch {
    return [];
  }
};

const normalizeLocalFilePath = (
  filePath: string,
  platform: NodeJS.Platform,
): string => {
  const resolved = path.resolve(filePath);
  return platform === 'win32' ? resolved.toLowerCase() : resolved;
};

const isAllowedNavigationUrl = (
  navigationUrl: string,
  options: HardenWebContentsOptions,
): boolean => {
  const hasDevServer = Boolean(options.devServerUrl?.trim());
  const devOrigin = parseHttpOrigin(options.devServerUrl);

  let parsedTarget: URL;
  try {
    parsedTarget = new URL(navigationUrl);
  } catch {
    return false;
  }

  if (hasDevServer) {
    return devOrigin !== null && parsedTarget.origin === devOrigin;
  }

  const allowedFilePath = options.rendererHtmlPath?.trim();
  if (
    !allowedFilePath ||
    parsedTarget.protocol !== 'file:' ||
    parsedTarget.hostname !== ''
  ) {
    return false;
  }

  try {
    const platform = options.platform ?? process.platform;
    return (
      normalizeLocalFilePath(fileURLToPath(parsedTarget), platform) ===
      normalizeLocalFilePath(allowedFilePath, platform)
    );
  } catch {
    return false;
  }
};

const isLocalFileUrl = (rawUrl: string): boolean => {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'file:' && parsed.hostname === '';
  } catch {
    return false;
  }
};

const isAllowedMediaOrigin = (
  candidateUrl: string | undefined,
  requestingOrigin: string | undefined,
  webContentsUrl: string | undefined,
  options: PermissionHandlerOptions,
): boolean => {
  const hasDevServer = Boolean(options.devServerUrl?.trim());
  if (hasDevServer) {
    const devOrigin = parseHttpOrigin(options.devServerUrl);
    if (devOrigin === null) {
      return false;
    }
    const target = candidateUrl?.trim() || requestingOrigin?.trim();
    return Boolean(target && parseHttpOrigin(target) === devOrigin);
  }

  const hasRendererPath = Boolean(options.rendererHtmlPath?.trim());
  const matchesAllowedFile = (targetUrl: string): boolean =>
    hasRendererPath
      ? isAllowedNavigationUrl(targetUrl, options)
      : isLocalFileUrl(targetUrl);

  const trimmedCandidate = candidateUrl?.trim();
  if (trimmedCandidate) {
    return matchesAllowedFile(trimmedCandidate);
  }

  const trimmedOrigin = requestingOrigin?.trim();
  if (trimmedOrigin) {
    if (trimmedOrigin !== 'file://' && !isLocalFileUrl(trimmedOrigin)) {
      return false;
    }
    const trimmedWebContentsUrl = webContentsUrl?.trim();
    if (hasRendererPath && trimmedWebContentsUrl) {
      return isAllowedNavigationUrl(trimmedWebContentsUrl, options);
    }
    return true;
  }

  const trimmedWebContentsUrl = webContentsUrl?.trim();
  if (trimmedWebContentsUrl) {
    return matchesAllowedFile(trimmedWebContentsUrl);
  }

  return false;
};

const shouldApplyCsp = (
  requestUrl: string,
  devOrigin: null | string,
): boolean => {
  try {
    const parsed = new URL(requestUrl);
    if (parsed.protocol === 'file:') {
      return true;
    }
    return devOrigin !== null && parsed.origin === devOrigin;
  } catch {
    return false;
  }
};

const redactSecrets = (value: string): string =>
  value
    .replace(AUTH_SCHEME_PATTERN, '$1 [REDACTED]')
    .replace(SECRET_KV_PATTERN, '$1$2$1$3[REDACTED]');

const serializeError = (error: unknown): SerializedError => {
  if (error instanceof Error) {
    return {
      message: redactSecrets(error.message),
      name: error.name,
      ...(error.stack ? { stack: redactSecrets(error.stack) } : {}),
    };
  }

  if (typeof error === 'string') {
    return {
      message: redactSecrets(error),
      name: 'NonErrorThrow',
    };
  }

  return {
    message: `Non-Error rejection (${typeof error})`,
    name: 'NonErrorThrow',
  };
};

const getAppVersion = (app: CrashHandlerApp): string => {
  try {
    return app.getVersion();
  } catch {
    return 'unknown';
  }
};

const defaultLogError = (entry: string): void => {
  console.error(entry);
};

export const buildContentSecurityPolicy = (
  options: ContentSecurityPolicyOptions = {},
): string => {
  const devOrigin = parseHttpOrigin(options.devServerUrl);
  const convexOrigins = deriveConvexConnectOrigins(options.convexUrl);

  const defaultSrc = uniqueValues([
    "'self'",
    ...(devOrigin ? [devOrigin] : []),
  ]);
  const scriptSrc = uniqueValues([
    "'self'",
    "'wasm-unsafe-eval'",
    `${MEDIAPIPE_ASSET_SCHEME}:`,
    ...(devOrigin ? [devOrigin, "'unsafe-inline'"] : []),
  ]);
  const styleSrc = uniqueValues([
    "'self'",
    ...(devOrigin ? [devOrigin] : []),
    "'unsafe-inline'",
  ]);
  const imgSrc = uniqueValues([
    "'self'",
    ...(devOrigin ? [devOrigin] : []),
    'data:',
    'blob:',
  ]);
  const mediaSrc = uniqueValues([
    "'self'",
    ...(devOrigin ? [devOrigin] : []),
    'blob:',
    'mediastream:',
  ]);
  const fontSrc = uniqueValues([
    "'self'",
    ...(devOrigin ? [devOrigin] : []),
    'data:',
  ]);
  const connectSrc = uniqueValues([
    "'self'",
    `${MEDIAPIPE_ASSET_SCHEME}:`,
    ...(devOrigin ? [devOrigin, 'ws:', 'wss:'] : []),
    ...convexOrigins,
  ]);

  return [
    `default-src ${defaultSrc.join(' ')}`,
    `script-src ${scriptSrc.join(' ')}`,
    `style-src ${styleSrc.join(' ')}`,
    `img-src ${imgSrc.join(' ')}`,
    `media-src ${mediaSrc.join(' ')}`,
    `font-src ${fontSrc.join(' ')}`,
    `connect-src ${connectSrc.join(' ')}`,
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
};

export const installPermissionHandlers = (
  targetSession: PermissionSession,
  options: PermissionHandlerOptions = {},
): void => {
  targetSession.setPermissionCheckHandler(
    (webContents, permission, requestingOrigin, details) => {
      if (permission !== 'media' || details.isMainFrame === false) {
        return false;
      }
      return isAllowedMediaOrigin(
        details.requestingUrl,
        requestingOrigin || details.securityOrigin,
        webContents?.getURL(),
        options,
      );
    },
  );

  targetSession.setPermissionRequestHandler(
    (webContents, permission, callback, details) => {
      if (permission !== 'media' || details.isMainFrame === false) {
        callback(false);
        return;
      }
      const allowed = isAllowedMediaOrigin(
        details.requestingUrl,
        details.securityOrigin,
        webContents.getURL(),
        options,
      );
      callback(allowed);
    },
  );
};

export const installContentSecurityPolicy = (
  targetSession: CspSession,
  options: ContentSecurityPolicyOptions = {},
): void => {
  const policy = buildContentSecurityPolicy(options);
  const devOrigin = parseHttpOrigin(options.devServerUrl);

  targetSession.webRequest.onHeadersReceived((details, callback) => {
    if (!shouldApplyCsp(details.url, devOrigin)) {
      callback(
        details.responseHeaders
          ? { responseHeaders: details.responseHeaders }
          : {},
      );
      return;
    }

    const nextHeaders: Record<string, string[]> = {};
    for (const [name, value] of Object.entries(details.responseHeaders ?? {})) {
      if (name.toLowerCase() === 'content-security-policy') {
        continue;
      }
      nextHeaders[name] = value;
    }
    nextHeaders['Content-Security-Policy'] = [policy];

    callback({ responseHeaders: nextHeaders });
  });
};

export const hardenWebContents = (
  webContents: HardenedWebContents,
  options: HardenWebContentsOptions = {},
): void => {
  webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  const blockDisallowedNavigation = (
    event: WillNavigateEvent,
    navigationUrl: string,
  ): void => {
    const targetUrl =
      typeof event.url === 'string' && event.url.length > 0
        ? event.url
        : navigationUrl;

    if (!isAllowedNavigationUrl(targetUrl, options)) {
      event.preventDefault();
    }
  };

  webContents.on('will-navigate', blockDisallowedNavigation);
  webContents.on('will-redirect', blockDisallowedNavigation);
};

export const installCrashHandlers = ({
  app,
  logError = defaultLogError,
  processObj = process,
}: InstallCrashHandlersOptions): void => {
  const writeRecord = (record: Record<string, unknown>): void => {
    logError(JSON.stringify(record));
  };

  processObj.on('uncaughtException', (error, origin) => {
    writeRecord({
      appVersion: getAppVersion(app),
      error: serializeError(error),
      event: 'uncaughtException',
      ...(origin ? { origin } : {}),
      timestamp: new Date().toISOString(),
    });
  });

  processObj.on('unhandledRejection', (reason) => {
    writeRecord({
      appVersion: getAppVersion(app),
      error: serializeError(reason),
      event: 'unhandledRejection',
      timestamp: new Date().toISOString(),
    });
  });

  app.on('render-process-gone', (_event, webContents, details) => {
    writeRecord({
      appVersion: getAppVersion(app),
      event: 'render-process-gone',
      exitCode: details.exitCode,
      reason: details.reason,
      timestamp: new Date().toISOString(),
      webContentsId: webContents.id,
    });
  });

  app.on('child-process-gone', (_event, details) => {
    writeRecord({
      appVersion: getAppVersion(app),
      event: 'child-process-gone',
      exitCode: details.exitCode,
      ...(details.name ? { name: details.name } : {}),
      processType: details.type,
      reason: details.reason,
      ...(details.serviceName ? { serviceName: details.serviceName } : {}),
      timestamp: new Date().toISOString(),
    });
  });
};

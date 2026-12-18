import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';

import {
  buildContentSecurityPolicy,
  hardenWebContents,
  installContentSecurityPolicy,
  installCrashHandlers,
  installPermissionHandlers,
} from './security';

type HeadersReceivedListener = Parameters<
  Parameters<
    typeof installContentSecurityPolicy
  >[0]['webRequest']['onHeadersReceived']
>[0];

type NavigationEvent = 'will-navigate' | 'will-redirect';

type NavigationListener = Parameters<
  Parameters<typeof hardenWebContents>[0]['on']
>[1];

type PermissionCheckHandler = NonNullable<
  Parameters<
    Parameters<typeof installPermissionHandlers>[0]['setPermissionCheckHandler']
  >[0]
>;

type PermissionRequestHandler = NonNullable<
  Parameters<
    Parameters<
      typeof installPermissionHandlers
    >[0]['setPermissionRequestHandler']
  >[0]
>;

const createMockPermissionSession = () => {
  let checkHandler: PermissionCheckHandler | undefined;
  let requestHandler: PermissionRequestHandler | undefined;

  const setPermissionCheckHandler = vi.fn(
    (handler: null | PermissionCheckHandler) => {
      checkHandler = handler ?? undefined;
    },
  );

  const setPermissionRequestHandler = vi.fn(
    (handler: null | PermissionRequestHandler) => {
      requestHandler = handler ?? undefined;
    },
  );

  return {
    getCheckHandler: (): PermissionCheckHandler => {
      if (!checkHandler) {
        throw new Error('Expected permission check handler to be registered');
      }
      return checkHandler;
    },
    getRequestHandler: (): PermissionRequestHandler => {
      if (!requestHandler) {
        throw new Error('Expected permission request handler to be registered');
      }
      return requestHandler;
    },
    session: {
      setPermissionCheckHandler,
      setPermissionRequestHandler,
    },
    setPermissionCheckHandler,
    setPermissionRequestHandler,
  };
};

const createMockSession = () => {
  let listener: HeadersReceivedListener | undefined;
  const onHeadersReceived = vi.fn((fn: HeadersReceivedListener) => {
    listener = fn;
  });

  return {
    getListener: (): HeadersReceivedListener => {
      if (!listener) {
        throw new Error('Expected onHeadersReceived listener to be registered');
      }
      return listener;
    },
    onHeadersReceived,
    session: {
      webRequest: {
        onHeadersReceived,
      },
    },
  };
};

const createMockWebContents = () => {
  let windowOpenHandler: (() => { action: 'deny' }) | undefined;
  let willNavigateListener: NavigationListener | undefined;
  let willRedirectListener: NavigationListener | undefined;

  const setWindowOpenHandler = vi.fn((handler: () => { action: 'deny' }) => {
    windowOpenHandler = handler;
  });

  const on = vi.fn((event: NavigationEvent, listener: NavigationListener) => {
    if (event === 'will-navigate') {
      willNavigateListener = listener;
    } else {
      willRedirectListener = listener;
    }
  });

  return {
    getWillNavigateListener: (): NavigationListener => {
      if (!willNavigateListener) {
        throw new Error('Expected will-navigate listener to be registered');
      }
      return willNavigateListener;
    },
    getWillRedirectListener: (): NavigationListener => {
      if (!willRedirectListener) {
        throw new Error('Expected will-redirect listener to be registered');
      }
      return willRedirectListener;
    },
    getWindowOpenHandler: (): (() => { action: 'deny' }) => {
      if (!windowOpenHandler) {
        throw new Error('Expected setWindowOpenHandler to be registered');
      }
      return windowOpenHandler;
    },
    on,
    setWindowOpenHandler,
    webContents: {
      on,
      setWindowOpenHandler,
    },
  };
};

describe('buildContentSecurityPolicy', () => {
  it('builds strict production CSP when no convexUrl or devServerUrl is configured', () => {
    const policy = buildContentSecurityPolicy();

    expect(policy).toBe(
      [
        "default-src 'self'",
        "script-src 'self' 'wasm-unsafe-eval' upright-asset:",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob:",
        "media-src 'self' blob: mediastream:",
        "font-src 'self' data:",
        "connect-src 'self' upright-asset:",
        "object-src 'none'",
        "base-uri 'self'",
        "frame-ancestors 'none'",
      ].join('; '),
    );
  });

  it('derives HTTPS/WSS and HTTP/WS connect-src origins from valid convexUrl values', () => {
    const cloudPolicy = buildContentSecurityPolicy({
      convexUrl: 'https://steady-otter-42.convex.cloud/extra/path?foo=bar',
    });
    expect(cloudPolicy).toContain(
      "connect-src 'self' upright-asset: https://steady-otter-42.convex.cloud wss://steady-otter-42.convex.cloud;",
    );
    expect(cloudPolicy).toContain(
      "script-src 'self' 'wasm-unsafe-eval' upright-asset:;",
    );

    const localPolicy = buildContentSecurityPolicy({
      convexUrl: '  http://127.0.0.1:3210  ',
    });
    expect(localPolicy).toContain(
      "connect-src 'self' upright-asset: http://127.0.0.1:3210 ws://127.0.0.1:3210;",
    );
  });

  it('allows Vite dev server origin, HMR WebSockets, and inline scripts in dev mode', () => {
    const policy = buildContentSecurityPolicy({
      convexUrl: 'http://127.0.0.1:3210',
      devServerUrl: 'http://localhost:5173/index.html',
    });

    expect(policy).toContain("default-src 'self' http://localhost:5173;");
    expect(policy).toContain(
      "script-src 'self' 'wasm-unsafe-eval' upright-asset: http://localhost:5173 'unsafe-inline';",
    );
    expect(policy).toContain(
      "style-src 'self' http://localhost:5173 'unsafe-inline';",
    );
    expect(policy).toContain(
      "img-src 'self' http://localhost:5173 data: blob:;",
    );
    expect(policy).toContain(
      "media-src 'self' http://localhost:5173 blob: mediastream:;",
    );
    expect(policy).toContain("font-src 'self' http://localhost:5173 data:;");
    expect(policy).toContain(
      "connect-src 'self' upright-asset: http://localhost:5173 ws: wss: http://127.0.0.1:3210 ws://127.0.0.1:3210;",
    );
    expect(policy).toContain("object-src 'none';");
    expect(policy).toContain("base-uri 'self';");
    expect(policy).toContain("frame-ancestors 'none'");
  });

  it('ignores invalid, blank, or non-HTTP(S) convexUrl and devServerUrl values', () => {
    const baseline = buildContentSecurityPolicy();

    expect(
      buildContentSecurityPolicy({
        convexUrl: 'not-a-valid-url',
        devServerUrl: 'javascript:alert(1)',
      }),
    ).toBe(baseline);

    expect(
      buildContentSecurityPolicy({
        convexUrl: 'ftp://example.com',
        devServerUrl: '   ',
      }),
    ).toBe(baseline);

    expect(
      buildContentSecurityPolicy({
        convexUrl: 'file:///etc/passwd',
      }),
    ).toBe(baseline);
  });
});

describe('installContentSecurityPolicy', () => {
  it('injects CSP on file:// responses, replaces existing CSP case-insensitively, and preserves other headers', () => {
    const mock = createMockSession();
    const expectedPolicy = buildContentSecurityPolicy({
      convexUrl: 'https://demo.convex.cloud',
    });

    installContentSecurityPolicy(mock.session, {
      convexUrl: 'https://demo.convex.cloud',
    });

    const listener = mock.getListener();
    const originalHeaders = {
      'content-security-policy': ["default-src 'none'"],
      'Content-Type': ['text/html; charset=utf-8'],
      'X-Custom-Header': ['keep-me'],
    };

    const callback = vi.fn();
    listener(
      {
        resourceType: 'mainFrame',
        responseHeaders: originalHeaders,
        url: 'file:///app/renderer/main_window/index.html',
      },
      callback,
    );

    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenCalledWith({
      responseHeaders: {
        'Content-Security-Policy': [expectedPolicy],
        'Content-Type': ['text/html; charset=utf-8'],
        'X-Custom-Header': ['keep-me'],
      },
    });
    expect(originalHeaders['content-security-policy']).toEqual([
      "default-src 'none'",
    ]);

    const callbackWithoutHeaders = vi.fn();
    listener(
      {
        url: 'file:///app/renderer/main_window/index.html',
      },
      callbackWithoutHeaders,
    );
    expect(callbackWithoutHeaders).toHaveBeenCalledWith({
      responseHeaders: {
        'Content-Security-Policy': [expectedPolicy],
      },
    });
  });

  it('injects CSP only for matching devServerUrl origin and leaves third-party or invalid responses untouched', () => {
    const mock = createMockSession();
    const expectedPolicy = buildContentSecurityPolicy({
      devServerUrl: 'http://localhost:5173',
    });

    installContentSecurityPolicy(mock.session, {
      devServerUrl: 'http://localhost:5173',
    });

    const listener = mock.getListener();

    const devCallback = vi.fn();
    listener(
      {
        responseHeaders: {
          'CONTENT-SECURITY-POLICY': ["default-src 'none'"],
          'X-Powered-By': ['Vite'],
        },
        url: 'http://localhost:5173/index.html',
      },
      devCallback,
    );
    expect(devCallback).toHaveBeenCalledWith({
      responseHeaders: {
        'Content-Security-Policy': [expectedPolicy],
        'X-Powered-By': ['Vite'],
      },
    });

    const convexHeaders = {
      'Access-Control-Allow-Origin': ['*'],
      'Content-Type': ['application/json'],
    };
    const convexCallback = vi.fn();
    listener(
      {
        responseHeaders: convexHeaders,
        url: 'https://demo.convex.cloud/api/query',
      },
      convexCallback,
    );
    expect(convexCallback).toHaveBeenCalledWith({
      responseHeaders: convexHeaders,
    });

    const devtoolsCallback = vi.fn();
    listener(
      {
        url: 'devtools://devtools/bundled/inspector.html',
      },
      devtoolsCallback,
    );
    expect(devtoolsCallback).toHaveBeenCalledWith({});

    const malformedCallback = vi.fn();
    listener(
      {
        url: 'not-a-valid-url',
      },
      malformedCallback,
    );
    expect(malformedCallback).toHaveBeenCalledWith({});
  });
});

describe('installPermissionHandlers', () => {
  it('allows only main-frame media permissions for the configured devServerUrl origin', () => {
    const mock = createMockPermissionSession();
    installPermissionHandlers(mock.session, {
      devServerUrl: 'http://localhost:5173/index.html',
    });

    const checkHandler = mock.getCheckHandler();
    const requestHandler = mock.getRequestHandler();
    const webContents = { getURL: () => 'http://localhost:5173/#/monitor' };

    expect(
      checkHandler(webContents, 'media', 'http://localhost:5173', {
        isMainFrame: true,
        requestingUrl: 'http://localhost:5173/#/monitor',
      }),
    ).toBe(true);
    expect(
      checkHandler(webContents, 'media', '', {
        securityOrigin: 'http://localhost:5173',
      }),
    ).toBe(true);
    expect(
      checkHandler(webContents, 'media', 'http://localhost:5174', {}),
    ).toBe(false);
    expect(checkHandler(webContents, 'media', 'https://evil.example', {})).toBe(
      false,
    );
    expect(checkHandler(webContents, 'media', 'file://', {})).toBe(false);
    expect(
      checkHandler(webContents, 'geolocation', 'http://localhost:5173', {}),
    ).toBe(false);
    expect(
      checkHandler(webContents, 'media', 'http://localhost:5173', {
        isMainFrame: false,
      }),
    ).toBe(false);

    const allowCallback = vi.fn();
    requestHandler(webContents, 'media', allowCallback, {
      isMainFrame: true,
      requestingUrl: 'http://localhost:5173/#/monitor',
    });
    expect(allowCallback).toHaveBeenCalledWith(true);

    const denyOriginCallback = vi.fn();
    requestHandler(webContents, 'media', denyOriginCallback, {
      isMainFrame: true,
      requestingUrl: 'https://evil.example/cam',
    });
    expect(denyOriginCallback).toHaveBeenCalledWith(false);

    const denyPermissionCallback = vi.fn();
    requestHandler(webContents, 'notifications', denyPermissionCallback, {
      isMainFrame: true,
      requestingUrl: 'http://localhost:5173/#/monitor',
    });
    expect(denyPermissionCallback).toHaveBeenCalledWith(false);

    const denySubframeCallback = vi.fn();
    requestHandler(webContents, 'media', denySubframeCallback, {
      isMainFrame: false,
      requestingUrl: 'http://localhost:5173/#/monitor',
    });
    expect(denySubframeCallback).toHaveBeenCalledWith(false);
  });

  it('fails closed in dev mode when devServerUrl is invalid', () => {
    const mock = createMockPermissionSession();
    installPermissionHandlers(mock.session, {
      devServerUrl: 'javascript:alert(1)',
    });

    const checkHandler = mock.getCheckHandler();
    expect(
      checkHandler(
        { getURL: () => 'http://localhost:5173' },
        'media',
        'http://localhost:5173',
        {},
      ),
    ).toBe(false);
  });

  it('allows only local app file: media permissions in packaged mode', () => {
    const mock = createMockPermissionSession();
    installPermissionHandlers(mock.session, {
      platform: 'linux',
      rendererHtmlPath: '/app/renderer/main_window/index.html',
    });

    const checkHandler = mock.getCheckHandler();
    const requestHandler = mock.getRequestHandler();
    const appWebContents = {
      getURL: () => 'file:///app/renderer/main_window/index.html#/monitor',
    };
    const otherFileWebContents = {
      getURL: () => 'file:///etc/passwd',
    };

    expect(
      checkHandler(appWebContents, 'media', 'file://', {
        isMainFrame: true,
        requestingUrl: 'file:///app/renderer/main_window/index.html',
      }),
    ).toBe(true);
    expect(checkHandler(appWebContents, 'media', 'file://', {})).toBe(true);
    expect(checkHandler(appWebContents, 'media', '', {})).toBe(true);
    expect(checkHandler(null, 'media', 'file://', {})).toBe(true);
    expect(checkHandler(null, 'media', '', {})).toBe(false);
    expect(checkHandler(otherFileWebContents, 'media', 'file://', {})).toBe(
      false,
    );
    expect(
      checkHandler(appWebContents, 'media', 'https://evil.example', {}),
    ).toBe(false);
    expect(
      checkHandler(appWebContents, 'media', 'file://', {
        requestingUrl: 'file:///etc/passwd',
      }),
    ).toBe(false);

    const allowCallback = vi.fn();
    requestHandler(appWebContents, 'media', allowCallback, {
      isMainFrame: true,
      requestingUrl: 'file:///app/renderer/main_window/index.html#/settings',
    });
    expect(allowCallback).toHaveBeenCalledWith(true);

    const denyFileCallback = vi.fn();
    requestHandler(otherFileWebContents, 'media', denyFileCallback, {
      isMainFrame: true,
      requestingUrl: 'file:///etc/passwd',
    });
    expect(denyFileCallback).toHaveBeenCalledWith(false);
  });

  it('allows local file: URLs and blocks remote or malformed URLs when rendererHtmlPath is omitted', () => {
    const mock = createMockPermissionSession();
    installPermissionHandlers(mock.session);

    const checkHandler = mock.getCheckHandler();
    expect(
      checkHandler(null, 'media', '', {
        requestingUrl: 'file:///app/index.html',
      }),
    ).toBe(true);
    expect(
      checkHandler(null, 'media', '', {
        requestingUrl: 'file://attacker/share/index.html',
      }),
    ).toBe(false);
    expect(
      checkHandler(null, 'media', '', {
        requestingUrl: 'not-a-valid-url',
      }),
    ).toBe(false);
    expect(checkHandler(null, 'media', 'https://evil.example', {})).toBe(false);
  });
});

describe('hardenWebContents', () => {
  it('denies all popup window open attempts via setWindowOpenHandler', () => {
    const mock = createMockWebContents();
    hardenWebContents(mock.webContents);

    expect(mock.setWindowOpenHandler).toHaveBeenCalledTimes(1);
    expect(mock.getWindowOpenHandler()()).toEqual({ action: 'deny' });
  });

  it('allows only exact rendererHtmlPath file: navigations and redirects in packaged mode', () => {
    const mock = createMockWebContents();
    hardenWebContents(mock.webContents, {
      platform: 'linux',
      rendererHtmlPath: '/app/renderer/main_window/index.html',
    });
    const listeners = [
      mock.getWillNavigateListener(),
      mock.getWillRedirectListener(),
    ];

    const allowedUrls = [
      'file:///app/renderer/main_window/index.html',
      'file:///app/renderer/main_window/index.html#/settings',
      'file:///app/renderer/main_window/index.html?tab=general#/settings',
    ];

    const blockedUrls = [
      'file:///etc/passwd',
      'file:///app/renderer/main_window/other.html',
      'file:///app/renderer/main_window/INDEX.HTML',
      'file:///app/renderer/main_window/../../../etc/passwd',
      'file:///app/renderer/main_window/%2e%2e/%2e%2e/etc/passwd',
      'file:///app/renderer/main_window/index.html%2f..%2fetc%2fpasswd',
      'file://attacker/share/evil.html',
      'https://example.com',
      'http://localhost:5173',
      'javascript:alert(1)',
      'data:text/html,<h1>blocked</h1>',
      'not-a-valid-url',
    ];

    for (const listener of listeners) {
      for (const url of allowedUrls) {
        const event = { preventDefault: vi.fn() };
        listener(event, url);
        expect(event.preventDefault).not.toHaveBeenCalled();
      }

      for (const url of blockedUrls) {
        const event = { preventDefault: vi.fn() };
        listener(event, url);
        expect(event.preventDefault).toHaveBeenCalledTimes(1);
      }
    }
  });

  it('matches rendererHtmlPath case-insensitively on win32 and fails closed when no target is configured', () => {
    const winMock = createMockWebContents();
    hardenWebContents(winMock.webContents, {
      platform: 'win32',
      rendererHtmlPath: '/app/renderer/main_window/index.html',
    });
    const winListener = winMock.getWillNavigateListener();

    const upperCaseEvent = { preventDefault: vi.fn() };
    winListener(
      upperCaseEvent,
      'file:///app/renderer/main_window/INDEX.HTML#/settings',
    );
    expect(upperCaseEvent.preventDefault).not.toHaveBeenCalled();

    const uncEvent = { preventDefault: vi.fn() };
    winListener(uncEvent, 'file://attacker/share/index.html');
    expect(uncEvent.preventDefault).toHaveBeenCalledTimes(1);

    const defaultMock = createMockWebContents();
    hardenWebContents(defaultMock.webContents);
    const defaultListener = defaultMock.getWillNavigateListener();
    const unconfiguredEvent = { preventDefault: vi.fn() };
    defaultListener(
      unconfiguredEvent,
      'file:///app/renderer/main_window/index.html',
    );
    expect(unconfiguredEvent.preventDefault).toHaveBeenCalledTimes(1);

    const spacesMock = createMockWebContents();
    hardenWebContents(spacesMock.webContents, {
      rendererHtmlPath: '/app/My App/renderer/index.html',
    });
    const spacesEvent = { preventDefault: vi.fn() };
    spacesMock.getWillNavigateListener()(
      spacesEvent,
      'file:///app/My%20App/renderer/index.html#/settings',
    );
    expect(spacesEvent.preventDefault).not.toHaveBeenCalled();
  });

  it('allows only same-origin devServerUrl navigations and redirects in dev mode and reads event.url when provided', () => {
    const mock = createMockWebContents();
    hardenWebContents(mock.webContents, {
      devServerUrl: 'http://localhost:5173',
      rendererHtmlPath: '/app/renderer/main_window/index.html',
    });
    const listeners = [
      mock.getWillNavigateListener(),
      mock.getWillRedirectListener(),
    ];

    for (const listener of listeners) {
      const sameOriginEvent = {
        preventDefault: vi.fn(),
        url: 'http://localhost:5173/#/settings',
      };
      listener(
        sameOriginEvent,
        'https://ignored-when-event-url-present.example',
      );
      expect(sameOriginEvent.preventDefault).not.toHaveBeenCalled();

      const blockedUrls = [
        'http://localhost:5174/',
        'http://127.0.0.1:5173/',
        'https://localhost:5173/',
        'https://example.com/',
        'file:///app/renderer/main_window/index.html',
      ];

      for (const url of blockedUrls) {
        const event = { preventDefault: vi.fn(), url };
        listener(event, url);
        expect(event.preventDefault).toHaveBeenCalledTimes(1);
      }
    }
  });

  it('fails closed when devServerUrl is configured with an invalid URL', () => {
    const mock = createMockWebContents();
    hardenWebContents(mock.webContents, { devServerUrl: 'invalid-url' });
    const listener = mock.getWillNavigateListener();

    const fileEvent = { preventDefault: vi.fn() };
    listener(fileEvent, 'file:///app/index.html');
    expect(fileEvent.preventDefault).toHaveBeenCalledTimes(1);
  });
});

describe('installCrashHandlers', () => {
  it('registers all four crash handlers and logs structured JSON records without leaking secrets', () => {
    const mockProcess = new EventEmitter();
    const mockAppEmitter = new EventEmitter();
    const mockApp = {
      getVersion: () => '1.2.3',
      on: mockAppEmitter.on.bind(mockAppEmitter),
    };
    const logged: string[] = [];

    installCrashHandlers({
      app: mockApp,
      logError: (entry) => {
        logged.push(entry);
      },
      processObj: mockProcess,
    });

    const boom = new Error(
      'Auth failed with Bearer secret-jwt-token and password=hunter2 token:abc123',
    );
    boom.stack = 'Error: token=abc123\n    at main.ts:10:1';
    mockProcess.emit('uncaughtException', boom, 'uncaughtException');

    mockProcess.emit('unhandledRejection', {
      password: 'do-not-leak-password',
      token: 'do-not-leak-token',
    });

    mockProcess.emit(
      'unhandledRejection',
      'String failure api_key=sk_live_secret123',
    );

    mockAppEmitter.emit(
      'render-process-gone',
      {},
      { id: 7 },
      { exitCode: 139, reason: 'crashed' },
    );

    mockAppEmitter.emit(
      'child-process-gone',
      {},
      {
        exitCode: 9,
        name: 'GPU Process',
        reason: 'killed',
        serviceName: 'gpu.service',
        type: 'GPU',
      },
    );

    expect(logged).toHaveLength(5);

    const parsed = logged.map(
      (entry) => JSON.parse(entry) as Record<string, unknown>,
    );

    expect(parsed[0]).toMatchObject({
      appVersion: '1.2.3',
      error: {
        message:
          'Auth failed with Bearer [REDACTED] and password=[REDACTED] token:[REDACTED]',
        name: 'Error',
        stack: 'Error: token=[REDACTED]\n    at main.ts:10:1',
      },
      event: 'uncaughtException',
      origin: 'uncaughtException',
    });
    expect(typeof parsed[0]?.timestamp).toBe('string');

    expect(parsed[1]).toMatchObject({
      appVersion: '1.2.3',
      error: {
        message: 'Non-Error rejection (object)',
        name: 'NonErrorThrow',
      },
      event: 'unhandledRejection',
    });
    expect(logged[1]).not.toContain('do-not-leak-password');
    expect(logged[1]).not.toContain('do-not-leak-token');

    expect(parsed[2]).toMatchObject({
      appVersion: '1.2.3',
      error: {
        message: 'String failure api_key=[REDACTED]',
        name: 'NonErrorThrow',
      },
      event: 'unhandledRejection',
    });
    expect(logged[2]).not.toContain('sk_live_secret123');

    expect(parsed[3]).toMatchObject({
      appVersion: '1.2.3',
      event: 'render-process-gone',
      exitCode: 139,
      reason: 'crashed',
      webContentsId: 7,
    });

    expect(parsed[4]).toMatchObject({
      appVersion: '1.2.3',
      event: 'child-process-gone',
      exitCode: 9,
      name: 'GPU Process',
      processType: 'GPU',
      reason: 'killed',
      serviceName: 'gpu.service',
    });
  });

  it('redacts Basic credentials, JSON-quoted secrets, and quoted KV values in crash logs', () => {
    const mockProcess = new EventEmitter();
    const mockAppEmitter = new EventEmitter();
    const mockApp = {
      getVersion: () => '1.2.3',
      on: mockAppEmitter.on.bind(mockAppEmitter),
    };
    const logged: string[] = [];

    installCrashHandlers({
      app: mockApp,
      logError: (entry) => {
        logged.push(entry);
      },
      processObj: mockProcess,
    });

    mockProcess.emit(
      'uncaughtException',
      new Error(
        'Headers Authorization: Basic dXNlcjpwYXNz== and Basic raw-basic-secret',
      ),
    );
    mockProcess.emit(
      'unhandledRejection',
      '{"token": "super-secret-123", "secret": "has \\"escaped\\" quote", "api_key": "sk_live_789"}',
    );
    mockProcess.emit(
      'unhandledRejection',
      'token="quoted-secret" password=\'single-quoted\' passwd="unclosed-secret',
    );

    expect(logged).toHaveLength(3);

    const parsed = logged.map(
      (entry) => JSON.parse(entry) as { error: { message: string } },
    );
    expect(parsed[0]?.error.message).toBe(
      'Headers Authorization:[REDACTED] and Basic [REDACTED]',
    );
    expect(parsed[1]?.error.message).toBe(
      '{"token":[REDACTED], "secret":[REDACTED], "api_key":[REDACTED]}',
    );
    expect(parsed[2]?.error.message).toBe(
      'token=[REDACTED] password=[REDACTED] passwd=[REDACTED]',
    );

    const combined = logged.join('\n');
    for (const secret of [
      'dXNlcjpwYXNz',
      'raw-basic-secret',
      'super-secret-123',
      'escaped',
      'sk_live_789',
      'quoted-secret',
      'single-quoted',
      'unclosed-secret',
    ]) {
      expect(combined).not.toContain(secret);
    }
  });

  it('falls back to console.error and unknown appVersion when optional values fail or are omitted', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const mockProcess = new EventEmitter();
    const mockAppEmitter = new EventEmitter();
    const mockApp = {
      getVersion: () => {
        throw new Error('version unavailable');
      },
      on: mockAppEmitter.on.bind(mockAppEmitter),
    };

    try {
      installCrashHandlers({
        app: mockApp,
        processObj: mockProcess,
      });

      const noStackError = new Error('plain crash');
      delete noStackError.stack;
      mockProcess.emit('uncaughtException', noStackError);

      mockAppEmitter.emit(
        'child-process-gone',
        {},
        {
          exitCode: 1,
          reason: 'oom',
          type: 'Utility',
        },
      );

      expect(errorSpy).toHaveBeenCalledTimes(2);
      const firstEntry = JSON.parse(
        errorSpy.mock.calls[0]?.[0] as string,
      ) as Record<string, unknown>;
      const secondEntry = JSON.parse(
        errorSpy.mock.calls[1]?.[0] as string,
      ) as Record<string, unknown>;

      expect(firstEntry).toMatchObject({
        appVersion: 'unknown',
        error: {
          message: 'plain crash',
          name: 'Error',
        },
        event: 'uncaughtException',
      });
      expect(firstEntry).not.toHaveProperty('origin');
      expect(firstEntry.error).not.toHaveProperty('stack');

      expect(secondEntry).toMatchObject({
        appVersion: 'unknown',
        event: 'child-process-gone',
        exitCode: 1,
        processType: 'Utility',
        reason: 'oom',
      });
      expect(secondEntry).not.toHaveProperty('name');
      expect(secondEntry).not.toHaveProperty('serviceName');
    } finally {
      errorSpy.mockRestore();
    }
  });
});

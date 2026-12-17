import { describe, expect, it } from 'vitest';

import { createConvexTest } from './test.setup';

describe('http', () => {
  it('returns 200 health JSON with no-store cache headers on GET /health', async () => {
    const t = createConvexTest();

    const response = await t.fetch('/health', { method: 'GET' });

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe(
      'application/json; charset=utf-8',
    );
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({
      ok: true,
      service: 'upright',
    });
  });

  it('returns 404 for unknown routes and unsupported methods', async () => {
    const t = createConvexTest();

    const unknownRoute = await t.fetch('/unknown', { method: 'GET' });
    expect(unknownRoute.status).toBe(404);

    const unsupportedMethod = await t.fetch('/health', { method: 'POST' });
    expect(unsupportedMethod.status).toBe(404);
  });
});

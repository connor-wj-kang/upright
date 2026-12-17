import { httpRouter } from 'convex/server';

import { httpAction } from './_generated/server';

const HEALTH_BODY = JSON.stringify({
  ok: true,
  service: 'upright',
});

const http = httpRouter();

http.route({
  handler: httpAction(() =>
    Promise.resolve(
      new Response(HEALTH_BODY, {
        headers: {
          'cache-control': 'no-store',
          'content-type': 'application/json; charset=utf-8',
        },
        status: 200,
      }),
    ),
  ),
  method: 'GET',
  path: '/health',
});

export default http;

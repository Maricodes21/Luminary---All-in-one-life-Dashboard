const pagesOrigin = 'https://maricodes21.github.io';
const mealRoutes = new Set(['/v1/meals/describe', '/v1/meals/rank']);

export default {
  async fetch(request, env) {
    const { pathname, search } = new URL(request.url);
    if (!mealRoutes.has(pathname) || search) return new Response(null, { status: 404 });
    if (request.method !== 'POST' && request.method !== 'OPTIONS') {
      return new Response(null, { status: 405, headers: { Allow: 'POST, OPTIONS' } });
    }

    const origin = request.headers.get('Origin');
    if (origin && origin !== pagesOrigin) return new Response(null, { status: 403 });

    const headers = new Headers();
    for (const name of ['Origin', 'Authorization', 'Content-Type', 'Access-Control-Request-Method', 'Access-Control-Request-Headers']) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }

    try {
      return await env.MEAL_GATEWAY.fetch(`http://localhost${pathname}`, {
        method: request.method,
        headers,
        body: request.body,
        redirect: 'manual',
      });
    } catch {
      const responseHeaders = { 'Cache-Control': 'no-store', Vary: 'Origin' };
      if (origin === pagesOrigin) responseHeaders['Access-Control-Allow-Origin'] = origin;
      return Response.json({ error: 'model_unavailable' }, { status: 503, headers: responseHeaders });
    }
  },
};

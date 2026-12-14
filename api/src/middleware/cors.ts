import { createMiddleware } from 'hono/factory';

const ALLOWED_PATH_PREFIX = '/api/';

export const corsMiddleware = createMiddleware(async (c, next) => {
  if (!c.req.path.startsWith(ALLOWED_PATH_PREFIX)) return next();
  const origin = c.req.header('Origin');
  if (origin) c.res.headers.set('Access-Control-Allow-Origin', origin);
  c.res.headers.set('Access-Control-Allow-Credentials', 'true');
  c.res.headers.set('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  c.res.headers.set('Access-Control-Allow-Headers', 'Content-Type,Authorization');
  if (c.req.method === 'OPTIONS') return c.body(null, 204);
  await next();
});

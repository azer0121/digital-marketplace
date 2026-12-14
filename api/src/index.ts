import { Hono } from 'hono';
import type { Bindings } from './types';
import { corsMiddleware } from './middleware/cors';
import { errorHandler } from './middleware/error';
import { products } from './routes/products';
import { uploads, files } from './routes/uploads';
import { orders } from './routes/orders';
import { payments } from './routes/payments';
import { downloads } from './routes/downloads';
import { admin } from './routes/admin';

const api = new Hono<{ Bindings: Bindings }>();

api.use('*', corsMiddleware);
api.onError(errorHandler);

api.get('/health', (c) => c.json({ ok: true, app: c.env.APP_NAME, time: new Date().toISOString() }));
api.route('/products', products);
api.route('/uploads', uploads);
api.route('/files', files);
api.route('/orders', orders);
api.route('/payments', payments);
api.route('/downloads', downloads);
api.route('/admin', admin);

const app = new Hono<{ Bindings: Bindings }>();
app.route('/api', api);

// Fallback : tout ce qui n'est pas /api → static assets React (SPA)
app.notFound(async (c) => {
  if (c.req.path.startsWith('/api/')) {
    return c.json({ error: { code: 'NOT_FOUND', message: 'Route introuvable' } }, 404);
  }
  return c.env.ASSETS.fetch(c.req.raw);
});

export default app;

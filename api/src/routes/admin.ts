import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../types';
import { requireAdmin, clearCookie, createSessionToken, sessionCookie } from '../middleware/auth';
import { ApiError, loginSchema, parseWith } from '../utils/validate';
import { verifyPassword } from '../utils/crypto';
import { markOrderPaid } from '../services/delivery';

export const admin = new Hono<AppEnv>();

const createProductSchema = z.object({
  id: z.string().min(1).max(64).optional(),
  name: z.string().min(1).max(160),
  slug: z.string().min(1).max(160),
  category_id: z.string().min(1),
  tagline: z.string().max(240).optional().default(''),
  description: z.string().max(5000).optional().default(''),
  price_cents: z.number().int().min(0),
  currency: z.string().min(3).max(3).optional().default('USD'),
  version: z.string().min(1).max(32).optional().default('1.0.0'),
  status: z.enum(['draft', 'active', 'disabled']).optional().default('active'),
  preview_r2_key: z.string().nullable().optional().default(null),
  gallery_json: z.string().optional().default('[]'),
});

/** POST /api/admin/login */
admin.post('/login', async (c) => {
  const { email, password } = parseWith(loginSchema, await c.req.json());
  const normalized = email.toLowerCase().trim();

  // 1) admins table (hash PBKDF2 stocké)
  const row = await c.env.DB.prepare(
    'SELECT password_hash FROM admins WHERE email = ?'
  ).bind(normalized).first();
  let ok = row ? await verifyPassword(password, (row as any).password_hash) : false;

  // 2) fallback secrets (bootstrap sans migration de hash)
  if (!ok && c.env.ADMIN_EMAIL && c.env.ADMIN_PASSWORD) {
    ok = normalized === c.env.ADMIN_EMAIL.toLowerCase() && password === c.env.ADMIN_PASSWORD;
  }
  if (!ok) throw new ApiError(401, 'BAD_CREDENTIALS', 'Email ou mot de passe incorrect');

  const token = await createSessionToken(c, normalized);
  const ttl = parseInt(c.env.ADMIN_SESSION_TTL_HOURS || '12', 10) * 3600;
  c.header('Set-Cookie', sessionCookie(token, ttl));
  return c.json({ ok: true, email: normalized });
});

admin.post('/logout', (c) => {
  c.header('Set-Cookie', clearCookie());
  return c.json({ ok: true });
});

admin.get('/me', requireAdmin, (c) => c.json({ email: c.get('adminEmail') }));

/** POST /api/admin/products — créer un nouveau produit */
admin.post('/products', requireAdmin, async (c) => {
  const input = parseWith(createProductSchema, await c.req.json());

  const cat = await c.env.DB
    .prepare('SELECT id FROM categories WHERE id = ?')
    .bind(input.category_id)
    .first();
  if (!cat) {
    throw new ApiError(400, 'INVALID_CATEGORY', 'Catégorie invalide');
  }

  const id = input.id || `prod_${crypto.randomUUID().slice(0, 8)}`;
  const currency = (input.currency || 'USD').toUpperCase();
  const galleryJson = input.gallery_json || '[]';

  try {
    await c.env.DB.prepare(`
      INSERT INTO products (
        id, slug, category_id, name, tagline, description,
        price_cents, currency, version, preview_r2_key, gallery_json, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
      .bind(
        id,
        input.slug.trim(),
        input.category_id.trim(),
        input.name.trim(),
        input.tagline,
        input.description,
        input.price_cents,
        currency,
        input.version.trim(),
        input.preview_r2_key ?? null,
        galleryJson,
        input.status
      )
      .run();
  } catch (err: any) {
    const msg = String(err?.message || '');
    if (msg.includes('UNIQUE constraint failed: products.slug')) {
      throw new ApiError(409, 'SLUG_EXISTS', 'Ce slug existe déjà');
    }
    if (msg.includes('PRIMARY KEY')) {
      throw new ApiError(409, 'ID_EXISTS', 'Cet identifiant produit existe déjà');
    }
    throw err;
  }

  return c.json(
    {
      ok: true,
      id,
      slug: input.slug.trim(),
      currency,
      status: input.status,
    },
    201
  );
});

/** GET /api/admin/orders?status= */
admin.get('/orders', requireAdmin, async (c) => {
  const status = c.req.query('status');
  const where = status ? 'WHERE o.status = ?' : '';
  const stmt = c.env.DB.prepare(
    `SELECT o.id, o.status, o.total_cents, o.currency, o.payment_provider, o.payment_ref,
            o.paid_at, o.created_at, c.email AS customer_email, c.name AS customer_name,
            (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id) AS item_count
     FROM orders o JOIN customers c ON c.id = o.customer_id
     ${where} ORDER BY o.created_at DESC LIMIT 200`
  );
  const { results } = status ? await stmt.bind(status).all() : await stmt.all();
  return c.json({ orders: results ?? [] });
});

/** PUT /api/admin/orders/:id/status — pending→paid (manuel) / paid→refunded (révoque les tokens) */
admin.put('/orders/:id/status', requireAdmin, async (c) => {
  const { status, paymentRef } = await c.req.json();
  const id = c.req.param('id');
  if (status === 'paid') {
    await markOrderPaid(c.env, id, 'manual', paymentRef || 'manual-admin');
    return c.json({ ok: true });
  }
  if (status === 'refunded') {
    const res = await c.env.DB.prepare("UPDATE orders SET status='refunded' WHERE id=?").bind(id).run();
    if (!res.meta.changes) throw new ApiError(404, 'ORDER_NOT_FOUND', 'Commande introuvable');
    await c.env.DB.prepare(
      `UPDATE download_tokens SET revoked=1
       WHERE order_item_id IN (SELECT id FROM order_items WHERE order_id=?)`
    ).bind(id).run();
    return c.json({ ok: true });
  }
  throw new ApiError(400, 'VALIDATION_ERROR', "status doit être 'paid' ou 'refunded'");
});

/** GET /api/admin/stats — chiffre d'affaires + ventes pour le dashboard */
admin.get('/stats', requireAdmin, async (c) => {
  const totals = await c.env.DB.prepare(
    `SELECT COUNT(*) AS orders_total,
            COALESCE(SUM(CASE WHEN status='paid' THEN total_cents END),0) AS revenue_cents,
            COALESCE(SUM(CASE WHEN status='pending' THEN 1 END),0) AS orders_pending
     FROM orders`
  ).first();
  const top = await c.env.DB.prepare(
    `SELECT p.id, p.name, p.sales_count, p.status FROM products ORDER BY sales_count DESC LIMIT 5`
  ).all();
  return c.json({ totals, top: top.results ?? [] });
});

import { Hono } from 'hono';
import type { Bindings, ProductRow } from '../types';
import { getActiveProductBySlug, listProducts } from '../services/db';
import { requireAdmin } from '../middleware/auth';
import { ApiError, parseWith, productInputSchema } from '../utils/validate';
import { slugify, uuid } from '../utils/slug';

type Env = { Bindings: Bindings };

export const products = new Hono<Env>();

products.get('/categories', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT id, name, sort FROM categories ORDER BY sort').all();
  return c.json({ categories: results ?? [] });
});

products.get('/', async (c) => {
  const q = c.req.query('q')?.trim();
  const list = await listProducts(c.env.DB, {
    category: c.req.query('category') || undefined,
    q: q || undefined,
    min: c.req.query('min') ? Math.round(parseFloat(c.req.query('min')!) * 100) : undefined,
    max: c.req.query('max') ? Math.round(parseFloat(c.req.query('max')!) * 100) : undefined,
    sort: c.req.query('sort') || undefined,
  });
  return c.json({ products: list });
});

products.get('/:slug', async (c) => {
  const p = await getActiveProductBySlug(c.env.DB, c.req.param('slug'));
  if (!p) throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Produit introuvable');
  return c.json({ product: p });
});

// ── Admin CRUD ──
products.use('/admin/*', requireAdmin);

products.get('/admin/all', async (c) => {
  const { results } = await c.env.DB.prepare(
    'SELECT * FROM products ORDER BY created_at DESC'
  ).all();
  return c.json({ products: results ?? [] });
});

products.post('/admin', async (c) => {
  const input = parseWith(productInputSchema, await c.req.json());
  const id = uuid();
  const slug = input.slug || `${slugify(input.name)}-${id.slice(0, 8)}`;
  const exists = await c.env.DB.prepare('SELECT 1 FROM products WHERE slug = ?').bind(slug).first();
  if (exists) throw new ApiError(409, 'SLUG_TAKEN', 'Slug déjà utilisé');
  await c.env.DB.prepare(
    `INSERT INTO products (id, slug, category_id, name, tagline, description, price_cents, currency,
       version, file_r2_key, file_size_bytes, file_format, preview_r2_key, gallery_json, status)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
  ).bind(id, slug, input.category_id, input.name, input.tagline, input.description,
    input.price_cents, input.currency, input.version,
    input.file_r2_key ?? null, input.file_size_bytes ?? null, input.file_format ?? null,
    input.preview_r2_key ?? null, JSON.stringify(input.gallery), input.status
  ).run();
  const created = await c.env.DB.prepare('SELECT * FROM products WHERE id = ?').bind(id).first();
  return c.json({ product: created }, 201);
});

products.put('/admin/:id', async (c) => {
  const existing = await c.env.DB.prepare('SELECT * FROM products WHERE id = ?').bind(c.req.param('id')).first();
  if (!existing) throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Produit introuvable');
  const input = parseWith(productInputSchema, await c.req.json());
  const merged: ProductRow = { ...(existing as unknown as ProductRow),
    category_id: input.category_id, name: input.name, tagline: input.tagline,
    description: input.description, price_cents: input.price_cents, currency: input.currency,
    version: input.version, file_r2_key: input.file_r2_key ?? null,
    file_size_bytes: input.file_size_bytes ?? null, file_format: input.file_format ?? null,
    preview_r2_key: input.preview_r2_key ?? null, gallery_json: JSON.stringify(input.gallery),
    status: input.status };
  await c.env.DB.prepare(
    `UPDATE products SET category_id=?, name=?, tagline=?, description=?, price_cents=?, currency=?,
       version=?, file_r2_key=?, file_size_bytes=?, file_format=?, preview_r2_key=?, gallery_json=?,
       status=?, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
     WHERE id=?`
  ).bind(merged.category_id, merged.name, merged.tagline, merged.description, merged.price_cents,
    merged.currency, merged.version, merged.file_r2_key, merged.file_size_bytes, merged.file_format,
    merged.preview_r2_key, merged.gallery_json, merged.status, c.req.param('id')
  ).run();
  const updated = await c.env.DB.prepare('SELECT * FROM products WHERE id = ?').bind(c.req.param('id')).first();
  return c.json({ product: updated });
});

products.patch('/admin/:id/status', async (c) => {
  const { status } = await c.req.json();
  if (!['draft', 'active', 'disabled'].includes(status)) throw new ApiError(400, 'VALIDATION_ERROR', 'Statut invalide');
  await c.env.DB.prepare(
    "UPDATE products SET status=?, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?"
  ).bind(status, c.req.param('id')).run();
  return c.json({ ok: true });
});

products.delete('/admin/:id', async (c) => {
  const res = await c.env.DB.prepare(
    "UPDATE products SET status='disabled', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?"
  ).bind(c.req.param('id')).run();
  if (!res.meta.changes) throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Produit introuvable');
  return c.json({ ok: true });
});

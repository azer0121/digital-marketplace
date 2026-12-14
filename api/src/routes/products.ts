import { Hono } from 'hono';
import type { AppEnv, ProductRow } from '../types';
import { getActiveProductBySlug, listProducts } from '../services/db';
import { requireAdmin } from '../middleware/auth';
import { ApiError, parseWith, productInputSchema } from '../utils/validate';
import { slugify, uuid } from '../utils/slug';

export const products = new Hono<AppEnv>();

const DROP_FTS_UPDATE_SQL = 'DROP TRIGGER IF EXISTS products_fts_update;';
const CREATE_FTS_UPDATE_SQL = `CREATE TRIGGER IF NOT EXISTS products_fts_update AFTER UPDATE ON products BEGIN
  INSERT INTO products_fts(products_fts, rowid, name, tagline, description)
  VALUES ('delete', old.rowid, old.name, old.tagline, old.description);
  INSERT INTO products_fts(rowid, name, tagline, description)
  VALUES (new.rowid, new.name, new.tagline, new.description);
END;`;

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
  const raw = await c.req.json();
  const input = parseWith(productInputSchema, raw) as Record<string, any>;

  const cat = await c.env.DB
    .prepare('SELECT id FROM categories WHERE id = ?')
    .bind(input.category_id)
    .first();
  if (!cat) throw new ApiError(400, 'INVALID_CATEGORY', 'Catégorie introuvable');

  const id = `prod_${uuid().slice(0, 8)}`;
  const baseSlug = input.slug?.trim() ? slugify(input.slug) : slugify(input.name);
  const slug = baseSlug || `produit-${id.slice(5)}`;
  const exists = await c.env.DB.prepare('SELECT 1 FROM products WHERE slug = ?').bind(slug).first();
  if (exists) throw new ApiError(409, 'SLUG_TAKEN', 'Slug déjà utilisé');

  const currency = String(input.currency || 'USD').trim().toUpperCase() || 'USD';
  const galleryJson = JSON.stringify(Array.isArray(input.gallery) ? input.gallery : []);

  await c.env.DB.prepare(
    `INSERT INTO products (id, slug, category_id, name, tagline, description, price_cents, currency,
       version, file_r2_key, file_size_bytes, file_format, preview_r2_key, gallery_json, status)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
  ).bind(
    id,
    slug,
    input.category_id,
    input.name.trim(),
    input.tagline ?? '',
    input.description ?? '',
    input.price_cents,
    currency,
    input.version || '1.0.0',
    input.file_r2_key ?? null,
    input.file_size_bytes ?? null,
    input.file_format ?? null,
    input.preview_r2_key ?? null,
    galleryJson,
    input.status || 'active'
  ).run();

  const created = await c.env.DB.prepare('SELECT * FROM products WHERE id = ?').bind(id).first();
  return c.json({ product: created }, 201);
});

products.put('/admin/:id', async (c) => {
  const productId = c.req.param('id');
  const existing = await c.env.DB
    .prepare('SELECT * FROM products WHERE id = ?')
    .bind(productId)
    .first<ProductRow>();
  if (!existing) throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Produit introuvable');

  const raw = await c.req.json();
  const input = parseWith(productInputSchema, raw) as Record<string, any>;

  const cat = await c.env.DB
    .prepare('SELECT id FROM categories WHERE id = ?')
    .bind(input.category_id)
    .first();
  if (!cat) throw new ApiError(400, 'INVALID_CATEGORY', 'Catégorie introuvable');

  const currency = String(input.currency || existing.currency || 'USD').trim().toUpperCase() || 'USD';
  const galleryJson = Array.isArray(input.gallery)
    ? JSON.stringify(input.gallery)
    : existing.gallery_json || '[]';

  const merged: ProductRow = {
    ...existing,
    category_id: input.category_id,
    name: input.name.trim(),
    tagline: input.tagline ?? existing.tagline ?? '',
    description: input.description ?? existing.description ?? '',
    price_cents: input.price_cents,
    currency,
    version: input.version || existing.version || '1.0.0',
    file_r2_key: input.file_r2_key ?? existing.file_r2_key ?? null,
    file_size_bytes: input.file_size_bytes ?? existing.file_size_bytes ?? null,
    file_format: input.file_format ?? existing.file_format ?? null,
    preview_r2_key: input.preview_r2_key ?? null,
    gallery_json: galleryJson,
    status: input.status || existing.status,
  };

  await c.env.DB.prepare(DROP_FTS_UPDATE_SQL).run();
  try {
    await c.env.DB.prepare(
      `UPDATE products SET category_id=?, name=?, tagline=?, description=?, price_cents=?, currency=?,
         version=?, file_r2_key=?, file_size_bytes=?, file_format=?, preview_r2_key=?, gallery_json=?,
         status=?, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
       WHERE id=?`
    ).bind(
      merged.category_id,
      merged.name,
      merged.tagline,
      merged.description,
      merged.price_cents,
      merged.currency,
      merged.version,
      merged.file_r2_key,
      merged.file_size_bytes,
      merged.file_format,
      merged.preview_r2_key,
      merged.gallery_json,
      merged.status,
      productId
    ).run();
  } finally {
    await c.env.DB.prepare(CREATE_FTS_UPDATE_SQL).run();
  }

  const updated = await c.env.DB.prepare('SELECT * FROM products WHERE id = ?').bind(productId).first();
  return c.json({ product: updated });
});

products.patch('/admin/:id/status', async (c) => {
  const { status } = await c.req.json();
  if (!['draft', 'active', 'disabled'].includes(status)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Statut invalide');
  }
  const productId = c.req.param('id');

  await c.env.DB.prepare(DROP_FTS_UPDATE_SQL).run();
  try {
    await c.env.DB.prepare(
      "UPDATE products SET status=?, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?"
    ).bind(status, productId).run();
  } finally {
    await c.env.DB.prepare(CREATE_FTS_UPDATE_SQL).run();
  }

  return c.json({ ok: true });
});

products.delete('/admin/:id', async (c) => {
  const productId = c.req.param('id');

  await c.env.DB.prepare(DROP_FTS_UPDATE_SQL).run();
  let changes = 0;
  try {
    const res = await c.env.DB.prepare(
      "UPDATE products SET status='disabled', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?"
    ).bind(productId).run();
    changes = Number(res.meta?.changes ?? 0);
  } finally {
    await c.env.DB.prepare(CREATE_FTS_UPDATE_SQL).run();
  }

  if (!changes) throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Produit introuvable');
  return c.json({ ok: true });
});

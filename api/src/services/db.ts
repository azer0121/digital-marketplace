export async function listProducts(
  db: D1Database,
  opts: { category?: string; q?: string; min?: number; max?: number; sort?: string },
): Promise<unknown[]> {
  let sql = `SELECT p.id, p.slug, p.category_id, p.name, p.tagline, p.price_cents, p.currency,
                    p.version, p.file_size_bytes, p.file_format, p.preview_r2_key, p.gallery_json,
                    p.sales_count, p.created_at
             FROM products p`;
  const where: string[] = ["p.status = 'active'"];
  const params: (string | number)[] = [];

  if (opts.category) { where.push('p.category_id = ?'); params.push(opts.category); }
  if (opts.min != null) { where.push('p.price_cents >= ?'); params.push(opts.min); }
  if (opts.max != null) { where.push('p.price_cents <= ?'); params.push(opts.max); }
  if (opts.q) {
    where.push(`p.rowid IN (SELECT rowid FROM products_fts WHERE products_fts MATCH ?)`);
    const ftsQuery = opts.q.trim().split(/\s+/).map(t => `"${t.replace(/"/g, '')}"`).join(' OR ');
    params.push(ftsQuery);
  }
  sql += ' WHERE ' + where.join(' AND ');

  const orderBy =
    opts.sort === 'price_asc'  ? 'p.price_cents ASC'  :
    opts.sort === 'price_desc' ? 'p.price_cents DESC' :
    opts.sort === 'popular'    ? 'p.sales_count DESC' :
                                 'p.created_at DESC';
  sql += ` ORDER BY ${orderBy} LIMIT 100`;

  const { results } = await db.prepare(sql).bind(...params).all();
  return results ?? [];
}

export async function getActiveProductBySlug(db: D1Database, slug: string) {
  return db.prepare(
    `SELECT id, slug, category_id, name, tagline, description, price_cents, currency, version,
            file_size_bytes, file_format, preview_r2_key, gallery_json, sales_count, created_at
     FROM products WHERE slug = ? AND status = 'active'`
  ).bind(slug).first();
}

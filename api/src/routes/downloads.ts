import { Hono } from 'hono';
import type { AppEnv } from '../types';
import { ApiError } from '../utils/validate';
import { resolveR2Range } from '../services/r2';

interface DownloadTokenRow {
  token: string;
  order_item_id: string;
  product_id: string;
  expires_at: string;
  max_downloads: number;
  used_downloads: number;
  revoked: number;
  file_r2_key: string | null;
  name: string;
  file_format: string | null;
}

export const downloads = new Hono<AppEnv>();

/**
 * GET /api/downloads/:token — livraison contrôlée :
 * vérification token → quota → expiration → révocation → streaming R2 + compteur d'usage.
 */
downloads.get('/:token', async (c) => {
  const token = await c.env.DB.prepare(
    `SELECT dt.token, dt.order_item_id, dt.product_id, dt.expires_at, dt.max_downloads,
            dt.used_downloads, dt.revoked, p.file_r2_key, p.name, p.file_format
     FROM download_tokens dt
     JOIN products p ON p.id = dt.product_id
     WHERE dt.token = ?`
  ).bind(c.req.param('token')).first<DownloadTokenRow>();
  if (!token) throw new ApiError(404, 'TOKEN_NOT_FOUND', 'Lien de téléchargement invalide');

  const now = new Date().toISOString();
  if (token.revoked)               throw new ApiError(403, 'TOKEN_REVOKED', 'Lien révoqué (remboursement ?)');
  if (token.expires_at < now)      throw new ApiError(410, 'TOKEN_EXPIRED', 'Lien expiré');
  if (token.used_downloads >= token.max_downloads) throw new ApiError(429, 'QUOTA_EXCEEDED', 'Quota de téléchargements atteint');
  if (!token.file_r2_key) throw new ApiError(500, 'DELIVERY_ERROR', 'Fichier introuvable sur le stockage');

  const obj = await c.env.ASSETS_BUCKET.get(token.file_r2_key, {
    range: c.req.header('Range') || undefined,
  });
  if (!obj) throw new ApiError(500, 'DELIVERY_ERROR', 'Fichier introuvable sur le stockage');

  await c.env.DB.prepare(
    'UPDATE download_tokens SET used_downloads = used_downloads + 1 WHERE token = ?'
  ).bind(token.token).run();

  const filename = `${token.name.replace(/[^\w\- ]/g, '').trim() || 'produit'}.${token.file_format || 'zip'}`;
  const headers = new Headers();
  headers.set('Content-Type', 'application/octet-stream');
  headers.set('Content-Disposition', `attachment; filename="${filename}"`);
  headers.set('X-Downloads-Remaining', String(token.max_downloads - token.used_downloads - 1));
  if (obj.range) {
    const range = resolveR2Range(obj.range, obj.size);
    headers.set('Content-Range', `bytes ${range.offset}-${range.offset + range.length - 1}/${obj.size}`);
    headers.set('Content-Length', String(range.length));
    return new Response(obj.body, { status: 206, headers });
  } else {
    headers.set('Content-Length', String(obj.size));
  }
  return new Response(obj.body, { status: 200, headers });
});

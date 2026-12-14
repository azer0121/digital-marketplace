import { Hono } from 'hono';
import type { AppEnv } from '../types';
import { requireAdmin } from '../middleware/auth';
import { ApiError } from '../utils/validate';
import { keyForKind, putObject, getPublicObject, type UploadKind } from '../services/r2';

export const uploads = new Hono<AppEnv>();
uploads.use('/*', requireAdmin);

const ALLOWED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/avif',
]);

/** POST /api/uploads  (multipart : fields "kind" + "file") */
uploads.post('/', async (c) => {
  const form = await c.req.parseBody();
  const kind = form['kind'] as UploadKind;
  const file = form['file'];

  if (!kind || !['preview', 'gallery', 'file'].includes(kind)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'kind requis : preview | gallery | file');
  }
  if (!(file instanceof File)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Fichier requis (field "file")');
  }

  const contentType = file.type || 'application/octet-stream';
  if ((kind === 'preview' || kind === 'gallery') && !ALLOWED_IMAGE_TYPES.has(contentType)) {
    throw new ApiError(400, 'INVALID_IMAGE_TYPE', 'Format image non supporté (PNG, JPG, WEBP, GIF, AVIF)');
  }

  const key = keyForKind(kind, file.name || 'upload.bin');
  const { size } = await putObject(c.env, kind, key, await file.arrayBuffer(), contentType);

  return c.json(
    {
      key,
      size,
      publicUrl: `/api/files/${encodeURIComponent(key)}`,
    },
    201
  );
});

/** GET /api/files/* — streaming public des visuels (jamais des fichiers digitaux) */
export const files = new Hono<AppEnv>();
files.get('/*', async (c) => {
  const rawParam = c.req.path.replace(/^.*\/api\/files\/?/, '');
  const key = decodeURIComponent(rawParam || c.req.param('*') || '').replace(/^\/+/, '');

  if (!key) {
    throw new ApiError(400, 'INVALID_KEY', 'Clé de fichier manquante');
  }
  if (key.startsWith('files/') || key.startsWith('file/')) {
    throw new ApiError(403, 'FORBIDDEN', 'Accès public interdit aux fichiers digitaux');
  }

  const res = await getPublicObject(c.env, key, c.req.header('Range'));
  if (!res) {
    throw new ApiError(404, 'NOT_FOUND', 'Fichier introuvable');
  }

  const headers = new Headers(res.headers);
  if (!headers.get('Cache-Control')) {
    headers.set('Cache-Control', 'public, max-age=3600');
  }

  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers,
  });
});

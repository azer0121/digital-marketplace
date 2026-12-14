import { Hono } from 'hono';
import type { Bindings } from '../types';
import { requireAdmin } from '../middleware/auth';
import { ApiError } from '../utils/validate';
import { keyForKind, putObject, getPublicObject, type UploadKind } from '../services/r2';

type Env = { Bindings: Bindings };

export const uploads = new Hono<Env>();
uploads.use('/*', requireAdmin);

/** POST /api/uploads  (multipart : fields "kind" + "file") */
uploads.post('/', async (c) => {
  const form = await c.req.parseBody();
  const kind = form['kind'] as UploadKind;
  const file = form['file'];
  if (!kind || !['preview', 'gallery', 'file'].includes(kind)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'kind requis : preview | gallery | file');
  }
  if (!(file instanceof File)) throw new ApiError(400, 'VALIDATION_ERROR', 'Fichier requis (field "file")');
  const key = keyForKind(kind, file.name || 'upload.bin');
  const { size } = await putObject(c.env, kind, key, await file.arrayBuffer(), file.type || 'application/octet-stream');
  return c.json({ key, size, publicUrl: `/api/files/${encodeURIComponent(key)}` }, 201);
});

/** GET /api/files/:key — streaming public des visuels (jamais des fichiers digitaux) */
export const files = new Hono<Env>();
files.get('/:key', async (c) => {
  const res = await getPublicObject(c.env, decodeURIComponent(c.req.param('key')), c.req.header('Range'));
  if (!res) throw new ApiError(404, 'NOT_FOUND', 'Fichier introuvable');
  return res;
});

import type { Bindings } from '../types';
import { ApiError } from '../utils/validate';

const PREVIEW_MAX_BYTES = 5 * 1024 * 1024;       // 5 Mo visuels
const FILE_MAX_BYTES    = 2 * 1024 * 1024 * 1024; // 2 Go fichiers digitaux

export type UploadKind = 'preview' | 'gallery' | 'file';

export function resolveR2Range(
  range: NonNullable<R2ObjectBody['range']>,
  size: number,
): { offset: number; length: number } {
  if ('suffix' in range) {
    const length = Math.min(Math.max(range.suffix, 0), size);
    return { offset: size - length, length };
  }
  const offset = Math.min(range.offset ?? 0, size);
  const remaining = size - offset;
  return { offset, length: Math.min(range.length ?? remaining, remaining) };
}

export function keyForKind(kind: UploadKind, filename: string): string {
  const ext = (filename.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
  const id = crypto.randomUUID();
  return `uploads/${kind}/${id}.${ext}`;
}

export async function putObject(
  env: Bindings,
  kind: UploadKind,
  key: string,
  body: ArrayBuffer,
  contentType: string,
): Promise<{ key: string; size: number }> {
  const max = kind === 'file' ? FILE_MAX_BYTES : PREVIEW_MAX_BYTES;
  if (body.byteLength > max) {
    throw new ApiError(413, 'FILE_TOO_LARGE', `Fichier trop volumineux (max ${max / 1024 / 1024} Mo)`);
  }
  if (kind !== 'file' && !contentType.startsWith('image/')) {
    throw new ApiError(415, 'INVALID_TYPE', 'Seules les images sont acceptées pour preview/gallery');
  }
  await env.ASSETS_BUCKET.put(key, body, { httpMetadata: { contentType } });
  return { key, size: body.byteLength };
}

/** Streaming public pour visuels uniquement (jamais pour les fichiers digitaux). */
export async function getPublicObject(env: Bindings, key: string, range?: string | null) {
  if (key.includes('..') || key.startsWith('/')) return null;
  if (key.startsWith('uploads/file/')) return null; // les fichiers digitaux passent par /api/downloads
  const obj = await env.ASSETS_BUCKET.get(key, range ? { range } : undefined);
  if (!obj) return null;
  const headers = new Headers();
  headers.set('Content-Type', obj.httpMetadata?.contentType || 'application/octet-stream');
  const byteRange = obj.range ? resolveR2Range(obj.range, obj.size) : null;
  headers.set('Content-Length', String(byteRange?.length ?? obj.size));
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  if (byteRange) {
    headers.set('Content-Range', `bytes ${byteRange.offset}-${byteRange.offset + byteRange.length - 1}/${obj.size}`);
  }
  return new Response(obj.body, { status: byteRange ? 206 : 200, headers });
}

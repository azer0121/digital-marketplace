import type { Context } from 'hono';
import { ApiError } from '../utils/validate';

export function errorHandler(err: Error, c: Context) {
  if (err instanceof ApiError) {
    return c.json({ error: { code: err.code, message: err.message } }, err.status as any);
  }
  console.error('[unhandled]', err);
  return c.json({ error: { code: 'INTERNAL_ERROR', message: 'Erreur interne' } }, 500);
}

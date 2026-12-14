import { createMiddleware } from 'hono/factory';
import { hmacVerifyHex } from '../utils/crypto';
import { b64url, fromB64url } from '../utils/slug';
import type { AdminSession, Bindings } from '../types';
import { ApiError } from '../utils/validate';

const COOKIE_NAME = 'ds_admin';

function secret(c: { env: Bindings }): string {
  const s = c.env.SESSION_SECRET || c.env.ADMIN_PASSWORD;
  if (!s) throw new ApiError(500, 'CONFIG_ERROR', 'SESSION_SECRET manquant (wrangler secret put SESSION_SECRET)');
  return s;
}

export async function createSessionToken(c: { env: Bindings }, email: string): Promise<string> {
  const ttlHours = parseInt(c.env.ADMIN_SESSION_TTL_HOURS || '12', 10);
  const payload: AdminSession = { email, exp: Math.floor(Date.now() / 1000) + ttlHours * 3600 };
  const payloadB64 = b64url(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = await hmacSignHexLocal(secret(c), payloadB64);
  return `${payloadB64}.${sig}`;
}

async function hmacSignHexLocal(secretVal: string, payload: string): Promise<string> {
  const { hmacSignHex } = await import('../utils/crypto');
  return hmacSignHex(secretVal, payload);
}

export function sessionCookie(value: string, maxAgeSec: number): string {
  return `${COOKIE_NAME}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSec}`;
}

export function clearCookie(): string {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

export const requireAdmin = createMiddleware<{ Bindings: Bindings }>(async (c, next) => {
  const raw = c.req.header('Cookie') || '';
  const match = raw.match(new RegExp(`(?:^|;\\s*)${COOKIE_NAME}=([^;]+)`));
  if (!match) throw new ApiError(401, 'UNAUTHENTICATED', 'Session admin requise');
  const [payloadB64, sig] = decodeURIComponent(match[1]).split('.');
  if (!payloadB64 || !sig) throw new ApiError(401, 'UNAUTHENTICATED', 'Cookie invalide');
  const ok = await hmacVerifyHex(secret(c), payloadB64, sig);
  if (!ok) throw new ApiError(401, 'UNAUTHENTICATED', 'Signature invalide');
  const session = JSON.parse(new TextDecoder().decode(fromB64url(payloadB64))) as AdminSession;
  if (session.exp < Math.floor(Date.now() / 1000)) throw new ApiError(401, 'SESSION_EXPIRED', 'Session expirée');
  c.set('adminEmail', session.email);
  await next();
});

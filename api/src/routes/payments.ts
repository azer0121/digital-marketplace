import { Hono } from 'hono';
import type { AppEnv } from '../types';
import { getProvider } from '../services/payments/provider';

export const payments = new Hono<AppEnv>();

/** POST /api/payments/webhook — reçoit la confirmation du prestataire (brut, pas de JSON parse avant vérif signature) */
payments.post('/webhook', async (c) => {
  const rawBody = await c.req.text();
  const result = await getProvider(c.env).handleWebhook(c.env, c.req.raw.headers, rawBody);
  return c.json({ received: true, ...result });
});

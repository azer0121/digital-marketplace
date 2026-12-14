import { Hono } from 'hono';
import type { AppEnv } from '../types';
import { ApiError } from '../utils/validate';

export const whopCheckout = new Hono<AppEnv>();

/** POST /api/payments/whop/checkout — crée une session checkout Whop pour une commande */
whopCheckout.post('/checkout', async (c) => {
  const { orderId, variantId } = await c.req.json<{ orderId?: string; variantId?: string }>();
  if (!orderId) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'orderId requis');
  }

  const env = c.env as {
    WHOP_API_KEY?: string;
    WHOP_DEFAULT_VARIANT_ID?: string;
    APP_URL?: string;
  };

  if (!env.WHOP_API_KEY) {
    throw new ApiError(500, 'CONFIG_ERROR', 'WHOP_API_KEY manquante');
  }

  const order = await c.env.DB.prepare(
    'SELECT id, total_cents, currency, status FROM orders WHERE id = ?'
  )
    .bind(orderId)
    .first<{ id: string; total_cents: number; currency: string; status: string }>();

  if (!order) {
    throw new ApiError(404, 'NOT_FOUND', 'Commande introuvable');
  }

  const resolvedVariantId = variantId || env.WHOP_DEFAULT_VARIANT_ID;
  if (!resolvedVariantId) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'variantId Whop manquant');
  }

  const appUrl = env.APP_URL || 'https://digital-marketplace.omar260564.workers.dev';

  const res = await fetch('https://api.whop.com/api/v1/checkout_configurations', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.WHOP_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      variant_id: resolvedVariantId,
      redirect_url: `${appUrl}/checkout?orderId=${encodeURIComponent(order.id)}`,
      metadata: {
        order_id: order.id,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new ApiError(502, 'WHOP_ERROR', `Erreur Whop checkout : ${errText}`);
  }

  const data = await res.json<{ id: string; purchase_url: string }>();
  return c.json({ checkoutId: data.id, purchaseUrl: data.purchase_url }, 201);
});

/** POST /api/payments/whop/webhook — confirme le paiement et met à jour la commande dans D1 */
whopCheckout.post('/webhook', async (c) => {
  const webhookSecret = (c.env as { WHOP_WEBHOOK_SECRET?: string }).WHOP_WEBHOOK_SECRET;
  const rawBody = await c.req.text();

  const signatureHeader =
    c.req.header('whop-signature') ||
    c.req.header('x-whop-signature') ||
    '';

  if (webhookSecret) {
    const isValid = await verifyWhopSignature(rawBody, signatureHeader, webhookSecret);
    if (!isValid) {
      throw new ApiError(401, 'INVALID_SIGNATURE', 'Signature webhook Whop invalide');
    }
  }

  let event: {
    type?: string;
    event?: string;
    data?: {
      id?: string;
      metadata?: { order_id?: string };
      checkout_configuration?: { metadata?: { order_id?: string } };
    };
  };

  try {
    event = JSON.parse(rawBody);
  } catch {
    throw new ApiError(400, 'INVALID_JSON', 'Payload webhook invalide');
  }

  const eventType = event.type || event.event || '';
  if (eventType === 'payment.succeeded') {
    const orderId =
      event.data?.metadata?.order_id ||
      event.data?.checkout_configuration?.metadata?.order_id;

    if (orderId) {
      await c.env.DB.prepare(
        `UPDATE orders
         SET status = 'paid',
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
         WHERE id = ? AND status != 'paid'`
      )
        .bind(orderId)
        .run();
    }
  }

  return c.json({ received: true }, 200);
});

async function verifyWhopSignature(
  payload: string,
  signatureHeader: string,
  secret: string
): Promise<boolean> {
  if (!signatureHeader) return false;

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const sigBuffer = await crypto.subtle.sign('HMAC', key, encoder.encode(payload));
  const expectedHex = Array.from(new Uint8Array(sigBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  const cleaned = signatureHeader.replace(/^sha256=/i, '').trim();
  if (cleaned.length !== expectedHex.length) return false;

  let diff = 0;
  for (let i = 0; i < expectedHex.length; i++) {
    diff |= expectedHex.charCodeAt(i) ^ cleaned.charCodeAt(i);
  }
  return diff === 0;
}

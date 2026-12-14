import type { Bindings } from '../../types';
import { ApiError } from '../../utils/validate';
import { markOrderPaid } from '../delivery';
import { hmacVerifyHex } from '../../utils/crypto';

export interface CreatePaymentResult {
  paid: boolean;
  redirectUrl?: string;
  instructions?: string;
}

export interface PaymentProvider {
  name: string;
  createPayment(env: Bindings, order: { id: string; totalCents: number; currency: string; email: string }, origin: string): Promise<CreatePaymentResult>;
  handleWebhook(env: Bindings, headers: Headers, rawBody: string): Promise<{ orderId: string }>;
}

/** Provider manuel : l'acheteur reçoit des instructions (virement…), l'admin marque payé. */
export const manualProvider: PaymentProvider = {
  name: 'manual',
  async createPayment(env, order) {
    return {
      paid: false,
      instructions:
        `Commande ${order.id} enregistrée. Virement de ${(order.totalCents / 100).toFixed(2)} ${order.currency} ` +
        `puis votre lien de téléchargement sera activé sous 24h. Retrouvez votre commande sur la page de reçu.`,
    };
  },
  async handleWebhook(env, headers, rawBody) {
    if (!env.PAYMENT_WEBHOOK_SECRET) throw new ApiError(500, 'CONFIG_ERROR', 'PAYMENT_WEBHOOK_SECRET manquant');
    const sig = headers.get('x-webhook-signature') || '';
    if (!(await hmacVerifyHex(env.PAYMENT_WEBHOOK_SECRET, rawBody, sig))) {
      throw new ApiError(401, 'INVALID_SIGNATURE', 'Signature webhook invalide');
    }
    const body = JSON.parse(rawBody) as { orderId?: string; paymentRef?: string };
    if (!body.orderId) throw new ApiError(400, 'BAD_WEBHOOK', 'orderId requis');
    await markOrderPaid(env, body.orderId, 'manual', body.paymentRef || 'manual-webhook');
    return { orderId: body.orderId };
  },
};

/** Stripe : checkout session + webhook signature vérifiée (Web Crypto uniquement). */
export const stripeProvider: PaymentProvider = {
  name: 'stripe',
  async createPayment(env, order, origin) {
    if (!env.STRIPE_SECRET_KEY) throw new ApiError(500, 'CONFIG_ERROR', 'STRIPE_SECRET_KEY manquant');
    const params = new URLSearchParams({
      mode: 'payment',
      success_url: `${origin}/order/${order.id}?email=${encodeURIComponent(order.email)}&paid=1`,
      cancel_url: `${origin}/order/${order.id}?email=${encodeURIComponent(order.email)}&canceled=1`,
      customer_email: order.email,
      client_reference_id: order.id,
      'metadata[order_id]': order.id,
      'line_items[0][price_data][currency]': order.currency.toLowerCase(),
      'line_items[0][price_data][unit_amount]': String(order.totalCents),
      'line_items[0][price_data][product_data][name]': `Commande ${order.id}`,
      'line_items[0][quantity]': '1',
    });
    const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });
    const data = await res.json() as { url?: string; error?: { message?: string } };
    if (!res.ok || !data.url) {
      throw new ApiError(502, 'STRIPE_ERROR', data.error?.message || 'Échec création session Stripe');
    }
    return { paid: false, redirectUrl: data.url };
  },
  async handleWebhook(env, headers, rawBody) {
    const secret = env.STRIPE_WEBHOOK_SECRET;
    if (!secret) throw new ApiError(500, 'CONFIG_ERROR', 'STRIPE_WEBHOOK_SECRET manquant');
    const sigHeader = headers.get('stripe-signature') || '';
    // Format : t=168...,v1=hex[,v1=hex...]
    const parts: Record<string, string> = {};
    for (const kv of sigHeader.split(',')) {
      const i = kv.indexOf('=');
      if (i > 0) parts[kv.slice(0, i)] = kv.slice(i + 1);
    }
    const timestamp = parts['t'];
    const signatures = sigHeader.split(',').filter(p => p.startsWith('v1=')).map(p => p.slice(3));
    if (!timestamp || signatures.length === 0) throw new ApiError(400, 'BAD_SIGNATURE', 'En-tête stripe-signature invalide');

    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const expectedBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${timestamp}.${rawBody}`));
    const expected = [...new Uint8Array(expectedBuf)].map(b => b.toString(16).padStart(2, '0')).join('');
    const expectedBytes = new TextEncoder().encode(expected);
    const valid = signatures.some(s => {
      const sb = new TextEncoder().encode(s);
      if (sb.length !== expectedBytes.length) return false;
      let diff = 0;
      for (let i = 0; i < sb.length; i++) diff |= sb[i] ^ expectedBytes[i];
      return diff === 0;
    });
    if (!valid) throw new ApiError(401, 'INVALID_SIGNATURE', 'Signature Stripe invalide');

    const event = JSON.parse(rawBody) as { type: string; data: { object: { metadata?: { order_id?: string }; id?: string } } };
    if (event.type === 'checkout.session.completed') {
      const orderId = event.data.object.metadata?.order_id;
      if (!orderId) throw new ApiError(400, 'BAD_WEBHOOK', 'metadata.order_id manquant');
      await markOrderPaid(env, orderId, 'stripe', event.data.object.id || 'stripe');
      return { orderId };
    }
    return { orderId: '(ignored)' };
  },
};

export function getProvider(env: Bindings): PaymentProvider {
  switch (env.PAYMENT_PROVIDER) {
    case 'stripe': return stripeProvider;
    case 'manual':
    default: return manualProvider;
  }
}

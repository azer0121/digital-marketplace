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

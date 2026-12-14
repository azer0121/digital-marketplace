import { Hono } from 'hono';
import type { Bindings } from '../types';
import { ApiError, orderInputSchema, parseWith } from '../utils/validate';
import { publicOrderId, uuid } from '../utils/slug';
import { getProvider } from '../services/payments/provider';
import { getOrderReceipt } from '../services/delivery';

type Env = { Bindings: Bindings };

export const orders = new Hono<Env>();

/** POST /api/orders — crée customer + commande + items, puis démarre le paiement */
orders.post('/', async (c) => {
  const input = parseWith(orderInputSchema, await c.req.json());
  const email = input.customer.email.toLowerCase().trim();

  // prix côté serveur uniquement : on ne fait JAMAIS confiance au client
  const ids = input.items.map(i => i.productId);
  const placeholders = ids.map(() => '?').join(',');
  const { results: dbProducts } = await c.env.DB.prepare(
    `SELECT id, name, price_cents FROM products WHERE id IN (${placeholders}) AND status='active' AND file_r2_key IS NOT NULL`
  ).bind(...ids).all();
  if ((dbProducts ?? []).length !== ids.length) {
    throw new ApiError(400, 'INVALID_CART', 'Un ou plusieurs produits sont indisponibles');
  }
  const priceById = new Map((dbProducts as any[]).map(p => [p.id, p]));
  const total = input.items.reduce((sum, i) => sum + priceById.get(i.productId)!.price_cents * i.quantity, 0);

  const customerId = uuid();
  const orderId = publicOrderId();
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO customers (id, name, email) VALUES (?,?,?)
       ON CONFLICT(email) DO UPDATE SET name=excluded.name`
    ).bind(customerId, input.customer.name, email),
    c.env.DB.prepare(
      `INSERT INTO orders (id, customer_id, status, total_cents, currency, payment_provider)
       VALUES (?,?,?,?,?,?)`
    ).bind(orderId, customerId, 'pending', total, c.env.CURRENCY_DEFAULT, c.env.PAYMENT_PROVIDER),
    ...input.items.map(i =>
      c.env.DB.prepare(
        `INSERT INTO order_items (id, order_id, product_id, product_name, unit_price_cents, quantity)
         VALUES (?,?,?,?,?,?)`
      ).bind(uuid(), orderId, i.productId, priceById.get(i.productId)!.name,
             priceById.get(i.productId)!.price_cents, i.quantity)
    ),
  ]);

  const provider = getProvider(c.env);
  const origin = new URL(c.req.url).origin;
  const payment = await provider.createPayment(c.env, {
    id: orderId, totalCents: total, currency: c.env.CURRENCY_DEFAULT, email,
  }, origin);

  return c.json({
    orderId, status: 'pending', totalCents: total, currency: c.env.CURRENCY_DEFAULT,
    receiptUrl: `/order/${orderId}?email=${encodeURIComponent(email)}`, payment,
  }, 201);
});

/** GET /api/orders/:id?email=... — reçu + téléchargements (vérifiés par email) */
orders.get('/:id', async (c) => {
  const email = c.req.query('email');
  if (!email) throw new ApiError(400, 'VALIDATION_ERROR', 'Paramètre email requis');
  const receipt = await getOrderReceipt(c.env, c.req.param('id'), email);
  return c.json(receipt);
});

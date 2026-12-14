import type { Bindings } from '../types';
import { downloadToken } from '../utils/slug';
import { ApiError } from '../utils/validate';

export function tokenExpiry(env: Bindings, from = new Date()): string {
  const ttlHours = parseInt(env.DOWNLOAD_TOKEN_TTL_HOURS || '168', 10);
  return new Date(from.getTime() + ttlHours * 3600 * 1000).toISOString();
}

/**
 * Marque une commande comme payée (idempotent) :
 *  - UPDATE ... WHERE status != 'paid'  → garantit l'idempotence webhook
 *  - incrémente sales_count des produits
 *  - génère un download_token par order_item
 */
export async function markOrderPaid(
  env: Bindings,
  orderId: string,
  provider: string,
  paymentRef: string,
): Promise<void> {
  const order = await env.DB.prepare('SELECT id, status FROM orders WHERE id = ?').bind(orderId).first();
  if (!order) throw new ApiError(404, 'ORDER_NOT_FOUND', 'Commande introuvable');
  if (order.status === 'paid') return; // idempotent
  if (order.status === 'refunded') throw new ApiError(409, 'ORDER_REFUNDED', 'Commande remboursée');

  const now = new Date().toISOString();
  const maxDl = parseInt(env.DOWNLOAD_MAX_PER_TOKEN || '10', 10);
  const expires = tokenExpiry(env);
  const items = await orderItems(env, orderId);

  await env.DB.batch([
    env.DB.prepare(
      `UPDATE orders SET status='paid', payment_provider=?, payment_ref=?, paid_at=?
       WHERE id=? AND status='pending'`
    ).bind(provider, paymentRef, now, orderId),
    ...items.map(item =>
      env.DB.prepare(
        `INSERT INTO download_tokens (token, order_item_id, product_id, expires_at, max_downloads)
         VALUES (?, ?, ?, ?, ?)`
      ).bind(downloadToken(), item.id, item.product_id, expires, maxDl)
    ),
    ...items.map(item =>
      env.DB.prepare('UPDATE products SET sales_count = sales_count + 1 WHERE id = ?').bind(item.product_id)
    ),
  ]);
}

async function orderItems(env: Bindings, orderId: string): Promise<{ id: string; product_id: string }[]> {
  const { results } = await env.DB.prepare(
    'SELECT id, product_id FROM order_items WHERE order_id = ?'
  ).bind(orderId).all();
  return (results ?? []) as { id: string; product_id: string }[];
}

/** Reçu public : commande + items + liens de téléchargement (vérifiés par email). */
export async function getOrderReceipt(env: Bindings, orderId: string, email: string) {
  const order = await env.DB.prepare(
    `SELECT o.id, o.status, o.total_cents, o.currency, o.payment_provider, o.payment_ref,
            o.paid_at, o.created_at, c.email AS customer_email, c.name AS customer_name
     FROM orders o JOIN customers c ON c.id = o.customer_id
     WHERE o.id = ?`
  ).bind(orderId).first();
  if (!order) throw new ApiError(404, 'ORDER_NOT_FOUND', 'Commande introuvable');
  if ((order as any).customer_email !== email.toLowerCase().trim()) {
    throw new ApiError(403, 'FORBIDDEN', 'Email ne correspond pas à cette commande');
  }
  const { results: items } = await env.DB.prepare(
    `SELECT oi.id, oi.product_id, oi.product_name, oi.unit_price_cents, oi.quantity,
            p.slug AS product_slug, p.version, p.file_format, p.file_size_bytes
     FROM order_items oi JOIN products p ON p.id = oi.product_id
     WHERE oi.order_id = ?`
  ).bind(orderId).all();

  let downloads: unknown[] = [];
  if ((order as any).status === 'paid') {
    const { results: tokens } = await env.DB.prepare(
      `SELECT dt.token, dt.order_item_id, dt.expires_at, dt.max_downloads, dt.used_downloads, dt.revoked
       FROM download_tokens dt JOIN order_items oi ON oi.id = dt.order_item_id
       WHERE oi.order_id = ?`
    ).bind(orderId).all();
    const now = new Date().toISOString();
    downloads = (tokens ?? []).map((t: any) => ({
      ...t,
      url: `/api/downloads/${t.token}`,
      valid: t.revoked === 0 && t.expires_at > now && t.used_downloads < t.max_downloads,
    }));
  }
  return { order, items: items ?? [], downloads };
}

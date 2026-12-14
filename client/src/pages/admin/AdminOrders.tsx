import { useEffect, useState } from 'react';
import { api, type AdminOrder } from '../../lib/api';
import { formatPrice } from '../../lib/cart';

const STATUS_CLS: Record<string, string> = {
  pending: 'text-yellow-800 bg-yellow-50', paid: 'text-green-700 bg-green-50', failed: 'text-red-700 bg-red-50', refunded: 'text-gray-600 bg-gray-100',
};

export default function AdminOrders() {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [filter, setFilter] = useState('');
  const [error, setError] = useState('');

  const load = () => api.get<{ orders: AdminOrder[] }>(`/api/admin/orders${filter ? `?status=${filter}` : ''}`)
    .then(d => setOrders(d.orders)).catch(e => setError(e.message));
  useEffect(() => { load(); }, [filter]);

  async function markPaid(o: AdminOrder) {
    if (!confirm(`Confirmer le paiement de la commande ${o.id} ?`)) return;
    await api.put(`/api/admin/orders/${o.id}/status`, { status: 'paid' });
    load();
  }
  async function refund(o: AdminOrder) {
    if (!confirm(`Rembourser ${o.id} ? Les liens de téléchargement seront révoqués.`)) return;
    await api.put(`/api/admin/orders/${o.id}/status`, { status: 'refunded' });
    load();
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">Commandes ({orders.length})</h1>
        <select value={filter} onChange={e => setFilter(e.target.value)}
          className="bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm">
          <option value="">Tous statuts</option>
          {['pending', 'paid', 'refunded'].map(s => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>
      {error && <p className="text-red-600 mb-4">{error}</p>}
      <div className="space-y-2">
        {orders.map(o => (
          <div key={o.id} className="flex items-center gap-4 bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
            <div className="flex-1">
              <p className="font-mono text-sm text-indigo-700">{o.id}</p>
              <p className="text-sm text-gray-600">{o.customer_name} · {o.customer_email}</p>
              <p className="text-xs text-gray-500">
                {o.item_count} article(s) · {new Date(o.created_at).toLocaleString('fr-FR')}
                {o.payment_ref && ` · ${o.payment_provider}:${o.payment_ref}`}
              </p>
            </div>
            <span className={`font-bold text-xs rounded-full px-3 py-1 ${STATUS_CLS[o.status]}`}>{o.status}</span>
            <span className="font-bold w-24 text-right">{formatPrice(o.total_cents, o.currency)}</span>
            <div className="flex gap-2">
              {o.status === 'pending' && (
                <button onClick={() => markPaid(o)} className="bg-green-700 hover:bg-green-600 rounded-lg px-3 py-1.5 text-sm font-semibold">Marquer payé</button>
              )}
              {o.status === 'paid' && (
                <button onClick={() => refund(o)} className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm text-red-600 hover:border-red-500">Rembourser</button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type Product } from '../../lib/api';
import { formatPrice, formatSize } from '../../lib/cart';

const STATUS_LABEL: Record<string, { label: string; cls: string }> = {
  active:   { label: 'Actif',   cls: 'text-green-700 border-green-200 bg-green-50' },
  draft:    { label: 'Brouillon', cls: 'text-yellow-800 border-yellow-200 bg-yellow-50' },
  disabled: { label: 'Désactivé', cls: 'text-gray-600 border-gray-300 bg-gray-50' },
};

export default function AdminProducts() {
  const [products, setProducts] = useState<Product[]>([]);
  const [error, setError] = useState('');

  const load = () => api.get<{ products: Product[] }>('/api/products/admin/all')
    .then(d => setProducts(d.products)).catch(e => setError(e.message));
  useEffect(() => { load(); }, []);

  async function toggleStatus(p: Product) {
    const next = p.status === 'active' ? 'disabled' : 'active';
    await api.patch(`/api/products/admin/${p.id}/status`, { status: next });
    load();
  }
  async function remove(p: Product) {
    if (!confirm(`Désactiver "${p.name}" ? L'historique des commandes est conservé.`)) return;
    await api.delete(`/api/products/admin/${p.id}`);
    load();
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">Produits ({products.length})</h1>
        <Link to="/admin/products/new" className="bg-indigo-600 hover:bg-indigo-500 rounded-lg px-4 py-2 font-semibold">
          + Nouveau produit
        </Link>
      </div>
      {error && <p className="text-red-600 mb-4">{error}</p>}
      <div className="space-y-2">
        {products.map(p => {
          const st = STATUS_LABEL[p.status || 'draft'];
          return (
            <div key={p.id} className="flex items-center gap-4 bg-white border border-gray-200 rounded-xl p-3 shadow-sm">
              {p.preview_r2_key && <img src={`/api/files/${encodeURIComponent(p.preview_r2_key)}`} alt="" className="w-16 h-11 object-cover rounded" />}
              <div className="flex-1 min-w-0">
                <p className="font-semibold truncate">{p.name}</p>
                <p className="text-xs text-gray-600">{p.category_id} · v{p.version} · {formatSize(p.file_size_bytes)} · {p.sales_count || 0} ventes</p>
              </div>
              <span className={`text-xs border rounded-full px-2 py-1 ${st.cls}`}>{st.label}</span>
              <span className="font-bold w-20 text-right">{formatPrice(p.price_cents, p.currency)}</span>
              <div className="flex gap-2">
                <Link to={`/admin/products/${p.id}`} className="border border-gray-300 rounded-lg px-3 py-1 text-sm hover:border-indigo-500">Éditer</Link>
                <button onClick={() => toggleStatus(p)} className="border border-gray-300 rounded-lg px-3 py-1 text-sm hover:border-indigo-500">
                  {p.status === 'active' ? 'Désactiver' : 'Activer'}
                </button>
                <button onClick={() => remove(p)} className="border border-gray-300 rounded-lg px-3 py-1 text-sm text-red-600 hover:border-red-500">Suppr.</button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

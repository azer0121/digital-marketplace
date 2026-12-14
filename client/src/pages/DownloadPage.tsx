import { useCallback, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api, type Receipt } from '../lib/api';
import { formatPrice, formatSize } from '../lib/cart';

export default function DownloadPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const email = params.get('email') || '';
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    if (!email) return;
    api.get<Receipt>(`/api/orders/${id}?email=${encodeURIComponent(email)}`)
      .then(setReceipt)
      .catch(e => setError(e.message));
  }, [id, email]);

  useEffect(() => {
    load();
    const t = setInterval(load, 5000); // rafraîchit le statut (retour Stripe, confirmation admin)
    return () => clearInterval(t);
  }, [load]);

  if (!email) return (
    <div className="max-w-md mx-auto py-10">
      <h1 className="text-xl font-bold mb-4">Accéder à ma commande</h1>
      <EmailForm orderId={id!} />
    </div>
  );
  if (error) return <p className="text-red-600">{error}</p>;
  if (!receipt) return <p className="text-gray-500">Chargement…</p>;

  const paid = receipt.order.status === 'paid';

  return (
    <div className="max-w-2xl mx-auto">
      <h1 className="text-2xl font-bold mb-2">Commande {receipt.order.id}</h1>
      <p className="text-gray-600 mb-6">
        {paid ? '✅ Paiement confirmé — vos téléchargements sont disponibles.' :
         receipt.order.status === 'pending' ? '⏳ Paiement en attente de confirmation… (cette page se met à jour automatiquement)' :
         `Statut : ${receipt.order.status}`}
      </p>

      <div className="bg-white border border-gray-200 rounded-xl p-4 mb-6 shadow-sm">
        {receipt.items.map(item => (
          <div key={item.id} className="flex justify-between py-2 border-b border-gray-200 last:border-0">
            <div>
              <p className="font-semibold">{item.product_name}</p>
              <p className="text-sm text-gray-500">v{item.version} · {formatSize(item.file_size_bytes)}</p>
            </div>
            <span>{formatPrice(item.unit_price_cents * item.quantity, receipt.order.currency)}</span>
          </div>
        ))}
        <div className="flex justify-between pt-3 font-bold">
          <span>Total payé</span><span>{formatPrice(receipt.order.total_cents, receipt.order.currency)}</span>
        </div>
      </div>

      {paid && (
        <div className="space-y-3">
          {receipt.downloads.map((d, i) => (
            <div key={d.token} className="flex items-center justify-between bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
              <div>
                <p className="font-semibold">{receipt.items[i]?.product_name}</p>
                <p className="text-xs text-gray-500">
                  {d.used_downloads}/{d.max_downloads} téléchargements · expire le {new Date(d.expires_at).toLocaleDateString('fr-FR')}
                </p>
              </div>
              {d.valid ? (
                <a href={d.url} className="bg-indigo-600 hover:bg-indigo-500 rounded-lg px-5 py-2 font-semibold text-sm">
                  Télécharger
                </a>
              ) : (
                <span className="text-gray-500 text-sm">Lien expiré</span>
              )}
            </div>
          ))}
        </div>
      )}
      <p className="mt-8 text-sm text-gray-500">
        Un problème ? Retrouvez cette page à tout moment avec votre référence <code>{receipt.order.id}</code> et votre email.
        <Link to="/" className="text-indigo-700 hover:underline ml-2">← Retour au catalogue</Link>
      </p>
    </div>
  );
}

function EmailForm({ orderId }: { orderId: string }) {
  const [email, setEmail] = useState('');
  return (
    <form onSubmit={e => { e.preventDefault(); window.location.href = `/order/${orderId}?email=${encodeURIComponent(email)}`; }}>
      <input required type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="Email utilisé à la commande"
        className="w-full bg-white border border-gray-300 rounded-lg px-4 py-3 mb-3 focus:outline-none focus:border-indigo-500" />
      <button className="w-full bg-indigo-600 hover:bg-indigo-500 rounded-lg py-3 font-semibold">Accéder à mes téléchargements</button>
    </form>
  );
}

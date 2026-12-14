import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useCart, formatPrice } from '../lib/cart';

export default function CheckoutPage() {
  const { items, totalCents, clear } = useCart();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [payment, setPayment] = useState<{ instructions?: string; redirectUrl?: string } | null>(null);
  const [orderId, setOrderId] = useState('');

  if (items.length === 0 && !payment) {
    navigate('/cart');
    return null;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(''); setSubmitting(true);
    try {
      const res = await api.post<{
        orderId: string; payment: { instructions?: string; redirectUrl?: string };
      }>('/api/orders', {
        customer: { name, email },
        items: items.map(i => ({ productId: i.product.id, quantity: i.quantity })),
      });
      clear();
      setOrderId(res.orderId);
      if (res.payment.redirectUrl) { window.location.href = res.payment.redirectUrl; return; }
      setPayment(res.payment);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (payment) return (
    <div className="max-w-xl mx-auto text-center py-10">
      <div className="text-5xl mb-4">✅</div>
      <h1 className="text-2xl font-bold mb-2">Commande enregistrée</h1>
      <p className="text-gray-600 mb-4">Référence : <code className="text-indigo-700">{orderId}</code></p>
      {payment.instructions && <p className="bg-white border border-gray-200 rounded-xl p-4 mb-6 text-left">{payment.instructions}</p>}
      <button onClick={() => navigate(`/order/${orderId}?email=${encodeURIComponent(email)}`)}
        className="bg-indigo-600 hover:bg-indigo-500 rounded-lg px-6 py-3 font-semibold">
        Voir ma page de commande
      </button>
    </div>
  );

  return (
    <div className="max-w-xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">Finaliser la commande</h1>
      <form onSubmit={submit} className="space-y-4">
        <div className="bg-white border border-gray-200 rounded-xl p-4 mb-4 shadow-sm">
          {items.map(({ product, quantity }) => (
            <div key={product.id} className="flex justify-between py-1 text-sm">
              <span>{product.name} × {quantity}</span>
              <span>{formatPrice(product.price_cents * quantity, product.currency)}</span>
            </div>
          ))}
          <div className="flex justify-between pt-2 mt-2 border-t border-gray-200 font-bold">
            <span>Total</span><span>{formatPrice(totalCents, items[0]?.product.currency || 'EUR')}</span>
          </div>
        </div>
        <input required value={name} onChange={e => setName(e.target.value)} placeholder="Nom complet"
          className="w-full bg-white border border-gray-300 rounded-lg px-4 py-3 focus:outline-none focus:border-indigo-500" />
        <input required type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="Email (reçu + téléchargement)"
          className="w-full bg-white border border-gray-300 rounded-lg px-4 py-3 focus:outline-none focus:border-indigo-500" />
        {error && <p className="text-red-600 text-sm">{error}</p>}
        <button disabled={submitting}
          className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 rounded-lg py-3 font-semibold transition">
          {submitting ? 'Traitement…' : 'Payer'}
        </button>
        <p className="text-xs text-gray-500 text-center">Livraison digitale instantanée par email. Aucune livraison physique.</p>
      </form>
    </div>
  );
}

import { Link, useNavigate } from 'react-router-dom';
import { useCart, formatPrice } from '../lib/cart';

export default function CartPage() {
  const { items, remove, totalCents } = useCart();
  const navigate = useNavigate();

  if (items.length === 0) return (
    <div className="text-center py-20">
      <p className="text-gray-600 mb-4">Votre panier est vide.</p>
      <Link to="/" className="text-indigo-700 hover:underline">Découvrir le catalogue</Link>
    </div>
  );

  return (
    <div className="max-w-2xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">Panier</h1>
      {items.map(({ product, quantity }) => (
        <div key={product.id} className="flex items-center gap-4 bg-white border border-gray-200 rounded-xl p-4 mb-3 shadow-sm">
          {product.preview_r2_key && (
            <img src={`/api/files/${encodeURIComponent(product.preview_r2_key)}`} alt="" className="w-20 h-14 object-cover rounded" />
          )}
          <div className="flex-1">
            <Link to={`/product/${product.slug}`} className="font-semibold hover:text-indigo-700">{product.name}</Link>
            <p className="text-sm text-gray-500">Qté {quantity}</p>
          </div>
          <span className="font-bold">{formatPrice(product.price_cents * quantity, product.currency)}</span>
          <button onClick={() => remove(product.id)} className="text-gray-500 hover:text-red-600 px-2" title="Retirer">✕</button>
        </div>
      ))}
      <div className="flex justify-between items-center mt-6 pt-4 border-t border-gray-200">
        <span className="text-lg">Total</span>
        <span className="text-2xl font-bold">{formatPrice(totalCents, items[0].product.currency)}</span>
      </div>
      <button onClick={() => navigate('/checkout')}
        className="w-full mt-6 bg-indigo-600 hover:bg-indigo-500 rounded-lg py-3 font-semibold transition">
        Passer commande
      </button>
    </div>
  );
}

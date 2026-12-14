import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, type Product } from '../lib/api';
import { formatPrice, formatSize, useCart } from '../lib/cart';

export default function ProductPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { add } = useCart();
  const [product, setProduct] = useState<Product | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get<{ product: Product }>(`/api/products/${slug}`)
      .then(d => setProduct(d.product))
      .catch(e => setError(e.message));
  }, [slug]);

  if (error) return <p className="text-red-600">{error}</p>;
  if (!product) return <p className="text-gray-500">Chargement…</p>;

  const gallery: string[] = (() => { try { return JSON.parse(product.gallery_json || '[]'); } catch { return []; } })();

  return (
    <div className="grid md:grid-cols-2 gap-10">
      <div>
        <div className="aspect-video bg-gray-100 rounded-xl overflow-hidden">
          {product.preview_r2_key && (
            <img src={`/api/files/${encodeURIComponent(product.preview_r2_key)}`} alt={product.name} className="w-full h-full object-cover" />
          )}
        </div>
        {gallery.length > 0 && (
          <div className="flex gap-2 mt-3">
            {gallery.map((k, i) => (
              <img key={i} src={`/api/files/${encodeURIComponent(k)}`} alt="" className="w-20 h-14 object-cover rounded border border-gray-200" />
            ))}
          </div>
        )}
      </div>
      <div>
        <h1 className="text-3xl font-bold">{product.name}</h1>
        <p className="text-gray-600 mt-2">{product.tagline}</p>
        <p className="product-price text-3xl mt-6">{formatPrice(product.price_cents, product.currency)}</p>
        <div className="flex flex-wrap gap-4 mt-4 text-sm text-gray-600">
          <span>Version {product.version}</span>
          <span>{formatSize(product.file_size_bytes)}</span>
          <span className="uppercase">{product.file_format}</span>
          {!!product.sales_count && <span>{product.sales_count} ventes</span>}
        </div>
        <div className="flex gap-3 mt-8">
          <button onClick={() => { add(product); navigate('/checkout'); }}
            className="product-cta product-cta--primary flex-1 bg-indigo-600 hover:bg-indigo-500 rounded-lg py-3 font-semibold transition">
            Acheter maintenant
          </button>
          <button onClick={() => add(product)}
            className="product-cta product-cta--secondary flex-1 border border-gray-300 hover:border-indigo-500 rounded-lg py-3 transition">
            Ajouter au panier
          </button>
        </div>
        <div className="mt-8 text-gray-700 whitespace-pre-wrap leading-relaxed">
          {product.description}
        </div>
      </div>
    </div>
  );
}

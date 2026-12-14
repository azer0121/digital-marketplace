import { Link } from 'react-router-dom';
import type { Product } from '../lib/api';
import { formatPrice } from '../lib/cart';

const CATEGORIES: Record<string, string> = {
  templates: 'Template', formations: 'Formation', saas: 'SaaS / Outil', packs: 'Pack & Assets',
};

export default function ProductCard({ product }: { product: Product }) {
  const createdAt = product.created_at ? Date.parse(product.created_at) : Number.NaN;
  const isNew = Number.isFinite(createdAt) && createdAt <= Date.now() && Date.now() - createdAt < 14 * 24 * 60 * 60 * 1000;
  const categoryClass = CATEGORIES[product.category_id] ? product.category_id : 'templates';

  return (
    <Link to={`/product/${product.slug}`}
      className="product-card group bg-white border border-gray-200 rounded-xl overflow-hidden hover:border-indigo-300 shadow-sm hover:shadow-md transition">
      <div className="product-media aspect-video bg-gray-100 flex items-center justify-center overflow-hidden">
        {product.preview_r2_key ? (
          <img src={`/api/files/${encodeURIComponent(product.preview_r2_key)}`}
            alt={product.name} className="w-full h-full object-cover group-hover:scale-105 transition duration-300" loading="lazy" />
        ) : (
          <div className={`product-placeholder product-placeholder--${categoryClass}`}>
            <span>{product.name}</span>
          </div>
        )}
        {isNew && <span className="new-badge">Nouveau</span>}
      </div>
      <div className="p-4">
        <span className={`category-badge category-badge--${categoryClass}`}>
          {CATEGORIES[product.category_id] || product.category_id}
        </span>
        <h3 className="font-semibold mt-1 group-hover:text-indigo-700">{product.name}</h3>
        <p className="text-sm text-gray-600 line-clamp-1">{product.tagline}</p>
        <div className="flex items-center justify-between mt-3">
          <span className="product-price">{formatPrice(product.price_cents, product.currency)}</span>
          {!!product.sales_count && <span className="text-xs text-gray-500">{product.sales_count} ventes</span>}
        </div>
      </div>
    </Link>
  );
}

import { useEffect, useState } from 'react';
import { api, type Category, type Product } from '../lib/api';
import ProductCard from '../components/ProductCard';

export default function HomePage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [category, setCategory] = useState('');
  const [q, setQ] = useState('');
  const [min, setMin] = useState('');
  const [max, setMax] = useState('');
  const [sort, setSort] = useState('new');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => { api.get<{ categories: Category[] }>('/api/products/categories').then(d => setCategories(d.categories)); }, []);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (category) params.set('category', category);
    if (q) params.set('q', q);
    if (min) params.set('min', min);
    if (max) params.set('max', max);
    params.set('sort', sort);
    const t = setTimeout(() => {
      api.get<{ products: Product[] }>(`/api/products?${params}`)
        .then(d => setProducts(d.products as Product[]))
        .catch(e => setError(e.message))
        .finally(() => setLoading(false));
    }, 250); // debounce recherche
    return () => clearTimeout(t);
  }, [category, q, min, max, sort]);

  return (
    <div>
      <div className="store-hero text-center py-10">
        <h1 className="hero-title text-4xl font-bold">
          Des produits digitaux <span className="hero-title-accent">prêts à l'emploi</span>
        </h1>
        <p className="text-gray-600 mt-3">Templates, formations, outils SaaS & packs — téléchargement instantané.</p>
        <div className="mt-5 flex flex-wrap justify-center gap-x-3 gap-y-2 text-sm text-gray-600">
          <span>Téléchargement instantané</span><span aria-hidden="true">•</span>
          <span>Paiement sécurisé</span><span aria-hidden="true">•</span>
          <span>Support réactif</span>
        </div>
      </div>

      <div className="flex flex-wrap gap-3 mb-8 items-center">
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Rechercher…"
          className="store-control bg-white border border-gray-300 rounded-lg px-4 py-2 w-64 focus:outline-none focus:border-indigo-500" />
        <select value={category} onChange={e => setCategory(e.target.value)}
          className="store-control bg-white border border-gray-300 rounded-lg px-3 py-2">
          <option value="">Toutes catégories</option>
          {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <input value={min} onChange={e => setMin(e.target.value)} type="number" min="0" placeholder="Min €"
          className="store-control bg-white border border-gray-300 rounded-lg px-3 py-2 w-20" />
        <input value={max} onChange={e => setMax(e.target.value)} type="number" min="0" placeholder="Max €"
          className="store-control bg-white border border-gray-300 rounded-lg px-3 py-2 w-20" />
        <select value={sort} onChange={e => setSort(e.target.value)}
          className="store-control bg-white border border-gray-300 rounded-lg px-3 py-2">
          <option value="new">Nouveautés</option>
          <option value="popular">Populaires</option>
          <option value="price_asc">Prix croissant</option>
          <option value="price_desc">Prix décroissant</option>
        </select>
      </div>

      {error && <p className="text-red-600 mb-4">{error}</p>}
      {loading ? <p className="text-gray-500">Chargement…</p> : products.length === 0 ? (
        <p className="text-gray-500">Aucun produit ne correspond à vos critères.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {products.map(p => <ProductCard key={p.id} product={p} />)}
        </div>
      )}
    </div>
  );
}

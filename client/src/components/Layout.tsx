import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useCart } from '../lib/cart';

export default function Layout() {
  const { count } = useCart();
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 flex flex-col">
      <header className="store-header border-b border-gray-200 sticky top-0 bg-white/90 backdrop-blur z-10">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link to="/" className="store-brand text-xl font-bold bg-gradient-to-r from-indigo-600 to-cyan-600 bg-clip-text text-transparent">
            Digital Store
          </Link>
          <nav className="flex items-center gap-4">
            <NavLink to="/" end className="store-nav-link">Catalogue</NavLink>
            <button onClick={() => navigate('/cart')} className="store-nav-link relative">
              Panier
              {count > 0 && (
                <span className="absolute -top-2 -right-3 bg-indigo-500 text-xs rounded-full w-5 h-5 flex items-center justify-center">
                  {count}
                </span>
              )}
            </button>
            <Link to="/admin/login" className="store-nav-link text-sm">Admin</Link>
          </nav>
        </div>
      </header>
      <main className="flex-1 max-w-6xl mx-auto w-full px-4 py-8">
        <Outlet />
      </main>
      <footer className="border-t border-gray-200 py-6 text-center text-gray-500 text-sm">
        © {new Date().getFullYear()} Digital Store — Produits digitaux, livrés instantanément.
      </footer>
    </div>
  );
}

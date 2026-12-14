import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { api } from '../../lib/api';

export default function AdminLayout() {
  const navigate = useNavigate();
  const [authed, setAuthed] = useState<boolean | null>(null);

  useEffect(() => {
    api.get<{ email: string }>('/api/admin/me')
      .then(() => setAuthed(true))
      .catch(() => { setAuthed(false); navigate('/admin/login'); });
  }, [navigate]);

  async function logout() {
    await api.post('/api/admin/logout');
    navigate('/admin/login');
  }

  if (authed !== true) return null;

  const linkCls = ({ isActive }: { isActive: boolean }) =>
    `px-3 py-2 rounded-lg text-sm ${isActive ? 'bg-indigo-600 text-white' : 'hover:bg-gray-100'}`;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <nav className="flex gap-2">
          <NavLink to="/admin/products" className={linkCls}>Produits</NavLink>
          <NavLink to="/admin/orders" className={linkCls}>Commandes</NavLink>
        </nav>
        <button onClick={logout} className="text-sm text-gray-600 hover:text-red-600">Déconnexion</button>
      </div>
      <Outlet />
    </div>
  );
}

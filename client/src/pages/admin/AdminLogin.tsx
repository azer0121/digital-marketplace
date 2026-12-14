import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../lib/api';

export default function AdminLogin() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(''); setLoading(true);
    try {
      await api.post('/api/admin/login', { email, password });
      navigate('/admin/products');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-sm mx-auto py-20">
      <h1 className="text-2xl font-bold mb-6 text-center">Espace vendeur</h1>
      <form onSubmit={submit} className="space-y-4">
        <input required type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="Email"
          className="w-full bg-white border border-gray-300 rounded-lg px-4 py-3 focus:outline-none focus:border-indigo-500" />
        <input required type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Mot de passe"
          className="w-full bg-white border border-gray-300 rounded-lg px-4 py-3 focus:outline-none focus:border-indigo-500" />
        {error && <p className="text-red-600 text-sm">{error}</p>}
        <button disabled={loading} className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 rounded-lg py-3 font-semibold">
          {loading ? 'Connexion…' : 'Se connecter'}
        </button>
      </form>
    </div>
  );
}

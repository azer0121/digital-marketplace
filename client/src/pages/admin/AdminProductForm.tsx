yimport { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, uploadFile, type Product } from '../../lib/api';

const CATEGORIES = [
  { id: 'templates', name: 'Templates' }, { id: 'formations', name: 'Formations' },
  { id: 'saas', name: 'SaaS / Outils' }, { id: 'packs', name: 'Packs & Assets' },
];

interface FormState {
  category_id: string; name: string; tagline: string; description: string;
  price: string; currency: string; version: string; status: string;
  preview_r2_key: string | null; gallery: string[]; file_r2_key: string | null;
  file_size_bytes: number | null; file_format: string | null;
}

const empty: FormState = {
  category_id: 'templates', name: '', tagline: '', description: '', price: '', currency: 'EUR',
  version: '1.0.0', status: 'draft', preview_r2_key: null, gallery: [], file_r2_key: null,
  file_size_bytes: null, file_format: null,
};

export default function AdminProductForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = !!id;
  const [form, setForm] = useState<FormState>(empty);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState('');

  useEffect(() => {
    if (!isEdit) return;
    api.get<{ products: Product[] }>('/api/products/admin/all').then(d => {
      const p = d.products.find(x => x.id === id);
      if (!p) { setError('Produit introuvable'); return; }
      let gallery: string[] = []; try { gallery = JSON.parse(p.gallery_json || '[]'); } catch {}
      setForm({
        category_id: p.category_id, name: p.name, tagline: p.tagline, description: p.description || '',
        price: (p.price_cents / 100).toFixed(2), currency: p.currency, version: p.version,
        status: p.status || 'draft', preview_r2_key: p.preview_r2_key ?? null, gallery,
        file_r2_key: p.file_r2_key ?? null, file_size_bytes: p.file_size_bytes ?? null, file_format: p.file_format ?? null,
      });
    }).catch(e => setError(e.message));
  }, [id]);

  async function handleFile(kind: 'preview' | 'gallery' | 'file', file: File) {
    setUploading(kind); setError('');
    try {
      const res = await uploadFile(kind, file);
      if (kind === 'preview') setForm(f => ({ ...f, preview_r2_key: res.key }));
      if (kind === 'gallery') setForm(f => ({ ...f, gallery: [...f.gallery, res.key] }));
      if (kind === 'file') {
        const ext = file.name.split('.').pop()?.toLowerCase() || '';
        setForm(f => ({ ...f, file_r2_key: res.key, file_size_bytes: res.size, file_format: ext }));
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setUploading('');
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(''); setSaving(true);
    const payload = {
      category_id: form.category_id, name: form.name, tagline: form.tagline, description: form.description,
      price_cents: Math.round(parseFloat(form.price.replace(',', '.')) * 100),
      currency: form.currency, version: form.version, status: form.status,
      preview_r2_key: form.preview_r2_key, gallery: form.gallery,
      file_r2_key: form.file_r2_key, file_size_bytes: form.file_size_bytes, file_format: form.file_format,
    };
    try {
      if (isEdit) await api.put(`/api/products/admin/${id}`, payload);
      else await api.post('/api/products/admin', payload);
      navigate('/admin/products');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const input = 'w-full bg-white border border-gray-300 rounded-lg px-4 py-2.5 focus:outline-none focus:border-indigo-500';
  const label = 'block text-sm text-gray-600 mb-1';

  return (
    <form onSubmit={submit} className="max-w-2xl space-y-5">
      <h1 className="text-2xl font-bold">{isEdit ? 'Modifier le produit' : 'Nouveau produit'}</h1>
      {error && <p className="text-red-600 text-sm">{error}</p>}

      <div className="grid grid-cols-2 gap-4">
        <div><label className={label}>Nom *</label>
          <input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className={input} /></div>
        <div><label className={label}>Catégorie</label>
          <select value={form.category_id} onChange={e => setForm({ ...form, category_id: e.target.value })} className={input}>
            {CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select></div>
      </div>

      <div><label className={label}>Tagline</label>
        <input value={form.tagline} onChange={e => setForm({ ...form, tagline: e.target.value })} className={input} /></div>
      <div><label className={label}>Description (markdown/plain text)</label>
        <textarea rows={6} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} className={input} /></div>

      <div className="grid grid-cols-3 gap-4">
        <div><label className={label}>Prix *</label>
          <input required type="number" step="0.01" min="0" value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} className={input} /></div>
        <div><label className={label}>Devise</label>
          <input value={form.currency} maxLength={3} onChange={e => setForm({ ...form, currency: e.target.value.toUpperCase() })} className={input} /></div>
        <div><label className={label}>Version</label>
          <input value={form.version} onChange={e => setForm({ ...form, version: e.target.value })} className={input} /></div>
      </div>

      <div><label className={label}>Statut</label>
        <select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })} className={input}>
          <option value="draft">Brouillon</option><option value="active">Actif</option><option value="disabled">Désactivé</option>
        </select></div>

      <fieldset className="border border-gray-200 rounded-xl p-4 space-y-3">
        <legend className="text-sm text-gray-600 px-2">Fichiers (upload vers R2)</legend>
        <div className="flex flex-wrap gap-2">
          {(['preview', 'gallery', 'file'] as const).map(kind => (
            <label key={kind} className={`border border-gray-300 rounded-lg px-4 py-2 cursor-pointer text-sm hover:border-indigo-500 ${uploading === kind ? 'opacity-50 pointer-events-none' : ''}`}>
              {uploading === kind ? 'Upload…' :
               kind === 'preview' ? '🖼 Visuel principal' : kind === 'gallery' ? '🖼 Ajouter à la galerie' : '📦 Fichier digital'}
              <input type="file" className="hidden"
                accept={kind === 'file' ? '.zip,.pdf,.rar,.7z,.mp4,.mp3' : 'image/*'}
                onChange={e => e.target.files?.[0] && handleFile(kind, e.target.files[0])} />
            </label>
          ))}
        </div>
        {form.preview_r2_key && <p className="text-xs text-green-700">✔ Visuel : {form.preview_r2_key}</p>}
        {form.gallery.length > 0 && <p className="text-xs text-green-700">✔ {form.gallery.length} image(s) galerie</p>}
        {form.file_r2_key && <p className="text-xs text-green-700">✔ Fichier : {form.file_r2_key} ({(form.file_size_bytes! / 1048576).toFixed(1)} Mo .{form.file_format})</p>}
      </fieldset>

      <div className="flex gap-3">
        <button disabled={saving} className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 rounded-lg px-6 py-3 font-semibold">
          {saving ? 'Enregistrement…' : isEdit ? 'Enregistrer' : 'Créer le produit'}
        </button>
        <button type="button" onClick={() => navigate('/admin/products')} className="border border-gray-300 rounded-lg px-6 py-3">Annuler</button>
      </div>
    </form>
  );
}

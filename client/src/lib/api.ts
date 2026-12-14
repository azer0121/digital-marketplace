export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: 'include',
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    ...init,
  });
  if (!res.ok) {
    let message = `Erreur ${res.status}`;
    try {
      const data = await res.json();
      message = data?.error?.message || message;
      throw new ApiError(res.status, data?.error?.code || 'ERROR', message);
    } catch (e) {
      if (e instanceof ApiError) throw e;
      throw new ApiError(res.status, 'ERROR', message);
    }
  }
  return res.json();
}

export const api = {
  get: <T,>(path: string) => request<T>(path),
  post: <T,>(path: string, body?: unknown) =>
    request<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) }),
  put: <T,>(path: string, body: unknown) =>
    request<T>(path, { method: 'PUT', body: JSON.stringify(body) }),
  patch: <T,>(path: string, body: unknown) =>
    request<T>(path, { method: 'PATCH', body: JSON.stringify(body) }),
  delete: <T,>(path: string) => request<T>(path, { method: 'DELETE' }),
};

export function uploadFile(kind: 'preview' | 'gallery' | 'file', file: File): Promise<{ key: string; size: number; publicUrl: string }> {
  const form = new FormData();
  form.append('kind', kind);
  form.append('file', file);
  return fetch('/api/uploads', { method: 'POST', body: form, credentials: 'include' }).then(async (res) => {
    if (!res.ok) throw new ApiError(res.status, 'UPLOAD_ERROR', (await res.json())?.error?.message || 'Upload échoué');
    return res.json();
  });
}

// ── Types partagés avec l'API ──
export interface Product {
  id: string; slug: string; category_id: string; name: string; tagline: string;
  description?: string; price_cents: number; currency: string; version: string;
  file_size_bytes?: number | null; file_format?: string | null;
  preview_r2_key?: string | null; gallery_json?: string; sales_count?: number;
  file_r2_key?: string | null; status?: string; created_at?: string;
}
export interface Category { id: string; name: string; sort: number }
export interface CartItem { product: Product; quantity: number }
export interface ReceiptDownload {
  token: string; order_item_id: string; expires_at: string;
  max_downloads: number; used_downloads: number; url: string; valid: boolean;
}
export interface Receipt {
  order: { id: string; status: string; total_cents: number; currency: string; paid_at: string | null; created_at: string; customer_email: string; customer_name: string };
  items: { id: string; product_id: string; product_name: string; unit_price_cents: number; quantity: number; version: string; file_format: string | null; file_size_bytes: number | null }[];
  downloads: ReceiptDownload[];
}
export interface AdminOrder {
  id: string; status: string; total_cents: number; currency: string;
  payment_provider: string | null; payment_ref: string | null;
  paid_at: string | null; created_at: string; customer_email: string; customer_name: string; item_count: number;
}

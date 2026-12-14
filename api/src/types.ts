export interface Bindings {
  DB: D1Database;
  ASSETS_BUCKET: R2Bucket;
  ASSETS: Fetcher; // binding généré par [assets] dans wrangler.toml
  APP_NAME: string;
  CURRENCY_DEFAULT: string;
  DOWNLOAD_TOKEN_TTL_HOURS: string;
  DOWNLOAD_MAX_PER_TOKEN: string;
  ADMIN_SESSION_TTL_HOURS: string;
  PAYMENT_PROVIDER: string;
  PUBLIC_BUCKET_BASE_URL: string;
  ADMIN_EMAIL?: string;
  ADMIN_PASSWORD?: string;
  SESSION_SECRET?: string;
  PAYMENT_WEBHOOK_SECRET?: string;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
}

export interface AppEnv {
  Bindings: Bindings;
  Variables: {
    adminEmail: string;
  };
}

export interface AdminSession {
  email: string;
  exp: number; // epoch seconds
}

export type OrderStatus = 'pending' | 'paid' | 'failed' | 'refunded';
export type ProductStatus = 'draft' | 'active' | 'disabled';

export interface ProductRow {
  id: string;
  slug: string;
  category_id: string;
  name: string;
  tagline: string;
  description: string;
  price_cents: number;
  currency: string;
  version: string;
  file_r2_key: string | null;
  file_size_bytes: number | null;
  file_format: string | null;
  preview_r2_key: string | null;
  gallery_json: string;
  status: ProductStatus;
  sales_count: number;
  created_at: string;
  updated_at: string;
}

export interface OrderRow {
  id: string;
  customer_id: string;
  status: OrderStatus;
  total_cents: number;
  currency: string;
  payment_provider: string | null;
  payment_ref: string | null;
  paid_at: string | null;
  created_at: string;
}

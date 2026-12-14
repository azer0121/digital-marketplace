-- 0001_init.sql — Schéma initial digital-store

PRAGMA foreign_keys = ON;

CREATE TABLE admins (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name          TEXT NOT NULL DEFAULT 'Admin',
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE customers (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  email      TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_customers_email ON customers(email);

CREATE TABLE categories (
  id    TEXT PRIMARY KEY,
  name  TEXT NOT NULL,
  sort  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE products (
  id              TEXT PRIMARY KEY,
  slug            TEXT NOT NULL UNIQUE,
  category_id     TEXT NOT NULL REFERENCES categories(id),
  name            TEXT NOT NULL,
  tagline         TEXT NOT NULL DEFAULT '',
  description     TEXT NOT NULL DEFAULT '',
  price_cents     INTEGER NOT NULL CHECK (price_cents >= 0),
  currency        TEXT NOT NULL DEFAULT 'EUR',
  version         TEXT NOT NULL DEFAULT '1.0.0',
  file_r2_key     TEXT,
  file_size_bytes INTEGER,
  file_format     TEXT,
  preview_r2_key  TEXT,
  gallery_json    TEXT NOT NULL DEFAULT '[]',
  status          TEXT NOT NULL DEFAULT 'draft'
                  CHECK (status IN ('draft','active','disabled')),
  sales_count     INTEGER NOT NULL DEFAULT 0,
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_products_category ON products(category_id, status);
CREATE INDEX idx_products_status    ON products(status);
CREATE VIRTUAL TABLE products_fts USING fts5(name, tagline, description);

CREATE TABLE orders (
  id              TEXT PRIMARY KEY,
  customer_id     TEXT NOT NULL REFERENCES customers(id),
  status          TEXT NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending','paid','failed','refunded')),
  total_cents     INTEGER NOT NULL,
  currency        TEXT NOT NULL DEFAULT 'EUR',
  payment_provider TEXT,
  payment_ref     TEXT,
  paid_at         TEXT,
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_orders_customer ON orders(customer_id);
CREATE INDEX idx_orders_status    ON orders(status, created_at DESC);

CREATE TABLE order_items (
  id              TEXT PRIMARY KEY,
  order_id        TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id      TEXT NOT NULL REFERENCES products(id),
  product_name    TEXT NOT NULL,
  unit_price_cents INTEGER NOT NULL,
  quantity        INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0)
);
CREATE INDEX idx_order_items_order ON order_items(order_id);

CREATE TABLE download_tokens (
  token          TEXT PRIMARY KEY,
  order_item_id  TEXT NOT NULL REFERENCES order_items(id) ON DELETE CASCADE,
  product_id     TEXT NOT NULL REFERENCES products(id),
  expires_at     TEXT NOT NULL,
  max_downloads  INTEGER NOT NULL DEFAULT 10,
  used_downloads INTEGER NOT NULL DEFAULT 0,
  revoked        INTEGER NOT NULL DEFAULT 0,
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_download_tokens_item ON download_tokens(order_item_id);

CREATE TRIGGER products_fts_insert AFTER INSERT ON products BEGIN
  INSERT INTO products_fts(rowid, name, tagline, description)
  VALUES (new.rowid, new.name, new.tagline, new.description);
END;
CREATE TRIGGER products_fts_update AFTER UPDATE ON products BEGIN
  INSERT INTO products_fts(products_fts, rowid, name, tagline, description)
  VALUES ('delete', old.rowid, old.name, old.tagline, old.description);
  INSERT INTO products_fts(rowid, name, tagline, description)
  VALUES (new.rowid, new.name, new.tagline, new.description);
END;
CREATE TRIGGER products_fts_delete AFTER DELETE ON products BEGIN
  INSERT INTO products_fts(products_fts, rowid, name, tagline, description)
  VALUES ('delete', old.rowid, old.name, old.tagline, old.description);
END;

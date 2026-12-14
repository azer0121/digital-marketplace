INSERT INTO categories (id, name, sort) VALUES
  ('templates',  'Templates',   1),
  ('formations', 'Formations',  2),
  ('saas',       'SaaS / Outils', 3),
  ('packs',      'Packs & Assets', 4);

-- HASH À REMPLACER : générer avec api/scripts/hash-password.ts
INSERT INTO admins (id, email, password_hash, name) VALUES
  ('admin-0001', 'admin@example.com', '$scrypt$v=1$REPLACE_ME', 'Admin');

INSERT INTO products (id, slug, category_id, name, tagline, description,
  price_cents, currency, version, file_format, status) VALUES
  ('prod-demo-1', 'notion-template-pack', 'templates',
   'Notion Business Pack', '12 templates Notion pour entrepreneurs',
   '# Notion Business Pack

12 templates prêts à l''emploi : CRM, facturation, gestion de projet...',
   2900, 'EUR', '1.2.0', 'zip', 'active'),
  ('prod-demo-2', 'formation-react-cloudflare', 'formations',
   'React + Cloudflare Masterclass', '6h de vidéo, projets réels',
   'Maîtrisez React, Hono, D1, R2, Workers...',
   9900, 'EUR', '2.0.1', 'zip', 'active'),
  ('prod-demo-3', 'saas-starter-kit', 'saas',
   'SaaS Starter Kit', 'Codebase complète : auth, billing, dashboard',
   'Lancez votre SaaS en un week-end...',
   14900, 'EUR', '3.0.0', 'zip', 'active'),
  ('prod-demo-4', 'ui-assets-pack', 'packs',
   'UI Assets Mega Pack', '500+ composants Figma + icônes',
   '500 composants Figma organisés, 1200 icônes SVG...',
   4900, 'EUR', '1.0.0', 'zip', 'active');

# Digital Store — Marketplace de produits digitaux (100 % Cloudflare)

Stack : React + Vite + Tailwind (static assets) · Hono sur Cloudflare Workers · D1 (SQL paramétré, FTS5) · R2 · Paiement modulaire (manual / Stripe).

## Prérequis
- Node.js 20+
- Compte Cloudflare + `wrangler` v4 (déjà dans devDependencies)
- Ressources existantes (déjà câblées dans `wrangler.toml`) :
  - D1 `digital-store-db` (`28288f5e-0f39-4c3b-8089-a015a602d862`)
  - R2 `digital-store-assets`

## Setup local

```bash
npm install
cp .dev.vars.example .dev.vars   # éditer ADMIN_EMAIL / ADMIN_PASSWORD / SESSION_SECRET
npm run db:migrate:local
npm run db:seed:local

# terminal 1 — API + assets : http://localhost:8787
npx wrangler dev
# terminal 2 — frontend Vite HMR : http://localhost:5173 (proxy /api)
npm run dev -w client
```

## Production

```bash
npm run db:migrate && npm run db:seed   # schéma + catégories/démo en prod
npx wrangler secret put SESSION_SECRET
npx wrangler secret put ADMIN_EMAIL
npx wrangler secret put ADMIN_PASSWORD
npx wrangler secret put PAYMENT_WEBHOOK_SECRET
npm run deploy                          # build client + deploy Worker
```

## Mode Stripe (optionnel)

```bash
npx wrangler secret put STRIPE_SECRET_KEY
npx wrangler secret put STRIPE_WEBHOOK_SECRET
# dans wrangler.toml : PAYMENT_PROVIDER = "stripe"
npm run deploy
# Stripe Dashboard → webhook : https://<ton-domaine>/api/payments/webhook
#   événement : checkout.session.completed
```

## Architecture rapide

| Route | Rôle |
|---|---|
| `GET /api/products?category&q&min&max&sort` | Catalogue (FTS5, filtres) |
| `GET /api/products/:slug` | Fiche produit |
| `POST /api/orders` | Création commande (prix recalculés côté serveur) |
| `GET /api/orders/:id?email=` | Reçu + liens de téléchargement |
| `POST /api/payments/webhook` | Confirmation paiement (idempotent) |
| `GET /api/downloads/:token` | Livraison sécurisée (quota, expiration, Range) |
| `POST /api/uploads` (admin) | Upload visuels/fichiers vers R2 |
| `GET /api/files/:key` | Streaming public des visuels uniquement |
| `/api/admin/*` | CRUD produits, commandes, stats (cookie HMAC) |

Hash du mot de passe admin (table `admins`) :
```bash
npx tsx api/scripts/hash-password.ts "MonMotDePasse"
```

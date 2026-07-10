# Backend — what to build for the `cod-dashboard` frontend

The frontend defines the contract. Full spec: **`django-api-implementation-arch.md`**
(models/logic) + **`public/openapi.yaml`** (viewable at `/api-docs`). This file is
the **prioritized "make the frontend work" checklist**. Base URL: `/api/v1`.

Legend: ✅ already works · ⬜ to build · ⚠️ config fix.

---

## P0 — Unblocks everything (auth + plumbing)

- ⚠️ **CORS: add `x-shop-id` to `CORS_ALLOW_HEADERS`.** Today it's missing, so the
  browser blocks every shop-scoped request. Also keep `authorization`,
  `content-type`. Origin `http://localhost:3000` is already allowed. ✅
- ✅ **JWT auth** (SimpleJWT) — login already returns the SimpleJWT error, so this
  is wired. Access token in `Authorization: Bearer <token>`.
- ⬜ **`POST /auth/register`** — currently 404. Build it (see below). This is the
  first thing the frontend needs that doesn't exist yet.
- ⬜ **Login/register response shape.** Both must return:
  ```json
  { "access": "...", "refresh": "...", "role": "seller",
    "shops": [{ "id", "name", "slug", "brand_color", "status", "modules": ["cod", ...] }] }
  ```
  `role` ∈ `seller | operator_admin | operator_support`. `shops` powers the store
  switcher; `modules` drives which nav items/pages show (§3.1 of the arch doc).
- ⬜ **`X-Shop-Id` tenant scoping.** Every seller endpoint filters by the shop in
  this header (fallback = user's first shop). Operator `/op/*` ignore it.
- ⬜ **Seed data** so pages aren't empty: `Wilaya` (1–58) + `Commune` (needed for
  intake normalization), `Plan` rows (the `/plans/` list is currently `count: 0`),
  and at least one demo `User` + `Shop` (or just make `register` work and sign up).

### `POST /auth/register` — the one to build now

Request (exactly what the frontend sends):
```json
{ "full_name", "email", "phone", "password", "shop_name", "wilaya_code", "business_type" }
```
`business_type` ∈ `cod | retail | both`. In one transaction:
1. create `User` (role `seller`, hashed password, email = login),
2. create `Shop` (`shop_name`, `wilaya_code`, `status="trial"`) with **initial
   `modules` from `business_type`** — `cod` → `["cod","intake","calls","shipping","finance"]`,
   `retail` → `["inventory","pos"]`, `both` → all,
3. `ShopMembership(user, shop, role="owner")`, a trial `Subscription`, a default `Location`,
4. return the **login response shape** above (auto-login). Email taken → `400 {"email":[…]}`.

---

## P1 — Cross-cutting rules (apply to all list/detail endpoints)

- **Pagination**: DRF `PageNumberPagination`, `PAGE_SIZE=20` →
  `{ count, next, previous, results: [...] }`. The frontend reads `.results`.
- **Response field names must match the frontend** (the serializers rename DB
  fields to what the UI reads). Examples that matter:
  - Product → `{ id, name, sku, price, cost_price, stock_qty, image, is_active, has_variants, hasCallClip, variants:[…], options:[…] }`
  - **OrderList** (table) is flat: `{ id, code, customer, phone, status, total, wilaya_code, carrierName, created_at }` — different from OrderDetail (which has `items[]`).
  - Full field list per resource is in `openapi.yaml` `components/schemas`.
- **Errors**: DRF default — `{ "detail": "..." }` (view errors) or
  `{ "field": ["..."] }` (validation). The client surfaces both.
- **Filtering/search**: `?search=`, `?ordering=`, and per-endpoint filters
  (`?status=`, `?carrier=`, `?is_active=`) — see openapi params.

---

## P2 — Endpoints per page (build in this order; each lights up a screen)

| Page | Endpoints the frontend calls | Notes |
|---|---|---|
| **Login / Register** | `/auth/register`, `/auth/login`, `/auth/refresh`, `/auth/forgot-password`, `/auth/reset-password` | P0 |
| **Dashboard** | `/dashboard/summary` | `{ ordersToday, confirmationRate, returnRate, codPending, codCollected, codLost }` |
| **Produits** | `GET/POST/PATCH/DELETE /products/`, `PATCH /products/{id}/options`, `POST /products/import`, `POST /products/{id}/call-config` (multipart) | variants/options + optional image |
| **Commandes** | `GET/POST/PATCH /orders/`, `/orders/{id}/confirm-call`, `/orders/{id}/ship` | list vs detail shapes differ |
| **Clients** | `GET /customers/` | read-only, auto-created from orders |
| **Intake** | `/intake/sources/`, `/intake/sources/{id}/regenerate-secret`, `/intake/review/`, `/intake/review/{id}/fix`, public `POST /in/{secret}/order` | normalize→validate pipeline |
| **Appels IVR** | `/calls/configs/`, `/calls/attempts/`; webhooks `POST /hooks/calls/*` (provider→backend, not frontend) | |
| **Livraison** | `GET /carriers/`, `GET/POST /shipments/` | carrier adapters can stay stubbed |
| **Argent COD** | `GET /finance/cod`, `/finance/cod-entries/`, `/finance/remittances/` (+POST) | `/finance/cod` returns the 3 totals |
| **Abonnement** | `GET /plans/` (public), `/subscription`, `/usage` | |
| **Stock (module)** | `/inventory/stock`, `/inventory/movements`, `/inventory/locations`, `/inventory/suppliers`, `/inventory/purchase-orders` | one write path = `apply_movement` (§19) |
| **Ventes POS (module)** | `GET/POST /pos/sales` | a sale posts an `out` movement |
| **Notifications** | `GET /notifications`, `/notifications/{id}/read`, `/read-all`, `DELETE /{id}`, `GET/PATCH /notifications/preferences` | per-shop feed |
| **Panneau opérateur** | `/op/shops/`, `/op/plans/`, `/op/payments/`, `/op/metrics` | staff only, no `X-Shop-Id` |

Stubs are fine to ship first (e.g. `confirm-call` / `ship` just flip status; carrier
& payment adapters later) — the frontend contract won't change when you wire them.

---

## How to verify against this frontend

1. Frontend runs in **live** mode with `NEXT_PUBLIC_DATA_SOURCE=live` and
   `NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1`.
2. Every endpoint has a **mock twin** in `lib/mock-client.js` with the exact
   response shape — use it as the reference for what to return.
3. `GET http://localhost:3000/api-docs` renders the whole contract (Swagger) for
   "try it out" against the running backend.

**Definition of done for a page** = the same JSON the mock returns, from Django,
scoped by `X-Shop-Id`, paginated. When shapes match, flip `DATA_SOURCE` to `live`
and the page just works.

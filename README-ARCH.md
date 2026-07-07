# COD Commerce OS — Developer README

Operations layer for Algerian COD e-commerce sellers. Orders come in from many
sources → get **confirmed by a recorded-voice IVR (press 1/2)** → ship via a
carrier → COD cash is reconciled. This README is the build spec: domain, flows,
and rules. Business rationale lives in the proposal PDF; full tables in
`BACKEND_ARCHITECTURE.md`.

Stack: **Django 5 + DRF + PostgreSQL + Celery/Redis** (backend) · **Next.js 14 (App Router) + Tailwind** (frontend) · **SimpleJWT** auth.

---

## Core mental model

- **Multi-tenant.** A `Shop` is the tenant. Almost every row has `shop_id`; every seller query is scoped to `request.user.shop`. Operator staff have no shop and use role-based access.
- **One clean internal order, many messy sources.** All intake normalizes into a single `Order` shape. Confirmation / shipping / money logic never cares where an order came from.
- **No AI.** Confirmation is a recorded audio clip + DTMF keypress. Never do text-to-speech; audio only ever names the shop and (optional per-product) the product — never price/qty/size/address.

---

## The one flow that matters

```
intake (push/pull/manual)
   → normalize → validate → Order(status=to_confirm)
   → IVR call: play clip, capture DTMF
        1 → confirmed   2 → cancelled   no-answer → follow-up SMS, retry after N min
   → ship (carrier API) → tracking sync
   → COD collected → reconcile → remitted to seller
```

Order status machine:
`new → to_confirm → confirmed → shipped → delivered`
branches: `cancelled`, `returned`, `unreachable`, `needs_agent`.

---

## Backend: apps & responsibilities

| App | Owns | Key models |
|---|---|---|
| `accounts` | auth, tenancy | User (email login, role), Shop, PasswordResetToken |
| `core` | shared refs + helpers | Wilaya (1–58), Commune (1541), AuditLog; `normalize_phone`, `resolve_wilaya` |
| `catalog` | products | Product (shop, name, sku, price, stock, image) |
| `customers` | dedup buyers | Customer (unique per shop by `phone_normalized`, refusal counts) |
| `intake` | the front door | IntakeSource (type, secret_key, column_mapping), RawImport (raw payload kept), ReviewItem (fix queue) |
| `orders` | the core record | Order, OrderItem (snapshots), StatusEvent (audit) |
| `calls` | recorded IVR | CallConfig (shop default + per-product clip), CallAttempt (DTMF result), FollowUp, CallSettings (retry_count, retry_wait_min) |
| `shipping` | carriers | Carrier, ShopCarrierAccount (encrypted creds), Shipment, TrackingEvent |
| `finance` | COD money | CodEntry (pending/collected/remitted/loss), CarrierRemittance |
| `billing` | our SaaS money | Plan, Subscription, Payment, UsageRecord, CallCreditBlock |

Project layout:
```
backend/config/…            settings, celery
backend/apps/<app>/         models.py serializers.py views.py urls.py tasks.py
```

### Intake pipeline (implement once, in `intake`)

One funnel for every source. **Order matters:**
1. **map** — source columns → our fields (per-source `column_mapping`).
2. **normalize** — `normalize_phone` (strip `+213`/spaces → `0XXXXXXXXX`), `resolve_wilaya` ("Setif/Sétif/19" → code), trim text. *Normalize before validating.*
3. **validate** — required fields, valid DZ mobile (05/06/07), price > 0, wilaya resolved.
4. **route** → `clean` (create Order) · `fixable` (ReviewItem) · `junk` (log, reject).

Four trust gates on any external payload: **authenticate** (per-shop secret / signed request), **validate**, **idempotency** (`Order.external_id` unique per shop — retries/re-reads update, never duplicate), **rate-limit**. Always store the untouched payload in `RawImport`.

Intake shapes (all in MVP): **push** (webhook/API/hosted form, + Google Sheets Apps Script) → `POST /in/{source_key}/order`; **pull** (Celery polls Google Sheets on a schedule); **manual** (app form).

### Calls (implement in `calls`)
- `CallConfig`: `product` null = shop default; `options` default `{"1":"confirm","2":"cancel"}`; holds an `audio_file`.
- Dial via telephony Voice API → provider plays `audio_file`, captures DTMF → provider hits `POST /hooks/calls/result` → map digit to status, write `CallAttempt` + `StatusEvent`.
- No answer → send `FollowUp` (branded "not spam, we'll call in 1h" SMS, with confirm link) → Celery re-dials after `CallSettings.retry_wait_min`, up to `retry_count`, then `status=unreachable`.

### API surface (`/api/v1/`)
Auth: `login` `refresh` `forgot-password` `reset-password`.
Seller: `dashboard/summary`, `orders` (filters: `status,carrier,date_from,date_to,q,page`) + `orders/{id}/confirm-call` + `/ship`, `products` + `products/{id}/call-config`, `customers`, `finance/cod`, `reports/*`, `subscription` `usage`, `intake/sources` `intake/review`.
Public: `POST /in/{source_key}/order`. Hooks: `POST /hooks/calls/result|recording`.
Operator (staff): `op/shops`, `op/plans`, `op/payments`, `op/usage`, `op/metrics`, `op/carriers`.

### Celery jobs
dial + retry scheduler · not-spam follow-up sender · Google-Sheets poller · per-carrier tracking sync · monthly usage rollup.

---

## Frontend: Next.js seller dashboard

```
app/(auth)/     login · forgot-password · reset-password
app/(app)/      dashboard · orders · products · customers · subscription
components/      Sidebar · Topbar · StatCard · StatusBadge (keypad "1"/"2" chip)
lib/api.js       fetch client (JWT from localStorage: codos_token)
lib/mock.js      demo data — SAME SHAPES as the DRF serializers
```

- French UI, DZD formatting (`fmtDA`), brand: ink teal `#0F3D3E` + jade `#2D9D78`, Space Grotesk (display) / Inter (body).
- Signature: IVR-derived statuses render the pressed key as a small chip.
- Pages consume `lib/mock.js` now; swap each to `api()` calls (endpoints above) — shapes already match, so it's a per-page find-and-replace.
- Quality floor: responsive to mobile, visible `:focus-visible`, `prefers-reduced-motion` respected.

Run:
```bash
npm install
cp .env.local.example .env.local   # NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1
npm run dev
```

---

## MVP scope (build first)

Intake (push + pull + manual) · Orders + filters · recorded-voice IVR (shop default + per-product clip, yes/no, not-spam follow-up) · 2 carrier integrations + tracking · COD money page · operator control panel (clients, subscriptions, billing, usage) · subscription payments · basic reports.

**Out (later):** AI voice agent, extra page templates, WhatsApp/Instagram auto-import, accounting/e-invoicing, trust score, cash advance.

## The one make-or-break risk

Outbound calling to Algerian mobiles. The mechanics (calls, DTMF, recording, webhooks) are standard; the unknowns are **legal route to DZ carriers** (likely a local operator — Ooredoo/Mobilis/Djezzy — not a foreign VoIP API), a **local caller ID** (ideally the seller's verified number), and **true cost per answered call**. Spike this before building the calls module.

## Non-negotiable rules

1. Every seller query scoped by `shop`; operator endpoints staff-only.
2. `(shop, external_id)` unique = idempotency. Store raw payloads.
3. Normalize before validate; keep the `Wilaya`/`Commune` tables seeded.
4. Audio = shop/product name only, no variables, no TTS.
5. Snapshot `product_name`/`unit_price` onto `OrderItem` so product edits don't rewrite history.

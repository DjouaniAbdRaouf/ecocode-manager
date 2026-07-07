# COD Commerce OS — Backend Architecture (Django + DRF)

Stack: **Django 5 + Django REST Framework + PostgreSQL + Celery/Redis** (for calls, sheet pulls, webhooks retries) + SimpleJWT (auth for the Next.js dashboard).

Multi-tenant rule: almost every table carries `shop_id`. Every query is scoped by the authenticated user's shop. The operator panel uses role-based access (staff users, no shop).

---

## Apps and tables

### 1) `accounts`
| Table | Columns | Notes |
|---|---|---|
| **User** | id, email (unique, login), password, full_name, phone, role [`seller`,`operator_admin`,`operator_support`], is_active, created_at | Custom user, email login |
| **Shop** | id, owner → User (1-1), name, slug, logo, brand_color, phone, wilaya_code, address, status [`trial`,`active`,`suspended`], created_at | The tenant. Everything hangs off this |
| **PasswordResetToken** | id, user FK, token (hashed), expires_at, used_at | For the reset flow (or use built-in) |

### 2) `catalog`
| Table | Columns | Notes |
|---|---|---|
| **Product** | id, shop FK, name, sku, price (DZD, decimal), stock_qty, image, is_active, created_at | Simple stock in MVP |
| index | (shop, sku) unique, (shop, is_active) | |

### 3) `customers`
| Table | Columns | Notes |
|---|---|---|
| **Customer** | id, shop FK, name, phone_normalized (05/06/07 canonical), wilaya_code, commune, address, orders_count, delivered_count, refused_count, last_order_at | Auto-created/merged from orders by normalized phone |
| index | (shop, phone_normalized) unique | Trust score = refused/orders later |

### 4) `intake` — the front door (section 3 of the spec)
| Table | Columns | Notes |
|---|---|---|
| **IntakeSource** | id, shop FK, type [`hosted_form`,`webhook`,`api`,`gsheet`], name, secret_key, is_active, config JSON (gsheet id, poll interval), column_mapping JSON, created_at | One per source; secret authenticates gate 1 |
| **RawImport** | id, source FK, shop FK, payload JSON (original untouched), received_at, outcome [`clean`,`fixable`,`junk`], error_detail, order FK nullable | Always keep the raw row |
| **ReviewItem** | id, raw_import FK, shop FK, fields JSON (editable), problem_text, resolved_at | The "needs review / fix in one tap" queue |

Pipeline (one funnel, all sources): **map → normalize (phone, wilaya table, trim) → validate → clean / fixable / junk**. Idempotency: `Order.external_id` unique per shop.

### 5) `orders`
| Table | Columns | Notes |
|---|---|---|
| **Order** | id, shop FK, customer FK, external_id (nullable), source FK, status [`new`,`to_confirm`,`confirmed`,`shipped`,`delivered`,`cancelled`,`returned`,`unreachable`,`needs_agent`], subtotal, delivery_fee, total, wilaya_code, commune, address, note, confirmed_at, created_at | The core record — one clean internal shape |
| **OrderItem** | id, order FK, product FK, product_name (snapshot), unit_price (snapshot), qty, variant_note | Snapshots survive product edits |
| **StatusEvent** | id, order FK, from_status, to_status, actor [`system`,`ivr`,`seller`,`operator`], created_at | Full audit trail |
| index | (shop, external_id) unique-together; (shop, status); (shop, created_at) | Filters run on these |

### 6) `calls` — recorded-voice IVR (section 8)
| Table | Columns | Notes |
|---|---|---|
| **CallConfig** | id, shop FK, product FK **nullable** (null = shop default), audio_file, options JSON default `{"1":"confirm","2":"cancel"}`, is_active | Two levels: shop default + per-product clip. Audio says shop + product name only — never price/qty/size |
| **CallAttempt** | id, order FK, config FK, attempt_no, provider, provider_call_id, result [`confirmed`,`cancelled`,`callback`,`no_answer`,`failed`], digits, duration_s, cost_da, recording_url, created_at | One row per dial; webhook fills result |
| **FollowUp** | id, order FK, channel [`sms`,`whatsapp`], template_used, sent_at, next_call_at | The "not spam, we'll call in 1h" message |
| **CallSettings** | id, shop FK (1-1), retry_count default 2, retry_wait_min default 60, followup_template text | Configurable per shop |

### 7) `shipping`
| Table | Columns | Notes |
|---|---|---|
| **Carrier** | id, code [`yalidine`,`zr`,`maystro`,…], name, is_active | Global, managed in operator panel |
| **ShopCarrierAccount** | id, shop FK, carrier FK, credentials (encrypted JSON), is_active | Seller's own API keys |
| **Shipment** | id, order FK (1-1), carrier FK, tracking_number, label_url, status [`created`,`in_transit`,`delivered`,`returned`,`lost`], cod_amount, carrier_fee, return_fee, created_at | |
| **TrackingEvent** | id, shipment FK, raw_status, mapped_status, happened_at | Synced by Celery task |

### 8) `finance` — COD reconciliation (the money page)
| Table | Columns | Notes |
|---|---|---|
| **CodEntry** | id, shop FK, shipment FK, expected_amount, state [`pending_at_carrier`,`collected`,`remitted`,`returned_loss`], remittance FK nullable, updated_at | One row per COD shipment — drives “collected / pending / lost” |
| **CarrierRemittance** | id, shop FK, carrier FK, amount, reference, received_at | A payout batch from the carrier |

### 9) `billing` — our SaaS money (operator panel, section 7)
| Table | Columns | Notes |
|---|---|---|
| **Plan** | id, code [`trial`,`basic`,`premium`], name, price_da_month, limits JSON (orders/mo, calls/mo), is_active | |
| **Subscription** | id, shop FK, plan FK, status [`trialing`,`active`,`past_due`,`canceled`], started_at, current_period_end | |
| **Payment** | id, subscription FK, amount_da, provider [`chargily`,`cib`,`manual`], provider_ref, status [`paid`,`pending`,`failed`], paid_at | |
| **UsageRecord** | id, shop FK, period (YYYY-MM), orders_count, calls_count, sms_count | Metering for limits + call credits |
| **CallCreditBlock** | id, shop FK, credits, remaining, purchased_at | Extra IVR credits |

### 10) `core`
| Table | Columns | Notes |
|---|---|---|
| **Wilaya** | code (1–58), name_fr, name_ar | Seed once — powers normalization |
| **Commune** | id, wilaya FK, name | Official 1541 list |
| **AuditLog** | id, actor FK, shop FK nullable, action, meta JSON, created_at | Operator actions |

---

## API outline (DRF, `/api/v1/`)

**Auth**: `POST /auth/login` (JWT), `POST /auth/refresh`, `POST /auth/forgot-password`, `POST /auth/reset-password`.

**Seller dashboard**
- `GET /dashboard/summary` — today's orders, confirmation rate, returns, COD pending/collected.
- `GET /orders?status=&carrier=&date_from=&date_to=&q=&page=` · `POST /orders` (manual) · `PATCH /orders/{id}` · `POST /orders/{id}/confirm-call` (trigger IVR) · `POST /orders/{id}/ship`.
- `GET/POST /products`, `PATCH /products/{id}`, `POST /products/{id}/call-config` (upload clip).
- `GET /customers?q=&risky=`.
- `GET /finance/cod` — the money page. `GET /reports/…`.
- `GET /subscription` · `POST /subscription/upgrade` · `GET /usage`.
- `GET/POST /intake/sources` (+ rotate secret) · `GET /intake/review` · `POST /intake/review/{id}/fix`.

**Public intake**
- `POST /in/{source_key}/order` — webhook/API/hosted-form endpoint → 4 gates → clean/fixable/junk.

**Telephony webhooks**
- `POST /hooks/calls/result` (DTMF + status), `POST /hooks/calls/recording`.

**Operator panel** (staff only): `GET /op/shops`, `PATCH /op/shops/{id}` (suspend…), `GET/POST /op/plans`, `GET /op/payments`, `GET /op/usage`, `GET /op/metrics` (MRR, churn), `GET/POST /op/carriers`.

**Background jobs (Celery)**: dial + retry scheduler (reads `CallSettings`), not-spam follow-up sender, gsheet poller, tracking sync per carrier, usage rollup.

---

## Django project layout

```
backend/
  config/settings.py …
  apps/
    accounts/  catalog/  customers/  intake/
    orders/    calls/    shipping/   finance/
    billing/   core/
```

Rules baked in: every viewset filtered by `request.user.shop`; unique `(shop, external_id)` = idempotency gate; normalize before validate (phone/wilaya helpers in `core`); raw payload always stored in `RawImport`.
# COD Commerce OS — Django API Implementation Guide

The complete build spec for the backend that powers the **CODOS** Next.js seller
dashboard in this repo. It is written against the **actual frontend contract**:
every endpoint and JSON shape below matches what `lib/api.js`, `lib/store.js` and
the pages under `app/(app)/` already consume. Build this and the frontend drops in
by swapping the in-memory store mutators for `api()` calls.

Companion docs: `README-ARCH.md` (domain rationale) and `README-BACKEND.md`
(table sketch). **This file supersedes them for implementation** and resolves the
one open conflict (multi-store) in favour of what the frontend actually does.

---

## 0. Table of contents

1. Stack & principles
2. Project bootstrap (settings, deps, env)
3. Multi-tenancy — the one rule that touches every query
   - 3.1 Modules & feature flags (run the platform as modules: COD / inventory / POS)
4. Auth (`accounts`) + SimpleJWT
5. App-by-app models
6. Serializers — matching the frontend shapes exactly
7. The API contract (every endpoint the frontend calls, with sample JSON)
8. The intake pipeline (`intake`) — map → normalize → validate → route
9. Recorded-voice IVR (`calls`) — webhooks, dial + retry, follow-ups
10. Shipping (`shipping`) — carrier adapters + tracking sync
11. COD reconciliation (`finance`)
12. Billing & usage (`billing`)
13. Operator panel (`op`)
14. Celery jobs
15. Reference data seeding (wilayas / communes)
16. Permissions, throttling, pagination
17. Testing & fixtures
18. Deployment & ops
19. **Inventory & stock module** (`inventory`) — locations, variants, movements, purchasing, stock takes
20. **Notifications** (`notifications`) — in-app feed + email/SMS, event-driven

---

## 1. Stack & principles

- **Django 5 + Django REST Framework + PostgreSQL 15**
- **SimpleJWT** for auth (the frontend stores `access` in `localStorage.codos_token`)
- **Celery + Redis** for calls, retries, sheet polling, tracking sync, usage rollup
- **django-storages + S3** (or MinIO) for audio clips / labels / recordings

Baked-in rules (never violated):
1. Every seller query is scoped by the active shop. Operator endpoints are staff-only.
2. `(shop, external_id)` unique = **idempotency**. Always store the raw payload.
3. **Normalize before validate** (phone, wilaya, trim).
4. IVR audio = shop / product **name only** — no variables, no TTS.
5. Snapshot `product_name` / `unit_price` onto `OrderItem` so edits don't rewrite history.

---

## 2. Project bootstrap

```
backend/
  manage.py
  config/
    settings/{base,dev,prod}.py
    celery.py  urls.py  wsgi.py  asgi.py
  apps/
    accounts/ core/ catalog/ customers/ intake/
    orders/ calls/ shipping/ finance/ billing/ op/
    inventory/                     # OPTIONAL module: locations, stock, purchasing, counts
    notifications/                 # in-app feed + email/SMS fan-out
```

**Dependencies** (`pyproject.toml` / `requirements.txt`):

```
Django==5.0.*
djangorestframework==3.15.*
djangorestframework-simplejwt==5.3.*
psycopg[binary]==3.*
celery[redis]==5.4.*
redis==5.*
django-cors-headers==4.*
django-filter==24.*
django-storages[s3]==1.14.*
cryptography==43.*        # encrypt carrier creds
phonenumbers==8.13.*      # optional, DZ normalization
gunicorn==22.*
```

**`.env`** (mirror the frontend's `NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1`):

```
DEBUG=1
SECRET_KEY=...
DATABASE_URL=postgres://codos:codos@localhost:5432/codos
REDIS_URL=redis://localhost:6379/0
CORS_ALLOWED_ORIGINS=http://localhost:3000
JWT_ACCESS_MIN=30
JWT_REFRESH_DAYS=7
FIELD_ENCRYPTION_KEY=...            # Fernet key for carrier creds
AWS_STORAGE_BUCKET_NAME=codos-media
TELEPHONY_PROVIDER=mobilis          # or ooredoo / twilio-sandbox
```

**`config/settings/base.py`** essentials:

```python
INSTALLED_APPS = [
    "django.contrib.admin", "django.contrib.auth", "django.contrib.contenttypes",
    "django.contrib.sessions", "django.contrib.messages", "django.contrib.staticfiles",
    "rest_framework", "corsheaders", "django_filters",
    "apps.accounts", "apps.core", "apps.catalog", "apps.customers",
    "apps.intake", "apps.orders", "apps.calls", "apps.shipping",
    "apps.finance", "apps.billing", "apps.op",
    "apps.inventory",   # optional — gated by Shop.modules (see §3.1)
    "apps.notifications",
]
AUTH_USER_MODEL = "accounts.User"
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": ("rest_framework_simplejwt.authentication.JWTAuthentication",),
    "DEFAULT_PERMISSION_CLASSES": ("rest_framework.permissions.IsAuthenticated",),
    "DEFAULT_PAGINATION_CLASS": "rest_framework.pagination.PageNumberPagination",
    "PAGE_SIZE": 20,
    "DEFAULT_FILTER_BACKENDS": ("django_filters.rest_framework.DjangoFilterBackend",
                                 "rest_framework.filters.SearchFilter"),
    "DEFAULT_THROTTLE_CLASSES": ("rest_framework.throttling.ScopedRateThrottle",),
    "DEFAULT_THROTTLE_RATES": {"intake_public": "120/min", "auth": "10/min"},
}
CORS_ALLOWED_ORIGINS = env.list("CORS_ALLOWED_ORIGINS")
```

All routes are mounted under `/api/v1/` (see `config/urls.py` in §7).

---

## 3. Multi-tenancy — the one rule

**The frontend supports one seller owning several shops** (the store switcher in
`components/Topbar.jsx`; state in `lib/store.js`). `README-BACKEND.md` modelled
`Shop.owner` as 1-1 — **override that**. Implement:

- `ShopMembership(user, shop, role)` — a user can belong to many shops.
- The frontend sends the **active shop** as a header on every request:
  `X-Shop-Id: <id>`. Add this to `lib/api.js` when wiring up (one line in the
  `headers` object). Falls back to the user's first membership if absent.

**`TenantMixin`** — every seller viewset inherits it:

```python
class TenantMixin:
    def get_shop(self):
        shop_id = self.request.headers.get("X-Shop-Id")
        qs = Shop.objects.filter(memberships__user=self.request.user)
        shop = qs.filter(id=shop_id).first() if shop_id else qs.first()
        if not shop:
            raise PermissionDenied("No shop for this user.")
        return shop

    def get_queryset(self):
        return super().get_queryset().filter(shop=self.get_shop())

    def perform_create(self, serializer):
        serializer.save(shop=self.get_shop())
```

Operator staff (`role in {operator_admin, operator_support}`) have **no shop** and
use `apps.op` viewsets guarded by `IsStaffOperator` (never `TenantMixin`).

---

### 3.1 Modules & feature flags — run the platform as modules

The platform is **composable**. A shop enables only the modules it needs, so the
same codebase serves a pure **online COD seller**, a **real/physical store** that
only wants stock control, or a shop that uses **both**. Modules gate both the
frontend nav and the API.

**Module catalog** (`apps/core/modules.py`):

```python
MODULES = {
    # --- the COD / online flow ---
    "cod":       "Commandes COD (orders + dashboard)",
    "intake":    "Intake — sources & file de correction",
    "calls":     "Appels IVR (confirmation vocale)",
    "shipping":  "Livraison & suivi transporteurs",
    "finance":   "Argent COD (réconciliation)",
    # --- the retail / physical-store flow ---
    "inventory": "Stock, emplacements, achats, inventaires",
    "pos":       "Point de vente en magasin (phase 2)",
}
```

- `Shop.modules` = the enabled subset. `Plan.modules` = what a plan is allowed to
  enable (gating). Enabling a module not in the plan → 402/403.
- `GET /shops`, `GET /me` include `modules` so `components/Sidebar.jsx` /
  `MobileNav.jsx` filter `NAV` by module (map each route → module; hide the rest).
- `PATCH /shops/{id}/modules` `{modules:[...]}` — validate it's a subset of the
  plan's allowed modules; audit-log the change.

**`ModuleGated`** — inventory/POS viewsets extend `TenantMixin` and declare the
module they require:

```python
class ModuleGated(TenantMixin):
    required_module = None
    def get_shop(self):
        shop = super().get_shop()
        if self.required_module and self.required_module not in (shop.modules or []):
            raise PermissionDenied(f"Module '{self.required_module}' not enabled for this shop.")
        return shop

# e.g. class StockItemViewSet(ModuleGated, ModelViewSet): required_module = "inventory"
```

Default new shops to `["cod","intake","calls","shipping","finance"]` (the online
seller) or `["inventory"]` for a retail-only sign-up — a setup step chooses the
profile. The COD apps keep working unchanged; gating is additive.

---

## 4. `accounts` — auth

### Models

```python
class User(AbstractBaseUser, PermissionsMixin):
    email = models.EmailField(unique=True)              # login
    full_name = models.CharField(max_length=120)
    phone = models.CharField(max_length=20, blank=True)
    role = models.CharField(max_length=20, default="seller",
              choices=[("seller","seller"),("operator_admin","operator_admin"),
                       ("operator_support","operator_support")])
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    USERNAME_FIELD = "email"; REQUIRED_FIELDS = ["full_name"]

class Shop(models.Model):
    name = models.CharField(max_length=120)
    slug = models.SlugField(unique=True)
    logo = models.ImageField(upload_to="logos/", null=True, blank=True)
    brand_color = models.CharField(max_length=9, default="#2D9D78")
    phone = models.CharField(max_length=20, blank=True)
    wilaya_code = models.PositiveSmallIntegerField(null=True)
    address = models.CharField(max_length=255, blank=True)
    status = models.CharField(max_length=12, default="trial",
              choices=[("trial","trial"),("active","active"),("suspended","suspended")])
    modules = models.JSONField(default=list)   # enabled modules, e.g. ["cod","inventory","pos"] — see §3.1
    created_at = models.DateTimeField(auto_now_add=True)

class ShopMembership(models.Model):
    user = models.ForeignKey(User, related_name="memberships", on_delete=models.CASCADE)
    shop = models.ForeignKey(Shop, related_name="memberships", on_delete=models.CASCADE)
    role = models.CharField(max_length=20, default="owner")
    class Meta: unique_together = [("user","shop")]

class PasswordResetToken(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    token_hash = models.CharField(max_length=128)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True)
```

### Auth endpoints (match `lib/api.js`)

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/auth/register` | `{full_name, email, phone, password, shop_name, wilaya_code?, business_type}` | `201 {access, refresh, role, shops:[…]}` (auto-login) |
| POST | `/auth/login` | `{email,password}` | `{access, refresh, role, shops:[…]}` |
| POST | `/auth/refresh` | `{refresh}` | `{access}` |
| POST | `/auth/forgot-password` | `{email}` | `200 {detail}` (always 200, no user enum) |
| POST | `/auth/reset-password` | `{token,password}` | `200 {detail}` |

`login` uses SimpleJWT's `TokenObtainPairView` with a custom serializer that adds
`role` and the user's shops to the token payload (handy for the switcher).

**`register`** (what the frontend `/register` page posts) — in one transaction:
create the `User` (role `seller`, email login, hashed password), create the
`Shop` (`shop_name`, `wilaya_code`, `status="trial"`) with **initial `modules`
from `business_type`** (`cod` → `["cod","intake","calls","shipping","finance"]`,
`retail` → `["inventory","pos"]`, `both` → all), add a `ShopMembership(owner)`,
seed a trial `Subscription` + a default `Location`, then return **the same shape
as `/auth/login`** (`{access, refresh, role, shops}`) so the client auto-logs in.
Validate email uniqueness (`400 {email:[…]}`) and password length (≥8).

Forgot/reset: generate a random token, store its hash + 30-min expiry, email the
link `{FRONTEND_URL}/reset-password?token=...`.

---

## 5. App-by-app models

Only fields the frontend needs are listed; add `created_at/updated_at` liberally.
Every seller table has `shop = FK(Shop)`.

### `core`

```python
class Wilaya(models.Model):          # seed 1..58
    code = models.PositiveSmallIntegerField(unique=True)
    name_fr = models.CharField(max_length=60)
    name_ar = models.CharField(max_length=60)
class Commune(models.Model):         # official 1541
    wilaya = models.ForeignKey(Wilaya, on_delete=models.CASCADE)
    name = models.CharField(max_length=120)
class AuditLog(models.Model):
    actor = models.ForeignKey("accounts.User", null=True, on_delete=models.SET_NULL)
    shop = models.ForeignKey("accounts.Shop", null=True, on_delete=models.SET_NULL)
    action = models.CharField(max_length=60); meta = models.JSONField(default=dict)
    created_at = models.DateTimeField(auto_now_add=True)
```

Helpers in `core/normalize.py`: `normalize_phone(raw) -> "0XXXXXXXXX"`,
`resolve_wilaya(raw) -> Wilaya|None`. **Port them 1:1 from the frontend** —
`lib/intake.js` already implements the exact rules the tests expect
(`+213`/`00213`/`213` stripping; accent/case-folded wilaya match).

### `catalog`

```python
class Product(models.Model):
    shop = models.ForeignKey("accounts.Shop", on_delete=models.CASCADE, related_name="products")
    name = models.CharField(max_length=160)
    sku = models.CharField(max_length=60)
    price = models.DecimalField(max_digits=10, decimal_places=2)   # DZD sale price
    cost_price = models.DecimalField(max_digits=10, decimal_places=2, default=0)  # for stock valuation
    stock_qty = models.IntegerField(default=0)
    image = models.ImageField(upload_to="products/", null=True, blank=True)  # OPTIONAL
    is_active = models.BooleanField(default=True)
    has_variants = models.BooleanField(default=False)
    class Meta: unique_together = [("shop","sku")]; indexes = [models.Index(fields=["shop","is_active"])]

class ProductVariant(models.Model):
    product = models.ForeignKey(Product, related_name="variants", on_delete=models.CASCADE)
    shop = models.ForeignKey("accounts.Shop", on_delete=models.CASCADE)
    sku = models.CharField(max_length=60)                 # unique per shop
    name = models.CharField(max_length=120, blank=True)   # "L · Vert"; blank = default variant
    attributes = models.JSONField(default=dict)           # {"size":"L","color":"Vert"}
    price_override = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    barcode = models.CharField(max_length=40, blank=True)
    is_active = models.BooleanField(default=True)
    class Meta: unique_together = [("shop","sku")]

class ProductOption(models.Model):                        # dynamic option types
    product = models.ForeignKey(Product, related_name="options", on_delete=models.CASCADE)
    name = models.CharField(max_length=60)                # "Taille", "Couleur", "Pointure"
    values = models.JSONField(default=list)               # ["S","M","L","XL"]
    position = models.PositiveSmallIntegerField(default=0)
```

**Every product has ≥1 variant.** Simple products get one auto-created *default*
variant (blank `name`) on `Product` create, so **stock and order lines always
reference a variant** uniformly — no branching. `has_variants=True` only means the
seller added named variants; the UI still writes to the default one otherwise.
`Product.stock_qty` becomes a **read-only rollup** (Σ variant stock across
locations) once the `inventory` module is on; without the module it stays the
simple editable number the current frontend uses.

**Dynamic variant generation.** Variants are the **cartesian product of the
product's `ProductOption`s** — the seller defines options (Taille = S/M/L,
Couleur = Vert/Noir) and the matrix is generated, exactly like Shopify. Endpoint
`PATCH /products/{id}/options {options:[{name,values}]}` **regenerates** the
variant set server-side:

- match each combination to an existing variant by its **attribute signature**
  (`sorted(k=v)`); reuse that variant's `id / sku / price_override / barcode /
  StockItems` so **stock is preserved** for surviving combinations,
- create new variants for new combinations (auto SKU = `base-SLUG-SLUG`),
- soft-delete variants (and drop their `StockItem`s) for combinations removed.

The frontend ships **Algerian-retail presets** (Taille, Pointure, Couleur,
Volume, Capacité, Poids) as one-tap option starters, plus custom options — but
they are just default value lists; the model is fully generic. No options ⇒ the
single blank default variant.
```

### `customers`

```python
class Customer(models.Model):
    shop = models.ForeignKey("accounts.Shop", on_delete=models.CASCADE, related_name="customers")
    name = models.CharField(max_length=120)
    phone_normalized = models.CharField(max_length=15)   # 0XXXXXXXXX
    wilaya_code = models.PositiveSmallIntegerField(null=True)
    commune = models.CharField(max_length=120, blank=True)
    address = models.CharField(max_length=255, blank=True)
    orders_count = models.IntegerField(default=0)
    delivered_count = models.IntegerField(default=0)
    refused_count = models.IntegerField(default=0)
    last_order_at = models.DateTimeField(null=True)
    class Meta: unique_together = [("shop","phone_normalized")]
```

Auto-created/merged from orders by normalized phone. `risky = refused_count >= 2`.

### `orders`

```python
class Order(models.Model):
    shop = models.ForeignKey("accounts.Shop", on_delete=models.CASCADE, related_name="orders")
    code = models.CharField(max_length=20)                 # "CMD-1042" — the display id
    customer = models.ForeignKey("customers.Customer", null=True, on_delete=models.SET_NULL)
    external_id = models.CharField(max_length=120, null=True, blank=True)
    source = models.ForeignKey("intake.IntakeSource", null=True, on_delete=models.SET_NULL)
    status = models.CharField(max_length=12, default="new", choices=[
        ("new","new"),("to_confirm","to_confirm"),("confirmed","confirmed"),
        ("shipped","shipped"),("delivered","delivered"),("cancelled","cancelled"),
        ("returned","returned"),("unreachable","unreachable"),("needs_agent","needs_agent")])
    subtotal = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    delivery_fee = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    total = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    wilaya_code = models.PositiveSmallIntegerField(null=True)
    commune = models.CharField(max_length=120, blank=True)
    address = models.CharField(max_length=255, blank=True)
    carrier = models.ForeignKey("shipping.Carrier", null=True, on_delete=models.SET_NULL)
    note = models.CharField(max_length=255, blank=True)
    confirmed_at = models.DateTimeField(null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    class Meta:
        constraints = [models.UniqueConstraint(fields=["shop","external_id"],
                        condition=models.Q(external_id__isnull=False), name="uniq_shop_external")]
        indexes = [models.Index(fields=["shop","status"]), models.Index(fields=["shop","created_at"])]

class OrderItem(models.Model):
    order = models.ForeignKey(Order, related_name="items", on_delete=models.CASCADE)
    product = models.ForeignKey("catalog.Product", null=True, on_delete=models.SET_NULL)
    variant = models.ForeignKey("catalog.ProductVariant", null=True, on_delete=models.SET_NULL)
    product_name = models.CharField(max_length=160)     # snapshot
    variant_name = models.CharField(max_length=120, blank=True)  # snapshot ("L · Vert")
    unit_price = models.DecimalField(max_digits=10, decimal_places=2)  # snapshot
    qty = models.PositiveIntegerField(default=1)
    variant_note = models.CharField(max_length=120, blank=True)

class StatusEvent(models.Model):
    order = models.ForeignKey(Order, related_name="events", on_delete=models.CASCADE)
    from_status = models.CharField(max_length=12, blank=True)
    to_status = models.CharField(max_length=12)
    actor = models.CharField(max_length=12, choices=[("system","system"),("ivr","ivr"),
             ("seller","seller"),("operator","operator")])
    created_at = models.DateTimeField(auto_now_add=True)
```

`code` generation: `"CMD-" + (1041 + shop-scoped sequence)`. Emit a `StatusEvent`
on every status change (do it in `Order.set_status(new, actor)`).

### `intake`, `calls`, `shipping`, `finance`, `billing`

These map directly to the frontend slices in `lib/store.js`. Field names below are
the DB names; the serializers in §6 rename them to the camelCase the frontend uses.

```python
# intake
class IntakeSource(models.Model):
    shop = FK(Shop, related_name="intake_sources")
    type = CharField(choices=["hosted_form","webhook","api","gsheet"])
    name = CharField(120)
    secret_key = CharField(40, unique=True)              # authenticates gate 1
    is_active = BooleanField(default=True)
    config = JSONField(default=dict)                     # {gsheetId, pollInterval}
    column_mapping = JSONField(default=dict)
    created_at = DateTimeField(auto_now_add=True)

class RawImport(models.Model):
    source = FK(IntakeSource, null=True); shop = FK(Shop)
    payload = JSONField()                                # original, untouched
    received_at = DateTimeField(auto_now_add=True)
    outcome = CharField(choices=["clean","fixable","junk"])
    error_detail = CharField(255, blank=True)
    order = FK("orders.Order", null=True)

class ReviewItem(models.Model):                          # the "fix in one tap" queue
    raw_import = FK(RawImport); shop = FK(Shop)
    source_name = CharField(120)
    fields = JSONField()             # {name,phone,wilaya,commune,address,product,price,carrier}
    problem_text = CharField(255)
    resolved_at = DateTimeField(null=True)

# calls
class CallConfig(models.Model):
    shop = FK(Shop); product = FK("catalog.Product", null=True)   # null = shop default
    audio_file = FileField(upload_to="ivr/")
    options = JSONField(default=lambda: {"1":"confirm","2":"cancel"})
    is_active = BooleanField(default=True)

class CallAttempt(models.Model):
    shop = FK(Shop); order = FK("orders.Order", related_name="call_attempts")
    config = FK(CallConfig, null=True)
    attempt_no = PositiveSmallIntegerField(default=1)
    provider = CharField(40)                              # "Mobilis Voice"
    provider_call_id = CharField(80, blank=True)
    result = CharField(choices=["confirmed","cancelled","callback","no_answer","failed"])
    digits = CharField(4, blank=True)                    # "1"/"2"/"9"
    duration_s = PositiveIntegerField(default=0)
    cost_da = DecimalField(8,2, default=0)
    recording_url = URLField(blank=True)
    created_at = DateTimeField(auto_now_add=True)

class FollowUp(models.Model):
    shop = FK(Shop); order = FK("orders.Order")
    channel = CharField(choices=["sms","whatsapp"])
    template_used = TextField()
    sent_at = DateTimeField(null=True)
    next_call_at = DateTimeField(null=True)

class CallSettings(models.Model):                        # 1-1 shop
    shop = OneToOneField(Shop, related_name="call_settings")
    retry_count = PositiveSmallIntegerField(default=2)
    retry_wait_min = PositiveSmallIntegerField(default=60)
    followup_template = TextField()

# shipping
class Carrier(models.Model):                             # global, operator-managed
    code = CharField(unique=True); name = CharField(60); is_active = BooleanField(default=True)
class ShopCarrierAccount(models.Model):
    shop = FK(Shop); carrier = FK(Carrier)
    credentials = BinaryField()                          # Fernet-encrypted JSON (api key)
    is_active = BooleanField(default=True)
class Shipment(models.Model):
    order = OneToOneField("orders.Order", related_name="shipment")
    shop = FK(Shop); carrier = FK(Carrier, null=True)
    tracking_number = CharField(60, blank=True); label_url = URLField(blank=True)
    status = CharField(choices=["created","in_transit","delivered","returned","lost"])
    cod_amount = DecimalField(10,2, default=0)
    carrier_fee = DecimalField(10,2, default=0)
    return_fee = DecimalField(10,2, default=0)
    created_at = DateTimeField(auto_now_add=True)
class TrackingEvent(models.Model):
    shipment = FK(Shipment, related_name="events")
    raw_status = CharField(120); mapped_status = CharField(20)
    happened_at = DateTimeField()

# finance
class CodEntry(models.Model):
    shop = FK(Shop); shipment = OneToOneField(Shipment, related_name="cod_entry")
    expected_amount = DecimalField(10,2)
    state = CharField(choices=["pending_at_carrier","collected","remitted","returned_loss"])
    remittance = FK("CarrierRemittance", null=True, related_name="entries")
    updated_at = DateTimeField(auto_now=True)
class CarrierRemittance(models.Model):
    shop = FK(Shop); carrier = FK(Carrier)
    amount = DecimalField(12,2); reference = CharField(40); received_at = DateField()

# billing
class Plan(models.Model):
    code = CharField(choices=["trial","basic","premium"]); name = CharField(40)
    price_da_month = IntegerField(); limits = JSONField(default=dict)   # {orders, calls}
    is_active = BooleanField(default=True)
class Subscription(models.Model):
    shop = FK(Shop); plan = FK(Plan)
    status = CharField(choices=["trialing","active","past_due","canceled"])
    started_at = DateTimeField(); current_period_end = DateTimeField()
class Payment(models.Model):
    subscription = FK(Subscription); amount_da = IntegerField()
    provider = CharField(choices=["chargily","cib","manual"])
    provider_ref = CharField(80); status = CharField(choices=["paid","pending","failed"])
    paid_at = DateTimeField(null=True)
class UsageRecord(models.Model):
    shop = FK(Shop); period = CharField(7)               # "YYYY-MM"
    orders_count = IntegerField(default=0); calls_count = IntegerField(default=0)
    sms_count = IntegerField(default=0)
class CallCreditBlock(models.Model):
    shop = FK(Shop); credits = IntegerField(); remaining = IntegerField()
    purchased_at = DateTimeField(auto_now_add=True)
```

---

## 6. Serializers — match the frontend shapes exactly

The frontend uses **camelCase** and a few flattened/derived fields. Serializers are
where you bridge. Examples for the shapes that differ from the DB:

**Product** → `{id,name,sku,price,stock,active,clip,clipUrl}`

```python
class ProductSerializer(serializers.ModelSerializer):
    stock = serializers.IntegerField(source="stock_qty")
    active = serializers.BooleanField(source="is_active")
    clip = serializers.SerializerMethodField()
    clipUrl = serializers.SerializerMethodField()
    price = serializers.DecimalField(max_digits=10, decimal_places=0, coerce_to_string=False)
    class Meta: model = Product; fields = ["id","name","sku","price","stock","active","clip","clipUrl"]
    def get_clip(self, o): return CallConfig.objects.filter(product=o, is_active=True).exists()
    def get_clipUrl(self, o):
        cc = CallConfig.objects.filter(product=o, is_active=True).first()
        return cc.audio_file.url if cc else None
```

**Order list** → `{id,customer,phone,product,wilaya,total,carrier,status,date}`
(the frontend list is flat — `id` is `code`, `product` is a summary string,
`customer`/`phone` come from the linked Customer, `wilaya` is the name, `date` is
`created_at` date):

```python
class OrderListSerializer(serializers.ModelSerializer):
    id = serializers.CharField(source="code")
    customer = serializers.CharField(source="customer.name", default="")
    phone = serializers.CharField(source="customer.phone_normalized", default="")
    product = serializers.SerializerMethodField()
    wilaya = serializers.SerializerMethodField()
    carrier = serializers.CharField(source="carrier.name", default="")
    total = serializers.DecimalField(max_digits=10, decimal_places=0, coerce_to_string=False)
    date = serializers.DateField(source="created_at")
    class Meta: model = Order; fields = ["id","customer","phone","product","wilaya","total","carrier","status","date"]
    def get_product(self, o):
        items = list(o.items.all())
        if not items: return ""
        head = items[0]; label = head.product_name + (f" × {head.qty}" if head.qty > 1 else "")
        return label + (f" +{len(items)-1}" if len(items) > 1 else "")
    def get_wilaya(self, o):
        w = Wilaya.objects.filter(code=o.wilaya_code).first(); return w.name_fr if w else ""
```

Apply the same rename pattern to the other slices so responses equal the seed
objects in `lib/store.js`:

| Frontend key | DB field |
|---|---|
| `secretKey` | `secret_key` |
| `createdAt` | `created_at` |
| `config.gsheetId / pollInterval` | `config` JSON |
| `receivedAt` | `received_at` |
| `attemptNo / durationS / costDa` | `attempt_no / duration_s / cost_da` |
| `digit` | `digits` |
| `tracking / cod / carrierFee / returnFee` | `tracking_number / cod_amount / carrier_fee / return_fee` |
| `events[].mapped / raw / at` | `TrackingEvent.mapped_status / raw_status / happened_at` |
| `reference / receivedAt / shipmentIds` | `CarrierRemittance.*` |
| `retryCount / retryWaitMin / followupTemplate` | `CallSettings.*` |

---

## 7. The API contract

`config/urls.py` mounts everything under `/api/v1/`. Public intake + telephony
hooks live outside auth. This table is the **source of truth for the frontend**.

### Seller — dashboard

| Method | Path | Returns (JSON) |
|---|---|---|
| GET | `/dashboard/summary` | `{ordersToday, confirmationRate, returnRate, codPending, codCollected, codLost}` |

Computed for the active shop: `ordersToday` = orders created today;
`confirmationRate` = confirmed+shipped+delivered / total (%); `returnRate` =
returned / (shipped+delivered+returned) (%); COD sums from `CodEntry`.

### Seller — orders

| Method | Path | Notes |
|---|---|---|
| GET | `/orders?status=&carrier=&date_from=&date_to=&q=&page=` | filtered, paginated |
| POST | `/orders` | manual create `{customer,phone,product,wilaya,total,carrier,status}` |
| PATCH | `/orders/{code}` | edit / change status |
| POST | `/orders/{code}/confirm-call` | enqueue IVR dial → 202 |
| POST | `/orders/{code}/ship` | create `Shipment`, set `shipped` → returns shipment |

`GET /orders` pagination envelope: DRF default `{count,next,previous,results:[...]}`.
The frontend currently reads a plain array — either set `PAGE_SIZE` high for the
list page or have it read `.results`. **Document whichever you pick.**

### Seller — products / IVR clip

| Method | Path | Notes |
|---|---|---|
| GET | `/products` | list |
| POST | `/products` | `{name,sku,price,stock,active}` |
| PATCH | `/products/{id}` | edit / toggle active |
| POST | `/products/{id}/call-config` | **multipart** `audio_file`, `options` → `{clip:true, clipUrl}` |

`call-config` matches `uploadCallConfig()` in `lib/api.js` (sends `audio_file` +
`options` as FormData). Enforce rule 4: the clip only ever names shop + product.

### Seller — customers

| GET | `/customers?q=&risky=` | `[{id,name,phone,wilaya,orders,refused,last}]` |

### Seller — intake

| Method | Path | Notes |
|---|---|---|
| GET | `/intake/sources` | list `{id,type,name,secretKey,active,config,createdAt}` |
| POST | `/intake/sources` | `{type,name,gsheetId?,pollInterval?}` |
| PATCH | `/intake/sources/{id}` | toggle active / rename |
| POST | `/intake/sources/{id}/rotate-secret` | new `secret_key` |
| DELETE | `/intake/sources/{id}` | |
| GET | `/intake/review` | `[{id,sourceName,problem,receivedAt,fields,payload}]` |
| POST | `/intake/review/{id}/fix` | `{fields}` → validate → create Order or 422 with `{errors}` |
| POST | `/intake/review/{id}/dismiss` | → `RawImport.outcome="junk"` |

### Seller — shipping

| Method | Path | Notes |
|---|---|---|
| GET | `/shipping/shipments` | list with nested `events` |
| POST | `/shipping/shipments/{id}/events` | `{mapped}` → append `TrackingEvent`, sync order status |
| GET/POST | `/shipping/accounts` | `ShopCarrierAccount` (POST `{carrier}` → generates/stores key) |
| PATCH/DELETE | `/shipping/accounts/{id}` | toggle / remove |

### Seller — finance (COD)

| Method | Path | Returns |
|---|---|---|
| GET | `/finance/cod` | `{summary:{pending,collected,remitted,loss}, entries:[...], remittances:[...]}` |
| POST | `/finance/remittances` | `{carrier}` → bundles collected entries → new `CarrierRemittance` |

`CodEntry.state` is derived exactly as `lib/finance.js` does: shipment
returned/lost → `returned_loss`; delivered + covered by a remittance → `remitted`;
delivered otherwise → `collected`; else `pending_at_carrier`.

### Seller — calls (IVR)

| Method | Path | Notes |
|---|---|---|
| GET | `/calls` | `{settings, attempts:[...], followups:[...]}` |
| PATCH | `/calls/settings` | `{retryCount,retryWaitMin,followupTemplate}` |
| POST | `/calls/followups/{id}/recall` | dial now → new `CallAttempt`, order `confirmed`, drop FU |
| DELETE | `/calls/followups/{id}` | dismiss |

### Seller — shops / subscription

| Method | Path | Notes |
|---|---|---|
| GET | `/shops` | the caller's shops (powers the switcher) |
| POST | `/shops` | create a boutique |
| PATCH | `/shops/{id}` | edit details / brand color |
| GET | `/me` · PATCH `/me` | profile (`{full_name,email,phone,role}`) |
| GET | `/subscription` | `{plan,price,renewsAt,usage:{orders,calls},plans:[...]}` |
| POST | `/subscription/upgrade` | `{code}` |
| GET | `/usage` | current-period `UsageRecord` |

### Seller — inventory (module: `inventory`, all `ModuleGated`)

| Method | Path | Notes |
|---|---|---|
| GET/POST | `/inventory/locations` | `{id,name,type,address,isDefault,active}` (multi-location) |
| PATCH/DELETE | `/inventory/locations/{id}` | |
| GET | `/inventory/stock?location=&q=&low=1` | `[{variantId,product,sku,variantName,location,quantity,reserved,available,reorderPoint}]` |
| POST | `/inventory/stock/adjust` | `{variantId,locationId,qty,reason}` → `adjust` movement |
| POST | `/inventory/stock/transfer` | `{variantId,fromLocationId,toLocationId,qty}` → paired movements |
| GET | `/inventory/movements?variant=&location=&kind=&date_from=` | the ledger (read-only) |
| GET/POST | `/inventory/suppliers` · PATCH/DELETE `/{id}` | |
| GET/POST | `/inventory/purchase-orders` | with nested lines `{variantId,qty,unitCost}` |
| POST | `/inventory/purchase-orders/{id}/receive` | `{lines:[{lineId,qty}]}` → `in` movements, updates PO status |
| GET/POST | `/inventory/stock-takes` | open a count for a location |
| POST | `/inventory/stock-takes/{id}/close` | `{lines:[{variantId,counted}]}` → `adjust` movements |
| GET | `/inventory/alerts` | low/out-of-stock rows (`available <= reorderPoint`) |
| GET/POST | `/products/{id}/variants` · PATCH/DELETE `/variants/{id}` | manage variants (catalog) |
| PATCH | `/products/{id}/options` | `{options:[{name,values}]}` → **regenerate** the variant matrix (preserves stock) |

### Seller — product import & POS

| Method | Path | Notes |
|---|---|---|
| POST | `/products/import` | bulk create `{rows:[{name,sku,price,cost,stock,image?}]}` → seeds stock at default location |
| POST | `/import/sheets` | `{sheet_url}` → Google Sheets API → returns normalized rows to preview |
| POST | `/import/shopify` | `{shop_domain, token}` → Shopify Admin API → normalized rows to preview |
| GET/POST | `/pos/sales` | **module `pos`** — list / create a direct in-store sale (`{locationId,lines,payment}`) |

A POS sale posts one `out` movement per line (reason `pos_sale`), so stock
decrements live through the same ledger — no separate code path.

### Seller — modules

| Method | Path | Notes |
|---|---|---|
| GET | `/shops` · `/me` | include `modules: [...]` so the nav gates itself |
| PATCH | `/shops/{id}/modules` | `{modules:[...]}` — must be a subset of the plan's allowed modules |

### Public intake + telephony hooks (no JWT — signed / secret-authed)

| Method | Path | Notes |
|---|---|---|
| POST | `/in/{source_key}/order` | the 4-gate front door (§8). Throttle scope `intake_public` |
| POST | `/hooks/calls/result` | provider DTMF + status → maps to order status (§9) |
| POST | `/hooks/calls/recording` | recording URL callback |
| POST | `/hooks/shipping/{carrier}` | optional carrier push tracking |

### Operator (staff only, `/op/`)

`GET /op/shops` · `PATCH /op/shops/{id}` (suspend/activate) · `GET/POST /op/plans`
· `GET /op/payments` · `GET /op/usage` · `GET /op/metrics` (MRR, churn) ·
`GET/POST /op/carriers`.

---

## 8. Intake pipeline (`intake/pipeline.py`)

One funnel for **push** (webhook/API/hosted-form/Sheets Apps Script), **pull**
(Celery polls Sheets), and **manual** (the app form). Order matters:

```python
def ingest(source: IntakeSource, payload: dict) -> RawImport:
    raw = RawImport.objects.create(source=source, shop=source.shop, payload=payload)
    # 1. MAP  — source columns → our fields
    fields = apply_mapping(payload, source.column_mapping)
    # 2. NORMALIZE  (before validate!)
    fields["phone"]  = normalize_phone(fields.get("phone"))
    wilaya           = resolve_wilaya(fields.get("wilaya"))
    fields["wilaya"] = wilaya.name_fr if wilaya else fields.get("wilaya")
    for k in ("name","product","commune","address"): fields[k] = (fields.get(k) or "").strip()
    # 3. VALIDATE
    errors = validate(fields, wilaya)          # required, DZ mobile, price>0, wilaya resolved
    # 4. ROUTE
    if not errors and not is_junk(fields):
        order = create_order(source.shop, fields, external_id=payload.get("id"), source=source)
        raw.outcome, raw.order = "clean", order
    elif is_junk(fields):
        raw.outcome, raw.error_detail = "junk", "empty/spam"
    else:
        raw.outcome = "fixable"
        ReviewItem.objects.create(raw_import=raw, shop=source.shop,
            source_name=source.name, fields=fields, problem_text="; ".join(errors.values()))
    raw.save(); return raw
```

**Four trust gates** on `POST /in/{source_key}/order`, in order:
1. **Authenticate** — look up `IntakeSource` by `secret_key`; 401 if missing/inactive.
2. **Validate** — schema/size; reject absurd payloads.
3. **Idempotency** — `create_order` upserts on `(shop, external_id)`; retries update, never duplicate.
4. **Rate-limit** — `throttle_scope = "intake_public"`.

`POST /intake/review/{id}/fix` reruns `validate` on the edited `fields`; on success
it creates the Order (status `to_confirm`), stamps `resolved_at`, flips the
`RawImport` to `clean`; on failure returns `422 {errors}` (per-field), which the
frontend fix modal renders inline.

---

## 9. Recorded-voice IVR (`calls`)

- **Dial**: `POST /orders/{code}/confirm-call` enqueues `dial_order.delay(order_id)`.
  The task picks the `CallConfig` (per-product clip if present, else shop default),
  calls the telephony Voice API to play `audio_file` and capture DTMF, writes a
  `CallAttempt` (result `no_answer` until the webhook resolves it).
- **Webhook** `POST /hooks/calls/result` `{provider_call_id, digits, status, duration_s, cost_da}`:
  map digit via `CallConfig.options` (`"1"→confirm`, `"2"→cancel`) → set the attempt
  result, update the order status + `StatusEvent(actor="ivr")`.
- **No answer** → create a `FollowUp` (branded "not spam, we'll call in 1h" SMS with
  a confirm link) and schedule `dial_order` after `CallSettings.retry_wait_min`, up
  to `retry_count`; then set order `unreachable`.
- `POST /calls/followups/{id}/recall` = manual "call now": create a confirmed
  attempt, set order `confirmed`, delete the follow-up (mirrors `recallNow` in the store).

Never TTS. Audio only names shop + product (rule 4).

---

## 10. Shipping (`shipping`)

- `POST /orders/{code}/ship`: create a `Shipment` (generate `tracking_number`,
  `cod_amount = order.total`, default `carrier_fee`), set order `shipped`,
  create the `CodEntry(state="pending_at_carrier")`.
- **Carrier adapters** (`shipping/carriers/{yalidine,zr,maystro}.py`) behind a common
  interface `create_label(order) / fetch_tracking(shipment)`. Store keys encrypted
  in `ShopCarrierAccount.credentials` (Fernet with `FIELD_ENCRYPTION_KEY`).
- **Tracking sync** Celery task per carrier maps raw statuses → `TrackingEvent`
  (`created/in_transit/delivered/returned/lost`) and advances the order + `CodEntry`
  (`delivered → collected`, `returned/lost → returned_loss`). The frontend's manual
  "simulate event" button hits `POST /shipping/shipments/{id}/events`.

---

## 11. COD reconciliation (`finance`)

- Each `Shipment` owns one `CodEntry`. State transitions follow the shipment +
  remittances (see §7). `GET /finance/cod` returns `summary` + `entries` + `remittances`.
- `POST /finance/remittances {carrier}` = "record payout": select the shop's
  `collected` entries for that carrier, sum them, create a `CarrierRemittance`
  (generate `reference`), link the entries and flip them to `remitted`
  (atomic, `select_for_update`). This is the frontend's `recordRemittance`.

---

## 12. Billing & usage (`billing`)

- Seed `Plan` rows (`trial/basic/premium`) with `limits={orders,calls}` matching the
  frontend `subscription.plans` blurbs.
- `GET /subscription` returns the active `Subscription` + this month's `UsageRecord`
  shaped as `{usage:{orders:{used,limit}, calls:{used,limit}}}`.
- `POST /subscription/upgrade {code}` switches plan (integrate Chargily/CIB later;
  `manual` for now). A monthly Celery `usage_rollup` fills `UsageRecord`; block or
  warn when `used >= limit`. `CallCreditBlock` tops up IVR credits.

---

## 13. Operator panel (`op`)

Staff-only (`IsStaffOperator`), **cross-tenant**, never `TenantMixin`. Aggregates:
`op/shops` (list + suspend/activate → `Shop.status`), `op/plans`, `op/payments`,
`op/usage`, `op/carriers`, and `op/metrics` computing **MRR** (Σ active
subscription monthly price) and **churn** (canceled / active at period start).
Log every operator mutation to `core.AuditLog`.

---

## 14. Celery jobs (`config/celery.py`)

| Task | Trigger | Does |
|---|---|---|
| `dial_order` | on `confirm-call` + retry schedule | places IVR call, writes `CallAttempt` |
| `send_followup` | after a `no_answer` | sends the not-spam SMS/WhatsApp |
| `poll_gsheet` | beat, per gsheet source `pollInterval` | pulls new rows → `ingest()` |
| `sync_tracking_{carrier}` | beat (e.g. every 30 min) | fetches tracking → `TrackingEvent` |
| `usage_rollup` | beat nightly | recomputes `UsageRecord` for the period |
| `expire_reset_tokens` | beat hourly | prunes `PasswordResetToken` |

Redis broker; `django-celery-beat` for schedules.

---

## 15. Reference data seeding

`python manage.py seed_geo` loads **Wilaya (1–58)** and **Commune (1541)** from
`apps/core/fixtures/`. This powers `resolve_wilaya`. Also seed `Carrier`
(`yalidine, zr, maystro`) and `Plan` rows. A `seed_demo` command can recreate the
two demo shops from `lib/store.js` for parity testing.

---

## 16. Permissions, throttling, pagination

- Default `IsAuthenticated`; seller viewsets add `TenantMixin` (auto shop scope).
- `IsStaffOperator` for `/op/*`. `AllowAny` + secret/signature for `/in/*` and `/hooks/*`.
- Throttle scopes: `auth` (10/min) on login/forgot; `intake_public` (120/min) per source.
- Pagination: `PageNumberPagination` (`?page=`), `PAGE_SIZE=20`. Orders filtering via
  `django-filter` on `status, carrier, created_at` + `SearchFilter` on
  `code, customer__name, customer__phone_normalized`.

---

## 17. Testing & fixtures

- **Pipeline unit tests** are the priority — port the exact cases the frontend
  already passes (see the checks run against `lib/intake.js`): `+213…` normalization,
  `Anaba`→null / `Annaba`→resolve, `Tlemsen`→null / accent-folded `SETIF`→`Sétif`,
  8-digit phone invalid. Backend `normalize_phone/resolve_wilaya` must return the same.
- Tenancy tests: user A cannot read shop B's orders even with a forged `X-Shop-Id`.
- Idempotency test: posting the same `external_id` twice = one order, second updates.
- Contract tests: assert each list endpoint's JSON keys equal the frontend shapes in §6.

---

## 18. Deployment & ops

- Gunicorn + Nginx; Celery worker + beat as separate processes; Postgres + Redis.
- Media on S3/MinIO (audio clips, labels, recordings) via django-storages.
- `SECURE_*` headers, HTTPS, rotate `SECRET_KEY`/`FIELD_ENCRYPTION_KEY` via secrets mgr.
- **The make-or-break risk (from `README-ARCH.md`): outbound calling to DZ mobiles.**
  Spike the telephony provider (likely a local operator — Mobilis/Ooredoo/Djezzy, not
  a foreign VoIP), local caller ID, and true cost-per-answered-call **before** building
  the `calls` module in earnest. Keep `provider` pluggable behind one adapter interface.

---

## 19. Inventory & stock module (`inventory`)

An **optional module** for real/physical stores. Enabled when `"inventory"` is in
`Shop.modules` (§3.1). It works **standalone** (a retail shop with no COD) or
**alongside orders** (COD orders reserve/consume stock). Stock is tracked at the
**variant × location** level through an **append-only movement ledger** —
`StockItem.quantity` is always the running sum of its movements, never edited
directly. This is the "handle all dependencies" guarantee: one code path
(`apply_movement`) is the only thing that changes stock, so purchases, sales,
transfers, counts and order reservations can never drift.

> Locations default to **multi-location** (each shop can have several stores /
> warehouses). For a single-store shop, one `is_default` location is auto-created
> and the UI hides the location picker — the model is identical.

### 19.1 Models

```python
class Location(models.Model):
    shop = FK(Shop, related_name="locations")
    name = CharField(120)                                  # "Boutique Centre", "Dépôt Oran"
    type = CharField(choices=["store","warehouse"], default="store")
    address = CharField(255, blank=True)
    is_default = BooleanField(default=False)
    is_active = BooleanField(default=True)

class StockItem(models.Model):
    shop = FK(Shop)
    variant = FK("catalog.ProductVariant", related_name="stock_items")
    location = FK(Location, related_name="stock_items")
    quantity = IntegerField(default=0)                     # on hand — Σ movements
    reserved = IntegerField(default=0)                     # allocated to open orders
    reorder_point = IntegerField(default=0)                # low-stock threshold
    reorder_qty = IntegerField(default=0)                  # suggested reorder amount
    class Meta: unique_together = [("variant","location")]
    @property
    def available(self): return self.quantity - self.reserved

class StockMovement(models.Model):                         # the append-only ledger
    shop = FK(Shop)
    variant = FK("catalog.ProductVariant"); location = FK(Location)
    kind = CharField(choices=["in","out","adjust","transfer_in","transfer_out","reserve","release"])
    qty = IntegerField()                                   # signed: +in / -out
    reason = CharField(40)                                 # purchase, sale, order_ship, return, stocktake, manual…
    ref_type = CharField(30, blank=True); ref_id = CharField(40, blank=True)  # e.g. ("order","CMD-1042")
    unit_cost = DecimalField(10,2, null=True)              # for valuation / COGS
    balance_after = IntegerField()                         # snapshot of quantity after
    actor = FK("accounts.User", null=True, on_delete=SET_NULL)
    created_at = DateTimeField(auto_now_add=True)

class Supplier(models.Model):
    shop = FK(Shop, related_name="suppliers")
    name = CharField(120); phone = CharField(20, blank=True); email = EmailField(blank=True)
    address = CharField(255, blank=True); terms = CharField(120, blank=True)
    is_active = BooleanField(default=True)

class PurchaseOrder(models.Model):
    shop = FK(Shop); supplier = FK(Supplier, null=True); location = FK(Location)
    code = CharField(20)                                   # "PO-1001"
    status = CharField(choices=["draft","ordered","partially_received","received","cancelled"], default="draft")
    expected_at = DateField(null=True); note = CharField(255, blank=True)
    total = DecimalField(12,2, default=0); created_at = DateTimeField(auto_now_add=True)
class PurchaseOrderLine(models.Model):
    po = FK(PurchaseOrder, related_name="lines"); variant = FK("catalog.ProductVariant")
    qty_ordered = PositiveIntegerField(); qty_received = PositiveIntegerField(default=0)
    unit_cost = DecimalField(10,2, default=0)

class StockTake(models.Model):
    shop = FK(Shop); location = FK(Location); code = CharField(20)   # "ST-1001"
    status = CharField(choices=["open","closed"], default="open")
    created_at = DateTimeField(auto_now_add=True); closed_at = DateTimeField(null=True)
class StockTakeLine(models.Model):
    stocktake = FK(StockTake, related_name="lines"); variant = FK("catalog.ProductVariant")
    counted_qty = IntegerField(); system_qty = IntegerField()        # snapshot at count time
    # delta = counted_qty - system_qty  → posted as an `adjust` movement on close
```

### 19.2 The one write path — `inventory/services.py`

**Never** mutate `StockItem.quantity` directly. Everything funnels through:

```python
@transaction.atomic
def apply_movement(*, shop, variant, location, kind, qty, reason, ref=None, unit_cost=None, actor=None):
    item, _ = (StockItem.objects.select_for_update()
               .get_or_create(shop=shop, variant=variant, location=location))
    if kind in ("in", "transfer_in"):   item.quantity += abs(qty)
    elif kind in ("out", "transfer_out"): item.quantity -= abs(qty)
    elif kind == "adjust":              item.quantity += qty          # signed delta
    elif kind == "reserve":             item.reserved += abs(qty)     # available drops, on-hand same
    elif kind == "release":             item.reserved -= abs(qty)
    item.save()
    return StockMovement.objects.create(
        shop=shop, variant=variant, location=location, kind=kind,
        qty=qty, reason=reason, unit_cost=unit_cost, balance_after=item.quantity,
        ref_type=(ref[0] if ref else ""), ref_id=(ref[1] if ref else ""), actor=actor)

def transfer(*, shop, variant, src, dst, qty, actor=None):
    apply_movement(shop=shop, variant=variant, location=src, kind="transfer_out", qty=qty, reason="transfer", actor=actor)
    apply_movement(shop=shop, variant=variant, location=dst, kind="transfer_in",  qty=qty, reason="transfer", actor=actor)
```

- **Purchase order receive**: for each line, `apply_movement(kind="in",
  qty=received, reason="purchase", ref=("po",po.code), unit_cost=line.unit_cost)`;
  bump `qty_received`; set PO `received` / `partially_received`.
- **Stock take close**: per line, `delta = counted - system`; if non-zero
  `apply_movement(kind="adjust", qty=delta, reason="stocktake", ref=("st",st.code))`.
- **Manual adjust / transfer**: the `/inventory/stock/adjust|transfer` endpoints.

### 19.3 Order ↔ stock dependency (integration hooks)

When the `inventory` module is on, the order status machine drives stock. Wire
these into `Order.set_status` (all no-ops if the shop lacks the module — COD-only
shops keep the simple `Product.stock_qty` decrement):

| Order transition | Stock effect |
|---|---|
| → `confirmed` | `reserve` each item's variant at the order's location (available ↓, on-hand same) |
| → `shipped` | `release` the reservation **then** `out` (reason `order_ship`, ref the order) → on-hand ↓ |
| → `cancelled` (pre-ship) | `release` the reservation |
| → `returned` (post-ship) | optional restock: `in` (reason `return`) if goods come back |

Reserving on confirm means the **Products / dashboard "available" reflects open
orders**, and a shop can't oversell. Choose the location from the order (default
location if single-store). If a variant has insufficient available stock at
confirm time, flag the order `needs_agent` rather than reserving negative.

### 19.4 Serializer shapes (camelCase, for the frontend module)

```
StockItem  → {variantId, product, sku, variantName, location, quantity, reserved, available, reorderPoint}
Movement   → {id, variant, location, kind, qty, reason, ref, unitCost, balanceAfter, at, actor}
Supplier   → {id, name, phone, email, terms, active}
PO         → {id, code, supplier, location, status, expectedAt, total, lines:[{id,variant,qtyOrdered,qtyReceived,unitCost}]}
StockTake  → {id, code, location, status, createdAt, lines:[{variant,counted,system,delta}]}
Variant    → {id, sku, name, attributes, price, barcode, active, stock:{onHand,available}}
```

### 19.5 Alerts, valuation, Celery

- `GET /inventory/alerts` = `StockItem` where `available <= reorder_point` (and
  `> 0` vs `== 0` split for low vs out). A dashboard tile "N articles en rupture".
- Celery `stock_alerts` (beat, daily) can email/notify low-stock owners.
- Stock valuation (optional): sum `quantity * latest unit_cost` per location for a
  simple inventory-value report (`GET /inventory/valuation`). Movements already
  carry `unit_cost`, so weighted-average COGS is available later.

### 19.6 Plans & the retail profile

- Extend `Plan.limits`/`Plan.modules` so a **Retail** plan allows
  `["inventory","pos"]`, a **COD** plan allows the online set, and a **Pro** plan
  allows both. Sign-up asks "online COD / physical store / both" → sets
  `Shop.modules` accordingly (§3.1).
- `pos` (in-store checkout) reuses `apply_movement(kind="out", reason="pos_sale")`
  — see §19.8. Register shift + Z-report remain optional later additions.

### 19.8 Direct sale / POS (module `pos`)

Lets a shop **sell directly inside the system** (counter / walk-in), not only via
the e-commerce COD funnel. Built on the same ledger:

```python
class Sale(models.Model):
    shop = FK(Shop); location = FK("inventory.Location"); code = CharField(20)  # "VNT-1001"
    total = DecimalField(12,2); payment = CharField(choices=["cash","card"])
    created_at = DateTimeField(auto_now_add=True)
class SaleLine(models.Model):
    sale = FK(Sale, related_name="lines"); variant = FK("catalog.ProductVariant")
    qty = PositiveIntegerField(); unit_price = DecimalField(10,2)
```

`POST /pos/sales` → in a transaction, create the `Sale` + lines and, per line,
`apply_movement(kind="out", reason="pos_sale", ref=sale.code)` at the sale's
location. Reject if `available < qty`. Frontend: `/pos` (product grid → cart →
payment → Encaisser), gated by the `pos` module.

### 19.9 Product import (Sheets / Shopify / CSV)

One import funnel, three sources → the same `POST /products/import`:

- **CSV / paste**: client parses `name,sku,price,cost,stock` rows.
- **Google Sheets**: `POST /import/sheets {sheet_url}` reads the sheet (service
  account) and returns normalized rows for a **preview** step.
- **Shopify**: `POST /import/shopify {shop_domain, token}` pulls products via the
  Admin API and normalizes them.

The user previews/selects rows, then `POST /products/import` bulk-creates them
(default variant each) and — when `inventory` is on — seeds stock at the default
location via an `in` movement (reason `import`). Reuse the intake normalize
helpers (`normalize`, dedupe by `(shop, sku)`).

### 19.7 Migration note (from today's flat model)

Existing `Product.sku/price/stock_qty` stay. A data migration creates one default
`ProductVariant` per product (copying `sku`) and, if `inventory` is enabled, one
`StockItem` at the default `Location` seeded from `stock_qty` via an initial
`adjust` movement. After that, `stock_qty` is a computed rollup. Frontend
un-migrated (COD-only) shops are unaffected.

---

## 20. Notifications (`notifications`)

Keeps the seller in touch with **every platform event** — in-app first, with
email / SMS as optional channels. Per-shop feed (powers the Topbar bell + the
`/notifications` page).

### Models

```python
class Notification(models.Model):
    shop = FK(Shop, related_name="notifications"); recipient = FK("accounts.User", null=True)
    category = CharField(choices=["order","intake","call","shipping","finance","inventory","billing","system"])
    title = CharField(160); body = CharField(255, blank=True); href = CharField(120, blank=True)
    read = BooleanField(default=False); created_at = DateTimeField(auto_now_add=True)
    class Meta: indexes = [models.Index(fields=["shop","read","created_at"])]

class NotificationPreference(models.Model):        # 1-1 per shop (or per user)
    shop = OneToOneField(Shop, related_name="notif_prefs")
    channels = JSONField(default=lambda: {"inApp": True, "email": True, "sms": False})
    categories = JSONField(default=dict)            # {"order": true, "inventory": false, …}
```

### Emission — one service, wired to domain events

```python
def notify(shop, category, title, body="", href=""):
    prefs = shop.notif_prefs
    if prefs.categories.get(category, True) is False:
        return
    n = Notification.objects.create(shop=shop, category=category, title=title, body=body, href=href)
    if prefs.channels.get("email"): send_email_notification.delay(n.id)   # Celery
    if prefs.channels.get("sms"):   send_sms_notification.delay(n.id)     # telephony provider
    return n
```

Call `notify(...)` from the **same events the frontend fires**: order created,
IVR result (confirm/no-answer), shipment delivered/returned, remittance received,
PO received, POS sale, a stock movement crossing `reorder_point`, and usage
thresholds. Prefer signals / service-layer hooks over view code so every path
(webhook, Celery, manual) emits consistently.

### Endpoints

| Method | Path | Notes |
|---|---|---|
| GET | `/notifications?category=&unread=1` | the feed (paginated) |
| POST | `/notifications/{id}/read` · `/notifications/read-all` | mark read |
| DELETE | `/notifications/{id}` | dismiss |
| GET/PATCH | `/notifications/preferences` | `{channels, categories}` |

The bell badge polls `GET /notifications?unread=1` (count); upgrade to
SSE / WebSocket for push later. Email/SMS delivery runs on Celery so the request
path stays fast.

---

### Build order (suggested)

1. `accounts` + JWT + `ShopMembership` + `X-Shop-Id` → login works, switcher works.
2. `core` (geo seed + normalize) → unblocks intake & orders.
3. `catalog` + `customers` + `orders` (with `OrderListSerializer`) → dashboard + orders + products pages live.
4. `intake` pipeline + public endpoint → the front door.
5. `calls` (clip upload first, then dial/webhooks) → IVR pages.
6. `shipping` → `finance` → the money flow end-to-end.
7. `billing` → `op`.
8. **Module flags** (§3.1) — `Shop.modules`, `ModuleGated`, expose in `/shops` & `/me`; the frontend nav starts gating.
9. **Variants** (§5 catalog) — `ProductVariant` + auto-default + data migration; `OrderItem.variant`.
10. **`inventory` module** (§19) — `Location` + `StockItem` + `apply_movement` ledger first, then purchasing, then stock takes, then the order↔stock hooks (§19.3).
11. **`notifications`** (§20) — `notify()` service + feed endpoints; wire it into the domain events as they're built (each earlier step adds its own `notify(...)` call).

The retail flow (steps 8–10) is independent of the COD flow (steps 1–7): a
physical-store customer can run on `accounts + core + catalog + inventory` alone.

Each step lights up the corresponding page in `app/(app)/` by replacing its
`lib/store.js` mutators with the `lib/api.js` calls listed in §7.

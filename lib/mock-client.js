// MOCK client — identical interface to lib/api.js, but reads/writes the in-memory
// store (lib/store.js) instead of hitting Django. This is what runs by default
// (NEXT_PUBLIC_DATA_SOURCE=mock) and never gets deleted: it powers offline dev,
// Storybook, CI, and demos. Keep its shapes in sync with lib/api.js.
import * as store from "./store";
import { subscription as mockSub, WILAYAS as mockWilayas } from "./mock";
import { codEntries, codSummary } from "./finance";
import { stockRows } from "./inventory";

const ok = (data) => Promise.resolve(data);
const page = (results) => ({ count: results.length, next: null, previous: null, results });
const active = () => store.getActiveState();

// Apply DRF-ish list params (search / status / ordering / page) to an array.
function applyParams(rows, params = {}, searchKeys = []) {
  let out = [...rows];
  if (params.search && searchKeys.length) {
    const q = String(params.search).toLowerCase();
    out = out.filter((r) => searchKeys.some((k) => String(r[k] ?? "").toLowerCase().includes(q)));
  }
  if (params.status) out = out.filter((r) => r.status === params.status);
  if (params.ordering) {
    const desc = params.ordering.startsWith("-");
    const key = desc ? params.ordering.slice(1) : params.ordering;
    out.sort((a, b) => (a[key] > b[key] ? 1 : -1) * (desc ? -1 : 1));
  }
  return out;
}

export const mockApi = {
  auth: {
    async login(email) {
      const s = store.getState();
      return ok({ access: "mock.jwt.token", refresh: "mock.refresh", role: s.user.role,
        shops: s.stores.map((x) => ({ id: x.id, name: x.name, slug: x.slug, brand_color: x.brandColor, status: x.status, modules: x.modules })) });
    },
    register(payload = {}) {
      const bt = payload.business_type;
      const modules = bt === "retail" ? ["inventory", "pos"]
        : bt === "both" ? ["cod", "intake", "calls", "shipping", "finance", "inventory", "pos"]
        : ["cod", "intake", "calls", "shipping", "finance"];
      store.addStore({ name: payload.shop_name || "Ma boutique", wilaya: payload.wilaya, phone: payload.phone, modules });
      const s = store.getState();
      return ok({ access: "mock.jwt.token", refresh: "mock.refresh", role: "seller",
        shops: s.stores.map((x) => ({ id: x.id, name: x.name, slug: x.slug, brand_color: x.brandColor, status: x.status, modules: x.modules })) });
    },
    refresh: () => ok({ access: "mock.jwt.token" }),
    forgotPassword: () => ok({ detail: "Si un compte existe, un email a été envoyé." }),
    resetPassword: () => ok({ detail: "Mot de passe réinitialisé." }),
    logout: () => {},
    isAuthed: () => true,
    setShop: (id) => store.switchStore(Number(id)),
  },

  products: {
    list: (params) => ok(page(applyParams(active().products, params, ["name", "sku"]))),
    get: (id) => ok(active().products.find((p) => p.id === Number(id))),
    create: (data) => ok(store.addProduct(data)),
    update: (id, data) => { store.updateProduct(Number(id), data); return ok(active().products.find((p) => p.id === Number(id))); },
    setOptions: (id, options) => { store.setProductOptions(Number(id), options); return ok(active().products.find((p) => p.id === Number(id))); },
    importBulk: (rows) => { store.importProducts(rows); return ok({ imported: rows.length }); },
    uploadCallConfig: (id, clipUrl) => { store.setProductClip(Number(id), clipUrl); return ok({ hasCallClip: true }); },
  },

  customers: { list: (params) => ok(page(applyParams(active().customers, params, ["name", "phone"]))) },

  // Global reference list — mirrors GET /wilayas/ ({ code, name_fr, name_ar }).
  // The live endpoint is unpaginated, so return a bare array (not page()).
  core: {
    wilayas: () => ok(mockWilayas.map((name, i) => ({ code: i + 1, name_fr: name, name_ar: "" }))),
  },

  orders: {
    list: (params) => ok(page(applyParams(active().orders, params, ["id", "customer", "phone", "product"]))),
    get: (id) => ok(active().orders.find((o) => o.id === id)),
    create: (data) => ok(store.addOrder(data)),
    update: (id, data) => { store.updateOrder(id, data); return ok(active().orders.find((o) => o.id === id)); },
    confirmCall: (id) => ok({ detail: "Appel IVR déclenché (mock).", order: active().orders.find((o) => o.id === id) }),
    ship: (id) => ok(store.shipOrder(id)),
  },

  calls: {
    configs: () => ok(page(active().products.filter((p) => p.clip).map((p) => ({ id: p.id, product: p.id, is_active: true })))),
    attempts: (params) => ok(page(applyParams(active().calls.attempts, params, ["orderId", "customer"]))),
  },

  shipping: {
    carriers: () => ok(active().shipping.accounts.map((a) => ({ id: a.id, code: a.carrier, name: a.carrier, is_active: a.active }))),
    shipments: (params) => ok(page(applyParams(active().shipping.shipments, params, ["orderId", "customer", "tracking"]))),
    createShipment: (data) => ok(store.shipOrder(data.orderId)),
  },

  finance: {
    cod: () => { const f = active(); const s = codSummary(codEntries(f.shipping, f.finance)); return ok({ collected: s.collected, pending_at_carrier: s.pending, returned_loss: s.loss, remitted: s.remitted }); },
    entries: () => { const f = active(); return ok(page(codEntries(f.shipping, f.finance))); },
    remittances: () => ok(page(active().finance.remittances)),
    recordRemittance: (carrier) => ok(store.recordRemittance(carrier)),
  },

  billing: {
    plans: () => ok(mockSub.plans),
    subscription: () => ok(active().subscription),
    usage: () => { const u = active().subscription.usage; return ok({ period: "2026-07", orders_count: u.orders.used, calls_count: u.calls.used, sms_count: 0 }); },
  },

  intake: {
    sources: () => ok(active().intake.sources),
    createSource: (data) => ok(store.addIntakeSource(data)),
    regenerateSecret: (id) => { store.rotateSecret(Number(id)); return ok(active().intake.sources.find((s) => s.id === Number(id))); },
    review: () => ok(active().intake.review),
    fix: (id, fields) => ok(store.fixReviewItem(Number(id), fields)),
  },

  inventory: {
    stock: () => { const f = active(); return ok(stockRows(f.inventory, f.products)); },
    movements: () => ok(active().inventory.movements),
    locations: () => ok(active().inventory.locations),
    suppliers: () => ok(active().inventory.suppliers),
    purchaseOrders: () => ok(active().inventory.purchaseOrders),
    sales: () => ok(active().inventory.sales || []),
    recordSale: (data) => ok(store.recordSale(data)),
  },

  notifications: {
    list: (params) => { let n = active().notifications || []; if (params?.unread) n = n.filter((x) => !x.read); return ok(page(n)); },
    read: (id) => { store.markNotificationRead(id); return ok(null); },
    readAll: () => { store.markAllNotificationsRead(); return ok(null); },
    dismiss: (id) => { store.dismissNotification(id); return ok(null); },
    preferences: () => ok(active().notificationPrefs),
  },

  op: {
    shops: () => ok(store.getState().stores.map((s) => ({ id: s.id, name: s.name, slug: s.slug, status: s.status, modules: s.modules, wilaya_code: null }))),
    plans: () => ok(mockSub.plans),
    payments: () => ok([]),
    metrics: () => ok({ active_shops: store.getState().stores.length, mrr_da: 8400 }),
  },
};

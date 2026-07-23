// LIVE client — talks to the Django backend. Same interface as lib/mock-client.js
// so UI can import lib/client.js and never care which one is active.
// See the "Frontend Integration Guide" for the full endpoint contract.
import { http, qs, downloadFile, setToken, getToken, setShopId, setShopModules } from "./http";

export const api = {
  auth: {
    async login(email, password) {
      const data = await http("/auth/login", { method: "POST", body: { email, password }, auth: false, shopScoped: false });
      if (data?.access) setToken(data.access);
      if (data?.shops?.[0]) { setShopId(data.shops[0].id); setShopModules(data.shops[0].modules); }
      return data; // { access, refresh, role, shops: [...] }
    },
    async register(payload) {
      // payload: { full_name, email, phone, password, shop_name, wilaya_code, business_type }
      const data = await http("/auth/register", { method: "POST", body: payload, auth: false, shopScoped: false });
      if (data?.access) setToken(data.access);
      if (data?.shops?.[0]) { setShopId(data.shops[0].id); setShopModules(data.shops[0].modules); }
      return data;
    },
    refresh: (refresh) => http("/auth/refresh", { method: "POST", body: { refresh }, auth: false, shopScoped: false }),
    forgotPassword: (email) => http("/auth/forgot-password", { method: "POST", body: { email }, auth: false, shopScoped: false }),
    resetPassword: (token, password) => http("/auth/reset-password", { method: "POST", body: { token, password }, auth: false, shopScoped: false }),
    logout: () => {
      setToken(null);
      setShopId(null);
      setShopModules(null);
      localStorage.removeItem("codos_token");
      localStorage.removeItem("codos_refresh");
    },
    isAuthed: () => !!getToken(),
    setShop: (id) => setShopId(id),
    // The signed-in user's own profile.
    me: () => http("/auth/me"),
    updateMe: (data) => http("/auth/me", { method: "PATCH", body: data }),
  },

  products: {
    list: (params) => http(`/products/${qs(params)}`),
    get: (id) => http(`/products/${id}/`),
    create: (data) => http("/products/", { method: "POST", body: data }),
    update: (id, data) => http(`/products/${id}/`, { method: "PATCH", body: data }),
    remove: (id) => http(`/products/${id}/`, { method: "DELETE" }),
    // Bulk delete: { ids: [...] } for a selection, or { all: true } for everything.
    bulkDelete: (payload) => http("/products/bulk-delete/", { method: "POST", body: payload }),
    setOptions: (id, options) => http(`/products/${id}/options/`, { method: "PATCH", body: { options } }),
    updateVariant: (variantId, data) => http(`/variants/${variantId}/`, { method: "PATCH", body: data }),
    importBulk: (rows) => http("/products/import/", { method: "POST", body: { rows } }),
    // Fetch a published Google Sheet → parsed rows for preview (then call importBulk).
    fetchSheet: (url) => http("/products/fetch-sheet/", { method: "POST", body: { url } }),
    uploadCallConfig: (id, blob, options = { 1: "confirm", 2: "cancel" }) => {
      const fd = new FormData();
      fd.append("audio_file", blob, `ivr-product-${id}.webm`);
      fd.append("options", JSON.stringify(options));
      return http(`/products/${id}/call-config/`, { method: "POST", form: fd });
    },
  },

  customers: {
    list: (params) => http(`/customers/${qs(params)}`),
    export: (params) => downloadFile(`/customers/export/${qs(params)}`, "clients.csv"),
  },

  // Server-side rollups for the Dashboard KPI row and the Statistiques charts.
  dashboard: { summary: () => http("/dashboard/summary") },
  reports: { stats: () => http("/reports/stats") },

  // Seller shop management (Boutiques page). Scoped by membership, not X-Shop-Id,
  // so list returns every boutique the signed-in user owns.
  shops: {
    list: (params) => http(`/shops/${qs(params)}`),
    create: (data) => http("/shops/", { method: "POST", body: data }),
    update: (id, data) => http(`/shops/${id}/`, { method: "PATCH", body: data }),
  },

  // Global reference data (not shop-scoped, no auth). Wilayas power the
  // order form's wilaya <select> and the code→name lookup in the table.
  core: {
    // 69 wilayas. Pass { withCommunes: true } to embed each wilaya's communes
    // in one round-trip (avoids an N+1 when building cascading <select>s).
    wilayas: (q = {}) =>
      http("/wilayas/" + (q.withCommunes ? "?with_communes=1" : ""), { auth: false, shopScoped: false }),
    // ~1705 communes, optionally filtered by wilaya code: communes({ wilaya: 16 })
    communes: (q = {}) =>
      http("/communes/" + (q.wilaya ? `?wilaya=${q.wilaya}` : ""), { auth: false, shopScoped: false }),
  },

  orders: {
    list: (params) => http(`/orders/${qs(params)}`),
    export: (params) => downloadFile(`/orders/export/${qs(params)}`, "commandes.csv"),
    get: (id) => http(`/orders/${id}/`),
    create: (data) => http("/orders/", { method: "POST", body: data }),
    update: (id, data) => http(`/orders/${id}/`, { method: "PATCH", body: data }),
    remove: (id) => http(`/orders/${id}/`, { method: "DELETE" }),
    confirmCall: (id) => http(`/orders/${id}/confirm-call/`, { method: "POST" }),
    ship: (id) => http(`/orders/${id}/ship/`, { method: "POST" }),
  },

  calls: {
    configs: (params) => http(`/calls/configs/${qs(params)}`),
    attempts: (params) => http(`/calls/attempts/${qs(params)}`),
    settings: () => http("/calls/settings"),
    updateSettings: (data) => http("/calls/settings", { method: "PATCH", body: data }),
    followups: (params) => http(`/calls/follow-ups/${qs(params)}`),
    dismissFollowup: (id) => http(`/calls/follow-ups/${id}/`, { method: "DELETE" }),
  },

  shipping: {
    carriers: () => http("/carriers/"),
    shipments: (params) => http(`/shipments/${qs(params)}`),
    shipmentStats: () => http("/shipments/stats/"),
    exportShipments: (params) => downloadFile(`/shipments/export/${qs(params)}`, "expeditions.csv"),
    createShipment: (data) => http("/shipments/", { method: "POST", body: data }),
    updateShipment: (id, data) => http(`/shipments/${id}/`, { method: "PATCH", body: data }),
    // Pull the latest courier status for one shipment on demand.
    refreshShipment: (id) => http(`/shipments/${id}/refresh/`, { method: "POST" }),
    // Supported carriers + the credential fields each needs (drives the UI).
    carrierCatalog: () => http("/carrier-catalog", { auth: false, shopScoped: false }),
    // Per-shop courier credentials (Yalidine, ZR Express, Maystro…) — Settings › Transporteurs.
    carrierAccounts: () => http("/carrier-accounts"),
    saveCarrierAccount: (data) => http("/carrier-accounts", { method: "POST", body: data }),
    deleteCarrierAccount: (code) => http(`/carrier-accounts?carrier_code=${code}`, { method: "DELETE" }),
    testCarrier: (data) => http("/carrier-accounts/test", { method: "POST", body: data }),
    // Carrier reference data (stop-desks) + fee quote (uses the shop's own credentials).
    carrierReference: (code, kind, params) => http(`/carriers/${code}/reference/${kind}${qs(params)}`),
    carrierFees: (code, params) => http(`/carriers/${code}/fees${qs(params)}`),
  },

  finance: {
    cod: () => http("/finance/cod"),
    entries: (params) => http(`/finance/cod-entries/${qs(params)}`),
    remittances: (params) => http(`/finance/remittances/${qs(params)}`),
    recordRemittance: (carrier) => http("/finance/remittances/", { method: "POST", body: { carrier } }),
  },

  billing: {
    plans: () => http("/plans/", { auth: false, shopScoped: false }),
    subscription: () => http("/subscription"),
    usage: () => http("/usage"),
    // Create a Chargily checkout session for a plan -> {checkout_url, checkout_id}.
    // For free/trial plans returns {activated: true} instead.
    checkout: (planCode, urls) =>
      http("/billing/checkout", { method: "POST", body: { plan_code: planCode, ...urls } }),
    // Cancel the active subscription (keeps access until current_period_end).
    cancel: () => http("/billing/cancel", { method: "POST" }),
  },

  intake: {
    sources: () => http("/intake/sources/"),
    createSource: (data) => http("/intake/sources/", { method: "POST", body: data }),
    updateSource: (id, data) => http(`/intake/sources/${id}/`, { method: "PATCH", body: data }),
    deleteSource: (id) => http(`/intake/sources/${id}/`, { method: "DELETE" }),
    regenerateSecret: (id) => http(`/intake/sources/${id}/regenerate-secret/`, { method: "POST" }),
    // Manually trigger a poll of all active Google Sheets sources for this shop.
    // Returns { sources_checked, new_orders, results: [...] }. Used by the
    // "Synchroniser" button on the Orders page so a seller can pull new orders
    // immediately without waiting up to 1 minute for the Celery beat poll.
    pollNow: () => http("/intake/sources/poll-now/", { method: "POST" }),
    review: () => http("/intake/review/"),
    fix: (id, fields) => http(`/intake/review/${id}/fix/`, { method: "POST", body: fields }),
    dismiss: (id) => http(`/intake/review/${id}/dismiss/`, { method: "POST" }),
    dismissAll: () => http("/intake/review/dismiss-all/", { method: "POST" }),
  },

  inventory: {
    locations: () => http("/inventory/locations/"),
    createLocation: (data) => http("/inventory/locations/", { method: "POST", body: data }),
    updateLocation: (id, data) => http(`/inventory/locations/${id}/`, { method: "PATCH", body: data }),
    stock: (params) => http(`/inventory/stock/${qs(params)}`),
    movements: (params) => http(`/inventory/movements/${qs(params)}`),
    adjust: (data) => http("/inventory/stock/adjust", { method: "POST", body: data }),
    transfer: (data) => http("/inventory/stock/transfer", { method: "POST", body: data }),
    setReorder: (data) => http("/inventory/stock/reorder", { method: "POST", body: data }),
    // POS: sellable variants (with barcodes) at a location + record a sale.
    posCatalog: (params) => http(`/pos/catalog${qs(params)}`),
    sales: (params) => http(`/pos/sales/${qs(params)}`),
    sale: (id) => http(`/pos/sales/${id}/`),
    recordSale: (data) => http("/pos/sales/", { method: "POST", body: data }),
    completeSale: (id, data) => http(`/pos/sales/${id}/complete/`, { method: "POST", body: data }),
    refundSale: (id, data) => http(`/pos/sales/${id}/refund/`, { method: "POST", body: data }),
    discardSale: (id) => http(`/pos/sales/${id}/`, { method: "DELETE" }),
    // Cash register / shift management — cash-drawer reconciliation.
    currentRegisterSession: (params) => http(`/pos/register-sessions/current/${qs(params)}`),
    openRegisterSession: (data) => http("/pos/register-sessions/", { method: "POST", body: data }),
    closeRegisterSession: (id, data) => http(`/pos/register-sessions/${id}/close/`, { method: "POST", body: data }),
    // Suppliers / purchase orders / stock-takes.
    suppliers: () => http("/inventory/suppliers/"),
    createSupplier: (data) => http("/inventory/suppliers/", { method: "POST", body: data }),
    updateSupplier: (id, data) => http(`/inventory/suppliers/${id}/`, { method: "PATCH", body: data }),
    purchaseOrders: () => http("/inventory/purchase-orders/"),
    createPurchaseOrder: (data) => http("/inventory/purchase-orders/", { method: "POST", body: data }),
    receivePurchaseOrder: (id, received) => http(`/inventory/purchase-orders/${id}/receive/`, { method: "POST", body: received ? { received } : {} }),
    stockTakes: () => http("/inventory/stock-takes/"),
    createStockTake: (data) => http("/inventory/stock-takes/", { method: "POST", body: data }),
    closeStockTake: (id, counts) => http(`/inventory/stock-takes/${id}/close/`, { method: "POST", body: { counts } }),
  },

  notifications: {
    list: (params) => http(`/notifications${qs(params)}`),
    read: (id) => http(`/notifications/${id}/read`, { method: "POST" }),
    readAll: () => http("/notifications/read-all", { method: "POST" }),
    dismiss: (id) => http(`/notifications/${id}`, { method: "DELETE" }),
    preferences: () => http("/notifications/preferences"),
    updatePreferences: (data) => http("/notifications/preferences", { method: "PATCH", body: data }),
  },

  // WhatsApp messaging module — templates, message history, automations,
  // provider settings, and manual send. Gated behind the `whatsapp` module.
  whatsapp: {
    // Templates — reusable {{variable}} bodies.
    templates: (params) => http(`/whatsapp/templates/${qs(params)}`),
    createTemplate: (data) => http("/whatsapp/templates/", { method: "POST", body: data }),
    updateTemplate: (id, data) => http(`/whatsapp/templates/${id}/`, { method: "PATCH", body: data }),
    removeTemplate: (id) => http(`/whatsapp/templates/${id}/`, { method: "DELETE" }),
    previewTemplate: (id, ctx) => http(`/whatsapp/templates/${id}/preview/`, { method: "POST", body: ctx }),

    // Messages — full history + send a manual message.
    messages: (params) => http(`/whatsapp/messages/${qs(params)}`),
    sendMessage: (data) => http("/whatsapp/messages/send/", { method: "POST", body: data }),

    // Automations — event (order.created…) -> template.
    automations: (params) => http(`/whatsapp/automations/${qs(params)}`),
    createAutomation: (data) => http("/whatsapp/automations/", { method: "POST", body: data }),
    updateAutomation: (id, data) => http(`/whatsapp/automations/${id}/`, { method: "PATCH", body: data }),
    removeAutomation: (id) => http(`/whatsapp/automations/${id}/`, { method: "DELETE" }),

    // Provider settings — Meta/Twilio/360dialog credentials (write-only).
    settings: () => http("/whatsapp/settings"),
    updateSettings: (data) => http("/whatsapp/settings", { method: "PATCH", body: data }),
  },

  // Team management (employee sub-accounts) — owner-only, shop-scoped.
  team: {
    list: () => http("/employees/"),
    create: (data) => http("/employees/", { method: "POST", body: data }),
    update: (id, data) => http(`/employees/${id}/`, { method: "PATCH", body: data }),
    remove: (id) => http(`/employees/${id}/`, { method: "DELETE" }),
  },

  // MagonShift operator platform (staff only — not shop-scoped).
  op: {
    metrics: () => http("/op/metrics", { shopScoped: false }),
    shops: () => http("/op/shops/", { shopScoped: false }),
    shop: (id) => http(`/op/shops/${id}/`, { shopScoped: false }),
    updateShop: (id, data) => http(`/op/shops/${id}/`, { method: "PATCH", body: data, shopScoped: false }),
    updateSubscription: (id, data) => http(`/op/shops/${id}/subscription/`, { method: "PATCH", body: data, shopScoped: false }),
    plans: () => http("/op/plans/", { shopScoped: false }),
    createPlan: (data) => http("/op/plans/", { method: "POST", body: data, shopScoped: false }),
    updatePlan: (id, data) => http(`/op/plans/${id}/`, { method: "PATCH", body: data, shopScoped: false }),
    payments: () => http("/op/payments/", { shopScoped: false }),
    recordPayment: (data) => http("/op/payments/", { method: "POST", body: data, shopScoped: false }),
    impersonate: (id) => http(`/op/shops/${id}/impersonate/`, { method: "POST", shopScoped: false }),
    auditLog: () => http("/op/audit/", { shopScoped: false }),
    leads: () => http("/op/leads/", { shopScoped: false }),
    updateLead: (id, data) => http(`/op/leads/${id}/`, { method: "PATCH", body: data, shopScoped: false }),
    settings: () => http("/op/settings", { shopScoped: false }),
    updateSettings: (data) => http("/op/settings", { method: "PATCH", body: data, shopScoped: false }),
  },
};

// --- Legacy named exports kept for the existing auth pages ----------------
export const login = (email, password) => api.auth.login(email, password);
export const forgotPassword = (email) => api.auth.forgotPassword(email);
export const resetPassword = (token, password) => api.auth.resetPassword(token, password);

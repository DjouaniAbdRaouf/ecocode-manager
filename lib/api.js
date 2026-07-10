// LIVE client — talks to the Django backend. Same interface as lib/mock-client.js
// so UI can import lib/client.js and never care which one is active.
// See the "Frontend Integration Guide" for the full endpoint contract.
import { http, qs, setToken, getToken, setShopId } from "./http";

export const api = {
  auth: {
    async login(email, password) {
      const data = await http("/auth/login", { method: "POST", body: { email, password }, auth: false, shopScoped: false });
      if (data?.access) setToken(data.access);
      if (data?.shops?.[0]) setShopId(data.shops[0].id);
      return data; // { access, refresh, role, shops: [...] }
    },
    async register(payload) {
      // payload: { full_name, email, phone, password, shop_name, wilaya_code, business_type }
      const data = await http("/auth/register", { method: "POST", body: payload, auth: false, shopScoped: false });
      if (data?.access) setToken(data.access);
      if (data?.shops?.[0]) setShopId(data.shops[0].id);
      return data;
    },
    refresh: (refresh) => http("/auth/refresh", { method: "POST", body: { refresh }, auth: false, shopScoped: false }),
    forgotPassword: (email) => http("/auth/forgot-password", { method: "POST", body: { email }, auth: false, shopScoped: false }),
    resetPassword: (token, password) => http("/auth/reset-password", { method: "POST", body: { token, password }, auth: false, shopScoped: false }),
    logout: () => {
      setToken(null);
      localStorage.removeItem("codos_token");
      localStorage.removeItem("codos_refresh");
      localStorage.removeItem("shop_id");
    },
    isAuthed: () => !!getToken(),
    setShop: (id) => setShopId(id),
  },

  products: {
    list: (params) => http(`/products/${qs(params)}`),
    get: (id) => http(`/products/${id}`),
    create: (data) => http("/products/", { method: "POST", body: data }),
    update: (id, data) => http(`/products/${id}`, { method: "PATCH", body: data }),
    remove: (id) => http(`/products/${id}`, { method: "DELETE" }),
    setOptions: (id, options) => http(`/products/${id}/options`, { method: "PATCH", body: { options } }),
    importBulk: (rows) => http("/products/import", { method: "POST", body: { rows } }),
    uploadCallConfig: (id, blob, options = { 1: "confirm", 2: "cancel" }) => {
      const fd = new FormData();
      fd.append("audio_file", blob, `ivr-product-${id}.webm`);
      fd.append("options", JSON.stringify(options));
      return http(`/products/${id}/call-config`, { method: "POST", form: fd });
    },
  },

  customers: { list: (params) => http(`/customers/${qs(params)}`) },

  // Global reference data (not shop-scoped, no auth). Wilayas power the
  // order form's wilaya <select> and the code→name lookup in the table.
  core: {
    wilayas: () => http("/wilayas/", { auth: false, shopScoped: false }),
  },

  orders: {
    list: (params) => http(`/orders/${qs(params)}`),
    get: (id) => http(`/orders/${id}`),
    create: (data) => http("/orders/", { method: "POST", body: data }),
    update: (id, data) => http(`/orders/${id}`, { method: "PATCH", body: data }),
    confirmCall: (id) => http(`/orders/${id}/confirm-call`, { method: "POST" }),
    ship: (id) => http(`/orders/${id}/ship`, { method: "POST" }),
  },

  calls: {
    configs: (params) => http(`/calls/configs/${qs(params)}`),
    attempts: (params) => http(`/calls/attempts/${qs(params)}`),
  },

  shipping: {
    carriers: () => http("/carriers/"),
    shipments: (params) => http(`/shipments/${qs(params)}`),
    createShipment: (data) => http("/shipments/", { method: "POST", body: data }),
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
  },

  intake: {
    sources: () => http("/intake/sources/"),
    createSource: (data) => http("/intake/sources/", { method: "POST", body: data }),
    regenerateSecret: (id) => http(`/intake/sources/${id}/regenerate-secret`, { method: "POST" }),
    review: () => http("/intake/review/"),
    fix: (id, fields) => http(`/intake/review/${id}/fix`, { method: "POST", body: fields }),
  },

  inventory: {
    stock: (params) => http(`/inventory/stock${qs(params)}`),
    movements: (params) => http(`/inventory/movements${qs(params)}`),
    locations: () => http("/inventory/locations"),
    suppliers: () => http("/inventory/suppliers"),
    purchaseOrders: () => http("/inventory/purchase-orders"),
    sales: () => http("/pos/sales"),
    recordSale: (data) => http("/pos/sales", { method: "POST", body: data }),
  },

  notifications: {
    list: (params) => http(`/notifications${qs(params)}`),
    read: (id) => http(`/notifications/${id}/read`, { method: "POST" }),
    readAll: () => http("/notifications/read-all", { method: "POST" }),
    dismiss: (id) => http(`/notifications/${id}`, { method: "DELETE" }),
    preferences: () => http("/notifications/preferences"),
  },

  op: {
    shops: () => http("/op/shops/", { shopScoped: false }),
    plans: () => http("/op/plans/", { shopScoped: false }),
    payments: () => http("/op/payments/", { shopScoped: false }),
    metrics: () => http("/op/metrics", { shopScoped: false }),
  },
};

// --- Legacy named exports kept for the existing auth pages ----------------
export const login = (email, password) => api.auth.login(email, password);
export const forgotPassword = (email) => api.auth.forgotPassword(email);
export const resetPassword = (token, password) => api.auth.resetPassword(token, password);

// MOCK client — identical interface to lib/api.js, but reads/writes the in-memory
// store (lib/store.js) instead of hitting Django. This is what runs by default
// (NEXT_PUBLIC_DATA_SOURCE=mock) and never gets deleted: it powers offline dev,
// Storybook, CI, and demos. Keep its shapes in sync with lib/api.js.
import * as store from "./store";
import { subscription as mockSub, WILAYAS as mockWilayas, CARRIERS as mockCarriers } from "./mock";
import { codEntries, codSummary } from "./finance";
import { stockRows, allVariants } from "./inventory";
import { kpis as statsKpis } from "./stats";

// Base-name grouping for top products (drop " × qty" / " · variant" suffixes).
const baseName = (p) => String(p).split(" × ")[0].split(" · ")[0].trim();

// Compute the /reports/stats shape from the mock store's orders.
function reportsStats(orders) {
  const byDay = {}, byStatus = {}, byWilaya = {}, prodRev = {}, carriers = {};
  orders.forEach((o) => {
    byDay[o.date] = (byDay[o.date] || 0) + 1;
    byStatus[o.status] = (byStatus[o.status] || 0) + 1;
    if (o.wilaya) byWilaya[o.wilaya] = (byWilaya[o.wilaya] || 0) + 1;
    prodRev[baseName(o.product)] = (prodRev[baseName(o.product)] || 0) + (o.total || 0);
    const c = (carriers[o.carrier] = carriers[o.carrier] || { carrier: o.carrier, delivered: 0, transit: 0, lost: 0, total: 0 });
    c.total += 1;
    if (o.status === "delivered") c.delivered += 1;
    else if (["returned", "cancelled"].includes(o.status)) c.lost += 1;
    else c.transit += 1;
  });
  return {
    kpis: statsKpis(orders),
    ordersByDay: Object.keys(byDay).sort().map((d) => ({ date: d, count: byDay[d] })),
    statusBreakdown: Object.entries(byStatus).map(([status, count]) => ({ status, count })),
    topProducts: Object.entries(prodRev).map(([name, revenue]) => ({ name, revenue })).sort((a, b) => b.revenue - a.revenue).slice(0, 5),
    ordersByWilaya: Object.entries(byWilaya).map(([wilaya, count]) => ({ wilaya, count })).sort((a, b) => b.count - a.count).slice(0, 6),
    carrierPerformance: Object.values(carriers).sort((a, b) => b.total - a.total),
  };
}

const ok = (data) => Promise.resolve(data);
const page = (results) => ({ count: results.length, next: null, previous: null, results });
const active = () => store.getActiveState();

// Client-side CSV export for mock mode: build a file from rows and download it,
// mirroring the live downloadFile() behaviour so pages call the same method.
function downloadCsv(filename, headers, rows) {
  const esc = (v) => {
    const s = v == null ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const body = [headers.join(","), ...rows.map((r) => r.map(esc).join(","))].join("\n");
  const blob = new Blob(["﻿" + body], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
  return ok(null);
}

// Shape mock PO / stock-take rows into their live serializer contracts.
const vLabelOf = (f, id) => { const v = allVariants(f.products).find((x) => x.id === id); return v ? (v.name ? `${v.productName} · ${v.name}` : v.productName) : ""; };
const locNameOf = (f, id) => f.inventory.locations.find((l) => l.id === id)?.name || "";
const poShape = (po, f) => ({
  id: po.id, code: po.code, supplier: po.supplierId, supplier_name: f.inventory.suppliers.find((s) => s.id === po.supplierId)?.name || "",
  location: po.locationId, location_name: locNameOf(f, po.locationId), status: po.status, expected_at: po.expectedAt, note: po.note, created_at: po.createdAt,
  lines: (po.lines || []).map((l) => ({ id: l.id, variant: l.variantId, variant_name: vLabelOf(f, l.variantId), qty_ordered: l.qtyOrdered, qty_received: l.qtyReceived, unit_cost: l.unitCost })),
  total: (po.lines || []).reduce((a, l) => a + l.qtyOrdered * l.unitCost, 0),
});
const takeShape = (t, f) => ({
  id: t.id, code: t.code, location: t.locationId, location_name: locNameOf(f, t.locationId), status: t.status, created_at: t.createdAt, closed_at: t.closedAt || null,
  lines: (t.lines || []).map((l) => ({ variant: l.variantId, variant_name: vLabelOf(f, l.variantId), counted: l.counted, system: l.system, delta: l.delta })),
  variances: (t.lines || []).filter((l) => l.delta !== 0).length,
});

// Shape a mock store into the /op/shops serializer contract.
const opShopShape = (s) => (s && {
  id: s.id, name: s.name, slug: s.slug, status: s.status, modules: s.modules, wilaya_code: null,
  phone: s.phone || "", address: s.address || "", created_at: null,
  plan: s.plan, plan_id: null, sub_status: "trialing", trial_ends: null, started_at: null,
  owner: store.getState().user?.email,
  usage: { orders: { used: 0, limit: 50 }, calls: { used: 0, limit: 80 } },
});

// Shape a mock POS sale into the /pos/sales serializer contract.
const saleShape = (s) => (s && {
  id: s.id, code: s.code, location: s.locationId, location_name: "",
  session: s.sessionId ?? null, status: s.status || "completed",
  customer: null, customer_name: s.customerName || "", customer_phone: s.customerPhone || "",
  subtotal: s.subtotal ?? s.total, discount_total: s.discountTotal ?? 0, total: s.total,
  payment: s.payment, cash_amount: s.cashAmount ?? (s.payment === "cash" ? s.total : 0),
  card_amount: s.cardAmount ?? (s.payment === "card" ? s.total : 0),
  amount_tendered: s.amountTendered ?? null,
  change_due: s.amountTendered ? Math.max(0, s.amountTendered - (s.cashAmount ?? s.total)) : 0,
  refunded_total: (s.refunds || []).reduce((a, r) => a + r.amount, 0),
  created_at: s.at,
  lines: (s.lines || []).map((l) => ({
    id: l.id, variant: l.variantId, variant_name: l.name || "", qty: l.qty, unit_price: l.unitPrice,
    discount: l.discount || 0, line_total: Math.max(0, l.qty * l.unitPrice - (l.discount || 0)),
    refunded_qty: l.refundedQty || 0, refundable_qty: l.qty - (l.refundedQty || 0),
  })),
});

// A mock cash-drawer session per location, stashed directly on the active
// shop's state (like _carrierAccounts) rather than modeled in lib/store.js.
const sessionShape = (s) => (s && {
  id: s.id, location: s.locationId, location_name: "", opened_by: s.openedBy || "",
  opening_float: s.openingFloat, opened_at: s.at, closing_count: s.closingCount ?? null,
  expected_cash: s.expectedCash ?? null, closed_at: s.closedAt ?? null, status: s.status,
  cash_sales: s.cashSales ?? 0, card_sales: s.cardSales ?? 0, refunds_total: s.refundsTotal ?? 0,
  sales_count: s.salesCount ?? 0, difference: s.closingCount != null ? s.closingCount - s.expectedCash : null,
});

// Shape mock call rows into the live serializer contracts.
const attemptShape = (a) => ({
  id: a.id, order: null, order_code: a.orderId, customer: a.customer, attempt_no: a.attemptNo,
  result: a.result, digits: a.digit || "", duration_s: a.durationS, cost_da: a.costDa,
  provider: a.provider, recording_url: "", created_at: a.at,
});
const followupShape = (f) => ({
  id: f.id, order: null, order_code: f.orderId, customer: f.customer,
  channel: f.channel, sent_at: f.sentAt, next_call_at: f.nextCallAt,
});
const settingsShape = (s) => ({ retry_count: s.retryCount, retry_wait_min: s.retryWaitMin, followup_template: s.followupTemplate });

// Shape mock intake rows into the live serializer contracts.
const sourceShape = (s) => ({
  id: s.id, type: s.type, name: s.name, is_active: s.active, config: s.config || {}, column_mapping: {},
  endpoint: `/api/v1/in/${s.secretKey}/order`,
  maskedKey: `${s.secretKey.slice(0, 4)}••••••••${s.secretKey.slice(-4)}`,
});
const reviewShape = (r) => ({
  id: r.id, fields: r.fields, problem_text: r.problem, source: r.sourceName, receivedAt: r.receivedAt, resolved_at: null,
});

// Shape a mock store shipment into the /shipments/ serializer contract.
const shipmentShape = (s) => (s && {
  id: s.id, order: null, order_code: s.orderId, customer: s.customer,
  carrier: null, carrier_name: s.carrier, tracking_number: s.tracking,
  status: s.status, cod_amount: s.cod, carrier_fee: s.carrierFee, return_fee: s.returnFee,
  created_at: s.createdAt,
  tracking_events: (s.events || []).map((e) => ({ mapped_status: e.mapped, raw_status: e.raw, happened_at: e.at })),
});

// Shape a mock store into the /shops/ serializer contract (see ShopSerializer).
const shopShape = (s) => ({
  id: s.id, name: s.name, slug: s.slug, brand_color: s.brandColor,
  phone: s.phone || "", wilaya_code: null, address: s.address || "",
  status: s.status, modules: s.modules,
  products_count: s.products.length, orders_count: s.orders.length,
  revenue: s.orders.reduce((a, o) => a + (o.total || 0), 0),
});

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
    me: () => { const u = store.getState().user; return ok({ id: 0, full_name: u.full_name, email: u.email, phone: u.phone, role: u.role }); },
    updateMe: (data) => { store.updateUser(data); const u = store.getState().user; return ok({ id: 0, full_name: u.full_name, email: u.email, phone: u.phone, role: u.role }); },
  },

  products: {
    list: (params) => ok(page(applyParams(active().products, params, ["name", "sku"]))),
    get: (id) => ok(active().products.find((p) => p.id === Number(id))),
    create: (data) => ok(store.addProduct(data)),
    update: (id, data) => { store.updateProduct(Number(id), data); return ok(active().products.find((p) => p.id === Number(id))); },
    setOptions: (id, options) => { store.setProductOptions(Number(id), options); return ok(active().products.find((p) => p.id === Number(id))); },
    updateVariant: (variantId, data) => { const p = active().products.find((x) => (x.variants || []).some((v) => v.id === Number(variantId))); if (p) store.updateVariant(p.id, Number(variantId), data); return ok({ id: Number(variantId), ...data }); },
    importBulk: (rows) => { store.importProducts(rows); return ok({ imported: rows.length }); },
    remove: (id) => { store.removeProducts([Number(id)]); return ok(null); },
    bulkDelete: (payload) => {
      const all = !!payload?.all;
      const ids = payload?.ids || [];
      const n = all ? active().products.length : ids.length;
      store.removeProducts(ids, { all });
      return ok({ deleted: n });
    },
    uploadCallConfig: (id, clipUrl) => { store.setProductClip(Number(id), clipUrl); return ok({ hasCallClip: true }); },
  },

  customers: {
    list: (params) => ok(page(applyParams(active().customers, params, ["name", "phone"]))),
    export: (params) => { const rows = applyParams(active().customers, params, ["name", "phone"]); return downloadCsv("clients.csv", ["Nom", "Téléphone", "Wilaya", "Commune", "Commandes", "Livrées"], rows.map((c) => [c.name, c.phone, c.wilaya, c.commune, c.ordersCount ?? c.orders_count ?? "", c.deliveredCount ?? ""])); },
  },

  dashboard: { summary: () => ok(active().summary) },
  reports: { stats: () => ok(reportsStats(active().orders)) },

  // Seller shop management — mirrors GET/POST/PATCH /shops/, backed by the store.
  shops: {
    list: () => ok(page(store.getState().stores.map(shopShape))),
    create: (data) => ok(shopShape(store.addStore({
      name: data.name, wilaya: data.wilaya, phone: data.phone, address: data.address, brandColor: data.brand_color,
    }))),
    update: (id, data) => {
      store.updateStore(Number(id), {
        name: data.name, phone: data.phone, address: data.address,
        ...(data.wilaya ? { wilaya: data.wilaya } : {}),
        ...(data.brand_color ? { brandColor: data.brand_color } : {}),
      });
      return ok(shopShape(store.getState().stores.find((s) => s.id === Number(id))));
    },
  },

  // Global reference list — mirrors GET /wilayas/ ({ code, name_fr, name_ar }).
  // The live endpoint is unpaginated, so return a bare array (not page()).
  core: {
    wilayas: () => ok(mockWilayas.map((name, i) => ({ code: i + 1, name_fr: name, name_ar: "" }))),
  },

  orders: {
    list: (params) => ok(page(applyParams(active().orders, params, ["id", "customer", "phone", "product"]))),
    export: (params) => { const rows = applyParams(active().orders, params, ["id", "customer", "phone", "product"]); return downloadCsv("commandes.csv", ["Code", "Statut", "Client", "Téléphone", "Produit", "Total", "Transporteur"], rows.map((o) => [o.id, o.status, o.customer, o.phone, o.product, o.total, o.carrierName])); },
    get: (id) => ok(active().orders.find((o) => o.id === id)),
    create: (data) => ok(store.addOrder(data)),
    update: (id, data) => { store.updateOrder(id, data); return ok(active().orders.find((o) => o.id === id)); },
    confirmCall: (id) => ok({ detail: "Appel IVR déclenché (mock).", order: active().orders.find((o) => o.id === id) }),
    ship: (id) => ok(store.shipOrder(id)),
  },

  calls: {
    configs: () => ok(page(active().products.filter((p) => p.clip).map((p) => ({ id: p.id, product: p.id, is_active: true })))),
    attempts: (params) => ok(page(applyParams(active().calls.attempts, params, ["orderId", "customer"]).map(attemptShape))),
    settings: () => ok(settingsShape(active().calls.settings)),
    updateSettings: (data) => { store.updateCallSettings({ retryCount: data.retry_count, retryWaitMin: data.retry_wait_min, followupTemplate: data.followup_template }); return ok(settingsShape(active().calls.settings)); },
    followups: () => ok(page(active().calls.followups.map(followupShape))),
    dismissFollowup: (id) => { store.dismissFollowup(Number(id)); return ok(null); },
  },

  shipping: {
    // Global carrier reference list — shaped like GET /carriers/.
    carriers: () => ok(mockCarriers.map((name, i) => ({ id: i + 1, code: name.toLowerCase().replace(/\s+/g, "_"), name, is_active: true }))),
    shipments: (params) => ok(page(applyParams(active().shipping.shipments, params, ["orderId", "customer", "tracking"]).map(shipmentShape))),
    shipmentStats: () => { const all = active().shipping.shipments.map(shipmentShape); const inT = all.filter((s) => ["created", "in_transit"].includes(s.status)); return ok({ total: all.length, in_transit: inT.length, delivered: all.filter((s) => s.status === "delivered").length, returned_lost: all.filter((s) => ["returned", "lost"].includes(s.status)).length, cod_in_transit: inT.reduce((a, s) => a + Number(s.cod_amount || 0), 0) }); },
    exportShipments: (params) => { const rows = applyParams(active().shipping.shipments, params, ["orderId", "customer", "tracking"]).map(shipmentShape); return downloadCsv("expeditions.csv", ["Commande", "Client", "Transporteur", "N° suivi", "Statut", "COD"], rows.map((s) => [s.order_code, s.customer, s.carrier_name, s.tracking_number, s.status, s.cod_amount])); },
    createShipment: (data) => ok(shipmentShape(store.shipOrder(data.order ?? data.orderId))),
    updateShipment: (id, data) => { store.advanceShipment(Number(id), data.status); return ok(shipmentShape(active().shipping.shipments.find((s) => s.id === Number(id)))); },
    refreshShipment: (id) => ok({ ...shipmentShape(active().shipping.shipments.find((s) => s.id === Number(id))), changed: false }),
    // Supported carriers + credential fields (mirrors the backend registry).
    carrierCatalog: () => ok({ carriers: [
      { code: "yalidine", name: "Yalidine", credential_fields: [{ key: "api_id", label: "API ID", type: "text" }, { key: "api_token", label: "API Token", type: "password" }], docs_url: "https://yalidine.app", supports_labels: true, supports_sync: true, supports_fees: true },
      { code: "zr_express", name: "ZR Express", credential_fields: [{ key: "token", label: "Token", type: "text" }, { key: "key", label: "Clé (Key)", type: "password" }], docs_url: "https://procolis.com", supports_labels: false, supports_sync: true, supports_fees: true },
      { code: "maystro", name: "Maystro Delivery", credential_fields: [{ key: "token", label: "Token API", type: "password" }], docs_url: "https://maystro-delivery.com", supports_labels: true, supports_sync: true, supports_fees: false },
    ] }),
    // Carrier credentials — kept in a tiny in-memory map so the Settings UI works in mock mode.
    carrierAccounts: () => ok(active()._carrierAccounts ?? []),
    saveCarrierAccount: (data) => { const f = active(); const cat = { yalidine: "Yalidine", zr_express: "ZR Express", maystro: "Maystro Delivery" }; const rest = (f._carrierAccounts ?? []).filter((a) => a.carrier_code !== data.carrier_code); const hint = (data.api_id || data.token || "").slice(0, 4) + "…"; const acct = { id: Date.now(), carrier_code: data.carrier_code, carrier_name: cat[data.carrier_code] || data.carrier_code, is_active: true, configured: true, api_id_hint: hint }; f._carrierAccounts = [...rest, acct]; return ok(acct); },
    deleteCarrierAccount: (code) => { const f = active(); f._carrierAccounts = (f._carrierAccounts ?? []).filter((a) => a.carrier_code !== code); return ok(null); },
    testCarrier: (data) => (data.api_id || data.token ? ok({ ok: true, detail: "Connexion réussie." }) : ok({ ok: false, detail: "Identifiants manquants." })),
    carrierReference: (code, kind) => ok({ results: kind === "wilayas" ? [{ id: 16, name: "Alger" }] : [] }),
    carrierFees: () => ok({ deliveryfees: {} }),
  },

  finance: {
    cod: () => { const f = active(); const s = codSummary(codEntries(f.shipping, f.finance)); return ok({ collected: s.collected, pending_at_carrier: s.pending, remitted: s.remitted, returned_loss: s.loss }); },
    // Shaped like CodEntrySerializer. `carrier` doubles as the reconcile key
    // (a numeric id live, the carrier name in mock — the page just passes it back).
    entries: () => { const f = active(); return ok(page(codEntries(f.shipping, f.finance).map((e) => ({ id: e.shipmentId, order_code: e.orderId, customer: e.customer, carrier: e.carrier, carrier_name: e.carrier, expected_amount: e.expected, state: e.state, reference: e.reference })))); },
    remittances: () => ok(page(active().finance.remittances.map((r) => ({ id: r.id, carrier_name: r.carrier, reference: r.reference, amount: r.amount, received_at: r.receivedAt, shipment_count: (r.shipmentIds || []).length })))),
    recordRemittance: (carrier) => ok(store.recordRemittance(carrier)),
  },

  billing: {
    // Shaped like the live billing endpoints (Plan/Subscription/Usage serializers).
    plans: () => ok(mockSub.plans.map((p) => ({ id: p.code, code: p.code, name: p.name, price_da_month: p.price, limits: { orders: p.orders, calls: p.calls, sms: 0 }, modules: [], is_active: true }))),
    subscription: () => {
      const s = active().subscription;
      const cp = mockSub.plans.find((p) => p.name === s.plan) || {};
      return ok({ id: 1, status: "active", started_at: null, current_period_end: s.renewsAt,
        plan: { id: cp.code, code: cp.code, name: s.plan, price_da_month: s.price, limits: { orders: s.usage.orders.limit, calls: s.usage.calls.limit, sms: 0 }, modules: [], is_active: true } });
    },
    usage: () => { const u = active().subscription.usage; return ok({ period: "2026-07", orders_count: u.orders.used, calls_count: u.calls.used, sms_count: 0 }); },
  },

  intake: {
    sources: () => ok(active().intake.sources.map(sourceShape)),
    createSource: (data) => ok(sourceShape(store.addIntakeSource({ type: data.type, name: data.name, gsheetId: data.config?.gsheetId, pollInterval: data.config?.pollInterval }))),
    updateSource: (id, data) => { if ("is_active" in data) store.toggleIntakeSource(Number(id)); return ok(sourceShape(active().intake.sources.find((s) => s.id === Number(id)))); },
    deleteSource: (id) => { store.deleteIntakeSource(Number(id)); return ok(null); },
    regenerateSecret: (id) => { store.rotateSecret(Number(id)); return ok(sourceShape(active().intake.sources.find((s) => s.id === Number(id)))); },
    review: () => ok(active().intake.review.map(reviewShape)),
    fix: (id, fields) => { const v = store.fixReviewItem(Number(id), fields); return ok({ outcome: v.ok ? "clean" : "needs_fix", problem: v.ok ? "" : (Object.values(v.errors || {})[0] || "Champs invalides") }); },
  },

  inventory: {
    stock: (params) => {
      const f = active();
      const loc = Number(params?.location);
      let rows = stockRows(f.inventory, f.products);
      if (loc) rows = rows.filter((r) => r.locationId === loc);
      return ok(page(rows.map((r) => ({
        id: `${r.variantId}-${r.locationId}`, variant_id: r.variantId, sku: r.sku, barcode: "",
        product_name: r.name, variant_name: "", location: r.locationId, location_name: r.location,
        quantity: r.quantity, reserved: r.reserved, reorder_point: r.reorderPoint,
        available: r.available, cost: r.cost, value: r.value,
      }))));
    },
    movements: () => {
      const f = active();
      const vById = Object.fromEntries(allVariants(f.products).map((v) => [v.id, v]));
      const locById = Object.fromEntries(f.inventory.locations.map((l) => [l.id, l]));
      return ok(page(f.inventory.movements.map((m) => { const v = vById[m.variantId] || {}; return {
        id: m.id, sku: v.sku || "", variant_name: v.name || "", product_name: v.productName || "",
        location: m.locationId, location_name: locById[m.locationId]?.name || "", kind: m.kind,
        qty: m.qty, reason: m.reason, ref: m.ref, balance_after: m.balanceAfter, created_at: m.at,
      }; })));
    },
    locations: () => ok(page(active().inventory.locations.map((l) => ({ id: l.id, name: l.name, type: l.type, is_default: l.isDefault, active: l.active })))),
    createLocation: (data) => { store.addLocation({ name: data.name, type: data.type }); return ok({}); },
    updateLocation: (id, data) => { store.toggleLocation(Number(id)); return ok({}); },
    adjust: (data) => { store.adjustStock(Number(data.variant), Number(data.location), Number(data.qty), data.reason); return ok({}); },
    transfer: (data) => { store.transferStock(Number(data.variant), Number(data.from_location), Number(data.to_location), Number(data.qty)); return ok({}); },
    setReorder: (data) => { store.setReorderPoint(Number(data.variant), Number(data.location), Number(data.reorder_point)); return ok({}); },
    // Sellable variants at a location, shaped like GET /pos/catalog (with barcode).
    posCatalog: (params) => {
      const f = active();
      const loc = Number(params?.location);
      const vById = Object.fromEntries(allVariants(f.products).map((v) => [v.id, v]));
      const rows = stockRows(f.inventory, f.products).filter((r) => (!loc || r.locationId === loc) && r.available > 0);
      return ok(rows.map((r) => { const v = vById[r.variantId] || {}; return { variant_id: r.variantId, product_name: v.productName, variant_name: v.name || "", sku: r.sku, barcode: v.barcode || "", price: v.basePrice, available: r.available, location: r.locationId }; }));
    },
    sales: (params) => { let rows = active()._mockSales || []; if (params?.status) rows = rows.filter((s) => s.status === params.status); return ok(page(rows.map(saleShape))); },
    sale: (id) => ok(saleShape((active()._mockSales || []).find((s) => s.id === Number(id)))),
    recordSale: (data) => {
      const f = active();
      const hold = data.status === "held";
      const lines = (data.lines || []).map((l, i) => ({
        id: Date.now() + i, variantId: l.variant || null, name: l.name || "", qty: Number(l.qty),
        unitPrice: Number(l.unit_price), discount: Number(l.discount || 0), refundedQty: 0,
      }));
      if (!hold) {
        // Only completed sales move stock — mirrors the live backend.
        const created = store.recordSale({
          locationId: data.location,
          payment: data.payment || "cash",
          lines: lines.filter((l) => l.variantId).map((l) => ({ variantId: l.variantId, qty: l.qty, unitPrice: l.unitPrice })),
        });
        // recordSale() already pushed a shaped row into inventory.sales; use its id/code but
        // store our richer POS fields in the parallel _mockSales list the rest of this API reads.
        const subtotal = lines.reduce((a, l) => a + l.qty * l.unitPrice, 0);
        const discountTotal = Number(data.discount_total || 0);
        const total = Math.max(0, subtotal - lines.reduce((a, l) => a + l.discount, 0) - discountTotal);
        const cashAmount = data.payment === "card" ? 0 : data.payment === "mixed" ? Number(data.cash_amount || 0) : total;
        const cardAmount = data.payment === "card" ? total : data.payment === "mixed" ? Number(data.card_amount || 0) : 0;
        const sale = {
          id: created.id, code: created.code, locationId: created.locationId, status: "completed",
          lines, subtotal, discountTotal, total, payment: data.payment || "cash",
          cashAmount, cardAmount, amountTendered: data.amount_tendered ? Number(data.amount_tendered) : null,
          customerName: data.customer_name || "", customerPhone: data.customer_phone || "",
          sessionId: f._registerSession?.id ?? null, refunds: [], at: created.at,
        };
        f._mockSales = [sale, ...(f._mockSales || [])];
        return ok(saleShape(sale));
      }
      // Held — no stock movement, just parked for later.
      const subtotal = lines.reduce((a, l) => a + l.qty * l.unitPrice, 0);
      const sale = {
        id: Date.now(), code: `VNT-H${Math.floor(Math.random() * 9000)}`, locationId: Number(data.location),
        status: "held", lines, subtotal, discountTotal: 0, total: subtotal, payment: "cash",
        cashAmount: 0, cardAmount: 0, amountTendered: null, customerName: "", customerPhone: "",
        sessionId: null, refunds: [], at: new Date().toISOString(),
      };
      f._mockSales = [sale, ...(f._mockSales || [])];
      return ok(saleShape(sale));
    },
    completeSale: (id, data) => {
      const f = active();
      const sale = (f._mockSales || []).find((s) => s.id === Number(id));
      if (!sale) return ok(null);
      sale.lines.filter((l) => l.variantId).forEach((l) => { store.adjustStock(l.variantId, sale.locationId, -l.qty, "pos_sale"); });
      sale.status = "completed";
      sale.payment = data.payment || "cash";
      sale.cashAmount = data.payment === "card" ? 0 : Number(data.cash_amount ?? sale.total);
      sale.cardAmount = data.payment === "card" ? sale.total : Number(data.card_amount || 0);
      sale.amountTendered = data.amount_tendered ? Number(data.amount_tendered) : null;
      sale.sessionId = f._registerSession?.id ?? null;
      return ok(saleShape(sale));
    },
    refundSale: (id, data) => {
      const f = active();
      const sale = (f._mockSales || []).find((s) => s.id === Number(id));
      if (!sale) return ok(null);
      const refundLines = [];
      let amount = 0;
      for (const req of data.lines || []) {
        const line = sale.lines.find((l) => l.id === req.sale_line);
        if (!line) continue;
        const qty = Math.min(req.qty, line.qty - line.refundedQty);
        const unitEffective = Math.max(0, line.qty * line.unitPrice - line.discount) / line.qty;
        const lineAmount = Math.round(unitEffective * qty * 100) / 100;
        if (line.variantId) store.adjustStock(line.variantId, sale.locationId, qty, "pos_refund");
        line.refundedQty += qty;
        refundLines.push({ sale_line: line.id, variant_name: line.name, qty, amount: lineAmount });
        amount += lineAmount;
      }
      sale.refunds = [...(sale.refunds || []), { amount, reason: data.reason || "", at: new Date().toISOString() }];
      sale.status = sale.lines.every((l) => l.refundedQty >= l.qty) ? "refunded" : "partial_refund";
      return ok({ refund: { lines: refundLines, amount, reason: data.reason || "" }, sale: saleShape(sale) });
    },
    discardSale: (id) => {
      const f = active();
      const sale = (f._mockSales || []).find((s) => s.id === Number(id));
      if (sale && sale.status !== "held") return Promise.reject({ message: "Seule une vente en attente peut être supprimée." });
      f._mockSales = (f._mockSales || []).filter((s) => s.id !== Number(id));
      return ok(null);
    },
    currentRegisterSession: (params) => {
      const f = active();
      const s = f._registerSession;
      return ok(s && s.locationId === Number(params?.location) && s.status === "open" ? sessionShape(s) : null);
    },
    openRegisterSession: (data) => {
      const f = active();
      if (f._registerSession?.status === "open") return Promise.reject({ message: "Une caisse est déjà ouverte à cet emplacement." });
      f._registerSession = {
        id: Date.now(), locationId: Number(data.location), openedBy: data.opened_by || "",
        openingFloat: Number(data.opening_float || 0), status: "open", at: new Date().toISOString(),
      };
      return ok(sessionShape(f._registerSession));
    },
    closeRegisterSession: (id, data) => {
      const f = active();
      const s = f._registerSession;
      if (!s) return ok(null);
      const sales = (f._mockSales || []).filter((x) => x.sessionId === s.id && x.status !== "held");
      s.cashSales = sales.reduce((a, x) => a + x.cashAmount, 0);
      s.cardSales = sales.reduce((a, x) => a + x.cardAmount, 0);
      s.refundsTotal = sales.reduce((a, x) => a + (x.refunds || []).reduce((b, r) => b + r.amount, 0), 0);
      s.salesCount = sales.length;
      s.closingCount = Number(data.closing_count || 0);
      s.expectedCash = s.openingFloat + s.cashSales - s.refundsTotal;
      s.status = "closed";
      s.closedAt = new Date().toISOString();
      return ok(sessionShape(s));
    },
    suppliers: () => ok(page(active().inventory.suppliers)),
    createSupplier: (data) => ok(store.addSupplier(data)),
    updateSupplier: (id) => { store.toggleSupplier(Number(id)); return ok({}); },
    purchaseOrders: () => { const f = active(); return ok(page((f.inventory.purchaseOrders || []).map((po) => poShape(po, f)))); },
    createPurchaseOrder: (data) => { store.addPurchaseOrder({ supplierId: data.supplier, locationId: data.location, expectedAt: data.expected_at, note: data.note, lines: (data.lines || []).map((l) => ({ variantId: l.variant, qty: l.qty, unitCost: l.unit_cost })) }); return ok({}); },
    receivePurchaseOrder: (id, received) => { store.receivePurchaseOrder(Number(id), received); return ok({}); },
    stockTakes: () => { const f = active(); return ok(page((f.inventory.stockTakes || []).map((t) => takeShape(t, f)))); },
    createStockTake: (data) => { store.addStockTake(data.location); return ok({}); },
    closeStockTake: (id, counts) => { store.closeStockTake(Number(id), counts); return ok({}); },
  },

  notifications: {
    list: (params) => { let n = active().notifications || []; if (params?.unread) n = n.filter((x) => !x.read); return ok(page(n)); },
    read: (id) => { store.markNotificationRead(id); return ok(null); },
    readAll: () => { store.markAllNotificationsRead(); return ok(null); },
    dismiss: (id) => { store.dismissNotification(id); return ok(null); },
    preferences: () => ok(active().notificationPrefs),
    updatePreferences: (data) => ok({ ...active().notificationPrefs, ...data }),
  },

  // Minimal WhatsApp stub so mock mode doesn't crash (prod uses the live client).
  whatsapp: {
    templates: () => ok(page([])),
    createTemplate: (d) => ok({ id: Date.now(), ...d }),
    updateTemplate: (id, d) => ok({ id, ...d }),
    removeTemplate: () => ok(null),
    previewTemplate: (id, ctx) => ok({ body: "Aperçu (mock)" }),
    messages: () => ok(page([])),
    sendMessage: (d) => ok({ id: Date.now(), status: "sent", ...d }),
    automations: () => ok(page([])),
    createAutomation: (d) => ok({ id: Date.now(), ...d }),
    updateAutomation: (id, d) => ok({ id, ...d }),
    removeAutomation: () => ok(null),
    settings: () => ok({ provider: "console", sender_phone: "", require_opt_in: true, is_active: false }),
    updateSettings: (d) => ok({ provider: "console", ...d }),
  },

  // Team management (employee sub-accounts) — in-memory only, enough for the
  // demo/mock mode. The real per-section gating lives in the live backend.
  team: (() => {
    let seq = 1;
    let members = null;
    const seed = () => {
      const u = store.getState().user;
      members = [{
        id: seq++, email: u.email, full_name: u.full_name, phone: u.phone || "",
        job_title: "Propriétaire", role: "owner", permissions: [], is_active: true,
        created_at: new Date().toISOString(),
      }];
    };
    const all = () => { if (!members) seed(); return members; };
    return {
      list: () => ok(page(all())),
      create: (data) => {
        const m = {
          id: seq++, email: data.email, full_name: data.full_name, phone: data.phone || "",
          job_title: data.job_title || "", role: "staff", permissions: data.permissions || [],
          is_active: true, created_at: new Date().toISOString(),
        };
        all().push(m);
        return ok(m);
      },
      update: (id, data) => {
        const m = all().find((x) => x.id === Number(id));
        if (m) Object.assign(m, {
          full_name: data.full_name ?? m.full_name,
          phone: data.phone ?? m.phone,
          job_title: data.job_title ?? m.job_title,
          permissions: data.permissions ?? m.permissions,
        });
        return ok(m);
      },
      remove: (id) => { members = all().filter((x) => x.id !== Number(id)); return ok(null); },
    };
  })(),

  op: {
    metrics: () => { const n = store.getState().stores.length; return ok({ total_shops: n, active_shops: 0, trial_shops: n, suspended_shops: 0, mrr_da: 8400 }); },
    shops: () => ok(store.getState().stores.map(opShopShape)),
    shop: (id) => ok(opShopShape(store.getState().stores.find((s) => s.id === Number(id)))),
    updateShop: (id, data) => { store.updateStore(Number(id), data); return ok(opShopShape(store.getState().stores.find((s) => s.id === Number(id)))); },
    updateSubscription: (id, data) => ok(opShopShape(store.getState().stores.find((s) => s.id === Number(id)))),
    plans: () => ok(mockSub.plans.map((p) => ({ id: p.code, code: p.code, name: p.name, price_da_month: p.price, limits: { orders: p.orders, calls: p.calls, sms: 0 }, modules: [], is_active: true }))),
    createPlan: (data) => ok(data),
    updatePlan: (id, data) => ok(data),
    payments: () => ok([]),
    recordPayment: (data) => ok({ id: 1, shopName: "", amount_da: data.amount_da, provider: data.provider, status: data.status }),
    impersonate: () => { const s = store.getState(); return ok({ access: "mock.jwt", refresh: "mock.refresh", role: "seller", impersonating: s.user?.email, shops: s.stores.map((x) => ({ id: x.id, name: x.name, slug: x.slug, brand_color: x.brandColor, status: x.status, modules: x.modules })) }); },
    auditLog: () => ok(page([])),
    leads: () => ok(page([])),
    updateLead: (id, data) => ok({ id: Number(id), ...data }),
    settings: () => ok({ trial_days: 30, trial_plan_code: "trial", freemium_enabled: true, enforce_quotas: false }),
    updateSettings: (data) => ok({ trial_days: 30, trial_plan_code: "trial", freemium_enabled: true, enforce_quotas: false, ...data }),
  },
};

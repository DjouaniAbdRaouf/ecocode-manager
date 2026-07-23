"use client";
// Multi-store session state. The seller can own several boutiques; switching the
// active store swaps ALL dashboard data (orders, products, customers, KPIs,
// subscription). Seeded from lib/mock.js; in-memory, resets on reload.
// When a backend exists, replace the mutators with the api() calls in lib/api.js.
import { useSyncExternalStore } from "react";
import * as mock from "@/lib/mock";
import { validateIntake, genSecret } from "@/lib/intake";
import { genTracking, genCarrierKey, SHIPMENT_META, SHIPMENT_TO_ORDER } from "@/lib/shipping";
import { genRef } from "@/lib/finance";
import { genCode, buildVariants } from "@/lib/inventory";

const PLANS = mock.subscription.plans;

// A product always has ≥1 variant; simple products get one blank "default".
const defaultVariant = (p) => ({ id: p.id * 10 + 1, sku: p.sku, name: "", attributes: {}, barcode: "", active: true });
// Defaults so every product carries optional image + a purchase cost + options.
const withVariants = (p, variants) => ({ image: null, cost: Math.round((p.price || 0) * 0.55), options: [], ...p, variants: variants || [defaultVariant(p)] });

// Named variants for store 1 (T-shirt has size/color; the rest are single-SKU).
const S1_VARIANTS = {
  1: [
    { id: 11, sku: "TSH-V-L", name: "L · Vert", attributes: { Taille: "L", Couleur: "Vert" }, active: true },
    { id: 12, sku: "TSH-V-M", name: "M · Vert", attributes: { Taille: "M", Couleur: "Vert" }, active: true },
  ],
};
const S1_OPTIONS = { 1: [{ name: "Taille", values: ["L", "M"] }, { name: "Couleur", values: ["Vert"] }] };

// Store 1 — carried from the mock (Trend Fashion, Annaba). Uses both flows.
function seedStore1() {
  return {
    id: 1,
    name: "Trend Fashion",
    slug: "trend-fashion",
    plan: "Basic",
    wilaya: "Annaba",
    phone: "0661 00 11 22",
    address: "Cité El Bouni, Annaba",
    brandColor: "#2D9D78",
    status: "active",
    modules: ["cod", "intake", "calls", "shipping", "finance", "inventory", "pos"],
    products: mock.products.map((p) => withVariants({ clipUrl: null, options: S1_OPTIONS[p.id] || [], ...p }, S1_VARIANTS[p.id])),
    orders: mock.orders.map((o) => ({ ...o })),
    customers: mock.customers.map((c) => ({ ...c })),
    summary: { ...mock.summary },
    subscription: JSON.parse(JSON.stringify(mock.subscription)),
    intake: {
      counts: { clean: 128, junk: 12 },
      sources: [
        { id: 1, type: "hosted_form", name: "Landing T-shirt Nike", secretKey: "hf_9f3a2b7c81", active: true, config: {}, createdAt: "2026-06-12" },
        { id: 2, type: "gsheet", name: "Google Form commandes", secretKey: "gs_4d8e1a09fe", active: true, config: { gsheetId: "1A2b3C4d5E6f7G", pollInterval: 5 }, createdAt: "2026-06-20" },
        { id: 3, type: "webhook", name: "Webhook Shopify", secretKey: "wh_77c0aa12de", active: false, config: {}, createdAt: "2026-06-28" },
      ],
      review: [
        { id: 1, sourceName: "Google Form commandes", problem: "Wilaya introuvable — « Anaba »", receivedAt: "2026-07-04 09:12",
          fields: { name: "Bilal T.", phone: "0661 44 55 66", wilaya: "Anaba", commune: "El Bouni", address: "Rue des Frères Aouati", product: "T-shirt Nike vert", price: 3500, carrier: "Yalidine" },
          payload: { nom: "Bilal T.", tel: "0661445566", wilaya: "Anaba", produit: "T-shirt Nike vert", prix: "3500" } },
        { id: 2, sourceName: "Landing T-shirt Nike", problem: "Téléphone invalide (8 chiffres)", receivedAt: "2026-07-04 08:40",
          fields: { name: "Nadia S.", phone: "0661 44 55", wilaya: "Oran", commune: "Bir El Djir", address: "Cité 200 logts", product: "Casquette NY", price: 1900, carrier: "ZR Express" },
          payload: { name: "Nadia S.", phone: "0661 44 55", wilaya: "Oran", product: "Casquette NY" } },
        { id: 3, sourceName: "Google Form commandes", problem: "Prix manquant", receivedAt: "2026-07-03 19:05",
          fields: { name: "Karim B.", phone: "+213 770 12 34 56", wilaya: "Alger", commune: "Bab Ezzouar", address: "Cité AADL", product: "Montre dorée", price: 0, carrier: "Maystro" },
          payload: { nom: "Karim B.", tel: "+213770123456", wilaya: "Alger", produit: "Montre dorée" } },
      ],
    },
    shipping: {
      accounts: [
        { id: 1, carrier: "Yalidine", active: true, apiKey: "yal_live_3f9a2b" },
        { id: 2, carrier: "ZR Express", active: true, apiKey: "zr_live_7c1d0e" },
        { id: 3, carrier: "Maystro", active: false, apiKey: "may_live_88ba21" },
      ],
      shipments: [
        { id: 1, orderId: "CMD-1040", customer: "Yacine M.", carrier: "Yalidine", tracking: "YAL-48213", status: "in_transit", cod: 4800, carrierFee: 450, returnFee: 0, createdAt: "2026-07-03",
          events: [
            { mapped: "created", raw: "Bordereau généré", at: "2026-07-03 10:12" },
            { mapped: "in_transit", raw: "Pris en charge — hub Alger", at: "2026-07-03 18:40" },
          ] },
        { id: 2, orderId: "CMD-1039", customer: "Lina T.", carrier: "Maystro", tracking: "MAY-11002", status: "delivered", cod: 5400, carrierFee: 500, returnFee: 0, createdAt: "2026-07-02",
          events: [
            { mapped: "created", raw: "Bordereau généré", at: "2026-07-02 09:00" },
            { mapped: "in_transit", raw: "En route vers Oran", at: "2026-07-02 15:20" },
            { mapped: "delivered", raw: "Livré — COD encaissé", at: "2026-07-03 12:05" },
          ] },
        { id: 3, orderId: "CMD-1036", customer: "Meriem D.", carrier: "Yalidine", tracking: "YAL-33991", status: "returned", cod: 6200, carrierFee: 450, returnFee: 300, createdAt: "2026-07-01",
          events: [
            { mapped: "created", raw: "Bordereau généré", at: "2026-07-01 08:30" },
            { mapped: "in_transit", raw: "En route vers Blida", at: "2026-07-01 14:00" },
            { mapped: "returned", raw: "Client injoignable — retour", at: "2026-07-02 16:45" },
          ] },
        { id: 4, orderId: "CMD-1035", customer: "Sofiane H.", carrier: "Maystro", tracking: "MAY-10877", status: "delivered", cod: 4800, carrierFee: 500, returnFee: 0, createdAt: "2026-06-30",
          events: [
            { mapped: "created", raw: "Bordereau généré", at: "2026-06-30 09:10" },
            { mapped: "in_transit", raw: "En route vers Béjaïa", at: "2026-06-30 16:00" },
            { mapped: "delivered", raw: "Livré — COD encaissé", at: "2026-07-01 11:20" },
          ] },
      ],
      // CarrierRemittance batches (payouts already received from carriers).
    },
    finance: {
      remittances: [
        { id: 1, carrier: "Maystro", amount: 4800, reference: "MAY-REM-0723", receivedAt: "2026-07-02", shipmentIds: [4] },
      ],
    },
    calls: {
      settings: {
        retryCount: 2,
        retryWaitMin: 60,
        followupTemplate: "Bonjour {client}, nous avons tenté de vous appeler pour votre commande {commande}. Nous rappelons dans 1h — ou confirmez ici : {lien}",
      },
      attempts: [
        { id: 1, orderId: "CMD-1042", customer: "Ahmed B.", attemptNo: 1, result: "confirmed", digit: "1", durationS: 24, costDa: 15, provider: "Mobilis Voice", at: "2026-07-04 09:32" },
        { id: 2, orderId: "CMD-1038", customer: "Karim Z.", attemptNo: 1, result: "cancelled", digit: "2", durationS: 11, costDa: 14, provider: "Mobilis Voice", at: "2026-07-04 08:05" },
        { id: 3, orderId: "CMD-1037", customer: "Amine R.", attemptNo: 2, result: "no_answer", digit: null, durationS: 0, costDa: 6, provider: "Mobilis Voice", at: "2026-07-03 17:40" },
        { id: 4, orderId: "CMD-1037", customer: "Amine R.", attemptNo: 1, result: "no_answer", digit: null, durationS: 0, costDa: 6, provider: "Mobilis Voice", at: "2026-07-03 16:35" },
        { id: 5, orderId: "CMD-1040", customer: "Yacine M.", attemptNo: 1, result: "confirmed", digit: "1", durationS: 19, costDa: 15, provider: "Mobilis Voice", at: "2026-07-03 10:02" },
        { id: 6, orderId: "CMD-1041", customer: "Sara K.", attemptNo: 1, result: "no_answer", digit: null, durationS: 0, costDa: 6, provider: "Mobilis Voice", at: "2026-07-04 07:20" },
        { id: 7, orderId: "CMD-1039", customer: "Lina T.", attemptNo: 1, result: "confirmed", digit: "1", durationS: 27, costDa: 16, provider: "Mobilis Voice", at: "2026-07-02 11:10" },
        { id: 8, orderId: "CMD-1035", customer: "Sofiane H.", attemptNo: 1, result: "callback", digit: "9", durationS: 15, costDa: 15, provider: "Mobilis Voice", at: "2026-06-30 14:22" },
      ],
      followups: [
        { id: 1, orderId: "CMD-1041", customer: "Sara K.", channel: "sms", sentAt: "2026-07-04 07:21", nextCallAt: "2026-07-04 08:21" },
        { id: 2, orderId: "CMD-1037", customer: "Amine R.", channel: "whatsapp", sentAt: "2026-07-03 17:41", nextCallAt: "2026-07-03 18:41" },
      ],
    },
    inventory: {
      locations: [
        { id: 1, name: "Boutique Centre", type: "store", isDefault: true, active: true },
        { id: 2, name: "Dépôt Oran", type: "warehouse", isDefault: false, active: true },
      ],
      stock: [
        { variantId: 11, locationId: 1, quantity: 12, reserved: 2, reorderPoint: 5 },
        { variantId: 11, locationId: 2, quantity: 20, reserved: 0, reorderPoint: 5 },
        { variantId: 12, locationId: 1, quantity: 4, reserved: 0, reorderPoint: 5 },
        { variantId: 21, locationId: 1, quantity: 11, reserved: 0, reorderPoint: 4 },
        { variantId: 31, locationId: 1, quantity: 27, reserved: 0, reorderPoint: 10 },
        { variantId: 41, locationId: 1, quantity: 0, reserved: 0, reorderPoint: 3 },
        { variantId: 51, locationId: 1, quantity: 65, reserved: 0, reorderPoint: 20 },
      ],
      movements: [
        { id: 1, variantId: 51, locationId: 1, kind: "in", qty: 65, reason: "purchase", ref: "PO-0900", balanceAfter: 65, at: "2026-06-20 10:00" },
        { id: 2, variantId: 31, locationId: 1, kind: "in", qty: 30, reason: "purchase", ref: "PO-0901", balanceAfter: 30, at: "2026-06-22 09:00" },
        { id: 3, variantId: 31, locationId: 1, kind: "out", qty: -3, reason: "order_ship", ref: "CMD-1040", balanceAfter: 27, at: "2026-07-03 11:00" },
        { id: 4, variantId: 11, locationId: 1, kind: "adjust", qty: -1, reason: "stocktake", ref: "ST-0900", balanceAfter: 12, at: "2026-06-30 18:00" },
      ],
      suppliers: [
        { id: 1, name: "Grossiste Textile DZ", phone: "0661 90 00 11", email: "contact@textiledz.com", terms: "Net 30", active: true },
        { id: 2, name: "Access Import", phone: "0770 12 00 33", email: "", terms: "Comptant", active: true },
      ],
      purchaseOrders: [
        { id: 1, code: "PO-1001", supplierId: 1, locationId: 1, status: "ordered", expectedAt: "2026-07-10", note: "Réassort t-shirts", createdAt: "2026-07-03",
          lines: [
            { id: 1, variantId: 11, qtyOrdered: 30, qtyReceived: 0, unitCost: 1800 },
            { id: 2, variantId: 12, qtyOrdered: 30, qtyReceived: 0, unitCost: 1800 },
          ] },
      ],
      stockTakes: [],
      sales: [],
    },
    notifications: [
      { id: 7, category: "order", title: "Nouvelle commande CMD-1042", body: "Ahmed B. · T-shirt Nike vert · 3 500 DA", href: "/orders", at: "2026-07-06 09:32", read: false },
      { id: 6, category: "call", title: "Commande confirmée par IVR", body: "CMD-1042 — le client a pressé 1", href: "/calls", at: "2026-07-06 09:33", read: false },
      { id: 5, category: "inventory", title: "Stock bas : T-shirt M · Vert", body: "4 restants (seuil 5) à Boutique Centre", href: "/inventory", at: "2026-07-05 18:10", read: false },
      { id: 4, category: "shipping", title: "Colis livré CMD-1039", body: "Maystro — COD encaissé", href: "/shipping", at: "2026-07-05 12:05", read: true },
      { id: 3, category: "finance", title: "Versement reçu — Maystro", body: "4 800 DA · réf MAY-REM-0723", href: "/finance", at: "2026-07-04 10:00", read: true },
      { id: 2, category: "intake", title: "3 commandes à corriger", body: "Wilaya / téléphone à vérifier", href: "/intake", at: "2026-07-04 09:12", read: true },
      { id: 1, category: "billing", title: "Consommation à 62 % ce mois", body: "618 / 1500 appels IVR", href: "/subscription", at: "2026-07-03 08:00", read: true },
    ],
    notificationPrefs: {
      channels: { inApp: true, email: true, sms: false },
      categories: { order: true, intake: true, call: true, shipping: true, finance: true, inventory: true, billing: true },
    },
  };
}

// Store 2 — a second boutique so switching is visibly different.
function seedStore2() {
  return {
    id: 2,
    name: "Souk Électro",
    slug: "souk-electro",
    plan: "Premium",
    wilaya: "Oran",
    phone: "0770 33 44 55",
    address: "Bd Millénium, Oran",
    brandColor: "#2563A8",
    status: "active",
    modules: ["cod", "intake", "calls", "shipping", "finance"],   // COD only — no inventory (demonstrates gating)
    products: [
      { id: 1, name: "Écouteurs sans fil X3", sku: "ECO-X3-01", price: 4200, stock: 58, clip: true, clipUrl: null, active: true },
      { id: 2, name: "Chargeur rapide 65W", sku: "CHG-65-02", price: 2900, stock: 33, clip: false, clipUrl: null, active: true },
      { id: 3, name: "Coque iPhone 15", sku: "COQ-15-03", price: 1500, stock: 120, clip: false, clipUrl: null, active: true },
      { id: 4, name: "Montre connectée S8", sku: "MNT-S8-04", price: 8900, stock: 7, clip: true, clipUrl: null, active: true },
      { id: 5, name: "Power bank 20000mAh", sku: "PWB-20-05", price: 3600, stock: 0, clip: false, clipUrl: null, active: false },
    ].map((p) => withVariants(p)),
    orders: [
      { id: "CMD-2087", customer: "Nassim F.", phone: "0771 20 30 40", product: "Écouteurs sans fil X3", wilaya: "Oran", total: 4200, carrier: "ZR Express", status: "confirmed", date: "2026-07-04" },
      { id: "CMD-2086", customer: "Imane B.", phone: "0660 11 22 33", product: "Montre connectée S8", wilaya: "Tlemcen", total: 8900, carrier: "Yalidine", status: "to_confirm", date: "2026-07-04" },
      { id: "CMD-2085", customer: "Riad K.", phone: "0555 66 77 88", product: "Chargeur rapide 65W × 2", wilaya: "Oran", total: 5800, carrier: "Maystro", status: "shipped", date: "2026-07-03" },
      { id: "CMD-2084", customer: "Selma A.", phone: "0778 90 12 34", product: "Coque iPhone 15", wilaya: "Alger", total: 1500, carrier: "Yalidine", status: "delivered", date: "2026-07-02" },
      { id: "CMD-2083", customer: "Walid H.", phone: "0661 45 67 89", product: "Power bank 20000mAh", wilaya: "Béjaïa", total: 3600, carrier: "ZR Express", status: "returned", date: "2026-07-01" },
    ],
    customers: [
      { id: 1, name: "Nassim F.", phone: "0771 20 30 40", wilaya: "Oran", orders: 9, refused: 0, last: "2026-07-04" },
      { id: 2, name: "Imane B.", phone: "0660 11 22 33", wilaya: "Tlemcen", orders: 3, refused: 0, last: "2026-07-04" },
      { id: 3, name: "Walid H.", phone: "0661 45 67 89", wilaya: "Béjaïa", orders: 5, refused: 2, last: "2026-07-01" },
      { id: 4, name: "Selma A.", phone: "0778 90 12 34", wilaya: "Alger", orders: 2, refused: 0, last: "2026-07-02" },
    ],
    summary: { ordersToday: 51, confirmationRate: 78, returnRate: 9, codPending: 812400, codCollected: 2145900, codLost: 41300 },
    subscription: {
      plan: "Premium", price: 5900, renewsAt: "2026-08-01",
      usage: { orders: { used: 1876, limit: 5000 }, calls: { used: 2410, limit: 8000 } },
      plans: PLANS,
    },
    intake: {
      counts: { clean: 341, junk: 27 },
      sources: [
        { id: 1, type: "api", name: "App mobile (REST)", secretKey: "api_2b91ff03ac", active: true, config: {}, createdAt: "2026-05-30" },
        { id: 2, type: "gsheet", name: "Feuille grossistes", secretKey: "gs_88ac0192bd", active: true, config: { gsheetId: "9Z8y7X6w5V", pollInterval: 10 }, createdAt: "2026-06-15" },
      ],
      review: [
        { id: 1, sourceName: "Feuille grossistes", problem: "Téléphone invalide (préfixe 04)", receivedAt: "2026-07-04 11:20",
          fields: { name: "Yacine D.", phone: "0412 33 44 55", wilaya: "Oran", commune: "Es Sénia", address: "Zone industrielle", product: "Écouteurs sans fil X3", price: 4200, carrier: "ZR Express" },
          payload: { nom: "Yacine D.", tel: "041233445 5", wilaya: "Oran", produit: "Écouteurs sans fil X3" } },
        { id: 2, sourceName: "App mobile (REST)", problem: "Wilaya introuvable — « Tlemsen »", receivedAt: "2026-07-04 10:02",
          fields: { name: "Hana M.", phone: "0778 22 11 00", wilaya: "Tlemsen", commune: "", address: "Centre-ville", product: "Chargeur rapide 65W", price: 2900, carrier: "Yalidine" },
          payload: { name: "Hana M.", phone: "0778221100", wilaya: "Tlemsen", product: "Chargeur rapide 65W" } },
      ],
    },
    shipping: {
      accounts: [
        { id: 1, carrier: "ZR Express", active: true, apiKey: "zr_live_a10f22" },
        { id: 2, carrier: "Yalidine", active: true, apiKey: "yal_live_bb3901" },
      ],
      shipments: [
        { id: 1, orderId: "CMD-2085", customer: "Riad K.", carrier: "Maystro", tracking: "MAY-70223", status: "in_transit", cod: 5800, carrierFee: 500, returnFee: 0, createdAt: "2026-07-03",
          events: [
            { mapped: "created", raw: "Bordereau généré", at: "2026-07-03 11:00" },
            { mapped: "in_transit", raw: "Pris en charge — hub Oran", at: "2026-07-03 17:10" },
          ] },
        { id: 2, orderId: "CMD-2084", customer: "Selma A.", carrier: "Yalidine", tracking: "YAL-55870", status: "delivered", cod: 1500, carrierFee: 400, returnFee: 0, createdAt: "2026-07-02",
          events: [
            { mapped: "created", raw: "Bordereau généré", at: "2026-07-02 08:15" },
            { mapped: "in_transit", raw: "En route vers Alger", at: "2026-07-02 13:40" },
            { mapped: "delivered", raw: "Livré — COD encaissé", at: "2026-07-03 10:30" },
          ] },
      ],
    },
    finance: { remittances: [] },
    calls: {
      settings: {
        retryCount: 3,
        retryWaitMin: 45,
        followupTemplate: "Salam {client}, on a essayé de vous joindre pour {commande}. On rappelle bientôt — confirmez ici : {lien}",
      },
      attempts: [
        { id: 1, orderId: "CMD-2087", customer: "Nassim F.", attemptNo: 1, result: "confirmed", digit: "1", durationS: 21, costDa: 15, provider: "Ooredoo Voice", at: "2026-07-04 10:14" },
        { id: 2, orderId: "CMD-2086", customer: "Imane B.", attemptNo: 1, result: "no_answer", digit: null, durationS: 0, costDa: 6, provider: "Ooredoo Voice", at: "2026-07-04 09:50" },
        { id: 3, orderId: "CMD-2085", customer: "Riad K.", attemptNo: 1, result: "confirmed", digit: "1", durationS: 18, costDa: 15, provider: "Ooredoo Voice", at: "2026-07-03 12:30" },
        { id: 4, orderId: "CMD-2083", customer: "Walid H.", attemptNo: 1, result: "cancelled", digit: "2", durationS: 9, costDa: 14, provider: "Ooredoo Voice", at: "2026-07-01 16:05" },
      ],
      followups: [
        { id: 1, orderId: "CMD-2086", customer: "Imane B.", channel: "sms", sentAt: "2026-07-04 09:51", nextCallAt: "2026-07-04 10:36" },
      ],
    },
    inventory: {
      locations: [{ id: 1, name: "Magasin Oran", type: "store", isDefault: true, active: true }],
      stock: [], movements: [], suppliers: [], purchaseOrders: [], stockTakes: [], sales: [],
    },
    notifications: [
      { id: 3, category: "order", title: "Nouvelle commande CMD-2087", body: "Nassim F. · Écouteurs sans fil X3", href: "/orders", at: "2026-07-06 10:14", read: false },
      { id: 2, category: "call", title: "Sans réponse — relance envoyée", body: "CMD-2086 · SMS de courtoisie", href: "/calls", at: "2026-07-06 09:51", read: false },
      { id: 1, category: "shipping", title: "Retour CMD-2083", body: "ZR Express — frais de retour", href: "/shipping", at: "2026-07-05 16:00", read: true },
    ],
    notificationPrefs: {
      channels: { inApp: true, email: false, sms: false },
      categories: { order: true, intake: true, call: true, shipping: true, finance: true, inventory: true, billing: true },
    },
  };
}

let state = {
  activeStoreId: 1,
  user: { full_name: "Sofiane Meziane", email: "contact@ccieurope.org", phone: "0661 00 11 22", role: "seller" },
  stores: [seedStore1(), seedStore2()],
};

const listeners = new Set();
function setState(next) {
  state = next;
  listeners.forEach((l) => l());
}
function subscribe(l) {
  listeners.add(l);
  return () => listeners.delete(l);
}
function getSnapshot() {
  return state;
}

export function useStore() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

// Non-hook accessors — used by the mock client (lib/mock-client.js) to read the
// same in-memory data outside React.
export function getState() { return state; }
export function getActiveState() { return state.stores.find((s) => s.id === state.activeStoreId) || state.stores[0]; }
export function useActiveStore() {
  const s = useStore();
  return s.stores.find((x) => x.id === s.activeStoreId) || s.stores[0];
}

const nextId = (rows) => (rows.length ? Math.max(...rows.map((r) => Number(r.id) || 0)) + 1 : 1);

// Update the currently active store in place.
function patchActive(fn) {
  setState({
    ...state,
    stores: state.stores.map((st) => (st.id === state.activeStoreId ? fn(st) : st)),
  });
}

// ---- Stores -------------------------------------------------------------
export function switchStore(id) {
  if (state.stores.some((s) => s.id === id)) setState({ ...state, activeStoreId: id });
}

export function addStore(data) {
  const id = nextId(state.stores);
  const store = {
    id,
    name: data.name.trim(),
    slug: (data.name || "boutique").trim().toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, ""),
    plan: "Essai",
    wilaya: data.wilaya || mock.WILAYAS[0],
    phone: (data.phone || "").trim(),
    address: (data.address || "").trim(),
    brandColor: data.brandColor || "#2D9D78",
    status: "trial",
    products: [],
    orders: [],
    customers: [],
    summary: { ordersToday: 0, confirmationRate: 0, returnRate: 0, codPending: 0, codCollected: 0, codLost: 0 },
    subscription: {
      plan: "Essai", price: 0, renewsAt: "—",
      usage: { orders: { used: 0, limit: 50 }, calls: { used: 0, limit: 80 } },
      plans: PLANS,
    },
    modules: data.modules || ["cod", "intake", "calls", "shipping", "finance"],
    intake: { counts: { clean: 0, junk: 0 }, sources: [], review: [] },
    shipping: { accounts: [], shipments: [] },
    finance: { remittances: [] },
    calls: {
      settings: { retryCount: 2, retryWaitMin: 60, followupTemplate: "Bonjour {client}, nous rappelons dans 1h pour {commande}. Confirmez : {lien}" },
      attempts: [], followups: [],
    },
    inventory: {
      locations: [{ id: 1, name: "Emplacement principal", type: "store", isDefault: true, active: true }],
      stock: [], movements: [], suppliers: [], purchaseOrders: [], stockTakes: [], sales: [],
    },
    notifications: [],
    notificationPrefs: {
      channels: { inApp: true, email: true, sms: false },
      categories: { order: true, intake: true, call: true, shipping: true, finance: true, inventory: true, billing: true },
    },
  };
  setState({ ...state, stores: [...state.stores, store], activeStoreId: id });
  return store;
}

export function updateStore(id, patch) {
  setState({ ...state, stores: state.stores.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
}

export function updateUser(patch) {
  setState({ ...state, user: { ...state.user, ...patch } });
}

// ---- Products (active store) -------------------------------------------
export function addProduct(data) {
  let created;
  patchActive((st) => {
    const id = nextId(st.products);
    created = {
      id,
      name: data.name.trim(),
      sku: data.sku.trim(),
      price: Number(data.price) || 0,
      cost: Number(data.cost) || 0,
      stock: Number(data.stock) || 0,
      active: data.active ?? true,
      image: data.image || null,        // optional
      clip: false,
      clipUrl: null,
      variants: [{ id: id * 10 + 1, sku: data.sku.trim(), name: "", attributes: {}, barcode: "", active: true }],
    };
    return { ...st, products: [created, ...st.products] };
  });
  return created;
}

export function updateProduct(id, patch) {
  patchActive((st) => ({
    ...st,
    products: st.products.map((p) => (p.id === id ? { ...p, ...patch } : p)),
  }));
}

export function removeProducts(ids, { all = false } = {}) {
  const set = new Set((ids || []).map(Number));
  patchActive((st) => ({
    ...st,
    products: all ? [] : st.products.filter((p) => !set.has(Number(p.id))),
  }));
}

export function toggleProduct(id) {
  patchActive((st) => ({
    ...st,
    products: st.products.map((p) => (p.id === id ? { ...p, active: !p.active } : p)),
  }));
}

export function setProductClip(id, clipUrl) {
  updateProduct(id, { clip: true, clipUrl });
}
export function clearProductClip(id) {
  updateProduct(id, { clip: false, clipUrl: null });
}

// ---- Orders (active store) ---------------------------------------------
export function addOrder(data) {
  let created;
  patchActive((st) => {
    const base = 1000 + st.id * 1000;
    const num = base + st.orders.length + 42;
    created = {
      id: "CMD-" + num,
      customer: data.customer.trim(),
      phone: data.phone.trim(),
      product: data.product,
      wilaya: data.wilaya,
      total: Number(data.total) || 0,
      carrier: data.carrier,
      status: data.status || "to_confirm",
      date: data.date || new Date().toISOString().slice(0, 10),
    };
    return withNotif({ ...st, orders: [created, ...st.orders] },
      { category: "order", title: `Nouvelle commande ${created.id}`, body: `${created.customer} · ${created.product}`, href: "/orders" });
  });
  return created;
}

export function updateOrder(id, patch) {
  patchActive((st) => ({
    ...st,
    orders: st.orders.map((o) => (o.id === id ? { ...o, ...patch } : o)),
  }));
}

// ---- Intake (active store) ---------------------------------------------
export function addIntakeSource(data) {
  let created;
  patchActive((st) => {
    created = {
      id: nextId(st.intake.sources),
      type: data.type,
      name: data.name.trim(),
      secretKey: genSecret(data.type),
      active: true,
      config: data.type === "gsheet" ? { gsheetId: (data.gsheetId || "").trim(), pollInterval: Number(data.pollInterval) || 5 } : {},
      createdAt: new Date().toISOString().slice(0, 10),
    };
    return { ...st, intake: { ...st.intake, sources: [...st.intake.sources, created] } };
  });
  return created;
}

export function rotateSecret(id) {
  patchActive((st) => ({
    ...st,
    intake: {
      ...st.intake,
      sources: st.intake.sources.map((s) => (s.id === id ? { ...s, secretKey: genSecret(s.type) } : s)),
    },
  }));
}

export function toggleIntakeSource(id) {
  patchActive((st) => ({
    ...st,
    intake: {
      ...st.intake,
      sources: st.intake.sources.map((s) => (s.id === id ? { ...s, active: !s.active } : s)),
    },
  }));
}

export function deleteIntakeSource(id) {
  patchActive((st) => ({
    ...st,
    intake: { ...st.intake, sources: st.intake.sources.filter((s) => s.id !== id) },
  }));
}

// "Fix in one tap": validate the edited fields; on success create the Order,
// drop the review item, and bump the clean counter. Returns the validation.
export function fixReviewItem(id, fields) {
  const v = validateIntake(fields);
  if (!v.ok) return v;
  patchActive((st) => {
    const num = 1000 + st.id * 1000 + st.orders.length + 42;
    const n = v.normalized;
    const order = {
      id: "CMD-" + num,
      customer: n.name.trim(),
      phone: n.phone,
      product: n.product,
      wilaya: n.wilaya,
      total: n.price,
      carrier: n.carrier || mock.CARRIERS[0],
      status: "to_confirm",
      date: new Date().toISOString().slice(0, 10),
    };
    return withNotif({
      ...st,
      orders: [order, ...st.orders],
      intake: {
        ...st.intake,
        review: st.intake.review.filter((r) => r.id !== id),
        counts: { ...st.intake.counts, clean: st.intake.counts.clean + 1 },
      },
    }, { category: "intake", title: `Commande créée depuis l'intake`, body: `${order.id} · ${order.customer}`, href: "/orders" });
  });
  return v;
}

export function dismissReviewItem(id) {
  patchActive((st) => ({
    ...st,
    intake: {
      ...st.intake,
      review: st.intake.review.filter((r) => r.id !== id),
      counts: { ...st.intake.counts, junk: st.intake.counts.junk + 1 },
    },
  }));
}

// ---- Shipping (active store) -------------------------------------------
const nowStamp = () => new Date().toISOString().slice(0, 16).replace("T", " ");

// The /ship action: turn a confirmed order into a shipment + set it "shipped".
export function shipOrder(orderId) {
  let created;
  patchActive((st) => {
    const order = st.orders.find((o) => o.id === orderId);
    if (!order) return st;
    created = {
      id: nextId(st.shipping.shipments),
      orderId,
      customer: order.customer,
      carrier: order.carrier,
      tracking: genTracking(order.carrier),
      status: "created",
      cod: order.total,
      carrierFee: 450,
      returnFee: 0,
      createdAt: new Date().toISOString().slice(0, 10),
      events: [{ mapped: "created", raw: "Bordereau généré", at: nowStamp() }],
    };
    return {
      ...st,
      orders: st.orders.map((o) => (o.id === orderId ? { ...o, status: "shipped" } : o)),
      shipping: { ...st.shipping, shipments: [created, ...st.shipping.shipments] },
    };
  });
  return created;
}

// Simulate a carrier tracking-sync event; keeps the linked order status in sync.
export function advanceShipment(id, mapped) {
  patchActive((st) => {
    const ship = st.shipping.shipments.find((s) => s.id === id);
    if (!ship) return st;
    const orderStatus = SHIPMENT_TO_ORDER[mapped];
    const next = {
      ...st,
      orders: orderStatus
        ? st.orders.map((o) => (o.id === ship.orderId ? { ...o, status: orderStatus } : o))
        : st.orders,
      shipping: {
        ...st.shipping,
        shipments: st.shipping.shipments.map((s) =>
          s.id === id
            ? {
                ...s,
                status: mapped,
                returnFee: mapped === "returned" ? s.returnFee || 300 : s.returnFee,
                events: [...s.events, { mapped, raw: SHIPMENT_META[mapped].label, at: nowStamp() }],
              }
            : s
        ),
      },
    };
    if (mapped === "delivered") return withNotif(next, { category: "shipping", title: `Colis livré ${ship.orderId}`, body: `${ship.carrier} — COD à encaisser`, href: "/finance" });
    if (mapped === "returned" || mapped === "lost") return withNotif(next, { category: "shipping", title: `Retour ${ship.orderId}`, body: `${ship.carrier} — frais de retour`, href: "/shipping" });
    return next;
  });
}

export function addCarrierAccount(carrier) {
  patchActive((st) => {
    if (st.shipping.accounts.some((a) => a.carrier === carrier)) return st;
    return {
      ...st,
      shipping: {
        ...st.shipping,
        accounts: [...st.shipping.accounts, { id: nextId(st.shipping.accounts), carrier, active: true, apiKey: genCarrierKey(carrier) }],
      },
    };
  });
}

export function toggleCarrierAccount(id) {
  patchActive((st) => ({
    ...st,
    shipping: {
      ...st.shipping,
      accounts: st.shipping.accounts.map((a) => (a.id === id ? { ...a, active: !a.active } : a)),
    },
  }));
}

export function removeCarrierAccount(id) {
  patchActive((st) => ({
    ...st,
    shipping: { ...st.shipping, accounts: st.shipping.accounts.filter((a) => a.id !== id) },
  }));
}

// ---- Finance / COD (active store) --------------------------------------
// Reconcile: bundle every delivered-but-unremitted COD for one carrier into a
// new CarrierRemittance, which flips those CodEntries from collected → remitted.
export function recordRemittance(carrier) {
  let created;
  patchActive((st) => {
    const remittedSet = new Set(st.finance.remittances.flatMap((r) => r.shipmentIds));
    const collected = st.shipping.shipments.filter(
      (s) => s.carrier === carrier && s.status === "delivered" && !remittedSet.has(s.id)
    );
    if (!collected.length) return st;
    created = {
      id: nextId(st.finance.remittances),
      carrier,
      amount: collected.reduce((a, s) => a + s.cod, 0),
      reference: genRef(carrier),
      receivedAt: new Date().toISOString().slice(0, 10),
      shipmentIds: collected.map((s) => s.id),
    };
    return withNotif({ ...st, finance: { ...st.finance, remittances: [created, ...st.finance.remittances] } },
      { category: "finance", title: `Versement reçu — ${carrier}`, body: `${mock.fmtDA(created.amount)} · réf ${created.reference}`, href: "/finance" });
  });
  return created;
}

// ---- Calls / IVR (active store) ----------------------------------------
export function updateCallSettings(patch) {
  patchActive((st) => ({ ...st, calls: { ...st.calls, settings: { ...st.calls.settings, ...patch } } }));
}

// "Rappeler maintenant" on a follow-up: simulate a dial where the customer
// answers and presses 1 → new CallAttempt (confirmed), order confirmed, drop FU.
export function recallNow(followupId) {
  patchActive((st) => {
    const fu = st.calls.followups.find((f) => f.id === followupId);
    if (!fu) return st;
    const prev = st.calls.attempts.filter((a) => a.orderId === fu.orderId).length;
    const attempt = {
      id: nextId(st.calls.attempts),
      orderId: fu.orderId,
      customer: fu.customer,
      attemptNo: prev + 1,
      result: "confirmed",
      digit: "1",
      durationS: 22,
      costDa: 15,
      provider: st.calls.attempts[0]?.provider || "Voice",
      at: nowStamp(),
    };
    return {
      ...st,
      orders: st.orders.map((o) => (o.id === fu.orderId ? { ...o, status: "confirmed" } : o)),
      calls: {
        ...st.calls,
        attempts: [attempt, ...st.calls.attempts],
        followups: st.calls.followups.filter((f) => f.id !== followupId),
      },
    };
  });
}

export function dismissFollowup(id) {
  patchActive((st) => ({ ...st, calls: { ...st.calls, followups: st.calls.followups.filter((f) => f.id !== id) } }));
}

// ---- Modules (active store) --------------------------------------------
export function toggleModule(id, moduleKey) {
  setState({
    ...state,
    stores: state.stores.map((s) => {
      if (s.id !== id) return s;
      const has = (s.modules || []).includes(moduleKey);
      return { ...s, modules: has ? s.modules.filter((m) => m !== moduleKey) : [...s.modules, moduleKey] };
    }),
  });
}

// ---- Variants (active store) -------------------------------------------
const allVariantIds = (st) => st.products.flatMap((p) => (p.variants || []).map((v) => v.id));

export function addVariant(productId, data) {
  patchActive((st) => ({
    ...st,
    products: st.products.map((p) => {
      if (p.id !== productId) return p;
      const id = (allVariantIds(st).length ? Math.max(...allVariantIds(st)) : 0) + 1;
      const v = { id, sku: data.sku.trim(), name: (data.name || "").trim(), attributes: data.attributes || {}, barcode: (data.barcode || "").trim(), active: true };
      return { ...p, has_variants: true, variants: [...(p.variants || []), v] };
    }),
  }));
}

// Dynamic variants: set a product's options → regenerate the variant matrix
// (cartesian product), preserving surviving combinations, dropping removed ones.
export function setProductOptions(productId, options) {
  patchActive((st) => {
    const p = st.products.find((x) => x.id === productId);
    if (!p) return st;
    const startId = (allVariantIds(st).length ? Math.max(...allVariantIds(st)) : 0) + 1;
    const variants = buildVariants(p.sku, options, p.variants, startId);
    const keep = new Set(variants.map((v) => v.id));
    const removed = (p.variants || []).map((v) => v.id).filter((id) => !keep.has(id));
    const hasOpts = options.some((o) => o.name.trim() && o.values.length);
    return {
      ...st,
      products: st.products.map((x) => (x.id === productId ? { ...x, options, has_variants: hasOpts, variants } : x)),
      inventory: st.inventory
        ? { ...st.inventory, stock: st.inventory.stock.filter((s) => !removed.includes(s.variantId)) }
        : st.inventory,
    };
  });
}

export function updateVariant(productId, variantId, patch) {
  patchActive((st) => ({
    ...st,
    products: st.products.map((p) =>
      p.id === productId
        ? { ...p, variants: p.variants.map((v) => (v.id === variantId ? { ...v, ...patch } : v)) }
        : p
    ),
  }));
}

// ---- Inventory: the one write path (ledger) ----------------------------
const invStamp = () => new Date().toISOString().slice(0, 16).replace("T", " ");

// Every stock change goes through here: updates the StockItem + appends a movement.
function applyMovementTo(st, { variantId, locationId, kind, qty, reason, ref }) {
  const stock = [...st.inventory.stock];
  let idx = stock.findIndex((s) => s.variantId === variantId && s.locationId === locationId);
  if (idx === -1) { stock.push({ variantId, locationId, quantity: 0, reserved: 0, reorderPoint: 0 }); idx = stock.length - 1; }
  const item = { ...stock[idx] };
  if (kind === "in" || kind === "transfer_in") item.quantity += Math.abs(qty);
  else if (kind === "out" || kind === "transfer_out") item.quantity -= Math.abs(qty);
  else if (kind === "adjust") item.quantity += qty; // signed
  stock[idx] = item;
  const movement = {
    id: (st.inventory.movements.length ? Math.max(...st.inventory.movements.map((m) => m.id)) : 0) + 1,
    variantId, locationId, kind, qty, reason, ref: ref || "", balanceAfter: item.quantity, at: invStamp(),
  };
  return { ...st.inventory, stock, movements: [movement, ...st.inventory.movements] };
}

export function adjustStock(variantId, locationId, qty, reason = "manual") {
  patchActive((st) => ({ ...st, inventory: applyMovementTo(st, { variantId, locationId, kind: "adjust", qty: Number(qty), reason }) }));
}

export function transferStock(variantId, fromLocationId, toLocationId, qty) {
  patchActive((st) => {
    let inv = applyMovementTo(st, { variantId, locationId: fromLocationId, kind: "transfer_out", qty, reason: "transfer" });
    inv = applyMovementTo({ ...st, inventory: inv }, { variantId, locationId: toLocationId, kind: "transfer_in", qty, reason: "transfer" });
    return { ...st, inventory: inv };
  });
}

export function setReorderPoint(variantId, locationId, reorderPoint) {
  patchActive((st) => ({
    ...st,
    inventory: {
      ...st.inventory,
      stock: st.inventory.stock.map((s) =>
        s.variantId === variantId && s.locationId === locationId ? { ...s, reorderPoint: Number(reorderPoint) } : s
      ),
    },
  }));
}

// ---- Inventory: locations & suppliers ----------------------------------
export function addLocation(data) {
  patchActive((st) => ({
    ...st,
    inventory: { ...st.inventory, locations: [...st.inventory.locations,
      { id: nextId(st.inventory.locations), name: data.name.trim(), type: data.type || "store", isDefault: false, active: true }] },
  }));
}
export function updateLocation(id, patch) {
  patchActive((st) => ({ ...st, inventory: { ...st.inventory,
    locations: st.inventory.locations.map((l) => (l.id === id ? { ...l, ...patch } : l)) } }));
}
export function toggleLocation(id) {
  patchActive((st) => ({ ...st, inventory: { ...st.inventory,
    locations: st.inventory.locations.map((l) => (l.id === id ? { ...l, active: !l.active } : l)) } }));
}

export function addSupplier(data) {
  patchActive((st) => ({
    ...st,
    inventory: { ...st.inventory, suppliers: [...st.inventory.suppliers,
      { id: nextId(st.inventory.suppliers), name: data.name.trim(), phone: (data.phone || "").trim(),
        email: (data.email || "").trim(), terms: (data.terms || "").trim(), active: true }] },
  }));
}
export function toggleSupplier(id) {
  patchActive((st) => ({ ...st, inventory: { ...st.inventory,
    suppliers: st.inventory.suppliers.map((s) => (s.id === id ? { ...s, active: !s.active } : s)) } }));
}

// ---- Inventory: purchase orders ----------------------------------------
export function addPurchaseOrder(data) {
  patchActive((st) => {
    const po = {
      id: nextId(st.inventory.purchaseOrders),
      code: genCode("PO", st.inventory.purchaseOrders),
      supplierId: Number(data.supplierId), locationId: Number(data.locationId),
      status: "ordered", expectedAt: data.expectedAt || "", note: (data.note || "").trim(),
      createdAt: new Date().toISOString().slice(0, 10),
      lines: (data.lines || []).map((l, i) => ({ id: i + 1, variantId: Number(l.variantId), qtyOrdered: Number(l.qty), qtyReceived: 0, unitCost: Number(l.unitCost) || 0 })),
    };
    return { ...st, inventory: { ...st.inventory, purchaseOrders: [po, ...st.inventory.purchaseOrders] } };
  });
}

// Receive a PO — full (no arg) or partial (received = {lineId: qty}). Each
// received quantity posts an `in` movement; status reflects full vs partial.
export function receivePurchaseOrder(poId, received) {
  patchActive((st) => {
    const po = st.inventory.purchaseOrders.find((p) => p.id === poId);
    if (!po) return st;
    let inv = st.inventory;
    const newLines = po.lines.map((l) => {
      const want = received ? Number(received[l.id] || 0) : l.qtyOrdered - l.qtyReceived;
      const qty = Math.min(Math.max(want, 0), l.qtyOrdered - l.qtyReceived);
      if (qty > 0) inv = applyMovementTo({ ...st, inventory: inv }, { variantId: l.variantId, locationId: po.locationId, kind: "in", qty, reason: "purchase", ref: po.code });
      return { ...l, qtyReceived: l.qtyReceived + qty };
    });
    const allDone = newLines.every((l) => l.qtyReceived >= l.qtyOrdered);
    const anyDone = newLines.some((l) => l.qtyReceived > 0);
    const status = allDone ? "received" : anyDone ? "partially_received" : po.status;
    inv = { ...inv, purchaseOrders: inv.purchaseOrders.map((p) => (p.id === poId ? { ...p, status, lines: newLines } : p)) };
    return withNotif({ ...st, inventory: inv },
      { category: "inventory", title: `Réception ${po.code}`, body: allDone ? "Bon reçu en totalité" : "Réception partielle", href: "/inventory" });
  });
}

// ---- Inventory: stock takes --------------------------------------------
export function addStockTake(locationId) {
  patchActive((st) => ({
    ...st,
    inventory: { ...st.inventory, stockTakes: [
      { id: nextId(st.inventory.stockTakes), code: genCode("ST", st.inventory.stockTakes),
        locationId: Number(locationId), status: "open", createdAt: new Date().toISOString().slice(0, 10), lines: [] },
      ...st.inventory.stockTakes,
    ] },
  }));
}

// Close a count → post `adjust` movements for each delta (counted − system).
export function closeStockTake(stId, counts) {
  patchActive((st) => {
    const take = st.inventory.stockTakes.find((t) => t.id === stId);
    if (!take) return st;
    let inv = st.inventory;
    const lines = [];
    Object.entries(counts).forEach(([variantId, counted]) => {
      const vId = Number(variantId);
      const item = inv.stock.find((s) => s.variantId === vId && s.locationId === take.locationId);
      const system = item ? item.quantity : 0;
      const delta = Number(counted) - system;
      lines.push({ variantId: vId, counted: Number(counted), system, delta });
      if (delta !== 0) inv = applyMovementTo({ ...st, inventory: inv }, { variantId: vId, locationId: take.locationId, kind: "adjust", qty: delta, reason: "stocktake", ref: take.code });
    });
    inv = { ...inv, stockTakes: inv.stockTakes.map((t) => t.id === stId ? { ...t, status: "closed", lines, closedAt: new Date().toISOString().slice(0, 10) } : t) };
    return { ...st, inventory: inv };
  });
}

// ---- Product import (Sheets / Shopify / CSV) ---------------------------
// Bulk-create products; if inventory is on, seed stock at the default location.
export function importProducts(list) {
  patchActive((st) => {
    let products = [...st.products];
    let inv = st.inventory;
    const defLoc = inv?.locations?.find((l) => l.isDefault) || inv?.locations?.[0];
    list.forEach((item) => {
      const id = (products.length ? Math.max(...products.map((p) => p.id)) : 0) + 1;
      const vId = id * 10 + 1;
      const sku = (item.sku || "").trim() || `SKU-${id}`;
      const product = {
        id, name: (item.name || "").trim() || `Produit ${id}`, sku,
        price: Number(item.price) || 0, cost: Number(item.cost) || 0, stock: Number(item.stock) || 0,
        active: true, image: item.image || null, clip: false, clipUrl: null,
        variants: [{ id: vId, sku, name: "", attributes: {}, barcode: (item.barcode || "").trim(), active: true }],
      };
      products = [product, ...products];
      const qty = Number(item.stock) || 0;
      if (qty > 0 && defLoc) inv = applyMovementTo({ ...st, inventory: inv }, { variantId: vId, locationId: defLoc.id, kind: "in", qty, reason: "import", ref: "IMPORT" });
    });
    return { ...st, products, inventory: inv };
  });
}

// ---- Direct sale / POS (buy inside the system) -------------------------
// Records a Sale and posts an `out` movement per line — stock decrements live.
export function recordSale({ locationId, lines, payment }) {
  let created;
  patchActive((st) => {
    let inv = st.inventory;
    const code = genCode("VNT", inv.sales || []);
    const saleLines = lines.map((l) => ({ variantId: Number(l.variantId), qty: Number(l.qty), unitPrice: Number(l.unitPrice) }));
    saleLines.forEach((l) => {
      inv = applyMovementTo({ ...st, inventory: inv }, { variantId: l.variantId, locationId: Number(locationId), kind: "out", qty: l.qty, reason: "pos_sale", ref: code });
    });
    const total = saleLines.reduce((a, l) => a + l.qty * l.unitPrice, 0);
    created = { id: nextId(inv.sales || []), code, locationId: Number(locationId), lines: saleLines, total, payment, at: invStamp() };
    inv = { ...inv, sales: [created, ...(inv.sales || [])] };
    return withNotif({ ...st, inventory: inv },
      { category: "inventory", title: `Vente ${code} encaissée`, body: `${mock.fmtDA(total)} · ${payment}`, href: "/pos" });
  });
  return created;
}

// ---- Notifications (active store) --------------------------------------
// Prepend a notification to the active store, unless its category is muted.
function withNotif(st, n) {
  if (st.notificationPrefs && st.notificationPrefs.categories?.[n.category] === false) return st;
  const id = (st.notifications?.length ? Math.max(...st.notifications.map((x) => x.id)) : 0) + 1;
  const notif = { id, category: n.category, title: n.title, body: n.body || "", href: n.href || "", at: invStamp(), read: false };
  return { ...st, notifications: [notif, ...(st.notifications || [])] };
}

export function markNotificationRead(id) {
  patchActive((st) => ({ ...st, notifications: st.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)) }));
}
export function markAllNotificationsRead() {
  patchActive((st) => ({ ...st, notifications: st.notifications.map((n) => ({ ...n, read: true })) }));
}
export function dismissNotification(id) {
  patchActive((st) => ({ ...st, notifications: st.notifications.filter((n) => n.id !== id) }));
}
export function toggleNotifCategory(cat) {
  patchActive((st) => ({ ...st, notificationPrefs: { ...st.notificationPrefs, categories: { ...st.notificationPrefs.categories, [cat]: !st.notificationPrefs.categories[cat] } } }));
}
export function toggleNotifChannel(ch) {
  patchActive((st) => ({ ...st, notificationPrefs: { ...st.notificationPrefs, channels: { ...st.notificationPrefs.channels, [ch]: !st.notificationPrefs.channels[ch] } } }));
}

export const fmtDA = mock.fmtDA;

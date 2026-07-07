// Inventory domain helpers. Stock lives at the variant × location level and is
// only ever changed through the movement ledger (see store `applyMovement`).
// Pure compute here; mutations live in lib/store.js.

export const MOVEMENT_META = {
  in:           { label: "Entrée", color: "#2D9D78", sign: +1 },
  out:          { label: "Sortie", color: "#C0453B", sign: -1 },
  adjust:       { label: "Ajustement", color: "#D68A2B", sign: 0 },
  transfer_in:  { label: "Transfert +", color: "#2563A8", sign: +1 },
  transfer_out: { label: "Transfert −", color: "#5B6675", sign: -1 },
};

export const PO_STATUS = {
  draft: { label: "Brouillon", color: "#5B6675" },
  ordered: { label: "Commandé", color: "#2563A8" },
  partially_received: { label: "Reçu partiel", color: "#D68A2B" },
  received: { label: "Reçu", color: "#2D9D78" },
  cancelled: { label: "Annulé", color: "#C0453B" },
};

export const available = (item) => (item.quantity || 0) - (item.reserved || 0);

// Flatten a store's products into their variants, carrying the product name.
export function allVariants(products) {
  const out = [];
  (products || []).forEach((p) =>
    (p.variants || []).forEach((v) =>
      out.push({ ...v, productId: p.id, productName: p.name, basePrice: p.price, baseCost: p.cost || 0, image: p.image || null })
    )
  );
  return out;
}

export function variantLabel(v) {
  return v.name ? `${v.productName} · ${v.name}` : v.productName;
}

// Roll a store's stock rows up into display rows joined to variant + location.
export function stockRows(inventory, products) {
  const variants = allVariants(products);
  const vById = Object.fromEntries(variants.map((v) => [v.id, v]));
  const locById = Object.fromEntries(inventory.locations.map((l) => [l.id, l]));
  return inventory.stock.map((s) => {
    const v = vById[s.variantId] || {};
    const cost = v.baseCost || 0;
    return {
      ...s,
      sku: v.sku, name: variantLabel(v), productName: v.productName, cost,
      value: (s.quantity || 0) * cost,
      location: locById[s.locationId]?.name || "—",
      available: available(s),
      low: available(s) <= (s.reorderPoint || 0),
      out: available(s) <= 0,
    };
  });
}

export function stockSummary(inventory, products) {
  const rows = stockRows(inventory, products);
  return {
    skus: allVariants(products).length,
    locations: inventory.locations.length,
    low: rows.filter((r) => r.low && !r.out).length,
    out: rows.filter((r) => r.out).length,
    onHand: rows.reduce((a, r) => a + (r.quantity || 0), 0),
    value: rows.reduce((a, r) => a + r.value, 0),   // inventory valuation (Σ qty × cost)
  };
}

export function genCode(prefix, list) {
  const n = 1000 + (list?.length || 0) + 1;
  return `${prefix}-${n}`;
}

// ---- Dynamic, attribute-based variants ---------------------------------
// Define options (e.g. Taille + Couleur) and the variant matrix is generated
// as the cartesian product — the way Shopify / real retailers model it.
// Presets tuned for the Algerian market (vêtements, chaussures, parfums, tech).
export const VARIANT_PRESETS = {
  "Taille": ["S", "M", "L", "XL", "XXL"],
  "Pointure": ["39", "40", "41", "42", "43", "44"],
  "Couleur": ["Noir", "Blanc", "Rouge", "Bleu", "Vert", "Gris", "Beige"],
  "Volume": ["30ml", "50ml", "100ml"],
  "Capacité": ["64 Go", "128 Go", "256 Go", "512 Go"],
  "Poids": ["250g", "500g", "1kg"],
};

const slug = (s) => String(s).toUpperCase().replace(/[^A-Z0-9]+/g, "").slice(0, 5);
const sig = (attrs) => Object.keys(attrs || {}).sort().map((k) => `${k}=${attrs[k]}`).join("|");
const cartesian = (arrs) => arrs.reduce((acc, arr) => acc.flatMap((a) => arr.map((x) => [...a, x])), [[]]);

// Rebuild the options list from existing variant attributes (for editing).
export function optionsFromVariants(variants) {
  const map = {};
  (variants || []).forEach((v) =>
    Object.entries(v.attributes || {}).forEach(([k, val]) => {
      map[k] = map[k] || [];
      if (!map[k].includes(val)) map[k].push(val);
    })
  );
  return Object.entries(map).map(([name, values]) => ({ name, values }));
}

// Generate the variant matrix from options, preserving data (id/sku/price/stock
// link) for combinations that still exist — matched by their attribute signature.
export function buildVariants(baseSku, options, existing = [], startId = 1) {
  const active = (options || []).filter((o) => o.name.trim() && o.values.length);
  if (!active.length) {
    const def = (existing || []).find((v) => !v.name) || existing?.[0] || {};
    return [{ id: def.id ?? startId, sku: def.sku || baseSku, name: "", attributes: {}, barcode: def.barcode || "", active: def.active ?? true, priceOverride: def.priceOverride ?? null }];
  }
  const bySig = {};
  (existing || []).forEach((v) => { bySig[sig(v.attributes)] = v; });
  let nextId = startId;
  const combos = cartesian(active.map((o) => o.values.map((val) => ({ name: o.name, value: val }))));
  return combos.map((combo) => {
    const attributes = Object.fromEntries(combo.map((c) => [c.name, c.value]));
    const ex = bySig[sig(attributes)];
    return {
      id: ex?.id ?? nextId++,
      sku: ex?.sku || `${baseSku}-${combo.map((c) => slug(c.value)).join("-")}`,
      name: combo.map((c) => c.value).join(" · "),
      attributes,
      barcode: ex?.barcode || "",
      active: ex?.active ?? true,
      priceOverride: ex?.priceOverride ?? null,
    };
  });
}

// Shipping domain helpers. Shipment status + the tracking flow, mapped to the
// same status palette used elsewhere so a "returned" shipment reads brick here,
// in the order badge, and in the stats charts.
export const SHIPMENT_META = {
  created:    { label: "Créée",     color: "#D68A2B" },
  in_transit: { label: "En transit", color: "#2563A8" },
  delivered:  { label: "Livrée",    color: "#2D9D78" },
  returned:   { label: "Retournée", color: "#C0453B" },
  lost:       { label: "Perdue",    color: "#8A2E26" },
};

// Happy path a colis walks through; branches are returned / lost.
export const FLOW = ["created", "in_transit", "delivered"];

// Which order status a shipment status implies (keeps Orders + stats in sync).
export const SHIPMENT_TO_ORDER = {
  in_transit: "shipped",
  delivered: "delivered",
  returned: "returned",
  lost: "returned",
};

export function genTracking(carrier) {
  const code = { Yalidine: "YAL", "ZR Express": "ZR", Maystro: "MAY" }[carrier] || "SHP";
  return `${code}-${Math.floor(10000 + Math.random() * 89999)}`;
}

export function genCarrierKey(carrier) {
  const code = { Yalidine: "yal", "ZR Express": "zr", Maystro: "may" }[carrier] || "shp";
  const rand = Array.from({ length: 6 }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join("");
  return `${code}_live_${rand}`;
}

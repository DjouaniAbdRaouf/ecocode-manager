// Pure analytics helpers — derive statistics from a store's orders/products.
// No side effects; each takes the active store's arrays and returns plain data
// the /reports charts render. Kept framework-free so it's trivially testable.

// Colors match components/StatusBadge so a status reads the same in badge & chart.
export const STATUS_META = {
  to_confirm:  { label: "À confirmer", color: "#D68A2B" },
  confirmed:   { label: "Confirmée",   color: "#2D9D78" },
  shipped:     { label: "Expédiée",    color: "#2563A8" },
  delivered:   { label: "Livrée",      color: "#0F3D3E" },
  cancelled:   { label: "Annulée",     color: "#C0453B" },
  returned:    { label: "Retournée",   color: "#8A2E26" },
  unreachable: { label: "Injoignable", color: "#5B6675" },
};

const CONFIRMED_SET = ["confirmed", "shipped", "delivered"];

// Strip variant / quantity suffixes so "T-shirt · L" and "T-shirt × 2" group as one.
const baseName = (p) => String(p).split(" × ")[0].split(" · ")[0].trim();

export function kpis(orders) {
  const total = orders.length;
  const confirmed = orders.filter((o) => CONFIRMED_SET.includes(o.status)).length;
  const delivered = orders.filter((o) => o.status === "delivered");
  const returned = orders.filter((o) => o.status === "returned").length;
  const shippedish = orders.filter((o) => ["shipped", "delivered", "returned"].includes(o.status)).length;
  const deliveredRevenue = delivered.reduce((a, o) => a + (o.total || 0), 0);
  const pipeline = orders.reduce((a, o) => a + (o.total || 0), 0);
  return {
    total,
    deliveredRevenue,
    pipeline,
    confirmationRate: total ? Math.round((confirmed / total) * 100) : 0,
    returnRate: shippedish ? Math.round((returned / shippedish) * 100) : 0,
    avgBasket: total ? Math.round(pipeline / total) : 0,
    deliveredCount: delivered.length,
  };
}

// Orders grouped by day, chronological, for the last `days` calendar days present.
export function ordersByDay(orders, days = 14) {
  const byDate = {};
  orders.forEach((o) => { byDate[o.date] = (byDate[o.date] || 0) + 1; });
  const dates = Object.keys(byDate).sort();
  const sliced = dates.slice(-days);
  return sliced.map((d) => ({ label: d.slice(5), value: byDate[d], full: d }));
}

export function statusBreakdown(orders) {
  const counts = {};
  orders.forEach((o) => { counts[o.status] = (counts[o.status] || 0) + 1; });
  return Object.keys(STATUS_META)
    .filter((k) => counts[k])
    .map((k) => ({ key: k, label: STATUS_META[k].label, value: counts[k], color: STATUS_META[k].color }));
}

export function topProducts(orders, n = 5) {
  const rev = {};
  orders.forEach((o) => { const k = baseName(o.product); rev[k] = (rev[k] || 0) + (o.total || 0); });
  return Object.entries(rev)
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, n);
}

export function ordersByWilaya(orders, n = 6) {
  const c = {};
  orders.forEach((o) => { c[o.wilaya] = (c[o.wilaya] || 0) + 1; });
  return Object.entries(c)
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, n);
}

// Per carrier: delivered / in-transit / lost (returned+cancelled) — a stacked bar.
export function carrierPerformance(orders) {
  const map = {};
  orders.forEach((o) => {
    const c = (map[o.carrier] = map[o.carrier] || { carrier: o.carrier, delivered: 0, transit: 0, lost: 0, total: 0 });
    c.total += 1;
    if (o.status === "delivered") c.delivered += 1;
    else if (["returned", "cancelled"].includes(o.status)) c.lost += 1;
    else c.transit += 1;
  });
  return Object.values(map).sort((a, b) => b.total - a.total);
}

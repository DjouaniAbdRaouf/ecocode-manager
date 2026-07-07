// COD reconciliation helpers. A CodEntry is derived per shipment; its state
// follows the shipment + whether a CarrierRemittance has paid it out:
//   pending_at_carrier → collected → remitted   (branch: returned_loss)
// One source of truth = the shipments; remittances just mark entries paid.

export const COD_META = {
  pending_at_carrier: { label: "En attente", color: "#D68A2B" }, // not yet delivered
  collected:          { label: "Encaissé (transporteur)", color: "#2563A8" }, // delivered, awaiting payout
  remitted:           { label: "Versé", color: "#2D9D78" }, // paid out to seller
  returned_loss:      { label: "Retour / perte", color: "#C0453B" },
};

function stateFor(shipment, remittedSet) {
  if (["returned", "lost"].includes(shipment.status)) return "returned_loss";
  if (shipment.status === "delivered") return remittedSet.has(shipment.id) ? "remitted" : "collected";
  return "pending_at_carrier";
}

export function codEntries(shipping, finance) {
  const remittedSet = new Set(finance.remittances.flatMap((r) => r.shipmentIds));
  const refOf = {};
  finance.remittances.forEach((r) => r.shipmentIds.forEach((id) => (refOf[id] = r.reference)));
  return shipping.shipments.map((s) => ({
    shipmentId: s.id,
    orderId: s.orderId,
    customer: s.customer,
    carrier: s.carrier,
    expected: s.cod,
    returnFee: s.returnFee || 0,
    state: stateFor(s, remittedSet),
    reference: refOf[s.id] || null,
  }));
}

export function codSummary(entries) {
  const sum = (st, f = "expected") => entries.filter((e) => e.state === st).reduce((a, e) => a + e[f], 0);
  return {
    pending: sum("pending_at_carrier"),
    collected: sum("collected"),
    remitted: sum("remitted"),
    loss: entries.filter((e) => e.state === "returned_loss").reduce((a, e) => a + e.returnFee, 0),
  };
}

// Carriers that currently hold collected (delivered, not-yet-remitted) COD.
export function reconcilable(entries) {
  const by = {};
  entries.filter((e) => e.state === "collected").forEach((e) => {
    by[e.carrier] = by[e.carrier] || { carrier: e.carrier, amount: 0, count: 0 };
    by[e.carrier].amount += e.expected;
    by[e.carrier].count += 1;
  });
  return Object.values(by);
}

export function genRef(carrier) {
  const code = { Yalidine: "YAL", "ZR Express": "ZR", Maystro: "MAY" }[carrier] || "REM";
  return `${code}-REM-${Math.floor(1000 + Math.random() * 8999)}`;
}

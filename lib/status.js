// Order-status display map: label (fr) + badge classes + IVR keypad digit.
// This is pure frontend PRESENTATION for the backend's Order.STATUS_CHOICES
// keys — it is not API data. Keys must stay in sync with the backend model
// (apps/orders/models.py Order.STATUS_CHOICES).
export const STATUS = {
  new:         { label: "Nouvelle",    cls: "bg-mist text-slate2",         key: null },
  to_confirm:  { label: "À confirmer", cls: "bg-amber-soft text-amber",    key: null },
  confirmed:   { label: "Confirmée",   cls: "bg-jade-soft text-jade",      key: "1" },
  shipped:     { label: "Expédiée",    cls: "bg-[#E7F0FB] text-[#2563A8]", key: null },
  delivered:   { label: "Livrée",      cls: "bg-jade-soft text-ink",       key: null },
  cancelled:   { label: "Annulée",     cls: "bg-brick-soft text-brick",    key: "2" },
  returned:    { label: "Retournée",   cls: "bg-brick-soft text-brick",    key: null },
  unreachable: { label: "Injoignable", cls: "bg-mist text-slate2",         key: null },
  needs_agent: { label: "Agent requis", cls: "bg-amber-soft text-amber",   key: null },
};

// Statuses where the seller can still edit or delete the order. Once the
// order is shipped (or reaches a terminal state) it is locked — kept in sync
// with backend Order.EDITABLE_STATUSES (apps/orders/models.py).
export const EDITABLE_STATUSES = ["new", "to_confirm", "confirmed", "unreachable", "needs_agent"];
export const isEditable = (status) => EDITABLE_STATUSES.includes(status);

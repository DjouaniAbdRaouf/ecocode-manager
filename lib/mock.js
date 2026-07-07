// Mock data used until the Django API is connected.
// Shapes mirror the DRF serializers in BACKEND_ARCHITECTURE.md.

export const shop = { name: "Trend Fashion", plan: "Basic", wilaya: "Annaba" };

export const summary = {
  ordersToday: 34,
  confirmationRate: 71,
  returnRate: 12,
  codPending: 486500,
  codCollected: 1240300,
  codLost: 58200,
};

export const CARRIERS = ["Yalidine", "ZR Express", "Maystro"];

export const WILAYAS = [
  "Alger", "Oran", "Constantine", "Annaba", "Blida", "Sétif", "Béjaïa",
  "Batna", "Djelfa", "Tlemcen", "Tizi Ouzou", "Biskra", "Ouargla", "Chlef",
];

export const STATUS = {
  to_confirm: { label: "À confirmer", cls: "bg-amber-soft text-amber", key: null },
  confirmed:  { label: "Confirmée",   cls: "bg-jade-soft text-jade",  key: "1" },
  shipped:    { label: "Expédiée",    cls: "bg-[#E7F0FB] text-[#2563A8]", key: null },
  delivered:  { label: "Livrée",      cls: "bg-jade-soft text-ink",   key: null },
  cancelled:  { label: "Annulée",     cls: "bg-brick-soft text-brick", key: "2" },
  returned:   { label: "Retournée",   cls: "bg-brick-soft text-brick", key: null },
  unreachable:{ label: "Injoignable", cls: "bg-mist text-slate2",     key: null },
};

export const orders = [
  { id: "CMD-1042", customer: "Ahmed B.", phone: "0661 23 45 67", product: "T-shirt Nike vert · L", wilaya: "Annaba", total: 3500, carrier: "Yalidine", status: "confirmed", date: "2026-07-04" },
  { id: "CMD-1041", customer: "Sara K.", phone: "0770 98 12 34", product: "Montre dorée", wilaya: "Alger", total: 6200, carrier: "ZR Express", status: "to_confirm", date: "2026-07-04" },
  { id: "CMD-1040", customer: "Yacine M.", phone: "0555 44 78 90", product: "Parfum Oud 50ml", wilaya: "Sétif", total: 4800, carrier: "Yalidine", status: "shipped", date: "2026-07-03" },
  { id: "CMD-1039", customer: "Lina T.", phone: "0662 11 09 88", product: "Sac à main noir", wilaya: "Oran", total: 5400, carrier: "Maystro", status: "delivered", date: "2026-07-03" },
  { id: "CMD-1038", customer: "Karim Z.", phone: "0790 55 31 20", product: "T-shirt Nike vert · M", wilaya: "Constantine", total: 3500, carrier: "ZR Express", status: "cancelled", date: "2026-07-02" },
  { id: "CMD-1037", customer: "Amine R.", phone: "0556 77 65 43", product: "Casquette NY", wilaya: "Annaba", total: 1900, carrier: "Yalidine", status: "unreachable", date: "2026-07-02" },
  { id: "CMD-1036", customer: "Meriem D.", phone: "0661 30 20 10", product: "Montre dorée", wilaya: "Blida", total: 6200, carrier: "Yalidine", status: "returned", date: "2026-07-01" },
  { id: "CMD-1035", customer: "Sofiane H.", phone: "0775 12 89 65", product: "Parfum Oud 50ml", wilaya: "Béjaïa", total: 4800, carrier: "Maystro", status: "delivered", date: "2026-07-01" },
];

export const products = [
  { id: 1, name: "T-shirt Nike vert", sku: "TSH-V-01", price: 3500, stock: 42, clip: true,  active: true },
  { id: 2, name: "Montre dorée",      sku: "MNT-D-02", price: 6200, stock: 11, clip: true,  active: true },
  { id: 3, name: "Parfum Oud 50ml",   sku: "PRF-O-03", price: 4800, stock: 27, clip: false, active: true },
  { id: 4, name: "Sac à main noir",   sku: "SAC-N-04", price: 5400, stock: 0,  clip: false, active: false },
  { id: 5, name: "Casquette NY",      sku: "CSQ-N-05", price: 1900, stock: 65, clip: false, active: true },
];

export const customers = [
  { id: 1, name: "Ahmed B.",  phone: "0661 23 45 67", wilaya: "Annaba",      orders: 6, refused: 0, last: "2026-07-04" },
  { id: 2, name: "Sara K.",   phone: "0770 98 12 34", wilaya: "Alger",       orders: 2, refused: 0, last: "2026-07-04" },
  { id: 3, name: "Karim Z.",  phone: "0790 55 31 20", wilaya: "Constantine", orders: 4, refused: 3, last: "2026-07-02" },
  { id: 4, name: "Meriem D.", phone: "0661 30 20 10", wilaya: "Blida",       orders: 3, refused: 1, last: "2026-07-01" },
  { id: 5, name: "Sofiane H.",phone: "0775 12 89 65", wilaya: "Béjaïa",      orders: 8, refused: 0, last: "2026-07-01" },
];

export const subscription = {
  plan: "Basic",
  price: 2500,
  renewsAt: "2026-08-01",
  usage: { orders: { used: 412, limit: 1000 }, calls: { used: 618, limit: 1500 } },
  plans: [
    { code: "trial",   name: "Essai",   price: 0,    orders: 50,   calls: 80,   blurb: "14 jours pour tester." },
    { code: "basic",   name: "Basic",   price: 2500, orders: 1000, calls: 1500, blurb: "Pour démarrer sérieusement." },
    { code: "premium", name: "Premium", price: 5900, orders: 5000, calls: 8000, blurb: "Pour les gros volumes." },
  ],
};

export const fmtDA = (n) => new Intl.NumberFormat("fr-DZ").format(n) + " DA";

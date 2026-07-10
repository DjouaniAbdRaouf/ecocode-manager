// "use client";
// import { useMemo, useState } from "react";
// import Topbar from "@/components/Topbar";
// import StatusBadge from "@/components/StatusBadge";
// import Modal from "@/components/Modal";
// import { CARRIERS, STATUS, WILAYAS } from "@/lib/mock";
// import { useActiveStore, addOrder, fmtDA } from "@/lib/store";

// const EMPTY = { customer: "", phone: "", productId: "", qty: 1, wilaya: WILAYAS[0], commune: "", address: "", carrier: CARRIERS[0], status: "to_confirm" };

// export default function OrdersPage() {
//   const { orders, products } = useActiveStore();
//   const [q, setQ] = useState("");
//   const [status, setStatus] = useState("all");
//   const [carrier, setCarrier] = useState("all");
//   const [from, setFrom] = useState("");
//   const [to, setTo] = useState("");

//   const [open, setOpen] = useState(false);
//   const [form, setForm] = useState(EMPTY);
//   const [err, setErr] = useState("");

//   const filtered = useMemo(() => {
//     return orders.filter((o) => {
//       if (status !== "all" && o.status !== status) return false;
//       if (carrier !== "all" && o.carrier !== carrier) return false;
//       if (from && o.date < from) return false;
//       if (to && o.date > to) return false;
//       const hay = (o.id + o.customer + o.phone + o.product + o.wilaya).toLowerCase();
//       if (q && !hay.includes(q.toLowerCase())) return false;
//       return true;
//     });
//   }, [orders, q, status, carrier, from, to]);

//   const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
//   const selectedProduct = products.find((p) => String(p.id) === String(form.productId));
//   const total = selectedProduct ? selectedProduct.price * (Number(form.qty) || 1) : 0;

//   function openNew() {
//     setForm({ ...EMPTY, productId: products[0]?.id ?? "" });
//     setErr("");
//     setOpen(true);
//   }

//   function submit(e) {
//     e.preventDefault();
//     if (!form.customer.trim() || !form.phone.trim()) {
//       setErr("Nom du client et téléphone sont obligatoires.");
//       return;
//     }
//     if (!/^0[567]\d{8}$/.test(form.phone.replace(/\s/g, ""))) {
//       setErr("Téléphone invalide — attendu 10 chiffres (05/06/07…).");
//       return;
//     }
//     if (!selectedProduct) {
//       setErr("Choisissez un produit.");
//       return;
//     }
//     const qty = Number(form.qty) || 1;
//     addOrder({
//       customer: form.customer,
//       phone: form.phone,
//       product: selectedProduct.name + (qty > 1 ? ` × ${qty}` : ""),
//       wilaya: form.wilaya,
//       total,
//       carrier: form.carrier,
//       status: form.status,
//     });
//     setOpen(false);
//   }

//   return (
//     <div>
//       <Topbar title="Commandes" />
//       <main className="space-y-4 p-6">
//         {/* Filters */}
//         <div className="card flex flex-wrap items-end gap-3 p-4">
//           <div className="min-w-56 flex-1">
//             <label htmlFor="q" className="mb-1 block text-xs font-medium text-slate2/60">Recherche</label>
//             <input id="q" className="input" placeholder="N°, client, téléphone, produit…"
//                    value={q} onChange={(e) => setQ(e.target.value)} />
//           </div>
//           <div>
//             <label htmlFor="f-status" className="mb-1 block text-xs font-medium text-slate2/60">Statut</label>
//             <select id="f-status" className="input w-44" value={status} onChange={(e) => setStatus(e.target.value)}>
//               <option value="all">Tous les statuts</option>
//               {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
//             </select>
//           </div>
//           <div>
//             <label htmlFor="f-carrier" className="mb-1 block text-xs font-medium text-slate2/60">Transporteur</label>
//             <select id="f-carrier" className="input w-40" value={carrier} onChange={(e) => setCarrier(e.target.value)}>
//               <option value="all">Tous</option>
//               {CARRIERS.map((c) => <option key={c}>{c}</option>)}
//             </select>
//           </div>
//           <div>
//             <label htmlFor="f-from" className="mb-1 block text-xs font-medium text-slate2/60">Du</label>
//             <input id="f-from" type="date" className="input w-40" value={from} onChange={(e) => setFrom(e.target.value)} />
//           </div>
//           <div>
//             <label htmlFor="f-to" className="mb-1 block text-xs font-medium text-slate2/60">Au</label>
//             <input id="f-to" type="date" className="input w-40" value={to} onChange={(e) => setTo(e.target.value)} />
//           </div>
//           <button className="btn-primary" onClick={openNew}>+ Nouvelle commande</button>
//         </div>

//         {/* Table */}
//         <div className="card overflow-x-auto">
//           <table className="w-full min-w-[820px] text-sm">
//             <thead>
//               <tr className="border-b border-mist text-left text-xs uppercase tracking-wide text-slate2/50">
//                 <th className="px-5 py-3 font-medium">Commande</th>
//                 <th className="px-3 py-3 font-medium">Client</th>
//                 <th className="px-3 py-3 font-medium">Produit</th>
//                 <th className="px-3 py-3 font-medium">Wilaya</th>
//                 <th className="px-3 py-3 font-medium">Total</th>
//                 <th className="px-3 py-3 font-medium">Transporteur</th>
//                 <th className="px-5 py-3 text-right font-medium">Statut</th>
//               </tr>
//             </thead>
//             <tbody>
//               {filtered.map((o) => (
//                 <tr key={o.id} className="border-b border-mist/60 transition-colors last:border-0 hover:bg-paper">
//                   <td className="px-5 py-3.5">
//                     <p className="font-medium text-ink">{o.id}</p>
//                     <p className="text-xs text-slate2/50">{o.date}</p>
//                   </td>
//                   <td className="px-3 py-3.5">
//                     <p>{o.customer}</p>
//                     <p className="text-xs text-slate2/50">{o.phone}</p>
//                   </td>
//                   <td className="px-3 py-3.5 text-slate2/80">{o.product}</td>
//                   <td className="px-3 py-3.5">{o.wilaya}</td>
//                   <td className="px-3 py-3.5 font-medium">{fmtDA(o.total)}</td>
//                   <td className="px-3 py-3.5">{o.carrier}</td>
//                   <td className="px-5 py-3.5 text-right"><StatusBadge status={o.status} /></td>
//                 </tr>
//               ))}
//               {filtered.length === 0 && (
//                 <tr>
//                   <td colSpan={7} className="px-5 py-12 text-center text-sm text-slate2/50">
//                     Aucune commande ne correspond à ces filtres. Modifiez la recherche ou ajoutez une commande.
//                   </td>
//                 </tr>
//               )}
//             </tbody>
//           </table>
//         </div>
//         <p className="text-xs text-slate2/50">{filtered.length} commande(s) affichée(s)</p>
//       </main>

//       {/* New order */}
//       <Modal
//         open={open}
//         onClose={() => setOpen(false)}
//         title="Nouvelle commande"
//         subtitle="Le total se calcule sur le prix du produit × quantité."
//         size="lg"
//       >
//         <form onSubmit={submit} className="space-y-4">
//           <div className="grid grid-cols-2 gap-3">
//             <div>
//               <label className="mb-1 block text-xs font-medium text-slate2/60">Client</label>
//               <input className="input" value={form.customer} onChange={set("customer")} placeholder="Ahmed B." autoFocus />
//             </div>
//             <div>
//               <label className="mb-1 block text-xs font-medium text-slate2/60">Téléphone</label>
//               <input className="input" value={form.phone} onChange={set("phone")} placeholder="0661 23 45 67" />
//             </div>
//           </div>

//           <div className="grid grid-cols-[1fr_90px] gap-3">
//             <div>
//               <label className="mb-1 block text-xs font-medium text-slate2/60">Produit</label>
//               <select className="input" value={form.productId} onChange={set("productId")}>
//                 {products.map((p) => (
//                   <option key={p.id} value={p.id}>{p.name} — {fmtDA(p.price)}</option>
//                 ))}
//               </select>
//             </div>
//             <div>
//               <label className="mb-1 block text-xs font-medium text-slate2/60">Qté</label>
//               <input type="number" min="1" className="input" value={form.qty} onChange={set("qty")} />
//             </div>
//           </div>

//           <div className="grid grid-cols-2 gap-3">
//             <div>
//               <label className="mb-1 block text-xs font-medium text-slate2/60">Wilaya</label>
//               <select className="input" value={form.wilaya} onChange={set("wilaya")}>
//                 {WILAYAS.map((w) => <option key={w}>{w}</option>)}
//               </select>
//             </div>
//             <div>
//               <label className="mb-1 block text-xs font-medium text-slate2/60">Commune</label>
//               <input className="input" value={form.commune} onChange={set("commune")} placeholder="El Bouni" />
//             </div>
//           </div>

//           <div>
//             <label className="mb-1 block text-xs font-medium text-slate2/60">Adresse</label>
//             <input className="input" value={form.address} onChange={set("address")} placeholder="Cité 1000 logements, bât. C" />
//           </div>

//           <div className="grid grid-cols-2 gap-3">
//             <div>
//               <label className="mb-1 block text-xs font-medium text-slate2/60">Transporteur</label>
//               <select className="input" value={form.carrier} onChange={set("carrier")}>
//                 {CARRIERS.map((c) => <option key={c}>{c}</option>)}
//               </select>
//             </div>
//             <div>
//               <label className="mb-1 block text-xs font-medium text-slate2/60">Statut initial</label>
//               <select className="input" value={form.status} onChange={set("status")}>
//                 {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
//               </select>
//             </div>
//           </div>

//           <div className="flex items-center justify-between rounded-lg bg-paper px-4 py-3">
//             <span className="text-sm text-slate2/70">Total commande</span>
//             <span className="font-display text-lg font-bold text-ink">{fmtDA(total)}</span>
//           </div>

//           {err && <p className="text-xs text-brick">{err}</p>}
//           <div className="flex justify-end gap-2 border-t border-mist pt-4">
//             <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Annuler</button>
//             <button type="submit" className="btn-primary">Créer la commande</button>
//           </div>
//         </form>
//       </Modal>
//     </div>
//   );
// }
"use client";
import { useEffect, useMemo, useState } from "react";
import Topbar from "@/components/Topbar";
import StatusBadge from "@/components/StatusBadge";
import Modal from "@/components/Modal";
import { STATUS } from "@/lib/mock";
import { client } from "@/lib/client";
import { fmtDA } from "@/lib/store"; // keep if fmtDA lives there; move it to a shared util if not

const emptyForm = () => ({
  customer_name: "", phone: "", productId: "", qty: 1,
  wilaya_code: "", commune: "", address: "", carrier: "", status: "to_confirm",
});

export default function OrdersPage() {
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [carriers, setCarriers] = useState([]);
  const [wilayas, setWilayas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [carrier, setCarrier] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm());
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);

  async function loadAll() {
    setLoading(true);
    setLoadError("");
    try {
      const [ordersRes, productsRes, carriersRes, wilayasRes] = await Promise.all([
        client.orders.list(),
        client.products.list(),
        client.shipping.carriers(),
        client.core.wilayas(),
      ]);
      setOrders(ordersRes.results ?? ordersRes);
      setProducts(productsRes.results ?? productsRes);
      setCarriers(carriersRes.results ?? carriersRes);
      setWilayas(wilayasRes.results ?? wilayasRes);
    } catch (e) {
      setLoadError(e?.message || "Impossible de charger les commandes.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadAll(); }, []);

  const wilayaName = (code) => wilayas.find((w) => w.code === code)?.name_fr ?? "";

  const filtered = useMemo(() => {
    return orders.filter((o) => {
      if (status !== "all" && o.status !== status) return false;
      if (carrier !== "all" && o.carrierName !== carrier) return false;
      const day = o.created_at?.slice(0, 10);
      if (from && day < from) return false;
      if (to && day > to) return false;
      const hay = (o.code + o.customer + o.phone + o.product + wilayaName(o.wilaya_code)).toLowerCase();
      if (q && !hay.includes(q.toLowerCase())) return false;
      return true;
    });
  }, [orders, q, status, carrier, from, to, wilayas]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const selectedProduct = products.find((p) => String(p.id) === String(form.productId));
  const previewTotal = selectedProduct ? Number(selectedProduct.price) * (Number(form.qty) || 1) : 0;

  function openNew() {
    setForm({ ...emptyForm(), productId: products[0]?.id ?? "" });
    setErr("");
    setOpen(true);
  }

  async function submit(e) {
    e.preventDefault();
    if (!form.customer_name.trim() || !form.phone.trim()) {
      setErr("Nom du client et téléphone sont obligatoires.");
      return;
    }
    if (!/^0[567]\d{8}$/.test(form.phone.replace(/\s/g, ""))) {
      setErr("Téléphone invalide — attendu 10 chiffres (05/06/07…).");
      return;
    }
    if (!selectedProduct) {
      setErr("Choisissez un produit.");
      return;
    }
    setErr("");
    setSaving(true);
    try {
      await client.orders.create({
        customer_name: form.customer_name,
        phone: form.phone,
        wilaya_code: form.wilaya_code ? Number(form.wilaya_code) : null,
        commune: form.commune,
        address: form.address,
        carrier: form.carrier ? Number(form.carrier) : null,
        status: form.status,
        items: [{ product: Number(form.productId), qty: Number(form.qty) || 1 }],
      });
      setOpen(false);
      await loadAll(); // re-fetch so the new order (with backend-computed code/total) shows up
    } catch (e) {
      // DRF validation errors come back as { field: ["msg"] } — surface the first one.
      const body = e?.body;
      const first = body && typeof body === "object" ? Object.values(body)[0]?.[0] : null;
      setErr(first || e?.message || "Impossible de créer la commande.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div>
        <Topbar title="Commandes" />
        <main className="p-6 text-sm text-slate2/60">Chargement…</main>
      </div>
    );
  }

  if (loadError) {
    return (
      <div>
        <Topbar title="Commandes" />
        <main className="flex min-h-[70vh] flex-col items-center justify-center p-6 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brick-soft text-brick">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-7 w-7">
              <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
              <path d="M12 9v4" />
              <path d="M12 17h.01" />
            </svg>
          </span>
          <p className="mt-4 font-display text-lg font-semibold text-ink">Impossible de charger les commandes</p>
          <p className="mt-1 max-w-sm text-sm text-slate2/60">{loadError}</p>
          <button className="btn-primary mt-5" onClick={loadAll}>Réessayer</button>
        </main>
      </div>
    );
  }

  return (
    <div>
      <Topbar title="Commandes" />
      <main className="space-y-4 p-6">
        {/* Filters */}
        <div className="card flex flex-wrap items-end gap-3 p-4">
          <div className="min-w-56 flex-1">
            <label htmlFor="q" className="mb-1 block text-xs font-medium text-slate2/60">Recherche</label>
            <input id="q" className="input" placeholder="N°, client, téléphone, produit…"
                   value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div>
            <label htmlFor="f-status" className="mb-1 block text-xs font-medium text-slate2/60">Statut</label>
            <select id="f-status" className="input w-44" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="all">Tous les statuts</option>
              {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="f-carrier" className="mb-1 block text-xs font-medium text-slate2/60">Transporteur</label>
            <select id="f-carrier" className="input w-40" value={carrier} onChange={(e) => setCarrier(e.target.value)}>
              <option value="all">Tous</option>
              {carriers.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="f-from" className="mb-1 block text-xs font-medium text-slate2/60">Du</label>
            <input id="f-from" type="date" className="input w-40" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div>
            <label htmlFor="f-to" className="mb-1 block text-xs font-medium text-slate2/60">Au</label>
            <input id="f-to" type="date" className="input w-40" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <button className="btn-primary" onClick={openNew}>+ Nouvelle commande</button>
        </div>

        {/* Table */}
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="border-b border-mist text-left text-xs uppercase tracking-wide text-slate2/50">
                <th className="px-5 py-3 font-medium">Commande</th>
                <th className="px-3 py-3 font-medium">Client</th>
                <th className="px-3 py-3 font-medium">Produit</th>
                <th className="px-3 py-3 font-medium">Wilaya</th>
                <th className="px-3 py-3 font-medium">Total</th>
                <th className="px-3 py-3 font-medium">Transporteur</th>
                <th className="px-5 py-3 text-right font-medium">Statut</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((o) => (
                <tr key={o.id} className="border-b border-mist/60 transition-colors last:border-0 hover:bg-paper">
                  <td className="px-5 py-3.5">
                    <p className="font-medium text-ink">{o.code}</p>
                    <p className="text-xs text-slate2/50">{o.created_at?.slice(0, 10)}</p>
                  </td>
                  <td className="px-3 py-3.5">
                    <p>{o.customer}</p>
                    <p className="text-xs text-slate2/50">{o.phone}</p>
                  </td>
                  <td className="px-3 py-3.5 text-slate2/80">{o.product}</td>
                  <td className="px-3 py-3.5">{wilayaName(o.wilaya_code)}</td>
                  <td className="px-3 py-3.5 font-medium">{fmtDA(o.total)}</td>
                  <td className="px-3 py-3.5">{o.carrierName}</td>
                  <td className="px-5 py-3.5 text-right"><StatusBadge status={o.status} /></td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-sm text-slate2/50">
                    Aucune commande ne correspond à ces filtres. Modifiez la recherche ou ajoutez une commande.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-slate2/50">{filtered.length} commande(s) affichée(s)</p>
      </main>

      {/* New order */}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Nouvelle commande"
        subtitle="Le total se calcule sur le prix du produit × quantité."
        size="lg"
      >
        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate2/60">Client</label>
              <input className="input" value={form.customer_name} onChange={set("customer_name")} placeholder="Ahmed B." autoFocus />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate2/60">Téléphone</label>
              <input className="input" value={form.phone} onChange={set("phone")} placeholder="0661 23 45 67" />
            </div>
          </div>

          <div className="grid grid-cols-[1fr_90px] gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate2/60">Produit</label>
              <select className="input" value={form.productId} onChange={set("productId")}>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} — {fmtDA(p.price)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate2/60">Qté</label>
              <input type="number" min="1" className="input" value={form.qty} onChange={set("qty")} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate2/60">Wilaya</label>
              <select className="input" value={form.wilaya_code} onChange={set("wilaya_code")}>
                <option value="">—</option>
                {wilayas.map((w) => <option key={w.code} value={w.code}>{w.name_fr}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate2/60">Commune</label>
              <input className="input" value={form.commune} onChange={set("commune")} placeholder="El Bouni" />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate2/60">Adresse</label>
            <input className="input" value={form.address} onChange={set("address")} placeholder="Cité 1000 logements, bât. C" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate2/60">Transporteur</label>
              <select className="input" value={form.carrier} onChange={set("carrier")}>
                <option value="">—</option>
                {carriers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate2/60">Statut initial</label>
              <select className="input" value={form.status} onChange={set("status")}>
                {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg bg-paper px-4 py-3">
            <span className="text-sm text-slate2/70">Total commande</span>
            <span className="font-display text-lg font-bold text-ink">{fmtDA(previewTotal)}</span>
          </div>

          {err && <p className="text-xs text-brick">{err}</p>}
          <div className="flex justify-end gap-2 border-t border-mist pt-4">
            <button type="button" className="btn-ghost" onClick={() => setOpen(false)} disabled={saving}>Annuler</button>
            <button type="submit" className="btn-primary" disabled={saving}>{saving ? "Création…" : "Créer la commande"}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

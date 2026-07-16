"use client";
import { useEffect, useState } from "react";
import Topbar from "@/components/Topbar";
import StatusBadge from "@/components/StatusBadge";
import Modal from "@/components/Modal";
import Pagination from "@/components/Pagination";
import SortHeader from "@/components/SortHeader";
import { STATUS } from "@/lib/status";
import { client } from "@/lib/client";
import { fmtDA } from "@/lib/format";
import Loading from "@/components/Loading";
import ErrorState from "@/components/ErrorState";

const emptyForm = () => ({
  customer_name: "", phone: "", productId: "", qty: 1,
  wilaya_code: "", commune: "", address: "", carrier: "", status: "to_confirm",
});

const PAGE_SIZE = 20;

export default function OrdersPage() {
  const [orders, setOrders] = useState([]);
  const [count, setCount] = useState(0);
  const [products, setProducts] = useState([]);
  const [carriers, setCarriers] = useState([]);
  const [wilayas, setWilayas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [listLoading, setListLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [exporting, setExporting] = useState(false);

  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [carrier, setCarrier] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState("-created_at");

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm());
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);

  // Build the API query from the active filters (server-side filtering + paging,
  // so filters cover every order, not just the current page).
  const params = () => ({
    page,
    ordering: sort || undefined,
    search: q || undefined,
    status: status !== "all" ? status : undefined,
    carrier: carrier !== "all" ? carrier : undefined,
    created_after: from || undefined,
    created_before: to || undefined,
  });

  // Reference data (products, carriers, wilayas) — loaded once.
  async function loadRefs() {
    try {
      const [productsRes, carriersRes, wilayasRes] = await Promise.all([
        client.products.list(),
        client.shipping.carriers(),
        client.core.wilayas(),
      ]);
      setProducts(productsRes.results ?? productsRes);
      setCarriers(carriersRes.results ?? carriersRes);
      setWilayas(wilayasRes.results ?? wilayasRes);
    } catch (e) {
      setLoadError(e?.message || "Impossible de charger les données.");
    }
  }

  async function loadOrders() {
    setListLoading(true);
    setLoadError("");
    try {
      const res = await client.orders.list(params());
      setOrders(res.results ?? res);
      setCount(res.count ?? (res.results ?? res).length);
    } catch (e) {
      setLoadError(e?.message || "Impossible de charger les commandes.");
    } finally {
      setListLoading(false);
      setLoading(false);
    }
  }

  async function loadAll() { await Promise.all([loadRefs(), loadOrders()]); }

  useEffect(() => { loadRefs(); }, []);
  // Refetch when filters/page change; debounce the free-text search.
  useEffect(() => {
    const t = setTimeout(loadOrders, q ? 300 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, status, carrier, from, to, page, sort]);
  // Any filter change resets to page 1.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setPage(1); }, [q, status, carrier, from, to]);

  const wilayaName = (code) => wilayas.find((w) => w.code === code)?.name_fr ?? "";

  async function exportCsv() {
    setExporting(true);
    try {
      await client.orders.export(params());
    } catch (e) {
      setLoadError(e?.message || "Export impossible.");
    } finally {
      setExporting(false);
    }
  }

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
        <main><Loading label="Chargement des commandes…" /></main>
      </div>
    );
  }

  if (loadError) {
    return (
      <div>
        <Topbar title="Commandes" />
        <main>
          <ErrorState title="Impossible de charger les commandes" message={loadError} onRetry={loadAll} />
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
              {carriers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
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
          <button className="btn-ghost" onClick={exportCsv} disabled={exporting || count === 0}>
            {exporting ? "Export…" : "⭳ Exporter CSV"}
          </button>
          <button className="btn-primary" onClick={openNew}>+ Nouvelle commande</button>
        </div>

        {/* Table */}
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="border-b border-mist text-left text-xs uppercase tracking-wide text-slate2/50">
                <SortHeader field="created_at" sort={sort} onSort={setSort} className="px-5">Commande</SortHeader>
                <th className="px-3 py-3 font-medium">Client</th>
                <th className="px-3 py-3 font-medium">Produit</th>
                <th className="px-3 py-3 font-medium">Wilaya</th>
                <SortHeader field="total" sort={sort} onSort={setSort}>Total</SortHeader>
                <th className="px-3 py-3 font-medium">Transporteur</th>
                <SortHeader field="status" sort={sort} onSort={setSort} align="right" className="px-5">Statut</SortHeader>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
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
              {orders.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-sm text-slate2/50">
                    {listLoading ? "Chargement…" : "Aucune commande ne correspond à ces filtres. Modifiez la recherche ou ajoutez une commande."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination page={page} count={count} pageSize={PAGE_SIZE} onPage={setPage} />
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

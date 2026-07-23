"use client";
import { useEffect, useState } from "react";
import Topbar from "@/components/Topbar";
import StatusBadge from "@/components/StatusBadge";
import Modal from "@/components/Modal";
import Pagination from "@/components/Pagination";
import SortHeader from "@/components/SortHeader";
import WilayaCommuneFields from "@/components/WilayaCommuneFields";
import { STATUS, isEditable } from "@/lib/status";
import { client } from "@/lib/client";
import { fmtDA } from "@/lib/format";
import Loading from "@/components/Loading";
import ErrorState from "@/components/ErrorState";

const emptyForm = () => ({
  customer_name: "", phone: "", productId: "", variantId: "", qty: 1,
  wilaya_code: "", commune: "", address: "", carrier: "", status: "to_confirm",
  // The imported product label, kept so we can show the seller what the source
  // actually said when it matches nothing in the catalog.
  productName: "",
});

// A plain product always has exactly one implicit "default" variant (blank
// name — see backend ProductViewSet.perform_create). Only offer a picker when
// there's more than one real, named variant (Taille/Couleur/...) to choose from.
const namedVariants = (p) => (p?.variants || []).filter((v) => v.name);

// Lowercase, strip accents, collapse whitespace — mirrors the backend's
// _norm_name in apps/intake/pipeline.py so both sides match a product the same
// way ("T-Shirt  Oversize" == "t-shirt oversize").
const normName = (s) =>
  (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase().replace(/\s+/g, " ");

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

  const [open, setOpen] = useState(false);          // create/edit modal
  const [editingId, setEditingId] = useState(null); // null = creating
  const [form, setForm] = useState(emptyForm());
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);

  const [delTarget, setDelTarget] = useState(null); // order row pending delete
  const [deleting, setDeleting] = useState(false);

  // Manual Google Sheets poll — lets a seller pull new orders immediately
  // instead of waiting up to 1 minute for the Celery beat schedule.
  const [polling, setPolling] = useState(false);
  const [pollMsg, setPollMsg] = useState("");       // toast line, e.g. "3 nouvelles commandes"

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

  // Pull new orders from the shop's Google Sheets sources immediately, then
  // reload the list so they show up. Shows a short toast with the count.
  async function pollNow() {
    setPolling(true);
    setPollMsg("");
    try {
      const res = await client.intake.pollNow();
      const total = res?.new_orders ?? 0;
      setPollMsg(
        total > 0
          ? `${total} nouvelle${total > 1 ? "s" : ""} commande${total > 1 ? "s" : ""} importée${total > 1 ? "s" : ""}`
          : "Aucune nouvelle commande"
      );
      await loadOrders();
    } catch (e) {
      setPollMsg(e?.message || "Synchronisation impossible.");
    } finally {
      setPolling(false);
      // Auto-hide the toast after 4 seconds.
      setTimeout(() => setPollMsg(""), 4000);
    }
  }

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const selectedProduct = products.find((p) => String(p.id) === String(form.productId));
  const selectableVariants = namedVariants(selectedProduct);
  const selectedVariant = (selectedProduct?.variants || []).find((v) => String(v.id) === String(form.variantId));
  const unitPrice = selectedVariant?.price_override != null ? Number(selectedVariant.price_override) : Number(selectedProduct?.price || 0);
  const previewTotal = selectedProduct ? unitPrice * (Number(form.qty) || 1) : 0;

  // The variant a product defaults to when picked: the first named variant if
  // there's a real choice to make, otherwise its single implicit variant (if any).
  function defaultVariantId(product) {
    const named = namedVariants(product);
    return named.length > 1 ? named[0].id : (product?.variants?.[0]?.id ?? "");
  }

  function selectProduct(e) {
    const productId = e.target.value;
    const product = products.find((p) => String(p.id) === String(productId));
    setForm((f) => ({ ...f, productId, variantId: defaultVariantId(product) }));
  }

  function openNew() {
    const first = products[0];
    setForm({ ...emptyForm(), productId: first?.id ?? "", variantId: defaultVariantId(first) });
    setEditingId(null);
    setErr("");
    setOpen(true);
  }

  async function openEdit(order) {
    // Fetch the FULL order detail — the list row only carries a display string
    // for the product ("T-shirt XL × 2"), not the real product/variant IDs we
    // need to prefill the pickers. The detail endpoint returns the items array
    // with actual `product`, `variant`, and `qty` values.
    setErr("");
    setOpen(true);
    setEditingId(order.id);
    // Seed the form with the fields we already have from the list row so the
    // modal isn't blank during the fetch.
    setForm((f) => ({
      ...f,
      customer_name: order.customer || "",
      phone: order.phone || "",
      productId: "",
      variantId: "",
      qty: 1,
      wilaya_code: order.wilaya_code ? String(order.wilaya_code) : "",
      commune: order.commune || "",
      address: order.address || "",
      carrier: order.carrier ? String(order.carrier) : "",
      status: order.status || "to_confirm",
    }));
    try {
      const detail = await client.orders.get(order.id);
      const firstItem = detail.items?.[0];
      // `product` is a NULLABLE FK: orders imported before intake started
      // linking the catalog (and any whose product was deleted) carry only the
      // `product_name` text snapshot. `String(null)` used to yield "null",
      // which matches no <option>, so the picker silently showed the FIRST
      // product. Fall back to matching the snapshot by name.
      let productId = firstItem?.product != null ? String(firstItem.product) : "";
      let variantId = firstItem?.variant != null ? String(firstItem.variant) : "";
      if (!productId && firstItem?.product_name) {
        const target = normName(firstItem.product_name);
        const match = products.find((p) => normName(p.name) === target);
        if (match) {
          productId = String(match.id);
          if (!variantId) variantId = String(defaultVariantId(match) ?? "");
        }
      }
      setForm((f) => ({
        ...f,
        productId,
        variantId,
        productName: firstItem?.product_name || "",
        qty: firstItem?.qty || 1,
      }));
    } catch (e) {
      setErr("Impossible de charger le détail de la commande.");
    }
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
      const payload = {
        customer_name: form.customer_name,
        phone: form.phone,
        wilaya_code: form.wilaya_code ? Number(form.wilaya_code) : null,
        commune: form.commune,
        address: form.address,
        carrier: form.carrier ? Number(form.carrier) : null,
        status: form.status,
        items: [{
          product: Number(form.productId),
          variant: form.variantId ? Number(form.variantId) : undefined,
          qty: Number(form.qty) || 1,
        }],
      };
      if (editingId) {
        await client.orders.update(editingId, payload);
      } else {
        await client.orders.create(payload);
      }
      setOpen(false);
      await loadAll(); // re-fetch so the updated order (with backend-computed code/total) shows up
    } catch (e) {
      // DRF validation errors come back as { field: ["msg"] } — surface the first one.
      const body = e?.body;
      const first = body && typeof body === "object" ? (body.detail || Object.values(body)[0]?.[0]) : null;
      setErr(first || e?.message || "Impossible d'enregistrer la commande.");
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!delTarget) return;
    setDeleting(true);
    try {
      await client.orders.remove(delTarget.id);
      setDelTarget(null);
      await loadOrders();
    } catch (e) {
      const body = e?.body;
      const first = body && typeof body === "object" ? (body.detail || Object.values(body)[0]?.[0]) : null;
      setLoadError(first || e?.message || "Suppression impossible.");
      setDelTarget(null);
    } finally {
      setDeleting(false);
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
          <button className="btn-ghost" onClick={pollNow} disabled={polling}
                  title="Importer les nouvelles commandes des Google Sheets maintenant">
            {polling ? "⟳ Synchronisation…" : "⟳ Synchroniser"}
          </button>
          <button className="btn-ghost" onClick={exportCsv} disabled={exporting || count === 0}>
            {exporting ? "Export…" : "⭳ Exporter CSV"}
          </button>
          <button className="btn-primary" onClick={openNew}>+ Nouvelle commande</button>
          {pollMsg && (
            <span className="ml-auto self-center text-xs font-medium text-jade">{pollMsg}</span>
          )}
        </div>

        {/* Table */}
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[920px] text-sm">
            <thead>
              <tr className="border-b border-mist text-left text-xs uppercase tracking-wide text-slate2/50">
                <SortHeader field="created_at" sort={sort} onSort={setSort} className="px-5">Commande</SortHeader>
                <th className="px-3 py-3 font-medium">Client</th>
                <th className="px-3 py-3 font-medium">Produit</th>
                <th className="px-3 py-3 font-medium">Wilaya</th>
                <th className="px-3 py-3 font-medium">Commune</th>
                <SortHeader field="total" sort={sort} onSort={setSort}>Total</SortHeader>
                <th className="px-3 py-3 font-medium">Transporteur</th>
                <SortHeader field="status" sort={sort} onSort={setSort}>Statut</SortHeader>
                <th className="px-5 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => {
                const editable = isEditable(o.status);
                return (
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
                    <td className="px-3 py-3.5 text-slate2/80">{o.commune || "—"}</td>
                    <td className="px-3 py-3.5 font-medium">{fmtDA(o.total)}</td>
                    <td className="px-3 py-3.5">{o.carrierName}</td>
                    <td className="px-3 py-3.5"><StatusBadge status={o.status} /></td>
                    <td className="px-5 py-3.5">
                      <div className="flex justify-end gap-2">
                        {editable ? (
                          <>
                            <button
                              onClick={() => openEdit(o)}
                              className="rounded-md px-2.5 py-1 text-xs font-medium text-jade hover:bg-jade-soft"
                              title="Modifier la commande"
                            >
                              ✎ Modifier
                            </button>
                            <button
                              onClick={() => setDelTarget(o)}
                              className="rounded-md px-2.5 py-1 text-xs font-medium text-brick hover:bg-brick-soft"
                              title="Supprimer la commande"
                            >
                              🗑 Supprimer
                            </button>
                          </>
                        ) : (
                          <span className="text-xs text-slate2/40" title="Colis déjà expédié ou clôturé">
                            Verrouillée
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {orders.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-5 py-12 text-center text-sm text-slate2/50">
                    {listLoading ? "Chargement…" : "Aucune commande ne correspond à ces filtres. Modifiez la recherche ou ajoutez une commande."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination page={page} count={count} pageSize={PAGE_SIZE} onPage={setPage} />
      </main>

      {/* Create / Edit order */}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editingId ? "Modifier la commande" : "Nouvelle commande"}
        subtitle={editingId ? "Le total se recalcule sur le prix du produit × quantité." : "Le total se calcule sur le prix du produit × quantité."}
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
              <select className="input" value={form.productId} onChange={selectProduct}>
                {/* Without an empty option a non-matching value makes the browser
                    display the first product as if it were selected. */}
                {!form.productId && (
                  <option value="">
                    {form.productName ? `Non reconnu : « ${form.productName} » — choisir` : "— Choisir un produit —"}
                  </option>
                )}
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} — {fmtDA(p.price)}</option>
                ))}
              </select>
              {!form.productId && form.productName && (
                <p className="mt-1 text-xs text-brick">
                  « {form.productName} » ne correspond à aucun produit du catalogue. Sélectionnez-le manuellement.
                </p>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate2/60">Qté</label>
              <input type="number" min="1" className="input" value={form.qty} onChange={set("qty")} />
            </div>
          </div>

          {selectableVariants.length > 1 && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate2/60">Variante</label>
              <select className="input" value={form.variantId} onChange={set("variantId")}>
                {selectableVariants.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}{v.price_override != null ? ` — ${fmtDA(v.price_override)}` : ""}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <WilayaCommuneFields
              compact
              wilaya={form.wilaya_code}
              commune={form.commune}
              onWilaya={(v) => setForm((f) => ({ ...f, wilaya_code: v }))}
              onCommune={(v) => setForm((f) => ({ ...f, commune: v }))}
            />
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
              <label className="mb-1 block text-xs font-medium text-slate2/60">Statut</label>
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
            <button type="submit" className="btn-primary" disabled={saving}>{saving ? (editingId ? "Enregistrement…" : "Création…") : (editingId ? "Enregistrer" : "Créer la commande")}</button>
          </div>
        </form>
      </Modal>

      {/* Delete confirmation */}
      <Modal
        open={!!delTarget}
        onClose={() => !deleting && setDelTarget(null)}
        title="Supprimer la commande"
        subtitle={delTarget ? `${delTarget.code} — ${delTarget.customer}` : ""}
        size="sm"
      >
        <p className="text-sm text-slate2/70">
          Cette action est irréversible. La commande sera définitivement supprimée,
          ainsi que ses articles et son historique de statut.
        </p>
        <div className="mt-6 flex justify-end gap-2 border-t border-mist pt-4">
          <button type="button" className="btn-ghost" onClick={() => setDelTarget(null)} disabled={deleting}>Annuler</button>
          <button type="button" className="btn-danger" onClick={confirmDelete} disabled={deleting}>
            {deleting ? "Suppression…" : "Supprimer définitivement"}
          </button>
        </div>
      </Modal>
    </div>
  );
}
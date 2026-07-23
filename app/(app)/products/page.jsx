"use client";
import { useEffect, useState } from "react";
import Topbar from "@/components/Topbar";
import Modal from "@/components/Modal";
import RecordClip from "@/components/RecordClip";
import BarcodeLabelsModal from "@/components/BarcodeLabelsModal";
import Pagination from "@/components/Pagination";
import Loading from "@/components/Loading";
import ErrorState from "@/components/ErrorState";
import { client } from "@/lib/client";
import { fmtDA } from "@/lib/format";
import { VARIANT_PRESETS, optionsFromVariants, buildVariants } from "@/lib/inventory";
import ImageUpload from "@/components/ImageUpload";
import FormatGuide from "@/components/FormatGuide";

const EMPTY = { name: "", sku: "", price: "", cost: "", stock: "", active: true, image: null };

// Read helpers tolerate both live (backend serializer) and mock field names,
// so the page renders correctly whichever data source is active.
const pStock = (p) => p.stock_qty ?? p.stock ?? 0;
const pActive = (p) => p.is_active ?? p.active ?? true;
const pCost = (p) => p.cost_price ?? p.cost ?? 0;
const pClip = (p) => p.hasCallClip ?? p.clip ?? false;

const PAGE_SIZE = 20;

export default function ProductsPage() {
  const [products, setProducts] = useState([]);
  const [count, setCount] = useState(0);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [selected, setSelected] = useState(() => new Set()); // product ids checked
  const [deleting, setDeleting] = useState(false);
  const [selectAllMode, setSelectAllMode] = useState(false); // "select all N products" across all pages

  const [variantsFor, setVariantsFor] = useState(null);
  const [labelsFor, setLabelsFor] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null); // product being edited, or null for new
  const [form, setForm] = useState(EMPTY);
  const [recording, setRecording] = useState(null); // product whose clip we're recording
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    setLoadError("");
    try {
      const res = await client.products.list({ page, search: q || undefined });
      setProducts(res.results ?? res);
      setCount(res.count ?? (res.results ?? res).length);
    } catch (e) {
      setLoadError(e?.message || "Impossible de charger les produits.");
    } finally {
      setLoading(false);
    }
  }
  // Refetch when the page or (debounced) search changes.
  useEffect(() => {
    const t = setTimeout(load, q ? 300 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, page]);
  // A new search resets to page 1.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setPage(1); }, [q]);

  function openNew() {
    setEditing(null);
    setForm(EMPTY);
    setErr("");
    setFormOpen(true);
  }
  function openEdit(p) {
    setEditing(p);
    setForm({ name: p.name, sku: p.sku, price: p.price, cost: pCost(p), stock: pStock(p), active: pActive(p), image: p.image ?? null });
    setErr("");
    setFormOpen(true);
  }

  // Surface a DRF error body ({ field: ["msg"] }) or a plain message.
  const apiMessage = (e, fallback) => {
    const body = e?.body;
    const first = body && typeof body === "object" ? Object.values(body)[0]?.[0] : null;
    return first || e?.message || fallback;
  };

  async function submit(e) {
    e.preventDefault();
    if (!form.name.trim() || !form.sku.trim()) {
      setErr("Le nom et le SKU sont obligatoires.");
      return;
    }
    const dup = products.find(
      (p) => p.sku.toLowerCase() === form.sku.trim().toLowerCase() && p.id !== editing?.id
    );
    if (dup) {
      setErr("Ce SKU existe déjà — il doit être unique dans la boutique.");
      return;
    }
    // Map form → backend field names. image is a URLField: the ImageUpload
    // component already POSTed the bytes to /uploads/ and gave us back the
    // hosted URL, so we just persist that URL string here.
    const payload = {
      name: form.name.trim(),
      sku: form.sku.trim(),
      price: Number(form.price) || 0,
      cost_price: Number(form.cost) || 0,
      stock_qty: Number(form.stock) || 0,
      is_active: form.active,
      image: form.image || null,
    };
    setErr("");
    setSaving(true);
    try {
      if (editing) await client.products.update(editing.id, payload);
      else await client.products.create(payload);
      setFormOpen(false);
      await load();
    } catch (e) {
      setErr(apiMessage(e, "Impossible d'enregistrer le produit."));
    } finally {
      setSaving(false);
    }
  }

  async function toggle(p) {
    try {
      await client.products.update(p.id, { is_active: !pActive(p) });
      await load();
    } catch (e) {
      setLoadError(apiMessage(e, "Impossible de changer l'état du produit."));
    }
  }

  async function remove(p) {
    if (!window.confirm(`Supprimer « ${p.name} » ? Cette action est définitive.`)) return;
    try {
      await client.products.remove(p.id);
      await load();
    } catch (e) {
      setLoadError(apiMessage(e, "Impossible de supprimer le produit."));
    }
  }

  // ---- Multi-select delete ----
  const allOnPageSelected = products.length > 0 && products.every((p) => selected.has(p.id));
  // "Select all N products" (Gmail-style) — when the whole current page is
  // selected AND there are more pages, we offer to select everything. This is
  // the only way to trigger the "Tout supprimer" button with paginated tables.
  const canSelectAll = allOnPageSelected && count > products.length && !selectAllMode;
  const totalSelected = selectAllMode ? count : selected.size;

  function toggleSelect(id) {
    setSelectAllMode(false); // any manual toggle exits "select all" mode
    setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  }
  function toggleSelectPage() {
    setSelectAllMode(false);
    setSelected((s) => {
      const n = new Set(s);
      if (allOnPageSelected) products.forEach((p) => n.delete(p.id));
      else products.forEach((p) => n.add(p.id));
      return n;
    });
  }
  function selectAllEverywhere() {
    setSelectAllMode(true);
  }
  function clearSelection() {
    setSelectAllMode(false);
    setSelected(new Set());
  }

  async function deleteSelected() {
    if (!selected.size) return;
    if (!window.confirm(`Supprimer ${selected.size} produit(s) sélectionné(s) ? Cette action est définitive.`)) return;
    setDeleting(true);
    try {
      await client.products.bulkDelete({ ids: [...selected] });
      const wipedWholePage = products.length > 0 && products.every((p) => selected.has(p.id));
      setSelected(new Set());
      if (wipedWholePage && page > 1) setPage((p) => p - 1); // reload via effect
      else await load();
    } catch (e) {
      setLoadError(apiMessage(e, "Suppression impossible."));
    } finally {
      setDeleting(false);
    }
  }

  async function deleteAll() {
    if (!window.confirm(`Supprimer TOUS les ${count} produits de la boutique ? Action définitive et irréversible.`)) return;
    setDeleting(true);
    try {
      await client.products.bulkDelete({ all: true });
      setSelected(new Set());
      if (page !== 1) setPage(1); else await load();
    } catch (e) {
      setLoadError(apiMessage(e, "Suppression impossible."));
    } finally {
      setDeleting(false);
    }
  }

  async function saveClip(productId, blob) {
    try {
      await client.products.uploadCallConfig(productId, blob);
      setRecording(null);
      await load();
    } catch (e) {
      // Bubbled up inside the RecordClip modal via alert — call-config endpoint
      // may not be enabled yet on the backend.
      alert(apiMessage(e, "Impossible d'enregistrer le clip IVR."));
    }
  }

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  if (loading) {
    return (
      <div>
        <Topbar title="Produits" />
        <main><Loading label="Chargement des produits…" /></main>
      </div>
    );
  }

  if (loadError) {
    return (
      <div>
        <Topbar title="Produits" />
        <main>
          <ErrorState title="Impossible de charger les produits" message={loadError} onRetry={load} />
        </main>
      </div>
    );
  }

  return (
    <div>
      <Topbar title="Produits" />
      <main className="space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate2/60">
            {count} produit{count > 1 ? "s" : ""} · les clips audio alimentent l&rsquo;appel de confirmation.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input className="input w-56" placeholder="Rechercher (nom, SKU)…" value={q} onChange={(e) => setQ(e.target.value)} />
            <button className="btn-ghost" onClick={() => setImportOpen(true)}>Importer</button>
            <button className="btn-primary" onClick={openNew}>+ Nouveau produit</button>
          </div>
        </div>

        {/* Gmail-style "select all N products" prompt — appears when the whole
            current page is selected and there are more pages. Clicking it enters
            "select all" mode, which reveals the "Tout supprimer" button. */}
        {canSelectAll && (
          <div className="flex items-center justify-between rounded-lg bg-jade-soft/60 px-4 py-2">
            <span className="text-sm text-slate2/70">
              Tous les {products.length} produits de cette page sont sélectionnés.
            </span>
            <button onClick={selectAllEverywhere} className="text-sm font-medium text-jade hover:underline">
              Sélectionner les {count} produits
            </button>
          </div>
        )}

        {/* Bulk actions bar — only visible when products are selected */}
        {totalSelected > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-mist bg-paper px-4 py-2.5">
            <span className="text-sm text-slate2/70">
              {selectAllMode
                ? `Tous les ${count} produits sélectionnés`
                : `${selected.size} produit(s) sélectionné(s)`}
            </span>
            <div className="flex items-center gap-2">
              <button className="text-xs font-medium text-slate2/60 hover:text-ink" onClick={clearSelection}>Effacer</button>
              {!selectAllMode && (
                <button className="rounded-lg bg-brick px-3 py-1.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
                  onClick={deleteSelected} disabled={deleting}>
                  {deleting ? "Suppression…" : `Supprimer (${selected.size})`}
                </button>
              )}
              {/* "Delete ALL" only appears in select-all mode (everything selected) */}
              {selectAllMode && (
                <button className="rounded-lg border border-brick/40 px-3 py-1.5 text-sm font-medium text-brick hover:bg-brick-soft disabled:opacity-50"
                  onClick={deleteAll} disabled={deleting}>
                  {deleting ? "Suppression…" : `Tout supprimer (${count})`}
                </button>
              )}
            </div>
          </div>
        )}

        <div className="card overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-mist text-left text-xs uppercase tracking-wide text-slate2/50">
                <th className="px-4 py-3">
                  <input type="checkbox" className="h-4 w-4 accent-jade" checked={allOnPageSelected}
                    onChange={toggleSelectPage} title="Tout sélectionner sur cette page" />
                </th>
                <th className="px-2 py-3 font-medium">Produit</th>
                <th className="px-3 py-3 font-medium">SKU</th>
                <th className="px-3 py-3 font-medium">Prix</th>
                <th className="px-3 py-3 font-medium">Stock</th>
                <th className="px-3 py-3 font-medium">Clip d&rsquo;appel (IVR)</th>
                <th className="px-3 py-3 font-medium">État</th>
                <th className="px-5 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id} className={`border-b border-mist/60 last:border-0 hover:bg-paper ${selected.has(p.id) ? "bg-jade-soft/40" : ""}`}>
                  <td className="px-4 py-3.5">
                    <input type="checkbox" className="h-4 w-4 accent-jade" checked={selected.has(p.id)} onChange={() => toggleSelect(p.id)} />
                  </td>
                  <td className="px-2 py-3.5">
                    <div className="flex items-center gap-3">
                      {p.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.image} alt="" className="h-9 w-9 shrink-0 rounded-md border border-mist object-cover" />
                      ) : (
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-mist text-slate2/40">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-4 w-4"><path d="M3 5h18v14H3zM3 15l5-5 4 4 3-3 6 6" /></svg>
                        </span>
                      )}
                      <span className="font-medium text-ink">{p.name}</span>
                    </div>
                  </td>
                  <td className="px-3 py-3.5 text-slate2/60">{p.sku}</td>
                  <td className="px-3 py-3.5 font-medium">{fmtDA(p.price)}</td>
                  <td className="px-3 py-3.5">
                    <span className={pStock(p) === 0 ? "font-medium text-brick" : ""}>{pStock(p)}</span>
                  </td>
                  <td className="px-3 py-3.5">
                    {pClip(p) ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-jade-soft px-2.5 py-1 text-xs font-medium text-jade">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3zM19 10v2a7 7 0 01-14 0v-2M12 19v4"/></svg>
                        Clip produit
                      </span>
                    ) : (
                      <span className="rounded-full bg-mist px-2.5 py-1 text-xs text-slate2/60">Message boutique</span>
                    )}
                  </td>
                  <td className="px-3 py-3.5">
                    <button
                      onClick={() => toggle(p)}
                      className={
                        pActive(p)
                          ? "rounded-full bg-jade-soft px-2.5 py-1 text-xs font-medium text-jade"
                          : "rounded-full bg-mist px-2.5 py-1 text-xs text-slate2/60"
                      }
                      title="Cliquer pour changer l'état"
                    >
                      {pActive(p) ? "Actif" : "Inactif"}
                    </button>
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center justify-end gap-2">
                      <button onClick={() => setRecording(p)} className="text-xs font-medium text-jade hover:underline">
                        {pClip(p) ? "Réenregistrer IVR" : "Enregistrer IVR"}
                      </button>
                      <button onClick={() => setVariantsFor(p)} className="text-xs text-slate2/60 hover:text-ink">
                        Variantes{(p.variants?.length || 0) > 1 ? ` (${p.variants.length})` : ""}
                      </button>
                      <button onClick={() => setLabelsFor(p)} className="text-xs text-slate2/60 hover:text-ink" title="Imprimer les codes-barres">
                        Étiquettes
                      </button>
                      <button onClick={() => openEdit(p)} className="text-xs text-slate2/60 hover:text-ink">
                        Modifier
                      </button>
                      <button onClick={() => remove(p)} className="text-xs text-slate2/50 hover:text-brick">
                        Supprimer
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {products.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-5 py-12 text-center text-sm text-slate2/50">
                    {q ? "Aucun produit ne correspond à cette recherche." : "Aucun produit pour le moment. Ajoutez votre premier produit ou importez un catalogue."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination page={page} count={count} pageSize={PAGE_SIZE} onPage={setPage} />
      </main>

      {/* Variants (inventory module) */}
      {variantsFor && (
        <VariantsModal
          key={variantsFor.id}
          product={products.find((p) => p.id === variantsFor.id)}
          onDone={load}
          onClose={() => setVariantsFor(null)}
        />
      )}

      {/* Barcode labels — print scannable stickers per variant */}
      {labelsFor && (
        <BarcodeLabelsModal
          key={`labels-${labelsFor.id}`}
          product={products.find((p) => p.id === labelsFor.id)}
          onClose={() => setLabelsFor(null)}
        />
      )}

      {/* Import products */}
      <ImportModal open={importOpen} onClose={() => setImportOpen(false)} onDone={load} />

      {/* Add / edit product */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? "Modifier le produit" : "Nouveau produit"}
        subtitle="Prix en DZD · le SKU doit être unique dans la boutique."
      >
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate2/60">Nom du produit</label>
            <input className="input" value={form.name} onChange={set("name")} placeholder="T-shirt Nike vert" autoFocus />
          </div>
          {/* Optional product image — uploaded to B2 via /uploads/, URL persisted on the product */}
          <ImageUpload
            label="Image du produit"
            folder="products"
            value={form.image || ""}
            onChange={(url) => setForm((f) => ({ ...f, image: url || null }))}
            hint="Optionnel · JPG, PNG ou WebP — max 5MB"
          />
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate2/60">SKU</label>
              <input className="input" value={form.sku} onChange={set("sku")} placeholder="TSH-V-01" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate2/60">Prix (DA)</label>
              <input type="number" min="0" className="input" value={form.price} onChange={set("price")} placeholder="3500" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate2/60">Coût (DA)</label>
              <input type="number" min="0" className="input" value={form.cost} onChange={set("cost")} placeholder="1900" />
            </div>
          </div>
          <div className="grid grid-cols-2 items-end gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate2/60">Stock</label>
              <input type="number" min="0" className="input" value={form.stock} onChange={set("stock")} placeholder="42" />
            </div>
            <label className="flex items-center gap-2 pb-2.5 text-sm">
              <input
                type="checkbox"
                className="h-4 w-4 accent-jade"
                checked={form.active}
                onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
              />
              Produit actif
            </label>
          </div>
          {err && <p className="text-xs text-brick">{err}</p>}
          <div className="flex justify-end gap-2 border-t border-mist pt-4">
            <button type="button" className="btn-ghost" onClick={() => setFormOpen(false)} disabled={saving}>Annuler</button>
            <button type="submit" className="btn-primary" disabled={saving}>{saving ? "Enregistrement…" : editing ? "Enregistrer" : "Ajouter le produit"}</button>
          </div>
        </form>
      </Modal>

      {/* Record IVR clip for a product */}
      <Modal
        open={!!recording}
        onClose={() => setRecording(null)}
        title={`Clip d'appel IVR — ${recording?.name || ""}`}
        subtitle="Enregistré et joué au client lors de l'appel de confirmation."
      >
        {recording && (
          <RecordClip
            product={recording}
            existingUrl={null}
            onClose={() => setRecording(null)}
            onSave={(clipUrl, blob) => saveClip(recording.id, blob)}
          />
        )}
      </Modal>
    </div>
  );
}

// Simulated fetches — a real backend would call /import/{source} (Sheets API,
// Shopify Admin API). Here they return sample rows so the flow is demonstrable.
const SAMPLE_SHEET = [
  { name: "Sweat à capuche", sku: "SWT-01", price: 4200, cost: 2300, stock: 25 },
  { name: "Jean slim bleu", sku: "JEA-02", price: 5600, cost: 3100, stock: 18 },
  { name: "Ceinture cuir", sku: "CEI-03", price: 1800, cost: 900, stock: 40 },
];
const SAMPLE_SHOPIFY = [
  { name: "Sneakers Air", sku: "SNK-AIR", price: 8900, cost: 5200, stock: 12 },
  { name: "Casquette logo", sku: "CAP-LG", price: 2200, cost: 1100, stock: 30 },
];

function parseCsv(text) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const rows = lines.map((line) => {
    const p = line.split(/[,\t;]/).map((s) => s.trim());
    return { name: p[0], sku: p[1], price: p[2], cost: p[3], stock: p[4] };
  });
  // drop a header row if the price column isn't numeric
  if (rows.length && isNaN(Number(rows[0].price))) rows.shift();
  return rows.filter((r) => r.name);
}

function ImportModal({ open, onClose, onDone }) {
  const [src, setSrc] = useState("csv");
  const [csv, setCsv] = useState("");
  const [sheet, setSheet] = useState("");
  const [shopify, setShopify] = useState("");
  const [rows, setRows] = useState([]);      // preview
  const [picked, setPicked] = useState({});  // index -> bool
  const [done, setDone] = useState(0);
  const [busy, setBusy] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState("");

  function preview(list) {
    setRows(list);
    setPicked(Object.fromEntries(list.map((_, i) => [i, true])));
    setDone(0);
    setError("");
  }
  const chosen = rows.filter((_, i) => picked[i]);

  // Fetch a real published Google Sheet via the backend's fetch-sheet endpoint.
  // The backend downloads the CSV export and parses it (handles French/English
  // headers + headerless positional sheets), returning normalized rows.
  async function fetchSheet() {
    if (!sheet.trim()) return;
    setFetching(true);
    setError("");
    try {
      const res = await client.products.fetchSheet(sheet.trim());
      preview(res.rows || []);
    } catch (e) {
      const body = e?.body;
      const msg = body && typeof body === "object" ? (body.detail || Object.values(body)[0]?.[0]) : null;
      setError(msg || e?.message || "Feuille inaccessible.");
    } finally {
      setFetching(false);
    }
  }

  const [skipped, setSkipped] = useState(0);

  async function doImport() {
    if (!chosen.length) return;
    setBusy(true);
    setError("");
    try {
      // The backend returns the *real* counts: rows whose SKU already exists in
      // the shop are skipped (not re-created), so report those too rather than
      // assuming everything selected was imported.
      const res = await client.products.importBulk(chosen);
      setDone(res?.imported ?? chosen.length);
      setSkipped(res?.skipped ?? 0);
      setRows([]); setCsv(""); setSheet(""); setShopify("");
      await onDone?.();
    } catch (e) {
      setError(e?.message || "Import impossible (endpoint non disponible ?).");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Importer des produits" subtitle="Depuis un fichier, Google Sheets ou Shopify — un ou plusieurs." size="lg">
      <div className="space-y-4">
        <div className="flex gap-1 border-b border-mist">
          {[["csv", "CSV / Coller"], ["sheet", "Google Sheets"], ["shopify", "Shopify"]].map(([k, l]) => (
            <button key={k} onClick={() => { setSrc(k); setRows([]); setDone(0); }}
              className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${src === k ? "border-jade text-ink" : "border-transparent text-slate2/60 hover:text-ink"}`}>{l}</button>
          ))}
        </div>

        {src === "csv" && (
          <div className="space-y-2">
            <label className="mb-1 block text-xs font-medium text-slate2/60">Une ligne par produit : <code>nom, sku, prix, coût, stock</code></label>
            <textarea rows={5} className="input font-mono text-xs" value={csv} onChange={(e) => setCsv(e.target.value)}
              placeholder={"T-shirt blanc, TSH-W, 2500, 1200, 30\nMug logo, MUG-01, 900, 400, 100"} />
            <button className="btn-ghost mt-2" onClick={() => preview(parseCsv(csv))} disabled={!csv.trim()}>Prévisualiser</button>
            <FormatGuide kind="products" />
          </div>
        )}
        {src === "sheet" && (
          <div className="space-y-2">
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <label className="mb-1 block text-xs font-medium text-slate2/60">Lien / ID Google Sheet</label>
                <input className="input" value={sheet} onChange={(e) => setSheet(e.target.value)} placeholder="https://docs.google.com/…" />
              </div>
              <button className="btn-ghost" onClick={fetchSheet} disabled={!sheet.trim() || fetching}>{fetching ? "Lecture…" : "Récupérer"}</button>
            </div>
            <FormatGuide kind="products" />
          </div>
        )}
        {src === "shopify" && (
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <label className="mb-1 block text-xs font-medium text-slate2/60">Domaine boutique Shopify</label>
              <input className="input" value={shopify} onChange={(e) => setShopify(e.target.value)} placeholder="ma-boutique.myshopify.com" />
            </div>
            <button className="btn-ghost" onClick={() => preview(SAMPLE_SHOPIFY)} disabled={!shopify.trim()}>Récupérer</button>
          </div>
        )}

        {done > 0 && (
          <div className="rounded-lg bg-jade-soft px-4 py-3 text-sm font-medium text-jade">
            {done} produit(s) importé(s) ✓
            {skipped > 0 && <span className="ml-1 font-normal text-slate2/60">· {skipped} ignoré(s) (SKU déjà existant)</span>}
          </div>
        )}
        {error && <div className="rounded-lg bg-brick-soft px-4 py-3 text-sm font-medium text-brick">{error}</div>}

        {rows.length > 0 && (
          <div className="space-y-2">
            <div className="max-h-64 overflow-y-auto rounded-lg border border-mist">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-mist text-left text-[11px] uppercase text-slate2/50">
                  <th className="px-3 py-2"><input type="checkbox" className="h-4 w-4 accent-jade" checked={chosen.length === rows.length}
                    onChange={(e) => setPicked(Object.fromEntries(rows.map((_, i) => [i, e.target.checked])))} /></th>
                  <th className="px-3 py-2 font-medium">Nom</th><th className="px-3 py-2 font-medium">SKU</th>
                  <th className="px-3 py-2 font-medium">Prix</th><th className="px-3 py-2 font-medium">Stock</th>
                </tr></thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i} className="border-b border-mist/60 last:border-0">
                      <td className="px-3 py-2"><input type="checkbox" className="h-4 w-4 accent-jade" checked={!!picked[i]} onChange={(e) => setPicked((p) => ({ ...p, [i]: e.target.checked }))} /></td>
                      <td className="px-3 py-2 text-ink">{r.name}</td>
                      <td className="px-3 py-2 font-mono text-xs text-slate2/60">{r.sku}</td>
                      <td className="px-3 py-2">{fmtDA(Number(r.price) || 0)}</td>
                      <td className="px-3 py-2">{r.stock || 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-slate2/50">Le stock importé alimente l&rsquo;emplacement par défaut (module Stock).</p>
          </div>
        )}

        <div className="flex justify-end gap-2 border-t border-mist pt-4">
          <button className="btn-ghost" onClick={onClose}>Fermer</button>
          <button className="btn-primary" disabled={!chosen.length || busy} onClick={doImport}>{busy ? "Import…" : `Importer ${chosen.length || ""}`}</button>
        </div>
      </div>
    </Modal>
  );
}

// Dynamic, attribute-based variants: define options → the matrix generates itself.
function VariantsModal({ product, onClose, onDone }) {
  const initial = product.options?.length ? product.options : optionsFromVariants(product.variants);
  const [options, setOptions] = useState(initial.map((o) => ({ name: o.name, values: [...o.values] })));
  const [valInput, setValInput] = useState({});
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const usedNames = options.map((o) => o.name);
  const setOpt = (i, patch) => { setOptions((os) => os.map((o, j) => (j === i ? { ...o, ...patch } : o))); setSaved(false); };
  const addPreset = (name) => { if (!usedNames.includes(name)) { setOptions((os) => [...os, { name, values: [...(VARIANT_PRESETS[name] || [])] }]); setSaved(false); } };
  const addCustom = () => { setOptions((os) => [...os, { name: "", values: [] }]); setSaved(false); };
  const removeOpt = (i) => { setOptions((os) => os.filter((_, j) => j !== i)); setSaved(false); };
  const addValue = (i) => {
    const v = (valInput[i] || "").trim();
    if (!v) return;
    setOptions((os) => os.map((o, j) => (j === i && !o.values.includes(v) ? { ...o, values: [...o.values, v] } : o)));
    setValInput((s) => ({ ...s, [i]: "" }));
    setSaved(false);
  };
  const removeValue = (i, val) => setOpt(i, { values: options[i].values.filter((x) => x !== val) });

  const preview = buildVariants(product.sku, options, product.variants, 1);
  async function save() {
    setBusy(true);
    setError("");
    try {
      await client.products.setOptions(product.id, options);
      setSaved(true);
      await onDone?.();
    } catch (e) {
      setError(e?.message || "Enregistrement impossible (endpoint non disponible ?).");
    } finally {
      setBusy(false);
    }
  }

  async function saveBarcode(variantId, value, el) {
    try {
      await client.products.updateVariant(variantId, { barcode: value });
      if (el) { el.classList.add("border-jade"); setTimeout(() => el.classList.remove("border-jade"), 800); }
    } catch (e) {
      setError(e?.message || "Code-barres non enregistré.");
    }
  }

  return (
    <Modal open onClose={onClose} title={`Options & variantes — ${product.name}`} subtitle="Définissez les options ; les variantes se génèrent automatiquement (produit × options)." size="lg">
      <div className="space-y-4">
        {/* Preset options */}
        <div className="flex flex-wrap gap-2">
          {Object.keys(VARIANT_PRESETS).map((name) => (
            <button key={name} onClick={() => addPreset(name)} disabled={usedNames.includes(name)}
              className="rounded-full border border-mist px-3 py-1 text-xs font-medium text-slate2/70 hover:border-jade hover:text-ink disabled:opacity-40">
              + {name}
            </button>
          ))}
          <button onClick={addCustom} className="rounded-full border border-dashed border-mist px-3 py-1 text-xs font-medium text-jade hover:border-jade">+ Personnalisée</button>
        </div>

        {/* Option rows */}
        {options.length === 0 && <p className="rounded-lg bg-paper px-4 py-3 text-sm text-slate2/50">Aucune option — le produit a une seule variante. Ajoutez « Taille », « Couleur »…</p>}
        {options.map((o, i) => (
          <div key={i} className="rounded-lg border border-mist p-3">
            <div className="flex items-center gap-2">
              <input className="input flex-1" value={o.name} onChange={(e) => setOpt(i, { name: e.target.value })} placeholder="Nom de l'option (ex. Taille)" />
              <button onClick={() => removeOpt(i)} className="rounded-lg p-2 text-slate2/50 hover:bg-mist hover:text-brick" aria-label="Retirer">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4"><path d="M18 6L6 18M6 6l12 12" /></svg>
              </button>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {o.values.map((val) => (
                <span key={val} className="inline-flex items-center gap-1 rounded-full bg-jade-soft px-2.5 py-1 text-xs font-medium text-jade">
                  {val}
                  <button onClick={() => removeValue(i, val)} className="text-jade/70 hover:text-brick">×</button>
                </span>
              ))}
              <input
                className="w-28 rounded-md border border-mist px-2 py-1 text-xs focus:border-jade focus:outline-none"
                value={valInput[i] || ""} placeholder="+ valeur"
                onChange={(e) => setValInput((s) => ({ ...s, [i]: e.target.value }))}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addValue(i); } }}
              />
            </div>
          </div>
        ))}

        {/* Generated matrix preview */}
        <div className="rounded-lg bg-paper p-3">
          <p className="text-xs font-medium text-slate2/60"><strong className="text-ink">{preview.length}</strong> variante(s) générée(s)</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {preview.slice(0, 24).map((v) => (
              <span key={v.id} className="rounded bg-white px-2 py-1 text-[11px] text-slate2/70 ring-1 ring-mist">
                {v.name || "Par défaut"} <span className="font-mono text-slate2/40">{v.sku}</span>
              </span>
            ))}
            {preview.length > 24 && <span className="px-2 py-1 text-[11px] text-slate2/50">+{preview.length - 24} autres</span>}
          </div>
        </div>

        {/* Barcodes — one per persisted variant, for POS scanning */}
        {(product.variants || []).length > 0 && (
          <div className="rounded-lg border border-mist p-3">
            <p className="mb-2 text-xs font-medium text-slate2/60">Codes-barres (scan POS) — enregistrez les variantes d&rsquo;abord, puis saisissez un code par variante</p>
            <div className="max-h-48 space-y-1.5 overflow-y-auto">
              {product.variants.map((v) => (
                <div key={v.id} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-xs text-slate2/80">{v.name || "Par défaut"} <span className="font-mono text-slate2/40">{v.sku}</span></span>
                  <input
                    className="w-44 rounded-md border border-mist px-2 py-1 font-mono text-xs focus:border-jade focus:outline-none"
                    defaultValue={v.barcode || ""}
                    placeholder="Code-barres"
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.target.blur(); } }}
                    onBlur={(e) => saveBarcode(v.id, e.target.value.trim(), e.target)}
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {error && <div className="rounded-lg bg-brick-soft px-4 py-3 text-sm font-medium text-brick">{error}</div>}

        <div className="flex items-center justify-between border-t border-mist pt-4">
          {saved ? <span className="text-xs font-medium text-jade">✓ Variantes enregistrées</span> : <span className="text-xs text-slate2/50">Le stock est suivi par variante générée.</span>}
          <div className="flex gap-2">
            <button className="btn-ghost" onClick={onClose}>Fermer</button>
            <button className="btn-primary" onClick={save} disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer les variantes"}</button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

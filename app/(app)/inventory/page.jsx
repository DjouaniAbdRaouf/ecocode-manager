"use client";
import { useEffect, useState } from "react";
import Topbar from "@/components/Topbar";
import StatCard from "@/components/StatCard";
import Modal from "@/components/Modal";
import Loading from "@/components/Loading";
import ErrorState from "@/components/ErrorState";
import { client } from "@/lib/client";
import { fmtDA } from "@/lib/format";
import { MOVEMENT_META, PO_STATUS } from "@/lib/inventory";

const TABS = [["stock", "Stock"], ["movements", "Mouvements"], ["suppliers", "Fournisseurs"], ["purchasing", "Achats"], ["takes", "Inventaires"], ["locations", "Emplacements"]];

const rowName = (r) => r.product_name + (r.variant_name ? ` · ${r.variant_name}` : "");
const isOut = (r) => (r.available ?? 0) <= 0;
const isLow = (r) => !isOut(r) && (r.reorder_point ?? 0) > 0 && (r.available ?? 0) <= r.reorder_point;

function Pill({ label, color }) {
  return <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium"
    style={{ backgroundColor: color + "1A", color }}><span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />{label}</span>;
}

export default function InventoryPage() {
  const [stock, setStock] = useState([]);
  const [movements, setMovements] = useState([]);
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [tab, setTab] = useState("stock");
  const [loc, setLoc] = useState("all");
  const [lowOnly, setLowOnly] = useState(false);
  const [q, setQ] = useState("");

  const [suppliers, setSuppliers] = useState([]);
  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [stockTakes, setStockTakes] = useState([]);
  const [variants, setVariants] = useState([]);

  const [adj, setAdj] = useState(null);
  const [xfer, setXfer] = useState(null);
  const [supOpen, setSupOpen] = useState(false);
  const [poOpen, setPoOpen] = useState(false);
  const [receiving, setReceiving] = useState(null);
  const [take, setTake] = useState(null);

  async function loadAll() {
    setLoading(true);
    setLoadError("");
    try {
      const [stockRes, mvRes, locRes, supRes, poRes, stRes, prodRes] = await Promise.all([
        client.inventory.stock(),
        client.inventory.movements(),
        client.inventory.locations(),
        client.inventory.suppliers(),
        client.inventory.purchaseOrders(),
        client.inventory.stockTakes(),
        client.products.list(),
      ]);
      setStock(stockRes.results ?? stockRes);
      setMovements(mvRes.results ?? mvRes);
      setLocations(locRes.results ?? locRes);
      setSuppliers(supRes.results ?? supRes);
      setPurchaseOrders(poRes.results ?? poRes);
      setStockTakes(stRes.results ?? stRes);
      const products = prodRes.results ?? prodRes;
      setVariants(products.flatMap((p) => (p.variants || []).map((v) => ({ id: v.id, label: p.name + (v.name ? ` · ${v.name}` : ""), sku: v.sku }))));
    } catch (e) {
      setLoadError(e?.message || "Impossible de charger le stock.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadAll(); }, []);

  const summary = {
    skus: new Set(stock.map((r) => r.variant_id)).size,
    onHand: stock.reduce((a, r) => a + (r.quantity || 0), 0),
    value: stock.reduce((a, r) => a + Number(r.value || 0), 0),
    out: stock.filter(isOut).length,
    low: stock.filter(isLow).length,
    locations: locations.length,
  };

  let rows = stock;
  if (loc !== "all") rows = rows.filter((r) => r.location === Number(loc));
  if (lowOnly) rows = rows.filter((r) => isLow(r) || isOut(r));
  if (q) rows = rows.filter((r) => (rowName(r) + " " + r.sku).toLowerCase().includes(q.toLowerCase()));

  if (loading) {
    return (
      <div>
        <Topbar title="Stock" />
        <main><Loading label="Chargement du stock…" /></main>
      </div>
    );
  }
  if (loadError) {
    return (
      <div>
        <Topbar title="Stock" />
        <main><ErrorState title="Impossible de charger le stock" message={loadError} onRetry={loadAll} /></main>
      </div>
    );
  }

  return (
    <div>
      <Topbar title="Stock" />
      <main className="space-y-5 p-6">
        <p className="text-sm text-slate2/60">
          Stock par variante × emplacement. Chaque mouvement est tracé — le stock est toujours la somme du registre.
        </p>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <StatCard label="Références (variantes)" value={summary.skus} sub={`${summary.onHand} unités en stock`} />
          <StatCard label="Valeur du stock" value={fmtDA(summary.value)} tone="jade" sub="au coût d'achat" />
          <StatCard label="En rupture" value={summary.out} tone="brick" sub="à réapprovisionner" />
          <StatCard label="Stock bas" value={summary.low} tone="amber" sub="sous le seuil" />
          <StatCard label="Emplacements" value={summary.locations} tone="ink" sub="magasins & dépôts" />
        </div>

        <div className="flex gap-1 overflow-x-auto border-b border-mist">
          {TABS.map(([k, label]) => (
            <button key={k} onClick={() => setTab(k)}
              className={`-mb-px whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium ${tab === k ? "border-jade text-ink" : "border-transparent text-slate2/60 hover:text-ink"}`}>
              {label}
            </button>
          ))}
        </div>

        {/* STOCK */}
        {tab === "stock" && (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <input className="input w-64" placeholder="Rechercher produit / SKU…" value={q} onChange={(e) => setQ(e.target.value)} />
              <select className="input w-52" value={loc} onChange={(e) => setLoc(e.target.value)}>
                <option value="all">Tous les emplacements</option>
                {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
              <label className="flex items-center gap-2 text-sm text-slate2/70">
                <input type="checkbox" className="h-4 w-4 accent-jade" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} />
                Stock bas / rupture seulement
              </label>
            </div>
            <div className="card overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm">
                <thead>
                  <tr className="border-b border-mist text-left text-xs uppercase tracking-wide text-slate2/50">
                    <th className="px-5 py-3 font-medium">Produit / variante</th>
                    <th className="px-3 py-3 font-medium">SKU</th>
                    <th className="px-3 py-3 font-medium">Emplacement</th>
                    <th className="px-3 py-3 font-medium">En stock</th>
                    <th className="px-3 py-3 font-medium">Dispo</th>
                    <th className="px-3 py-3 font-medium">Seuil</th>
                    <th className="px-3 py-3 font-medium">Valeur</th>
                    <th className="px-5 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-b border-mist/60 last:border-0 hover:bg-paper">
                      <td className="px-5 py-3.5 font-medium text-ink">
                        {rowName(r)}
                        {isOut(r) ? <span className="ml-2 rounded-full bg-brick-soft px-2 py-0.5 text-[11px] font-medium text-brick">Rupture</span>
                          : isLow(r) ? <span className="ml-2 rounded-full bg-amber-soft px-2 py-0.5 text-[11px] font-medium text-amber">Bas</span> : null}
                      </td>
                      <td className="px-3 py-3.5 font-mono text-xs text-slate2/60">{r.sku}</td>
                      <td className="px-3 py-3.5">{r.location_name}</td>
                      <td className="px-3 py-3.5 font-medium">{r.quantity}</td>
                      <td className={`px-3 py-3.5 font-medium ${isOut(r) ? "text-brick" : isLow(r) ? "text-amber" : "text-ink"}`}>{r.available}</td>
                      <td className="px-3 py-3.5 text-slate2/50">{r.reorder_point}</td>
                      <td className="px-3 py-3.5 text-slate2/70">{fmtDA(r.value)}</td>
                      <td className="px-5 py-3.5 text-right">
                        <button onClick={() => setAdj(r)} className="text-xs font-medium text-jade hover:underline">Ajuster</button>
                        <button onClick={() => setXfer(r)} className="ml-3 text-xs text-slate2/60 hover:text-ink">Transférer</button>
                      </td>
                    </tr>
                  ))}
                  {rows.length === 0 && <tr><td colSpan={8} className="px-5 py-12 text-center text-sm text-slate2/50">Aucune ligne de stock. Ajoutez du stock via « Ajuster » sur un produit à variantes.</td></tr>}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* MOVEMENTS */}
        {tab === "movements" && (
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-mist text-left text-xs uppercase tracking-wide text-slate2/50">
                  <th className="px-5 py-3 font-medium">Type</th>
                  <th className="px-3 py-3 font-medium">Produit / variante</th>
                  <th className="px-3 py-3 font-medium">Emplacement</th>
                  <th className="px-3 py-3 font-medium">Qté</th>
                  <th className="px-3 py-3 font-medium">Raison</th>
                  <th className="px-3 py-3 font-medium">Réf.</th>
                  <th className="px-3 py-3 font-medium">Solde</th>
                  <th className="px-5 py-3 text-right font-medium">Quand</th>
                </tr>
              </thead>
              <tbody>
                {movements.map((m) => {
                  const meta = MOVEMENT_META[m.kind] || { label: m.kind, color: "#5B6675" };
                  const name = m.product_name + (m.variant_name ? ` · ${m.variant_name}` : "");
                  return (
                    <tr key={m.id} className="border-b border-mist/60 last:border-0 hover:bg-paper">
                      <td className="px-5 py-3.5"><Pill label={meta.label} color={meta.color} /></td>
                      <td className="px-3 py-3.5 text-slate2/80">{name}</td>
                      <td className="px-3 py-3.5">{m.location_name}</td>
                      <td className={`px-3 py-3.5 font-medium tabular-nums ${m.qty < 0 ? "text-brick" : "text-jade"}`}>{m.qty > 0 ? "+" : ""}{m.qty}</td>
                      <td className="px-3 py-3.5 text-slate2/70">{m.reason}</td>
                      <td className="px-3 py-3.5 font-mono text-xs text-slate2/50">{m.ref || "—"}</td>
                      <td className="px-3 py-3.5 tabular-nums">{m.balance_after}</td>
                      <td className="px-5 py-3.5 text-right text-xs text-slate2/50">{m.created_at?.slice(0, 16).replace("T", " ")}</td>
                    </tr>
                  );
                })}
                {movements.length === 0 && <tr><td colSpan={8} className="px-5 py-12 text-center text-sm text-slate2/50">Aucun mouvement.</td></tr>}
              </tbody>
            </table>
          </div>
        )}

        {/* LOCATIONS */}
        {tab === "locations" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate2/60">Magasins et dépôts. Le stock est suivi séparément par emplacement.</p>
              <AddLocationButton onDone={loadAll} />
            </div>
            {locations.map((l) => (
              <div key={l.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-jade-soft text-jade">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-4 w-4"><path d="M3 9l1-5h16l1 5M4 9v11h16V9M4 9h16" /></svg>
                  </span>
                  <div>
                    <p className="font-medium text-ink">{l.name} {l.is_default && <span className="ml-1 rounded-full bg-mist px-2 py-0.5 text-[11px] text-slate2/60">par défaut</span>}</p>
                    <p className="text-xs text-slate2/60">{l.type === "warehouse" ? "Dépôt" : "Magasin"}</p>
                  </div>
                </div>
                <button
                  onClick={async () => { await client.inventory.updateLocation(l.id, { active: !l.active }); loadAll(); }}
                  disabled={l.is_default}
                  className={l.active ? "rounded-full bg-jade-soft px-2.5 py-1 text-xs font-medium text-jade disabled:opacity-50" : "rounded-full bg-mist px-2.5 py-1 text-xs text-slate2/60"}>
                  {l.active ? "Actif" : "Inactif"}
                </button>
              </div>
            ))}
          </div>
        )}

        {/* SUPPLIERS */}
        {tab === "suppliers" && (
          <div className="space-y-3">
            <div className="flex justify-end"><button className="btn-primary" onClick={() => setSupOpen(true)}>+ Fournisseur</button></div>
            {suppliers.map((s) => (
              <div key={s.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <p className="font-medium text-ink">{s.name}</p>
                  <p className="text-xs text-slate2/60">{[s.phone, s.email, s.terms].filter(Boolean).join(" · ") || "—"}</p>
                </div>
                <button onClick={async () => { await client.inventory.updateSupplier(s.id, { active: !s.active }); loadAll(); }}
                  className={s.active ? "rounded-full bg-jade-soft px-2.5 py-1 text-xs font-medium text-jade" : "rounded-full bg-mist px-2.5 py-1 text-xs text-slate2/60"}>
                  {s.active ? "Actif" : "Inactif"}
                </button>
              </div>
            ))}
            {suppliers.length === 0 && <p className="text-sm text-slate2/50">Aucun fournisseur.</p>}
          </div>
        )}

        {/* PURCHASING */}
        {tab === "purchasing" && (
          <div className="space-y-3">
            <div className="flex justify-end"><button className="btn-primary" onClick={() => setPoOpen(true)} disabled={!variants.length}>+ Bon de commande</button></div>
            {purchaseOrders.map((po) => {
              const st = PO_STATUS[po.status] || { label: po.status, color: "#5B6675" };
              return (
                <div key={po.id} className="card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-ink">{po.code}</p>
                        <Pill label={st.label} color={st.color} />
                      </div>
                      <p className="mt-1 text-xs text-slate2/60">{po.supplier_name || "—"} → {po.location_name} · attendu {po.expected_at || "—"}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-medium">{fmtDA(po.total)}</span>
                      {po.status !== "received" && <button onClick={() => setReceiving(po)} className="btn-primary">Réceptionner</button>}
                    </div>
                  </div>
                  <ul className="mt-3 space-y-1 border-t border-mist pt-3 text-sm">
                    {po.lines.map((l) => (
                      <li key={l.id} className="flex justify-between text-slate2/70">
                        <span>{l.variant_name}</span>
                        <span className="tabular-nums">{l.qty_received}/{l.qty_ordered} × {fmtDA(l.unit_cost)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
            {purchaseOrders.length === 0 && <p className="text-sm text-slate2/50">Aucun bon de commande.</p>}
          </div>
        )}

        {/* STOCK TAKES */}
        {tab === "takes" && (
          <div className="space-y-3">
            <div className="flex justify-end">
              <button className="btn-primary" onClick={async () => { await client.inventory.createStockTake({ location: locations[0]?.id }); loadAll(); }} disabled={!locations.length}>+ Nouvel inventaire</button>
            </div>
            {stockTakes.map((t) => (
              <div key={t.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-medium text-ink">{t.code}</p>
                    <Pill label={t.status === "open" ? "Ouvert" : "Clôturé"} color={t.status === "open" ? "#D68A2B" : "#2D9D78"} />
                  </div>
                  <p className="mt-1 text-xs text-slate2/60">
                    {t.location_name} · {t.created_at?.slice(0, 10)}
                    {t.status === "closed" && ` · ${t.variances} écart(s)`}
                  </p>
                </div>
                {t.status === "open" && <button onClick={() => setTake(t)} className="btn-ghost">Saisir &amp; clôturer</button>}
              </div>
            ))}
            {stockTakes.length === 0 && <p className="text-sm text-slate2/50">Aucun inventaire. Créez-en un pour compter le stock.</p>}
          </div>
        )}
      </main>

      {adj && <AdjustModal row={adj} onClose={() => setAdj(null)} onDone={loadAll} />}
      {xfer && <TransferModal row={xfer} locations={locations} onClose={() => setXfer(null)} onDone={loadAll} />}
      <SupplierModal open={supOpen} onClose={() => setSupOpen(false)} onDone={loadAll} />
      <PoModal open={poOpen} onClose={() => setPoOpen(false)} suppliers={suppliers} locations={locations} variants={variants} onDone={loadAll} />
      {receiving && <ReceiveModal po={receiving} onClose={() => setReceiving(null)} onDone={loadAll} />}
      {take && <TakeModal take={take} rows={stock.filter((r) => r.location === take.location)} onClose={() => setTake(null)} onDone={loadAll} />}
    </div>
  );
}

function SupplierModal({ open, onClose, onDone }) {
  const [f, setF] = useState({ name: "", phone: "", email: "", terms: "" });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  async function save() {
    setBusy(true);
    try { await client.inventory.createSupplier(f); onClose(); setF({ name: "", phone: "", email: "", terms: "" }); await onDone?.(); }
    catch (e) { alert(e?.message || "Erreur."); } finally { setBusy(false); }
  }
  return (
    <Modal open={open} onClose={onClose} title="Nouveau fournisseur" size="sm">
      <div className="space-y-3">
        <div><label className="mb-1 block text-xs font-medium text-slate2/60">Nom</label><input className="input" value={f.name} onChange={set("name")} autoFocus /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="mb-1 block text-xs font-medium text-slate2/60">Téléphone</label><input className="input" value={f.phone} onChange={set("phone")} /></div>
          <div><label className="mb-1 block text-xs font-medium text-slate2/60">Conditions</label><input className="input" value={f.terms} onChange={set("terms")} placeholder="Net 30" /></div>
        </div>
        <div><label className="mb-1 block text-xs font-medium text-slate2/60">Email</label><input className="input" value={f.email} onChange={set("email")} /></div>
        <div className="flex justify-end gap-2 border-t border-mist pt-4">
          <button className="btn-ghost" onClick={onClose} disabled={busy}>Annuler</button>
          <button className="btn-primary" disabled={busy || !f.name.trim()} onClick={save}>Ajouter</button>
        </div>
      </div>
    </Modal>
  );
}

function PoModal({ open, onClose, suppliers, locations, variants, onDone }) {
  const [supplier, setSupplier] = useState("");
  const [location, setLocation] = useState("");
  const [expectedAt, setExpectedAt] = useState("");
  const [lines, setLines] = useState([{ variant: "", qty: "", unit_cost: "" }]);
  const [busy, setBusy] = useState(false);
  const setLine = (i, k) => (e) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, [k]: e.target.value } : l)));
  const valid = lines.some((l) => l.variant && Number(l.qty) > 0);
  async function save() {
    setBusy(true);
    try {
      await client.inventory.createPurchaseOrder({
        supplier: supplier ? Number(supplier) : null, location: Number(location || locations[0]?.id), expected_at: expectedAt || null,
        lines: lines.filter((l) => l.variant && Number(l.qty) > 0).map((l) => ({ variant: Number(l.variant), qty: Number(l.qty), unit_cost: Number(l.unit_cost) || 0 })),
      });
      onClose(); setLines([{ variant: "", qty: "", unit_cost: "" }]); await onDone?.();
    } catch (e) { alert(e?.message || "Erreur."); } finally { setBusy(false); }
  }
  return (
    <Modal open={open} onClose={onClose} title="Nouveau bon de commande" subtitle="Réception → mouvements d'entrée automatiques." size="lg">
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate2/60">Fournisseur</label>
            <select className="input" value={supplier} onChange={(e) => setSupplier(e.target.value)}>
              <option value="">—</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate2/60">Emplacement de réception</label>
            <select className="input" value={location || locations[0]?.id} onChange={(e) => setLocation(e.target.value)}>
              {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </div>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate2/60">Date attendue</label>
          <input type="date" className="input w-48" value={expectedAt} onChange={(e) => setExpectedAt(e.target.value)} />
        </div>
        <div className="space-y-2">
          <p className="text-xs font-medium text-slate2/60">Lignes</p>
          {lines.map((l, i) => (
            <div key={i} className="grid grid-cols-[1fr_70px_90px] gap-2">
              <select className="input" value={l.variant} onChange={setLine(i, "variant")}>
                <option value="">Produit…</option>
                {variants.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
              </select>
              <input type="number" min="1" className="input" placeholder="Qté" value={l.qty} onChange={setLine(i, "qty")} />
              <input type="number" min="0" className="input" placeholder="Coût" value={l.unit_cost} onChange={setLine(i, "unit_cost")} />
            </div>
          ))}
          <button type="button" className="text-xs font-medium text-jade hover:underline" onClick={() => setLines((ls) => [...ls, { variant: "", qty: "", unit_cost: "" }])}>+ Ajouter une ligne</button>
        </div>
        <div className="flex justify-end gap-2 border-t border-mist pt-4">
          <button className="btn-ghost" onClick={onClose} disabled={busy}>Annuler</button>
          <button className="btn-primary" disabled={busy || !valid} onClick={save}>Créer le bon</button>
        </div>
      </div>
    </Modal>
  );
}

function ReceiveModal({ po, onClose, onDone }) {
  const [qtys, setQtys] = useState({});
  const [busy, setBusy] = useState(false);
  async function receive(full) {
    setBusy(true);
    try {
      await client.inventory.receivePurchaseOrder(po.id, full ? null : Object.fromEntries(Object.entries(qtys).filter(([, v]) => v !== "")));
      onClose(); await onDone?.();
    } catch (e) { alert(e?.message || "Erreur."); } finally { setBusy(false); }
  }
  return (
    <Modal open onClose={onClose} title={`Réception ${po.code}`} subtitle="Saisissez les quantités reçues — le reste peut être reçu plus tard." size="lg">
      <div className="space-y-4">
        <div className="space-y-2">
          {po.lines.map((l) => {
            const remaining = l.qty_ordered - l.qty_received;
            return (
              <div key={l.id} className="grid grid-cols-[1fr_100px_90px] items-center gap-3 text-sm">
                <span className="truncate text-slate2/80">{l.variant_name}</span>
                <span className="text-right text-xs text-slate2/50">reste {remaining}</span>
                <input type="number" min="0" max={remaining} className="input" placeholder={String(remaining)}
                  value={qtys[l.id] ?? ""} onChange={(e) => setQtys((c) => ({ ...c, [l.id]: e.target.value }))} />
              </div>
            );
          })}
        </div>
        <div className="flex justify-between gap-2 border-t border-mist pt-4">
          <button className="btn-ghost" onClick={() => receive(true)} disabled={busy}>Tout réceptionner</button>
          <div className="flex gap-2">
            <button className="btn-ghost" onClick={onClose} disabled={busy}>Annuler</button>
            <button className="btn-primary" onClick={() => receive(false)} disabled={busy}>Valider la réception</button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

function TakeModal({ take, rows, onClose, onDone }) {
  const [counts, setCounts] = useState({});
  const [busy, setBusy] = useState(false);
  async function close() {
    setBusy(true);
    try {
      await client.inventory.closeStockTake(take.id, Object.fromEntries(Object.entries(counts).filter(([, v]) => v !== "")));
      onClose(); await onDone?.();
    } catch (e) { alert(e?.message || "Erreur."); } finally { setBusy(false); }
  }
  return (
    <Modal open onClose={onClose} title={`Inventaire ${take.code}`} subtitle="Saisissez le comptage réel — les écarts sont ajustés." size="lg">
      <div className="space-y-4">
        <div className="max-h-80 space-y-2 overflow-y-auto">
          {rows.map((r) => (
            <div key={r.variant_id} className="grid grid-cols-[1fr_90px_90px] items-center gap-3 text-sm">
              <span className="truncate text-slate2/80">{r.product_name}{r.variant_name ? ` · ${r.variant_name}` : ""}</span>
              <span className="text-right text-xs text-slate2/50">système {r.quantity}</span>
              <input type="number" min="0" className="input" placeholder="compté"
                value={counts[r.variant_id] ?? ""} onChange={(e) => setCounts((c) => ({ ...c, [r.variant_id]: e.target.value }))} />
            </div>
          ))}
          {rows.length === 0 && <p className="text-sm text-slate2/50">Aucun stock à cet emplacement.</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-mist pt-4">
          <button className="btn-ghost" onClick={onClose} disabled={busy}>Annuler</button>
          <button className="btn-primary" onClick={close} disabled={busy}>Clôturer &amp; ajuster</button>
        </div>
      </div>
    </Modal>
  );
}

function AdjustModal({ row, onClose, onDone }) {
  const [qty, setQty] = useState("");
  const [reason, setReason] = useState("Réception manuelle");
  const [seuil, setSeuil] = useState(row.reorder_point ?? 0);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    try {
      if (Number(qty)) await client.inventory.adjust({ variant: row.variant_id, location: row.location, qty: Number(qty), reason });
      if (Number(seuil) !== (row.reorder_point ?? 0)) await client.inventory.setReorder({ variant: row.variant_id, location: row.location, reorder_point: Number(seuil) });
      onClose();
      await onDone?.();
    } catch (e) {
      alert(e?.message || "Ajustement impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={onClose} title="Ajuster le stock" subtitle={`${row.product_name}${row.variant_name ? " · " + row.variant_name : ""} · ${row.location_name}`} size="sm">
      <div className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate2/60">Quantité (+ entrée / − sortie)</label>
          <input type="number" className="input" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="+10 ou -3" autoFocus />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate2/60">Raison</label>
          <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate2/60">Seuil de réappro (alerte stock bas)</label>
          <input type="number" min="0" className="input" value={seuil} onChange={(e) => setSeuil(e.target.value)} />
        </div>
        <div className="flex justify-end gap-2 border-t border-mist pt-4">
          <button className="btn-ghost" onClick={onClose} disabled={busy}>Annuler</button>
          <button className="btn-primary" disabled={busy || (!Number(qty) && Number(seuil) === (row.reorder_point ?? 0))} onClick={save}>Enregistrer</button>
        </div>
      </div>
    </Modal>
  );
}

function TransferModal({ row, locations, onClose, onDone }) {
  const others = locations.filter((l) => l.id !== row.location);
  const [to, setTo] = useState(String(others[0]?.id ?? ""));
  const [qty, setQty] = useState("");
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    try {
      await client.inventory.transfer({ variant: row.variant_id, from_location: row.location, to_location: Number(to), qty: Number(qty) });
      onClose();
      await onDone?.();
    } catch (e) {
      alert(e?.message || "Transfert impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={onClose} title="Transférer du stock" subtitle={`${row.product_name}${row.variant_name ? " · " + row.variant_name : ""}`} size="sm">
      <div className="space-y-4">
        {others.length === 0 ? (
          <p className="text-sm text-slate2/50">Ajoutez un second emplacement pour transférer du stock.</p>
        ) : (
          <>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate2/60">De</label>
              <input className="input bg-paper text-slate2/60" value={row.location_name} disabled />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate2/60">Vers l&rsquo;emplacement</label>
              <select className="input" value={to} onChange={(e) => setTo(e.target.value)}>
                {others.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate2/60">Quantité (dispo {row.available})</label>
              <input type="number" min="1" max={row.available} className="input" value={qty} onChange={(e) => setQty(e.target.value)} autoFocus />
            </div>
            <div className="flex justify-end gap-2 border-t border-mist pt-4">
              <button className="btn-ghost" onClick={onClose} disabled={busy}>Annuler</button>
              <button className="btn-primary" disabled={busy || !Number(qty) || !to} onClick={save}>Transférer</button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

function AddLocationButton({ onDone }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: "", type: "store" });
  const [busy, setBusy] = useState(false);

  async function create() {
    setBusy(true);
    try {
      await client.inventory.createLocation({ name: f.name.trim(), type: f.type });
      setOpen(false);
      setF({ name: "", type: "store" });
      await onDone?.();
    } catch (e) {
      alert(e?.message || "Création impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button className="btn-primary" onClick={() => setOpen(true)}>+ Emplacement</button>
      <Modal open={open} onClose={() => setOpen(false)} title="Nouvel emplacement" size="sm">
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate2/60">Nom</label>
            <input className="input" value={f.name} onChange={(e) => setF((x) => ({ ...x, name: e.target.value }))} placeholder="Dépôt Alger" autoFocus />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate2/60">Type</label>
            <select className="input" value={f.type} onChange={(e) => setF((x) => ({ ...x, type: e.target.value }))}>
              <option value="store">Magasin</option>
              <option value="warehouse">Dépôt</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 border-t border-mist pt-4">
            <button className="btn-ghost" onClick={() => setOpen(false)} disabled={busy}>Annuler</button>
            <button className="btn-primary" disabled={busy || !f.name.trim()} onClick={create}>Ajouter</button>
          </div>
        </div>
      </Modal>
    </>
  );
}

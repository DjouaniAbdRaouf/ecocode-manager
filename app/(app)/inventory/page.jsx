"use client";
import { useState } from "react";
import Topbar from "@/components/Topbar";
import StatCard from "@/components/StatCard";
import Modal from "@/components/Modal";
import { fmtDA } from "@/lib/mock";
import {
  useActiveStore, adjustStock, transferStock, setReorderPoint, addSupplier, toggleSupplier,
  addPurchaseOrder, receivePurchaseOrder, addStockTake, closeStockTake,
  addLocation, updateLocation, toggleLocation,
} from "@/lib/store";
import { stockRows, stockSummary, allVariants, variantLabel, MOVEMENT_META, PO_STATUS } from "@/lib/inventory";

const TABS = [["stock", "Stock"], ["movements", "Mouvements"], ["suppliers", "Fournisseurs"], ["purchasing", "Achats"], ["takes", "Inventaires"], ["locations", "Emplacements"]];

function Pill({ label, color }) {
  return <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium"
    style={{ backgroundColor: color + "1A", color }}><span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />{label}</span>;
}

export default function InventoryPage() {
  const store = useActiveStore();
  const { inventory, products } = store;
  const [tab, setTab] = useState("stock");
  const [loc, setLoc] = useState("all");
  const [lowOnly, setLowOnly] = useState(false);
  const [q, setQ] = useState("");

  const variants = allVariants(products);
  const vLabel = (id) => { const v = variants.find((x) => x.id === id); return v ? variantLabel(v) : "—"; };
  const locName = (id) => inventory.locations.find((l) => l.id === id)?.name || "—";
  const supName = (id) => inventory.suppliers.find((s) => s.id === id)?.name || "—";
  const sum = stockSummary(inventory, products);
  let rows = stockRows(inventory, products);
  if (loc !== "all") rows = rows.filter((r) => r.locationId === Number(loc));
  if (lowOnly) rows = rows.filter((r) => r.low);
  if (q) rows = rows.filter((r) => (r.name + " " + r.sku).toLowerCase().includes(q.toLowerCase()));

  // modals
  const [adj, setAdj] = useState(null);       // {variantId, locationId}
  const [xfer, setXfer] = useState(null);     // {variantId}
  const [supOpen, setSupOpen] = useState(false);
  const [poOpen, setPoOpen] = useState(false);
  const [take, setTake] = useState(null);     // stock take being counted
  const [receiving, setReceiving] = useState(null); // PO being received

  return (
    <div>
      <Topbar title="Stock" />
      <main className="space-y-5 p-6">
        <p className="text-sm text-slate2/60">
          Stock par variante × emplacement. Chaque mouvement est tracé — le stock est toujours la somme du registre.
        </p>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <StatCard label="Références (variantes)" value={sum.skus} sub={`${sum.onHand} unités en stock`} />
          <StatCard label="Valeur du stock" value={fmtDA(sum.value)} tone="jade" sub="au coût d'achat" />
          <StatCard label="En rupture" value={sum.out} tone="brick" sub="à réapprovisionner" />
          <StatCard label="Stock bas" value={sum.low} tone="amber" sub="sous le seuil" />
          <StatCard label="Emplacements" value={sum.locations} tone="ink" sub="magasins & dépôts" />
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
                {inventory.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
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
                    <th className="px-3 py-3 font-medium">Réservé</th>
                    <th className="px-3 py-3 font-medium">Dispo</th>
                    <th className="px-3 py-3 font-medium">Seuil</th>
                    <th className="px-3 py-3 font-medium">Valeur</th>
                    <th className="px-5 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i} className="border-b border-mist/60 last:border-0 hover:bg-paper">
                      <td className="px-5 py-3.5 font-medium text-ink">
                        {r.name}
                        {r.out ? <span className="ml-2 rounded-full bg-brick-soft px-2 py-0.5 text-[11px] font-medium text-brick">Rupture</span>
                          : r.low ? <span className="ml-2 rounded-full bg-amber-soft px-2 py-0.5 text-[11px] font-medium text-amber">Bas</span> : null}
                      </td>
                      <td className="px-3 py-3.5 font-mono text-xs text-slate2/60">{r.sku}</td>
                      <td className="px-3 py-3.5">{r.location}</td>
                      <td className="px-3 py-3.5 font-medium">{r.quantity}</td>
                      <td className="px-3 py-3.5 text-slate2/60">{r.reserved}</td>
                      <td className={`px-3 py-3.5 font-medium ${r.out ? "text-brick" : r.low ? "text-amber" : "text-ink"}`}>{r.available}</td>
                      <td className="px-3 py-3.5 text-slate2/50">{r.reorderPoint}</td>
                      <td className="px-3 py-3.5 text-slate2/70">{fmtDA(r.value)}</td>
                      <td className="px-5 py-3.5 text-right">
                        <button onClick={() => setAdj(r)} className="text-xs font-medium text-jade hover:underline">Ajuster</button>
                        <button onClick={() => setXfer({ variantId: r.variantId, fromLocationId: r.locationId })} className="ml-3 text-xs text-slate2/60 hover:text-ink">Transférer</button>
                      </td>
                    </tr>
                  ))}
                  {rows.length === 0 && <tr><td colSpan={9} className="px-5 py-12 text-center text-sm text-slate2/50">Aucune ligne de stock.</td></tr>}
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
                {inventory.movements.map((m) => {
                  const meta = MOVEMENT_META[m.kind];
                  return (
                    <tr key={m.id} className="border-b border-mist/60 last:border-0 hover:bg-paper">
                      <td className="px-5 py-3.5"><Pill label={meta.label} color={meta.color} /></td>
                      <td className="px-3 py-3.5 text-slate2/80">{vLabel(m.variantId)}</td>
                      <td className="px-3 py-3.5">{locName(m.locationId)}</td>
                      <td className={`px-3 py-3.5 font-medium tabular-nums ${m.qty < 0 ? "text-brick" : "text-jade"}`}>{m.qty > 0 ? "+" : ""}{m.qty}</td>
                      <td className="px-3 py-3.5 text-slate2/70">{m.reason}</td>
                      <td className="px-3 py-3.5 font-mono text-xs text-slate2/50">{m.ref || "—"}</td>
                      <td className="px-3 py-3.5 tabular-nums">{m.balanceAfter}</td>
                      <td className="px-5 py-3.5 text-right text-xs text-slate2/50">{m.at}</td>
                    </tr>
                  );
                })}
                {inventory.movements.length === 0 && <tr><td colSpan={8} className="px-5 py-12 text-center text-sm text-slate2/50">Aucun mouvement.</td></tr>}
              </tbody>
            </table>
          </div>
        )}

        {/* SUPPLIERS */}
        {tab === "suppliers" && (
          <div className="space-y-3">
            <div className="flex justify-end"><button className="btn-primary" onClick={() => setSupOpen(true)}>+ Fournisseur</button></div>
            {inventory.suppliers.map((s) => (
              <div key={s.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <p className="font-medium text-ink">{s.name}</p>
                  <p className="text-xs text-slate2/60">{[s.phone, s.email, s.terms].filter(Boolean).join(" · ")}</p>
                </div>
                <button onClick={() => toggleSupplier(s.id)} className={s.active ? "rounded-full bg-jade-soft px-2.5 py-1 text-xs font-medium text-jade" : "rounded-full bg-mist px-2.5 py-1 text-xs text-slate2/60"}>
                  {s.active ? "Actif" : "Inactif"}
                </button>
              </div>
            ))}
            {inventory.suppliers.length === 0 && <p className="text-sm text-slate2/50">Aucun fournisseur.</p>}
          </div>
        )}

        {/* PURCHASING */}
        {tab === "purchasing" && (
          <div className="space-y-3">
            <div className="flex justify-end"><button className="btn-primary" onClick={() => setPoOpen(true)}>+ Bon de commande</button></div>
            {inventory.purchaseOrders.map((po) => {
              const st = PO_STATUS[po.status];
              const total = po.lines.reduce((a, l) => a + l.qtyOrdered * l.unitCost, 0);
              return (
                <div key={po.id} className="card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-ink">{po.code}</p>
                        <Pill label={st.label} color={st.color} />
                      </div>
                      <p className="mt-1 text-xs text-slate2/60">{supName(po.supplierId)} → {locName(po.locationId)} · attendu {po.expectedAt || "—"}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-medium">{fmtDA(total)}</span>
                      {po.status !== "received" && <button onClick={() => setReceiving(po)} className="btn-primary">Réceptionner</button>}
                    </div>
                  </div>
                  <ul className="mt-3 space-y-1 border-t border-mist pt-3 text-sm">
                    {po.lines.map((l) => (
                      <li key={l.id} className="flex justify-between text-slate2/70">
                        <span>{vLabel(l.variantId)}</span>
                        <span className="tabular-nums">{l.qtyReceived}/{l.qtyOrdered} × {fmtDA(l.unitCost)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
            {inventory.purchaseOrders.length === 0 && <p className="text-sm text-slate2/50">Aucun bon de commande.</p>}
          </div>
        )}

        {/* STOCK TAKES */}
        {tab === "takes" && (
          <div className="space-y-3">
            <div className="flex justify-end">
              <button className="btn-primary" onClick={() => addStockTake(inventory.locations[0]?.id)}>+ Nouvel inventaire</button>
            </div>
            {inventory.stockTakes.map((t) => (
              <div key={t.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-medium text-ink">{t.code}</p>
                    <Pill label={t.status === "open" ? "Ouvert" : "Clôturé"} color={t.status === "open" ? "#D68A2B" : "#2D9D78"} />
                  </div>
                  <p className="mt-1 text-xs text-slate2/60">
                    {locName(t.locationId)} · {t.createdAt}
                    {t.status === "closed" && ` · ${t.lines.filter((l) => l.delta !== 0).length} écart(s)`}
                  </p>
                </div>
                {t.status === "open" && <button onClick={() => setTake(t)} className="btn-ghost">Saisir &amp; clôturer</button>}
              </div>
            ))}
            {inventory.stockTakes.length === 0 && <p className="text-sm text-slate2/50">Aucun inventaire. Créez-en un pour compter le stock.</p>}
          </div>
        )}

        {/* LOCATIONS */}
        {tab === "locations" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate2/60">Magasins et dépôts. Le stock est suivi séparément par emplacement.</p>
              <AddLocationButton />
            </div>
            {inventory.locations.map((l) => (
              <div key={l.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-jade-soft text-jade">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-4 w-4"><path d="M3 9l1-5h16l1 5M4 9v11h16V9M4 9h16" /></svg>
                  </span>
                  <div>
                    <p className="font-medium text-ink">{l.name} {l.isDefault && <span className="ml-1 rounded-full bg-mist px-2 py-0.5 text-[11px] text-slate2/60">par défaut</span>}</p>
                    <p className="text-xs text-slate2/60">{l.type === "warehouse" ? "Dépôt" : "Magasin"}</p>
                  </div>
                </div>
                <button onClick={() => toggleLocation(l.id)} disabled={l.isDefault}
                  className={l.active ? "rounded-full bg-jade-soft px-2.5 py-1 text-xs font-medium text-jade disabled:opacity-50" : "rounded-full bg-mist px-2.5 py-1 text-xs text-slate2/60"}>
                  {l.active ? "Actif" : "Inactif"}
                </button>
              </div>
            ))}
          </div>
        )}
      </main>

      <AdjustModal adj={adj} onClose={() => setAdj(null)} vLabel={vLabel} locName={locName} />
      <TransferModal xfer={xfer} locations={inventory.locations} onClose={() => setXfer(null)} vLabel={vLabel} />
      <SupplierModal open={supOpen} onClose={() => setSupOpen(false)} />
      <PoModal open={poOpen} onClose={() => setPoOpen(false)} suppliers={inventory.suppliers} locations={inventory.locations} variants={variants} />
      <TakeModal take={take} rows={stockRows(inventory, products)} onClose={() => setTake(null)} />
      <ReceiveModal po={receiving} onClose={() => setReceiving(null)} vLabel={vLabel} />
    </div>
  );
}

function AdjustModal({ adj, onClose, vLabel, locName }) {
  const [qty, setQty] = useState("");
  const [reason, setReason] = useState("Réception manuelle");
  const [seuil, setSeuil] = useState(adj?.reorderPoint ?? 0);
  if (!adj) return null;
  const save = () => {
    if (Number(qty)) adjustStock(adj.variantId, adj.locationId, Number(qty), reason);
    if (Number(seuil) !== (adj.reorderPoint ?? 0)) setReorderPoint(adj.variantId, adj.locationId, Number(seuil));
    onClose();
  };
  return (
    <Modal open onClose={onClose} title="Ajuster le stock" subtitle={`${vLabel(adj.variantId)} · ${locName(adj.locationId)}`} size="sm">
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
          <button className="btn-ghost" onClick={onClose}>Annuler</button>
          <button className="btn-primary" disabled={!Number(qty) && Number(seuil) === (adj.reorderPoint ?? 0)} onClick={save}>Enregistrer</button>
        </div>
      </div>
    </Modal>
  );
}

function ReceiveModal({ po, onClose, vLabel }) {
  const [qtys, setQtys] = useState({});
  if (!po) return null;
  return (
    <Modal open onClose={onClose} title={`Réception ${po.code}`} subtitle="Saisissez les quantités reçues — le reste peut être reçu plus tard." size="lg">
      <div className="space-y-4">
        <div className="space-y-2">
          {po.lines.map((l) => {
            const remaining = l.qtyOrdered - l.qtyReceived;
            return (
              <div key={l.id} className="grid grid-cols-[1fr_100px_90px] items-center gap-3 text-sm">
                <span className="truncate text-slate2/80">{vLabel(l.variantId)}</span>
                <span className="text-right text-xs text-slate2/50">reste {remaining}</span>
                <input type="number" min="0" max={remaining} className="input" placeholder={String(remaining)}
                  value={qtys[l.id] ?? ""} onChange={(e) => setQtys((c) => ({ ...c, [l.id]: e.target.value }))} />
              </div>
            );
          })}
        </div>
        <div className="flex justify-between gap-2 border-t border-mist pt-4">
          <button className="btn-ghost" onClick={() => { receivePurchaseOrder(po.id); onClose(); }}>Tout réceptionner</button>
          <div className="flex gap-2">
            <button className="btn-ghost" onClick={onClose}>Annuler</button>
            <button className="btn-primary" onClick={() => { receivePurchaseOrder(po.id, qtys); onClose(); }}>Valider la réception</button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

function AddLocationButton() {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: "", type: "store" });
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
            <button className="btn-ghost" onClick={() => setOpen(false)}>Annuler</button>
            <button className="btn-primary" disabled={!f.name.trim()} onClick={() => { addLocation(f); setOpen(false); setF({ name: "", type: "store" }); }}>Ajouter</button>
          </div>
        </div>
      </Modal>
    </>
  );
}

function TransferModal({ xfer, locations, onClose, vLabel }) {
  const others = xfer ? locations.filter((l) => l.id !== xfer.fromLocationId) : [];
  const [to, setTo] = useState("");
  const [qty, setQty] = useState("");
  if (!xfer) return null;
  const toId = to || others[0]?.id;
  return (
    <Modal open onClose={onClose} title="Transférer du stock" subtitle={vLabel(xfer.variantId)} size="sm">
      <div className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate2/60">Vers l&rsquo;emplacement</label>
          <select className="input" value={toId} onChange={(e) => setTo(e.target.value)}>
            {others.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate2/60">Quantité</label>
          <input type="number" min="1" className="input" value={qty} onChange={(e) => setQty(e.target.value)} autoFocus />
        </div>
        <div className="flex justify-end gap-2 border-t border-mist pt-4">
          <button className="btn-ghost" onClick={onClose}>Annuler</button>
          <button className="btn-primary" disabled={!Number(qty) || !toId} onClick={() => { transferStock(xfer.variantId, xfer.fromLocationId, Number(toId), Number(qty)); onClose(); }}>Transférer</button>
        </div>
      </div>
    </Modal>
  );
}

function SupplierModal({ open, onClose }) {
  const [f, setF] = useState({ name: "", phone: "", email: "", terms: "" });
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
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
          <button className="btn-ghost" onClick={onClose}>Annuler</button>
          <button className="btn-primary" disabled={!f.name.trim()} onClick={() => { addSupplier(f); onClose(); }}>Ajouter</button>
        </div>
      </div>
    </Modal>
  );
}

function PoModal({ open, onClose, suppliers, locations, variants }) {
  const [supplierId, setSupplierId] = useState("");
  const [locationId, setLocationId] = useState("");
  const [expectedAt, setExpectedAt] = useState("");
  const [lines, setLines] = useState([{ variantId: "", qty: "", unitCost: "" }]);
  const setLine = (i, k) => (e) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, [k]: e.target.value } : l)));
  const valid = lines.some((l) => l.variantId && Number(l.qty) > 0);
  return (
    <Modal open={open} onClose={onClose} title="Nouveau bon de commande" subtitle="Réception → mouvements d'entrée automatiques." size="lg">
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate2/60">Fournisseur</label>
            <select className="input" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
              <option value="">—</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate2/60">Emplacement de réception</label>
            <select className="input" value={locationId || locations[0]?.id} onChange={(e) => setLocationId(e.target.value)}>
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
              <select className="input" value={l.variantId} onChange={setLine(i, "variantId")}>
                <option value="">Produit…</option>
                {variants.map((v) => <option key={v.id} value={v.id}>{variantLabel(v)}</option>)}
              </select>
              <input type="number" min="1" className="input" placeholder="Qté" value={l.qty} onChange={setLine(i, "qty")} />
              <input type="number" min="0" className="input" placeholder="Coût" value={l.unitCost} onChange={setLine(i, "unitCost")} />
            </div>
          ))}
          <button type="button" className="text-xs font-medium text-jade hover:underline" onClick={() => setLines((ls) => [...ls, { variantId: "", qty: "", unitCost: "" }])}>+ Ajouter une ligne</button>
        </div>
        <div className="flex justify-end gap-2 border-t border-mist pt-4">
          <button className="btn-ghost" onClick={onClose}>Annuler</button>
          <button className="btn-primary" disabled={!valid} onClick={() => {
            addPurchaseOrder({ supplierId, locationId: locationId || locations[0]?.id, expectedAt, lines: lines.filter((l) => l.variantId && Number(l.qty) > 0) });
            onClose();
          }}>Créer le bon</button>
        </div>
      </div>
    </Modal>
  );
}

function TakeModal({ take, rows, onClose }) {
  const atLoc = take ? rows.filter((r) => r.locationId === take.locationId) : [];
  const [counts, setCounts] = useState({});
  if (!take) return null;
  return (
    <Modal open onClose={onClose} title={`Inventaire ${take.code}`} subtitle="Saisissez le comptage réel — les écarts sont ajustés." size="lg">
      <div className="space-y-4">
        <div className="max-h-80 space-y-2 overflow-y-auto">
          {atLoc.map((r) => (
            <div key={r.variantId} className="grid grid-cols-[1fr_90px_90px] items-center gap-3 text-sm">
              <span className="truncate text-slate2/80">{r.name}</span>
              <span className="text-right text-xs text-slate2/50">système {r.quantity}</span>
              <input type="number" min="0" className="input" placeholder="compté"
                value={counts[r.variantId] ?? ""} onChange={(e) => setCounts((c) => ({ ...c, [r.variantId]: e.target.value }))} />
            </div>
          ))}
          {atLoc.length === 0 && <p className="text-sm text-slate2/50">Aucun stock à cet emplacement.</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-mist pt-4">
          <button className="btn-ghost" onClick={onClose}>Annuler</button>
          <button className="btn-primary" onClick={() => {
            const filled = Object.fromEntries(Object.entries(counts).filter(([, v]) => v !== ""));
            closeStockTake(take.id, filled); onClose();
          }}>Clôturer &amp; ajuster</button>
        </div>
      </div>
    </Modal>
  );
}

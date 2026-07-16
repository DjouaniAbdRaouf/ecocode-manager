"use client";
import { useEffect, useState } from "react";
import Topbar from "@/components/Topbar";
import StatCard from "@/components/StatCard";
import Modal from "@/components/Modal";
import Loading from "@/components/Loading";
import ErrorState from "@/components/ErrorState";
import Pagination from "@/components/Pagination";
import SortHeader from "@/components/SortHeader";
import { client } from "@/lib/client";
import { fmtDA } from "@/lib/format";
import { SHIPMENT_META } from "@/lib/shipping";

function ShipBadge({ status }) {
  const m = SHIPMENT_META[status] || { label: status, color: "#5B6675" };
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium"
          style={{ backgroundColor: m.color + "1A", color: m.color }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: m.color }} />
      {m.label}
    </span>
  );
}

// What tracking transitions the carrier-sync buttons offer from each state.
const NEXT = {
  created: [["in_transit", "Marquer en transit"]],
  in_transit: [["delivered", "Marquer livrée"], ["returned", "Marquer retournée"], ["lost", "Marquer perdue"]],
  delivered: [], returned: [], lost: [],
};

const PAGE_SIZE = 20;

export default function ShippingPage() {
  const [shipments, setShipments] = useState([]);
  const [count, setCount] = useState(0);
  const [stats, setStats] = useState({ in_transit: 0, delivered: 0, returned_lost: 0, cod_in_transit: 0 });
  const [orders, setOrders] = useState([]);
  const [carriers, setCarriers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [listLoading, setListLoading] = useState(false);
  const [loadError, setLoadError] = useState("");

  const [track, setTrack] = useState(null);     // shipment id being tracked
  const [shipFor, setShipFor] = useState(null);  // order being shipped
  const [shipCarrier, setShipCarrier] = useState("");
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(null); // shipment id being polled

  // Table filters + pagination + sort (all server-side; KPI cards come from a
  // dedicated shop-wide stats endpoint so they stay accurate across pages).
  const [q, setQ] = useState("");
  const [fStatus, setFStatus] = useState("all");
  const [fCarrier, setFCarrier] = useState("all");
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState("-created_at");
  const [exporting, setExporting] = useState(false);

  const params = () => ({
    page,
    ordering: sort || undefined,
    search: q || undefined,
    status: fStatus !== "all" ? fStatus : undefined,
    carrier: fCarrier !== "all" ? fCarrier : undefined,
  });

  async function loadRefs() {
    try {
      const [ordersRes, carriersRes] = await Promise.all([
        client.orders.list({ status: "confirmed" }),
        client.shipping.carriers(),
      ]);
      setOrders(ordersRes.results ?? ordersRes);
      setCarriers(carriersRes.results ?? carriersRes);
    } catch (e) {
      setLoadError(e?.message || "Impossible de charger les données.");
    }
  }

  async function loadStats() {
    try { setStats(await client.shipping.shipmentStats()); } catch { /* keep last */ }
  }

  async function loadShipments() {
    setListLoading(true);
    setLoadError("");
    try {
      const res = await client.shipping.shipments(params());
      setShipments(res.results ?? res);
      setCount(res.count ?? (res.results ?? res).length);
    } catch (e) {
      setLoadError(e?.message || "Impossible de charger les expéditions.");
    } finally {
      setListLoading(false);
      setLoading(false);
    }
  }

  async function loadAll() { await Promise.all([loadRefs(), loadStats(), loadShipments()]); }

  useEffect(() => { loadRefs(); loadStats(); }, []);
  useEffect(() => {
    const t = setTimeout(loadShipments, q ? 300 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, fStatus, fCarrier, page, sort]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setPage(1); }, [q, fStatus, fCarrier, sort]);

  const toShip = orders.filter((o) => o.status === "confirmed");
  const current = shipments.find((s) => s.id === track);

  async function exportCsv() {
    setExporting(true);
    try {
      await client.shipping.exportShipments({
        ordering: sort || undefined,
        search: q || undefined,
        status: fStatus !== "all" ? fStatus : undefined,
        carrier: fCarrier !== "all" ? fCarrier : undefined,
      });
    } catch (e) {
      alert(e?.message || "Export impossible.");
    } finally {
      setExporting(false);
    }
  }

  function openShip(order) {
    setShipFor(order);
    // Default to the order's carrier if it maps to a known one, else the first.
    const match = carriers.find((c) => c.name === order.carrierName);
    setShipCarrier(String(match?.id ?? carriers[0]?.id ?? ""));
  }

  async function confirmShip() {
    if (!shipFor) return;
    setBusy(true);
    try {
      await client.shipping.createShipment({ order: shipFor.id, carrier: shipCarrier ? Number(shipCarrier) : null });
      setShipFor(null);
      await loadAll();
    } catch (e) {
      const body = e?.body;
      const first = body && typeof body === "object" ? Object.values(body)[0]?.[0] : null;
      alert(first || e?.message || "Impossible de créer l'expédition.");
    } finally {
      setBusy(false);
    }
  }

  async function advance(id, status) {
    setBusy(true);
    try {
      await client.shipping.updateShipment(id, { status });
      await loadAll();
      setTrack(null);
    } catch (e) {
      alert(e?.message || "Impossible de mettre à jour le suivi.");
    } finally {
      setBusy(false);
    }
  }

  // Pull the latest status straight from Yalidine for one shipment.
  async function refresh(id) {
    setRefreshing(id);
    try {
      const res = await client.shipping.refreshShipment(id);
      await loadAll();
      if (res && res.changed === false) { /* already up to date */ }
    } catch (e) {
      alert(e?.message || "Actualisation du suivi impossible.");
    } finally {
      setRefreshing(null);
    }
  }

  if (loading) {
    return (
      <div>
        <Topbar title="Livraison" />
        <main><Loading label="Chargement des expéditions…" /></main>
      </div>
    );
  }

  if (loadError) {
    return (
      <div>
        <Topbar title="Livraison" />
        <main><ErrorState title="Impossible de charger les expéditions" message={loadError} onRetry={loadAll} /></main>
      </div>
    );
  }

  return (
    <div>
      <Topbar title="Livraison" />
      <main className="space-y-6 p-6">
        {/* KPIs */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="En transit" value={stats.in_transit} tone="ink" sub="colis en cours" />
          <StatCard label="Livrées" value={stats.delivered} tone="jade" sub="COD encaissé" />
          <StatCard label="Retournées / perdues" value={stats.returned_lost} tone="brick" sub="frais de retour" />
          <StatCard label="COD en transit" value={fmtDA(stats.cod_in_transit)} tone="amber" sub="chez les transporteurs" />
        </div>

        {/* Ready to ship */}
        {toShip.length > 0 && (
          <section className="card p-5">
            <h2 className="font-display text-base font-semibold text-ink">À expédier</h2>
            <p className="mt-0.5 text-xs text-slate2/60">Commandes confirmées par IVR, prêtes à générer un bordereau.</p>
            <ul className="mt-4 divide-y divide-mist/70">
              {toShip.map((o) => (
                <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                  <div className="text-sm">
                    <span className="font-medium text-ink">{o.code}</span>
                    <span className="text-slate2/60"> · {o.customer} · {o.product}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-medium">{fmtDA(o.total)}</span>
                    <span className="text-xs text-slate2/50">{o.carrierName}</span>
                    <button onClick={() => openShip(o)} className="btn-primary">Expédier</button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Shipments */}
        <section className="card">
          <div className="flex flex-wrap items-end gap-3 border-b border-mist px-5 py-4">
            <div className="mr-auto">
              <h2 className="font-display text-base font-semibold text-ink">Expéditions</h2>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate2/60">Recherche</label>
              <input className="input w-48" placeholder="Commande, client, suivi…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate2/60">Statut</label>
              <select className="input w-40" value={fStatus} onChange={(e) => setFStatus(e.target.value)}>
                <option value="all">Tous</option>
                {Object.entries(SHIPMENT_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate2/60">Transporteur</label>
              <select className="input w-40" value={fCarrier} onChange={(e) => setFCarrier(e.target.value)}>
                <option value="all">Tous</option>
                {carriers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <button className="btn-ghost" onClick={exportCsv} disabled={exporting || count === 0}>
              {exporting ? "Export…" : "⭳ Exporter CSV"}
            </button>
          </div>
          <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-mist text-left text-xs uppercase tracking-wide text-slate2/50">
                <SortHeader field="created_at" sort={sort} onSort={setSort} className="px-5">Commande</SortHeader>
                <th className="px-3 py-3 font-medium">Transporteur</th>
                <th className="px-3 py-3 font-medium">Suivi</th>
                <SortHeader field="cod_amount" sort={sort} onSort={setSort}>COD</SortHeader>
                <SortHeader field="status" sort={sort} onSort={setSort}>Statut</SortHeader>
                <th className="px-5 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {shipments.map((s) => (
                <tr key={s.id} className="border-b border-mist/60 last:border-0 hover:bg-paper">
                  <td className="px-5 py-3.5">
                    <p className="font-medium text-ink">{s.order_code}</p>
                    <p className="text-xs text-slate2/50">{s.customer}</p>
                  </td>
                  <td className="px-3 py-3.5">{s.carrier_name}</td>
                  <td className="px-3 py-3.5 font-mono text-xs text-slate2/70">
                    {s.tracking_number || "—"}
                    {s.label_url && (
                      <a href={s.label_url} target="_blank" rel="noopener noreferrer" className="ml-2 font-sans font-medium text-jade hover:underline">Bordereau</a>
                    )}
                  </td>
                  <td className="px-3 py-3.5 font-medium">{fmtDA(s.cod_amount)}</td>
                  <td className="px-3 py-3.5"><ShipBadge status={s.status} /></td>
                  <td className="px-5 py-3.5 text-right">
                    <div className="flex items-center justify-end gap-3">
                      {s.tracking_number && !["delivered", "returned", "lost"].includes(s.status) && (
                        <button onClick={() => refresh(s.id)} disabled={refreshing === s.id}
                          className="text-xs font-medium text-slate2/60 hover:text-ink disabled:opacity-50">
                          {refreshing === s.id ? "…" : "Actualiser"}
                        </button>
                      )}
                      <button onClick={() => setTrack(s.id)} className="text-xs font-medium text-jade hover:underline">Suivi</button>
                    </div>
                  </td>
                </tr>
              ))}
              {shipments.length === 0 && (
                <tr><td colSpan={6} className="px-5 py-12 text-center text-sm text-slate2/50">
                  {listLoading ? "Chargement…" : (count === 0 && fStatus === "all" && fCarrier === "all" && !q ? "Aucune expédition pour l’instant." : "Aucune expédition ne correspond à ces filtres.")}
                </td></tr>
              )}
            </tbody>
          </table>
          </div>
          {count > 0 && (
            <div className="border-t border-mist px-5 py-3">
              <Pagination page={page} count={count} pageSize={PAGE_SIZE} onPage={setPage} />
            </div>
          )}
        </section>
      </main>

      {/* Tracking timeline */}
      <Modal open={!!current} onClose={() => setTrack(null)}
             title={current ? `Suivi ${current.order_code}` : ""}
             subtitle={current ? `${current.carrier_name} · COD ${fmtDA(current.cod_amount)}` : ""}>
        {current && (
          <div className="space-y-5">
            <ol className="relative space-y-4 border-l-2 border-mist pl-5">
              {(current.tracking_events || []).map((e, i) => {
                const m = SHIPMENT_META[e.mapped_status] || { label: e.mapped_status, color: "#5B6675" };
                return (
                  <li key={i} className="relative">
                    <span className="absolute -left-[26px] top-1 h-3.5 w-3.5 rounded-full border-2 border-white"
                          style={{ backgroundColor: m.color }} />
                    <p className="text-sm font-medium text-ink">{m.label}</p>
                    <p className="text-xs text-slate2/60">{e.raw_status}</p>
                    <p className="text-[11px] text-slate2/40">{e.happened_at?.slice(0, 16).replace("T", " ")}</p>
                  </li>
                );
              })}
            </ol>

            {(NEXT[current.status] || []).length > 0 ? (
              <div className="border-t border-mist pt-4">
                <p className="mb-2 text-xs font-medium text-slate2/60">Mettre à jour le suivi (sync transporteur)</p>
                <div className="flex flex-wrap gap-2">
                  {NEXT[current.status].map(([st, label]) => (
                    <button key={st} onClick={() => advance(current.id, st)} disabled={busy}
                            className={st === "delivered" ? "btn-primary" : "btn-ghost"}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <p className="border-t border-mist pt-4 text-xs text-slate2/50">Livraison terminée — plus d&rsquo;événements.</p>
            )}
          </div>
        )}
      </Modal>

      {/* Ship an order */}
      <Modal open={!!shipFor} onClose={() => setShipFor(null)}
             title="Expédier la commande"
             subtitle={shipFor ? `${shipFor.code} · ${shipFor.customer} · ${fmtDA(shipFor.total)}` : ""} size="sm">
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate2/60">Transporteur</label>
            <select className="input" value={shipCarrier} onChange={(e) => setShipCarrier(e.target.value)}>
              {carriers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="flex justify-end gap-2 border-t border-mist pt-4">
            <button className="btn-ghost" onClick={() => setShipFor(null)} disabled={busy}>Annuler</button>
            <button className="btn-primary" onClick={confirmShip} disabled={busy || !shipCarrier}>{busy ? "Création…" : "Générer le bordereau"}</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

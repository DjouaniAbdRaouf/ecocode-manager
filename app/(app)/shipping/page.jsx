"use client";
import { useState } from "react";
import Topbar from "@/components/Topbar";
import StatCard from "@/components/StatCard";
import Modal from "@/components/Modal";
import { CARRIERS, fmtDA as fmt } from "@/lib/mock";
import { SHIPMENT_META } from "@/lib/shipping";
import {
  useActiveStore, fmtDA,
  shipOrder, advanceShipment,
  addCarrierAccount, toggleCarrierAccount, removeCarrierAccount,
} from "@/lib/store";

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

const maskKey = (k) => { const [p, e, r = ""] = k.split("_"); return `${p}_${e}_••••${r.slice(-2)}`; };

// What tracking transitions the carrier-sync buttons offer from each state.
const NEXT = {
  created: [["in_transit", "Marquer en transit"]],
  in_transit: [["delivered", "Marquer livrée"], ["returned", "Marquer retournée"], ["lost", "Marquer perdue"]],
  delivered: [], returned: [], lost: [],
};

export default function ShippingPage() {
  const { orders, shipping } = useActiveStore();
  const [track, setTrack] = useState(null); // shipment id being tracked
  const [addOpen, setAddOpen] = useState(false);
  const [carrier, setCarrier] = useState("");

  const toShip = orders.filter((o) => o.status === "confirmed");
  const shipments = shipping.shipments;
  const active = shipments.filter((s) => ["created", "in_transit"].includes(s.status));
  const codInTransit = active.reduce((a, s) => a + s.cod, 0);
  const delivered = shipments.filter((s) => s.status === "delivered").length;
  const returned = shipments.filter((s) => ["returned", "lost"].includes(s.status)).length;

  const current = shipments.find((s) => s.id === track);
  const connectable = CARRIERS.filter((c) => !shipping.accounts.some((a) => a.carrier === c));

  return (
    <div>
      <Topbar title="Livraison" />
      <main className="space-y-6 p-6">
        {/* KPIs */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="En transit" value={active.length} tone="ink" sub="colis en cours" />
          <StatCard label="Livrées" value={delivered} tone="jade" sub="COD encaissé" />
          <StatCard label="Retournées / perdues" value={returned} tone="brick" sub="frais de retour" />
          <StatCard label="COD en transit" value={fmt(codInTransit)} tone="amber" sub="chez les transporteurs" />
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
                    <span className="font-medium text-ink">{o.id}</span>
                    <span className="text-slate2/60"> · {o.customer} · {o.product} · {o.wilaya}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-medium">{fmtDA(o.total)}</span>
                    <span className="text-xs text-slate2/50">{o.carrier}</span>
                    <button onClick={() => shipOrder(o.id)} className="btn-primary">Expédier</button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Shipments */}
        <section className="card overflow-x-auto">
          <div className="border-b border-mist px-5 py-4">
            <h2 className="font-display text-base font-semibold text-ink">Expéditions</h2>
          </div>
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-mist text-left text-xs uppercase tracking-wide text-slate2/50">
                <th className="px-5 py-3 font-medium">Commande</th>
                <th className="px-3 py-3 font-medium">Transporteur</th>
                <th className="px-3 py-3 font-medium">Suivi</th>
                <th className="px-3 py-3 font-medium">COD</th>
                <th className="px-3 py-3 font-medium">Statut</th>
                <th className="px-5 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {shipments.map((s) => (
                <tr key={s.id} className="border-b border-mist/60 last:border-0 hover:bg-paper">
                  <td className="px-5 py-3.5">
                    <p className="font-medium text-ink">{s.orderId}</p>
                    <p className="text-xs text-slate2/50">{s.customer}</p>
                  </td>
                  <td className="px-3 py-3.5">{s.carrier}</td>
                  <td className="px-3 py-3.5 font-mono text-xs text-slate2/70">{s.tracking}</td>
                  <td className="px-3 py-3.5 font-medium">{fmtDA(s.cod)}</td>
                  <td className="px-3 py-3.5"><ShipBadge status={s.status} /></td>
                  <td className="px-5 py-3.5 text-right">
                    <button onClick={() => setTrack(s.id)} className="text-xs font-medium text-jade hover:underline">Suivi</button>
                  </td>
                </tr>
              ))}
              {shipments.length === 0 && (
                <tr><td colSpan={6} className="px-5 py-12 text-center text-sm text-slate2/50">Aucune expédition pour l&rsquo;instant.</td></tr>
              )}
            </tbody>
          </table>
        </section>

        {/* Carrier accounts */}
        <section className="card p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-ink">Comptes transporteurs</h2>
              <p className="mt-0.5 text-xs text-slate2/60">Vos propres clés API — chiffrées côté serveur.</p>
            </div>
            {connectable.length > 0 && (
              <button className="btn-ghost" onClick={() => { setCarrier(connectable[0]); setAddOpen(true); }}>+ Connecter</button>
            )}
          </div>
          <ul className="mt-4 space-y-2.5">
            {shipping.accounts.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-mist px-4 py-3">
                <div className="flex items-center gap-3">
                  <span className="font-medium text-ink">{a.carrier}</span>
                  <code className="rounded bg-paper px-2 py-1 font-mono text-xs text-slate2/70">{maskKey(a.apiKey)}</code>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={() => toggleCarrierAccount(a.id)}
                          className={a.active ? "rounded-full bg-jade-soft px-2.5 py-1 text-xs font-medium text-jade" : "rounded-full bg-mist px-2.5 py-1 text-xs text-slate2/60"}>
                    {a.active ? "Connecté" : "Désactivé"}
                  </button>
                  <button onClick={() => removeCarrierAccount(a.id)} className="text-xs text-slate2/50 hover:text-brick">Retirer</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </main>

      {/* Tracking timeline */}
      <Modal open={!!current} onClose={() => setTrack(null)}
             title={current ? `Suivi ${current.tracking}` : ""}
             subtitle={current ? `${current.orderId} · ${current.carrier} · COD ${fmt(current.cod)}` : ""}>
        {current && (
          <div className="space-y-5">
            <ol className="relative space-y-4 border-l-2 border-mist pl-5">
              {current.events.map((e, i) => {
                const m = SHIPMENT_META[e.mapped];
                return (
                  <li key={i} className="relative">
                    <span className="absolute -left-[26px] top-1 h-3.5 w-3.5 rounded-full border-2 border-white"
                          style={{ backgroundColor: m.color }} />
                    <p className="text-sm font-medium text-ink">{m.label}</p>
                    <p className="text-xs text-slate2/60">{e.raw}</p>
                    <p className="text-[11px] text-slate2/40">{e.at}</p>
                  </li>
                );
              })}
            </ol>

            {NEXT[current.status].length > 0 ? (
              <div className="border-t border-mist pt-4">
                <p className="mb-2 text-xs font-medium text-slate2/60">Simuler un événement transporteur (sync Celery)</p>
                <div className="flex flex-wrap gap-2">
                  {NEXT[current.status].map(([st, label]) => (
                    <button key={st} onClick={() => advanceShipment(current.id, st)}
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

      {/* Connect carrier */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Connecter un transporteur" subtitle="Une clé API de démo est générée pour la démo." size="sm">
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate2/60">Transporteur</label>
            <select className="input" value={carrier} onChange={(e) => setCarrier(e.target.value)}>
              {connectable.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div className="flex justify-end gap-2 border-t border-mist pt-4">
            <button className="btn-ghost" onClick={() => setAddOpen(false)}>Annuler</button>
            <button className="btn-primary" onClick={() => { addCarrierAccount(carrier); setAddOpen(false); }}>Connecter</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

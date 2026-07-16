"use client";
import { useEffect, useState } from "react";
import Topbar from "@/components/Topbar";
import StatCard from "@/components/StatCard";
import Loading from "@/components/Loading";
import ErrorState from "@/components/ErrorState";
import { Donut } from "@/components/Charts";
import { client } from "@/lib/client";
import { fmtDA } from "@/lib/format";
import { COD_META } from "@/lib/finance";

function CodBadge({ state }) {
  const m = COD_META[state] || { label: state, color: "#5B6675" };
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium"
          style={{ backgroundColor: m.color + "1A", color: m.color }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: m.color }} />
      {m.label}
    </span>
  );
}

export default function FinancePage() {
  const [summary, setSummary] = useState(null);
  const [entries, setEntries] = useState([]);
  const [remittances, setRemittances] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadAll() {
    setLoading(true);
    setLoadError("");
    try {
      const [codRes, entriesRes, remRes] = await Promise.all([
        client.finance.cod(),
        client.finance.entries(),
        client.finance.remittances(),
      ]);
      setSummary(codRes);
      setEntries(entriesRes.results ?? entriesRes);
      setRemittances(remRes.results ?? remRes);
    } catch (e) {
      setLoadError(e?.message || "Impossible de charger l'argent COD.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadAll(); }, []);

  async function reconcile(carrier) {
    setBusy(true);
    try {
      await client.finance.recordRemittance(carrier);
      await loadAll();
    } catch (e) {
      const body = e?.body;
      const first = body && typeof body === "object" ? (body.detail || Object.values(body)[0]?.[0]) : null;
      alert(first || e?.message || "Impossible d'enregistrer le versement.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div>
        <Topbar title="Argent COD" />
        <main><Loading label="Chargement de l'argent COD…" /></main>
      </div>
    );
  }
  if (loadError) {
    return (
      <div>
        <Topbar title="Argent COD" />
        <main><ErrorState title="Impossible de charger l'argent COD" message={loadError} onRetry={loadAll} /></main>
      </div>
    );
  }

  const pending = Number(summary.pending_at_carrier || 0);
  const collected = Number(summary.collected || 0);
  const remitted = Number(summary.remitted || 0);
  const loss = Number(summary.returned_loss || 0);

  const donut = [
    { label: "En attente", value: pending, color: COD_META.pending_at_carrier.color },
    { label: "Encaissé", value: collected, color: COD_META.collected.color },
    { label: "Versé", value: remitted, color: COD_META.remitted.color },
    { label: "Perte retours", value: loss, color: COD_META.returned_loss.color },
  ].filter((d) => d.value > 0);

  // Carriers holding collected (delivered, not-yet-remitted) COD → reconcilable.
  const byCarrier = {};
  entries.filter((e) => e.state === "collected").forEach((e) => {
    const key = e.carrier;
    byCarrier[key] = byCarrier[key] || { carrier: key, carrier_name: e.carrier_name, amount: 0, count: 0 };
    byCarrier[key].amount += Number(e.expected_amount || 0);
    byCarrier[key].count += 1;
  });
  const toReconcile = Object.values(byCarrier);

  return (
    <div>
      <Topbar title="Argent COD" />
      <main className="space-y-6 p-6">
        <p className="text-sm text-slate2/60">
          Où est votre cash, calculé sur les expéditions : encaissé par le transporteur → versé chez vous.
        </p>

        {/* Summary tiles */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="En attente" value={fmtDA(pending)} tone="amber" sub="colis pas encore livrés" />
          <StatCard label="Encaissé (transporteur)" value={fmtDA(collected)} tone="ink" sub="à réconcilier" />
          <StatCard label="Versé chez vous" value={fmtDA(remitted)} tone="jade" sub="cash en main" />
          <StatCard label="Perte retours" value={fmtDA(loss)} tone="brick" sub="COD perdu" />
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Distribution */}
          <section className="card p-5">
            <h2 className="font-display text-base font-semibold text-ink">Répartition du cash</h2>
            <p className="mt-0.5 mb-4 text-xs text-slate2/60">Chaque dinar COD, par état.</p>
            {donut.length ? <Donut data={donut} centerLabel="DA COD" /> : <p className="py-10 text-center text-sm text-slate2/50">Aucun COD encore.</p>}
          </section>

          {/* Reconcile */}
          <section className="card p-5 lg:col-span-2">
            <h2 className="font-display text-base font-semibold text-ink">À réconcilier</h2>
            <p className="mt-0.5 text-xs text-slate2/60">Le transporteur a encaissé ce COD — enregistrez son versement pour le passer en « versé ».</p>
            {toReconcile.length === 0 ? (
              <div className="mt-6 rounded-lg bg-jade-soft px-4 py-6 text-center text-sm text-jade">
                Tout est réconcilié — aucun versement en attente.
              </div>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {toReconcile.map((r) => (
                  <li key={r.carrier} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-mist px-4 py-3">
                    <div>
                      <p className="font-medium text-ink">{r.carrier_name}</p>
                      <p className="text-xs text-slate2/60">{r.count} colis livré(s) · {fmtDA(r.amount)} encaissé</p>
                    </div>
                    <button onClick={() => reconcile(r.carrier)} disabled={busy} className="btn-primary">Enregistrer le versement</button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* COD entries */}
        <section className="card overflow-x-auto">
          <div className="border-b border-mist px-5 py-4">
            <h2 className="font-display text-base font-semibold text-ink">Entrées COD</h2>
            <p className="mt-0.5 text-xs text-slate2/60">Une ligne par expédition COD.</p>
          </div>
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-mist text-left text-xs uppercase tracking-wide text-slate2/50">
                <th className="px-5 py-3 font-medium">Commande</th>
                <th className="px-3 py-3 font-medium">Transporteur</th>
                <th className="px-3 py-3 font-medium">Montant COD</th>
                <th className="px-3 py-3 font-medium">Référence versement</th>
                <th className="px-5 py-3 text-right font-medium">État</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id} className="border-b border-mist/60 last:border-0 hover:bg-paper">
                  <td className="px-5 py-3.5">
                    <p className="font-medium text-ink">{e.order_code}</p>
                    <p className="text-xs text-slate2/50">{e.customer}</p>
                  </td>
                  <td className="px-3 py-3.5">{e.carrier_name}</td>
                  <td className="px-3 py-3.5 font-medium">{fmtDA(e.expected_amount)}</td>
                  <td className="px-3 py-3.5 font-mono text-xs text-slate2/60">{e.reference || "—"}</td>
                  <td className="px-5 py-3.5 text-right"><CodBadge state={e.state} /></td>
                </tr>
              ))}
              {entries.length === 0 && (
                <tr><td colSpan={5} className="px-5 py-12 text-center text-sm text-slate2/50">Aucune expédition COD pour l&rsquo;instant.</td></tr>
              )}
            </tbody>
          </table>
        </section>

        {/* Remittances */}
        <section className="card p-5">
          <h2 className="font-display text-base font-semibold text-ink">Versements transporteurs</h2>
          <p className="mt-0.5 text-xs text-slate2/60">Les lots de paiement reçus des transporteurs (CarrierRemittance).</p>
          {remittances.length === 0 ? (
            <p className="mt-4 text-sm text-slate2/50">Aucun versement enregistré.</p>
          ) : (
            <ul className="mt-4 divide-y divide-mist/70">
              {remittances.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <span className="font-medium text-ink">{r.carrier_name}</span>
                    <span className="ml-2 font-mono text-xs text-slate2/60">{r.reference}</span>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="text-xs text-slate2/50">{r.shipment_count} colis · {r.received_at?.slice(0, 10)}</span>
                    <span className="font-display font-semibold text-jade">{fmtDA(r.amount)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}

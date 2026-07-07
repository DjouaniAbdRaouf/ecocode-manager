"use client";
import Topbar from "@/components/Topbar";
import StatCard from "@/components/StatCard";
import { Donut } from "@/components/Charts";
import { useActiveStore, recordRemittance, fmtDA } from "@/lib/store";
import { codEntries, codSummary, reconcilable, COD_META } from "@/lib/finance";

function CodBadge({ state }) {
  const m = COD_META[state];
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium"
          style={{ backgroundColor: m.color + "1A", color: m.color }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: m.color }} />
      {m.label}
    </span>
  );
}

export default function FinancePage() {
  const { shipping, finance } = useActiveStore();
  const entries = codEntries(shipping, finance);
  const sum = codSummary(entries);
  const toReconcile = reconcilable(entries);

  const donut = [
    { label: "En attente", value: sum.pending, color: COD_META.pending_at_carrier.color },
    { label: "Encaissé", value: sum.collected, color: COD_META.collected.color },
    { label: "Versé", value: sum.remitted, color: COD_META.remitted.color },
    { label: "Perte retours", value: sum.loss, color: COD_META.returned_loss.color },
  ].filter((d) => d.value > 0);

  return (
    <div>
      <Topbar title="Argent COD" />
      <main className="space-y-6 p-6">
        <p className="text-sm text-slate2/60">
          Où est votre cash, calculé en direct sur les expéditions : encaissé par le transporteur → versé chez vous.
        </p>

        {/* Summary tiles */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="En attente" value={fmtDA(sum.pending)} tone="amber" sub="colis pas encore livrés" />
          <StatCard label="Encaissé (transporteur)" value={fmtDA(sum.collected)} tone="ink" sub="à réconcilier" />
          <StatCard label="Versé chez vous" value={fmtDA(sum.remitted)} tone="jade" sub="cash en main" />
          <StatCard label="Perte retours" value={fmtDA(sum.loss)} tone="brick" sub="frais de retour" />
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Distribution */}
          <section className="card p-5">
            <h2 className="font-display text-base font-semibold text-ink">Répartition du cash</h2>
            <p className="mt-0.5 mb-4 text-xs text-slate2/60">Chaque dinar COD, par état.</p>
            <Donut data={donut} centerLabel="DA COD" />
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
                      <p className="font-medium text-ink">{r.carrier}</p>
                      <p className="text-xs text-slate2/60">{r.count} colis livré(s) · {fmtDA(r.amount)} encaissé</p>
                    </div>
                    <button onClick={() => recordRemittance(r.carrier)} className="btn-primary">Enregistrer le versement</button>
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
                <tr key={e.shipmentId} className="border-b border-mist/60 last:border-0 hover:bg-paper">
                  <td className="px-5 py-3.5">
                    <p className="font-medium text-ink">{e.orderId}</p>
                    <p className="text-xs text-slate2/50">{e.customer}</p>
                  </td>
                  <td className="px-3 py-3.5">{e.carrier}</td>
                  <td className="px-3 py-3.5 font-medium">{fmtDA(e.expected)}</td>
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
          {finance.remittances.length === 0 ? (
            <p className="mt-4 text-sm text-slate2/50">Aucun versement enregistré.</p>
          ) : (
            <ul className="mt-4 divide-y divide-mist/70">
              {finance.remittances.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <span className="font-medium text-ink">{r.carrier}</span>
                    <span className="ml-2 font-mono text-xs text-slate2/60">{r.reference}</span>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="text-xs text-slate2/50">{r.shipmentIds.length} colis · {r.receivedAt}</span>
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

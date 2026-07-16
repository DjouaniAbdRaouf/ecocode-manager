"use client";
import { useEffect, useState } from "react";
import Topbar from "@/components/Topbar";
import StatCard from "@/components/StatCard";
import StatusBadge from "@/components/StatusBadge";
import Loading from "@/components/Loading";
import ErrorState from "@/components/ErrorState";
import Link from "next/link";
import { client } from "@/lib/client";
import { fmtDA } from "@/lib/format";

export default function DashboardPage() {
  const [summary, setSummary] = useState(null);
  const [recent, setRecent] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  async function loadAll() {
    setLoading(true);
    setLoadError("");
    try {
      const [sumRes, ordersRes] = await Promise.all([
        client.dashboard.summary(),
        client.orders.list(),
      ]);
      setSummary(sumRes);
      setRecent((ordersRes.results ?? ordersRes).slice(0, 5));
    } catch (e) {
      setLoadError(e?.message || "Impossible de charger le tableau de bord.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadAll(); }, []);

  if (loading) {
    return (
      <div>
        <Topbar title="Tableau de bord" />
        <main><Loading label="Chargement du tableau de bord…" /></main>
      </div>
    );
  }
  if (loadError) {
    return (
      <div>
        <Topbar title="Tableau de bord" />
        <main><ErrorState title="Impossible de charger le tableau de bord" message={loadError} onRetry={loadAll} /></main>
      </div>
    );
  }

  const collected = Number(summary.codCollected || 0);
  const pending = Number(summary.codPending || 0);
  const lost = Number(summary.codLost || 0);
  const totalCod = collected + pending + lost;
  const collectedPct = totalCod > 0 ? Math.round((collected / totalCod) * 100) : 0;

  return (
    <div>
      <Topbar title="Tableau de bord" />
      <main className="space-y-6 p-6">
        {/* KPI row */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Commandes aujourd'hui" value={summary.ordersToday} sub="créées aujourd'hui" />
          <StatCard label="Taux de confirmation" value={summary.confirmationRate + " %"} tone="jade" sub="via appels IVR" />
          <StatCard label="Taux de retour" value={summary.returnRate + " %"} tone="brick" sub="sur commandes expédiées" />
          <StatCard label="Cash en attente" value={fmtDA(pending)} tone="amber" sub="chez les transporteurs" />
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Recent orders */}
          <div className="card lg:col-span-2">
            <div className="flex items-center justify-between border-b border-mist px-5 py-4">
              <h2 className="font-display text-base font-semibold text-ink">Dernières commandes</h2>
              <Link href="/orders" className="text-sm font-medium text-jade hover:underline">Tout voir →</Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[440px] text-sm">
                <tbody>
                  {recent.map((o) => (
                    <tr key={o.id} className="border-b border-mist/60 last:border-0">
                      <td className="px-5 py-3 font-medium text-ink">{o.code}</td>
                      <td className="px-3 py-3">{o.customer}</td>
                      <td className="hidden px-3 py-3 text-slate2/70 md:table-cell">{o.product}</td>
                      <td className="px-3 py-3 font-medium">{fmtDA(o.total)}</td>
                      <td className="px-5 py-3 text-right"><StatusBadge status={o.status} /></td>
                    </tr>
                  ))}
                  {recent.length === 0 && (
                    <tr><td className="px-5 py-10 text-center text-sm text-slate2/50">Aucune commande pour l&rsquo;instant.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* COD money panel */}
          <div className="card p-5">
            <h2 className="font-display text-base font-semibold text-ink">Argent COD</h2>
            <p className="mt-1 text-xs text-slate2/60">Où est votre cash, en ce moment.</p>
            <dl className="mt-5 space-y-4">
              <div className="flex items-center justify-between">
                <dt className="text-sm">Collecté</dt>
                <dd className="font-display font-semibold text-jade">{fmtDA(collected)}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-sm">En attente (transporteurs)</dt>
                <dd className="font-display font-semibold text-amber">{fmtDA(pending)}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-sm">Perdu en retours</dt>
                <dd className="font-display font-semibold text-brick">{fmtDA(lost)}</dd>
              </div>
            </dl>
            <div className="mt-5 h-2 overflow-hidden rounded-full bg-mist">
              <div className="h-full rounded-full bg-jade" style={{ width: collectedPct + "%" }} />
            </div>
            <p className="mt-2 text-xs text-slate2/60">{collectedPct} % de votre cash est déjà encaissé.</p>
          </div>
        </div>
      </main>
    </div>
  );
}

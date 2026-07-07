"use client";
import Topbar from "@/components/Topbar";
import StatCard from "@/components/StatCard";
import StatusBadge from "@/components/StatusBadge";
import Link from "next/link";
import { useActiveStore } from "@/lib/store";
import { fmtDA } from "@/lib/mock";

export default function DashboardPage() {
  const { orders, summary } = useActiveStore();
  const recent = orders.slice(0, 5);
  const collectedPct = summary.codCollected + summary.codPending + summary.codLost > 0
    ? Math.round((summary.codCollected / (summary.codCollected + summary.codPending + summary.codLost)) * 100)
    : 0;
  return (
    <div>
      <Topbar title="Tableau de bord" />
      <main className="space-y-6 p-6">
        {/* KPI row */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Commandes aujourd'hui" value={summary.ordersToday} sub="+8 vs hier" />
          <StatCard label="Taux de confirmation" value={summary.confirmationRate + " %"} tone="jade" sub="via appels IVR" />
          <StatCard label="Taux de retour" value={summary.returnRate + " %"} tone="brick" sub="30 derniers jours" />
          <StatCard label="Cash en attente" value={fmtDA(summary.codPending)} tone="amber" sub="chez les transporteurs" />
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
                    <td className="px-5 py-3 font-medium text-ink">{o.id}</td>
                    <td className="px-3 py-3">{o.customer}</td>
                    <td className="hidden px-3 py-3 text-slate2/70 md:table-cell">{o.product}</td>
                    <td className="px-3 py-3 font-medium">{fmtDA(o.total)}</td>
                    <td className="px-5 py-3 text-right"><StatusBadge status={o.status} /></td>
                  </tr>
                ))}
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
                <dt className="text-sm">Collecté ce mois</dt>
                <dd className="font-display font-semibold text-jade">{fmtDA(summary.codCollected)}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-sm">En attente (transporteurs)</dt>
                <dd className="font-display font-semibold text-amber">{fmtDA(summary.codPending)}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-sm">Perdu en retours</dt>
                <dd className="font-display font-semibold text-brick">{fmtDA(summary.codLost)}</dd>
              </div>
            </dl>
            <div className="mt-5 h-2 overflow-hidden rounded-full bg-mist">
              <div className="h-full rounded-full bg-jade" style={{ width: collectedPct + "%" }} />
            </div>
            <p className="mt-2 text-xs text-slate2/60">{collectedPct} % de votre cash est déjà entre vos mains.</p>
          </div>
        </div>
      </main>
    </div>
  );
}

"use client";
import Topbar from "@/components/Topbar";
import StatCard from "@/components/StatCard";
import { BarChart, HBars, Donut, CarrierBars } from "@/components/Charts";
import { useActiveStore } from "@/lib/store";
import { fmtDA } from "@/lib/mock";
import { kpis, ordersByDay, statusBreakdown, topProducts, ordersByWilaya, carrierPerformance } from "@/lib/stats";

function Panel({ title, hint, children, className = "" }) {
  return (
    <section className={`card p-5 ${className}`}>
      <div className="mb-4">
        <h2 className="font-display text-base font-semibold text-ink">{title}</h2>
        {hint && <p className="mt-0.5 text-xs text-slate2/60">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

export default function ReportsPage() {
  const { orders, name } = useActiveStore();
  const k = kpis(orders);
  const perDay = ordersByDay(orders);
  const status = statusBreakdown(orders);
  const products = topProducts(orders);
  const wilayas = ordersByWilaya(orders);
  const carriers = carrierPerformance(orders);

  return (
    <div>
      <Topbar title="Statistiques" />
      <main className="space-y-6 p-6">
        <p className="text-sm text-slate2/60">
          Toutes les statistiques sont calculées en direct sur les commandes de <strong className="text-ink">{name}</strong>.
          Changez de boutique en haut à droite pour recalculer.
        </p>

        {/* KPI row */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <StatCard label="Commandes" value={k.total} sub="toutes périodes" />
          <StatCard label="Taux de confirmation" value={k.confirmationRate + " %"} tone="jade" sub="passées l'appel IVR" />
          <StatCard label="Taux de retour" value={k.returnRate + " %"} tone="brick" sub="sur commandes expédiées" />
          <StatCard label="CA livré" value={fmtDA(k.deliveredRevenue)} tone="jade" sub={`${k.deliveredCount} livrée(s)`} />
          <StatCard label="Panier moyen" value={fmtDA(k.avgBasket)} sub="par commande" />
        </div>

        {/* Orders over time */}
        <Panel title="Commandes par jour" hint="Volume quotidien de commandes reçues.">
          <BarChart data={perDay} />
        </Panel>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Status funnel */}
          <Panel title="Répartition par statut" hint="Où en sont les commandes dans le tunnel.">
            <Donut data={status} centerLabel="commandes" />
          </Panel>

          {/* Top products */}
          <Panel title="Top produits (chiffre d'affaires)" hint="Vos meilleures ventes, tous statuts confondus.">
            <HBars data={products} money />
          </Panel>

          {/* By wilaya */}
          <Panel title="Commandes par wilaya" hint="Vos zones de livraison les plus actives.">
            <HBars data={wilayas} color="#2563A8" />
          </Panel>

          {/* Carrier performance */}
          <Panel title="Performance transporteurs" hint="Livrées / en cours / perdues par transporteur.">
            <CarrierBars data={carriers} />
          </Panel>
        </div>
      </main>
    </div>
  );
}

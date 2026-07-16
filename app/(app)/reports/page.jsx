"use client";
import { useEffect, useState } from "react";
import Topbar from "@/components/Topbar";
import StatCard from "@/components/StatCard";
import Loading from "@/components/Loading";
import ErrorState from "@/components/ErrorState";
import { BarChart, HBars, Donut, CarrierBars } from "@/components/Charts";
import { client } from "@/lib/client";
import { fmtDA } from "@/lib/format";
import { STATUS_META } from "@/lib/stats";
import { useActiveShop } from "@/lib/session";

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
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const shopName = useActiveShop()?.name || "votre boutique";

  async function loadAll() {
    setLoading(true);
    setLoadError("");
    try {
      setStats(await client.reports.stats());
    } catch (e) {
      setLoadError(e?.message || "Impossible de charger les statistiques.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadAll(); }, []);

  if (loading) {
    return (
      <div>
        <Topbar title="Statistiques" />
        <main><Loading label="Chargement des statistiques…" /></main>
      </div>
    );
  }
  if (loadError) {
    return (
      <div>
        <Topbar title="Statistiques" />
        <main><ErrorState title="Impossible de charger les statistiques" message={loadError} onRetry={loadAll} /></main>
      </div>
    );
  }

  const k = stats.kpis;
  const perDay = stats.ordersByDay.map((d) => ({ label: d.date.slice(5), value: d.count, full: d.date }));
  const status = stats.statusBreakdown
    .filter((s) => STATUS_META[s.status])
    .map((s) => ({ key: s.status, label: STATUS_META[s.status].label, value: s.count, color: STATUS_META[s.status].color }));
  const products = stats.topProducts.map((p) => ({ label: p.name, value: p.revenue }));
  const wilayas = stats.ordersByWilaya.map((w) => ({ label: w.wilaya, value: w.count }));
  const carriers = stats.carrierPerformance;

  return (
    <div>
      <Topbar title="Statistiques" />
      <main className="space-y-6 p-6">
        <p className="text-sm text-slate2/60">
          Toutes les statistiques sont calculées sur les commandes de <strong className="text-ink">{shopName}</strong>.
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
          {perDay.length ? <BarChart data={perDay} /> : <p className="py-8 text-center text-sm text-slate2/50">Aucune donnée.</p>}
        </Panel>

        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title="Répartition par statut" hint="Où en sont les commandes dans le tunnel.">
            {status.length ? <Donut data={status} centerLabel="commandes" /> : <p className="py-8 text-center text-sm text-slate2/50">Aucune donnée.</p>}
          </Panel>

          <Panel title="Top produits (chiffre d'affaires)" hint="Vos meilleures ventes, tous statuts confondus.">
            {products.length ? <HBars data={products} money /> : <p className="py-8 text-center text-sm text-slate2/50">Aucune donnée.</p>}
          </Panel>

          <Panel title="Commandes par wilaya" hint="Vos zones de livraison les plus actives.">
            {wilayas.length ? <HBars data={wilayas} color="#2563A8" /> : <p className="py-8 text-center text-sm text-slate2/50">Aucune donnée.</p>}
          </Panel>

          <Panel title="Performance transporteurs" hint="Livrées / en cours / perdues par transporteur.">
            {carriers.length ? <CarrierBars data={carriers} /> : <p className="py-8 text-center text-sm text-slate2/50">Aucune donnée.</p>}
          </Panel>
        </div>
      </main>
    </div>
  );
}

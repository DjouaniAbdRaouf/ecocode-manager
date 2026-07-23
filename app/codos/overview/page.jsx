"use client";
import { useEffect, useState } from "react";
import StatCard from "@/components/StatCard";
import Loading from "@/components/Loading";
import ErrorState from "@/components/ErrorState";
import { client } from "@/lib/client";
import { fmtDA } from "@/lib/format";

export default function CodosOverview() {
  const [m, setM] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  async function load() {
    setLoading(true); setErr("");
    try { setM(await client.op.metrics()); }
    catch (e) { setErr(e?.message || "Accès refusé — compte opérateur requis."); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  if (loading) return <main><Loading label="Chargement des métriques…" /></main>;
  if (err) return <main><ErrorState title="Impossible de charger" message={err} onRetry={load} /></main>;

  return (
    <main className="space-y-6 p-6">
      <p className="text-sm text-slate2/60">Santé de la plateforme MagonShift — boutiques, essais et revenu.</p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Boutiques" value={m.total_shops} sub="au total" />
        <StatCard label="En essai" value={m.trial_shops} tone="amber" sub="période d'essai" />
        <StatCard label="Actives (payantes)" value={m.active_shops} tone="jade" sub="abonnées" />
        <StatCard label="Demandes" value={m.new_leads ?? 0} tone="brick" sub="à traiter" />
        <StatCard label="MRR" value={fmtDA(m.mrr_da)} tone="ink" sub="revenu mensuel" />
      </div>
    </main>
  );
}

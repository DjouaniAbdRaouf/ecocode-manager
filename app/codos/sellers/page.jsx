"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import Loading from "@/components/Loading";
import ErrorState from "@/components/ErrorState";
import { client } from "@/lib/client";

const STATUS_META = {
  trial: { label: "Essai", cls: "bg-amber-soft text-amber" },
  active: { label: "Active", cls: "bg-jade-soft text-jade" },
  suspended: { label: "Suspendue", cls: "bg-brick-soft text-brick" },
};

function Quota({ used, limit }) {
  const cap = Number(limit) || 0;
  const pct = cap ? Math.min(100, Math.round((used / cap) * 100)) : 0;
  const tone = pct > 85 ? "bg-brick" : pct > 60 ? "bg-amber" : "bg-jade";
  return (
    <div className="w-28">
      <div className="text-[11px] text-slate2/60">{used} / {cap || "∞"}</div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-mist"><div className={`h-full ${tone}`} style={{ width: pct + "%" }} /></div>
    </div>
  );
}

export default function CodosSellers() {
  const [shops, setShops] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  async function load() {
    setLoading(true); setErr("");
    try { const r = await client.op.shops(); setShops(r.results ?? r); }
    catch (e) { setErr(e?.message || "Accès refusé — compte opérateur requis."); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  async function setStatus(shop, status) {
    try { await client.op.updateShop(shop.id, { status }); await load(); }
    catch (e) { alert(e?.message || "Erreur."); }
  }

  if (loading) return <main><Loading label="Chargement des vendeurs…" /></main>;
  if (err) return <main><ErrorState title="Impossible de charger" message={err} onRetry={load} /></main>;

  return (
    <main className="space-y-4 p-6">
      <p className="text-sm text-slate2/60">{shops.length} vendeur(s). Activez, suspendez, et surveillez les quotas.</p>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[860px] text-sm">
          <thead>
            <tr className="border-b border-mist text-left text-xs uppercase tracking-wide text-slate2/50">
              <th className="px-5 py-3 font-medium">Boutique</th>
              <th className="px-3 py-3 font-medium">Propriétaire</th>
              <th className="px-3 py-3 font-medium">Plan</th>
              <th className="px-3 py-3 font-medium">Essai finit</th>
              <th className="px-3 py-3 font-medium">Commandes</th>
              <th className="px-3 py-3 font-medium">Appels</th>
              <th className="px-3 py-3 font-medium">État</th>
              <th className="px-5 py-3 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {shops.map((s) => {
              const st = STATUS_META[s.status] || { label: s.status, cls: "bg-mist text-slate2" };
              return (
                <tr key={s.id} className="border-b border-mist/60 last:border-0 hover:bg-paper">
                  <td className="px-5 py-3.5"><Link href={`/codos/sellers/${s.id}`} className="font-medium text-ink hover:text-jade hover:underline">{s.name}</Link></td>
                  <td className="px-3 py-3.5 text-slate2/70">{s.owner || "—"}</td>
                  <td className="px-3 py-3.5">{s.plan || "—"} <span className="text-xs text-slate2/50">({s.sub_status || "—"})</span></td>
                  <td className="px-3 py-3.5 text-slate2/60">{s.trial_ends ? String(s.trial_ends).slice(0, 10) : "—"}</td>
                  <td className="px-3 py-3.5"><Quota used={s.usage?.orders?.used ?? 0} limit={s.usage?.orders?.limit} /></td>
                  <td className="px-3 py-3.5"><Quota used={s.usage?.calls?.used ?? 0} limit={s.usage?.calls?.limit} /></td>
                  <td className="px-3 py-3.5"><span className={`rounded-full px-2.5 py-1 text-xs font-medium ${st.cls}`}>{st.label}</span></td>
                  <td className="px-5 py-3.5 text-right">
                    <Link href={`/codos/sellers/${s.id}`} className="text-xs font-medium text-jade hover:underline">Détails</Link>
                    {s.status !== "suspended" && <button onClick={() => setStatus(s, "suspended")} className="ml-3 text-xs text-slate2/60 hover:text-brick">Suspendre</button>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </main>
  );
}

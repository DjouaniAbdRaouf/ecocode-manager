"use client";
import { useEffect, useState } from "react";
import Loading from "@/components/Loading";
import ErrorState from "@/components/ErrorState";
import { client } from "@/lib/client";

const ACTION_META = {
  "shop.status": { label: "État boutique", color: "#2563A8" },
  "shop.modules": { label: "Modules", color: "#5B6675" },
  "subscription.update": { label: "Abonnement", color: "#2D9D78" },
  "payment.record": { label: "Paiement", color: "#0F3D3E" },
  "impersonate": { label: "Connexion en tant que", color: "#D68A2B" },
};

export default function CodosAudit() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  async function load() {
    setLoading(true); setErr("");
    try { const r = await client.op.auditLog(); setRows(r.results ?? r); }
    catch (e) { setErr(e?.message || "Accès refusé — compte opérateur requis."); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  if (loading) return <main><Loading label="Chargement du journal…" /></main>;
  if (err) return <main><ErrorState title="Impossible de charger" message={err} onRetry={load} /></main>;

  return (
    <main className="space-y-4 p-6">
      <p className="text-sm text-slate2/60">Journal des actions opérateur — {rows.length} entrée(s).</p>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-mist text-left text-xs uppercase tracking-wide text-slate2/50">
              <th className="px-5 py-3 font-medium">Action</th>
              <th className="px-3 py-3 font-medium">Opérateur</th>
              <th className="px-3 py-3 font-medium">Boutique</th>
              <th className="px-3 py-3 font-medium">Détails</th>
              <th className="px-5 py-3 text-right font-medium">Quand</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => {
              const m = ACTION_META[e.action] || { label: e.action, color: "#5B6675" };
              return (
                <tr key={e.id} className="border-b border-mist/60 last:border-0 hover:bg-paper">
                  <td className="px-5 py-3.5"><span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium" style={{ backgroundColor: m.color + "1A", color: m.color }}><span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: m.color }} />{m.label}</span></td>
                  <td className="px-3 py-3.5 text-slate2/80">{e.actor}</td>
                  <td className="px-3 py-3.5">{e.shop_name || "—"}</td>
                  <td className="px-3 py-3.5 font-mono text-xs text-slate2/60">{Object.entries(e.meta || {}).map(([k, v]) => `${k}=${v}`).join(" · ") || "—"}</td>
                  <td className="px-5 py-3.5 text-right text-xs text-slate2/50">{(e.created_at || "").slice(0, 16).replace("T", " ")}</td>
                </tr>
              );
            })}
            {rows.length === 0 && <tr><td colSpan={5} className="px-5 py-12 text-center text-sm text-slate2/50">Aucune action enregistrée.</td></tr>}
          </tbody>
        </table>
      </div>
    </main>
  );
}

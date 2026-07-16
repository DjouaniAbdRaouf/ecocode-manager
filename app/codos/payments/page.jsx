"use client";
import { useEffect, useState } from "react";
import Loading from "@/components/Loading";
import ErrorState from "@/components/ErrorState";
import { client } from "@/lib/client";
import { fmtDA } from "@/lib/format";

const STATUS_META = {
  paid: { label: "Payé", cls: "bg-jade-soft text-jade" },
  pending: { label: "En attente", cls: "bg-amber-soft text-amber" },
  failed: { label: "Échoué", cls: "bg-brick-soft text-brick" },
};

export default function CodosPayments() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  async function load() {
    setLoading(true); setErr("");
    try { const r = await client.op.payments(); setRows(r.results ?? r); }
    catch (e) { setErr(e?.message || "Accès refusé — compte opérateur requis."); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  if (loading) return <main><Loading label="Chargement des paiements…" /></main>;
  if (err) return <main><ErrorState title="Impossible de charger" message={err} onRetry={load} /></main>;

  const total = rows.filter((r) => r.status === "paid").reduce((a, r) => a + Number(r.amount_da || 0), 0);

  return (
    <main className="space-y-4 p-6">
      <p className="text-sm text-slate2/60">{rows.length} paiement(s) · encaissé {fmtDA(total)}.</p>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-mist text-left text-xs uppercase tracking-wide text-slate2/50">
              <th className="px-5 py-3 font-medium">Boutique</th>
              <th className="px-3 py-3 font-medium">Montant</th>
              <th className="px-3 py-3 font-medium">Fournisseur</th>
              <th className="px-3 py-3 font-medium">Statut</th>
              <th className="px-5 py-3 text-right font-medium">Date</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => {
              const st = STATUS_META[p.status] || { label: p.status, cls: "bg-mist text-slate2" };
              return (
                <tr key={p.id} className="border-b border-mist/60 last:border-0 hover:bg-paper">
                  <td className="px-5 py-3.5 font-medium text-ink">{p.shopName}</td>
                  <td className="px-3 py-3.5 font-medium">{fmtDA(p.amount_da)}</td>
                  <td className="px-3 py-3.5 text-slate2/70">{p.provider}</td>
                  <td className="px-3 py-3.5"><span className={`rounded-full px-2.5 py-1 text-xs font-medium ${st.cls}`}>{st.label}</span></td>
                  <td className="px-5 py-3.5 text-right text-xs text-slate2/50">{(p.paid_at || p.created_at || "").slice(0, 10)}</td>
                </tr>
              );
            })}
            {rows.length === 0 && <tr><td colSpan={5} className="px-5 py-12 text-center text-sm text-slate2/50">Aucun paiement enregistré.</td></tr>}
          </tbody>
        </table>
      </div>
    </main>
  );
}

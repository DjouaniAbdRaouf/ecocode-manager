"use client";
import { useEffect, useState } from "react";
import Loading from "@/components/Loading";
import ErrorState from "@/components/ErrorState";
import { client } from "@/lib/client";

const STATUS = [["new", "Nouveau", "bg-amber-soft text-amber"], ["contacted", "Contacté", "bg-[#E7F0FB] text-[#2563A8]"], ["converted", "Converti", "bg-jade-soft text-jade"], ["closed", "Clôturé", "bg-mist text-slate2/60"]];

export default function CodosLeads() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  async function load() {
    setLoading(true); setErr("");
    try { const r = await client.op.leads(); setRows(r.results ?? r); }
    catch (e) { setErr(e?.message || "Accès refusé — compte opérateur requis."); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  async function setStatus(lead, status) {
    try { await client.op.updateLead(lead.id, { status }); await load(); }
    catch (e) { alert(e?.message || "Erreur."); }
  }

  if (loading) return <main><Loading label="Chargement des demandes…" /></main>;
  if (err) return <main><ErrorState title="Impossible de charger" message={err} onRetry={load} /></main>;

  return (
    <main className="space-y-4 p-6">
      <p className="text-sm text-slate2/60">{rows.length} demande(s) de démo/contact depuis le site public.</p>
      <div className="space-y-3">
        {rows.map((l) => {
          const st = STATUS.find((s) => s[0] === l.status) || ["", l.status, "bg-mist text-slate2"];
          return (
            <div key={l.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-medium text-ink">{l.name}</p>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${st[2]}`}>{st[1]}</span>
                    <span className="text-[11px] text-slate2/40">{(l.created_at || "").slice(0, 10)} · {l.source}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate2/60">{[l.email, l.phone, l.company].filter(Boolean).join(" · ")}</p>
                  {l.message && <p className="mt-2 max-w-xl text-sm text-slate2/80">{l.message}</p>}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {STATUS.map(([v, label]) => (
                    <button key={v} onClick={() => setStatus(l, v)} disabled={l.status === v}
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium ${l.status === v ? "bg-jade-soft text-jade" : "border border-mist text-slate2/70 hover:border-jade"}`}>{label}</button>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
        {rows.length === 0 && <div className="card p-10 text-center text-sm text-slate2/50">Aucune demande pour le moment.</div>}
      </div>
    </main>
  );
}

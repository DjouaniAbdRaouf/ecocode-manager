"use client";
import { useEffect, useState } from "react";
import Loading from "@/components/Loading";
import ErrorState from "@/components/ErrorState";
import { client } from "@/lib/client";

function Toggle({ on, onClick, label, hint }) {
  return (
    <button type="button" onClick={onClick} className={`flex w-full items-center justify-between rounded-lg border px-4 py-3 text-left ${on ? "border-jade bg-jade-soft/50" : "border-mist"}`}>
      <span>
        <span className={`block text-sm ${on ? "font-medium text-ink" : "text-slate2/70"}`}>{label}</span>
        {hint && <span className="mt-0.5 block text-xs text-slate2/50">{hint}</span>}
      </span>
      <span className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${on ? "bg-jade" : "bg-mist"}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${on ? "left-[18px]" : "left-0.5"}`} />
      </span>
    </button>
  );
}

export default function CodosSettings() {
  const [s, setS] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true); setErr("");
    try { setS(await client.op.settings()); }
    catch (e) { setErr(e?.message || "Accès refusé — compte opérateur requis."); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  async function patch(partial) {
    setSaving(true); setSaved(false);
    try { const updated = await client.op.updateSettings(partial); setS(updated); setSaved(true); }
    catch (e) { alert(e?.message || "Erreur."); }
    finally { setSaving(false); }
  }

  if (loading) return <main><Loading label="Chargement des paramètres…" /></main>;
  if (err) return <main><ErrorState title="Impossible de charger" message={err} onRetry={load} /></main>;

  return (
    <main className="max-w-2xl space-y-6 p-6">
      <p className="text-sm text-slate2/60">Réglages MagonShift appliqués à toute la plateforme. Le client vendeur s'y conforme automatiquement.</p>

      <section className="card space-y-4 p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-ink">Essai gratuit</h2>
          {saved && <span className="text-xs font-medium text-jade">✓ Enregistré</span>}
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate2/60">Durée de l'essai (jours)</label>
          <div className="flex items-center gap-2">
            <input type="number" min="0" max="365" className="input w-32" value={s.trial_days}
                   onChange={(e) => setS((x) => ({ ...x, trial_days: e.target.value }))} />
            <button className="btn-primary" disabled={saving} onClick={() => patch({ trial_days: Number(s.trial_days) || 0 })}>Appliquer</button>
          </div>
          <p className="mt-1 text-xs text-slate2/50">Chaque nouvelle inscription reçoit cette période d'essai. Actuellement : <strong className="text-ink">{s.trial_days} jours</strong>.</p>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate2/60">Plan d'essai (code)</label>
          <div className="flex items-center gap-2">
            <input className="input w-40 font-mono" value={s.trial_plan_code}
                   onChange={(e) => setS((x) => ({ ...x, trial_plan_code: e.target.value }))} />
            <button className="btn-ghost" disabled={saving} onClick={() => patch({ trial_plan_code: s.trial_plan_code.trim() })}>Appliquer</button>
          </div>
        </div>
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="font-display text-base font-semibold text-ink">Freemium & quotas</h2>
        <Toggle label="Inscriptions freemium ouvertes" hint="Autoriser les vendeurs à s'inscrire eux-mêmes en essai gratuit."
                on={s.freemium_enabled} onClick={() => patch({ freemium_enabled: !s.freemium_enabled })} />
        <Toggle label="Appliquer les quotas des plans" hint="Bloquer l'usage au-delà des limites du plan (commandes / appels)."
                on={s.enforce_quotas} onClick={() => patch({ enforce_quotas: !s.enforce_quotas })} />
      </section>
    </main>
  );
}

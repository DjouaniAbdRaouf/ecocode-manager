"use client";
import { useEffect, useState } from "react";
import Topbar from "@/components/Topbar";
import StatCard from "@/components/StatCard";
import Loading from "@/components/Loading";
import ErrorState from "@/components/ErrorState";
import { Donut } from "@/components/Charts";
import { client } from "@/lib/client";
import { fmtDA } from "@/lib/format";
import { CALL_RESULT, callKpis, callOutcomes, fmtDuration } from "@/lib/calls";

function KeyChip({ digit }) {
  return (
    <span className="inline-flex h-4 w-4 items-center justify-center rounded-[4px] border border-current font-display text-[10px] font-bold leading-none">
      {digit}
    </span>
  );
}

function ResultBadge({ result }) {
  const m = CALL_RESULT[result] || { label: result || "—", color: "#5B6675", digit: null };
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium"
          style={{ backgroundColor: m.color + "1A", color: m.color }}>
      {m.digit && <KeyChip digit={m.digit} />}
      {m.label}
    </span>
  );
}

export default function CallsPage() {
  const [attempts, setAttempts] = useState([]);
  const [followups, setFollowups] = useState([]);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saved, setSaved] = useState(false);

  async function loadAll() {
    setLoading(true);
    setLoadError("");
    try {
      const [attRes, fuRes, setRes] = await Promise.all([
        client.calls.attempts(),
        client.calls.followups(),
        client.calls.settings(),
      ]);
      setAttempts(attRes.results ?? attRes);
      setFollowups(fuRes.results ?? fuRes);
      setSettings(setRes);
    } catch (e) {
      setLoadError(e?.message || "Impossible de charger les appels.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadAll(); }, []);

  async function saveSettings(e) {
    e.preventDefault();
    try {
      const updated = await client.calls.updateSettings({
        retry_count: Number(settings.retry_count),
        retry_wait_min: Number(settings.retry_wait_min),
        followup_template: settings.followup_template,
      });
      setSettings(updated);
      setSaved(true);
    } catch (e2) {
      alert(e2?.message || "Impossible d'enregistrer les réglages.");
    }
  }

  async function dismiss(id) {
    try { await client.calls.dismissFollowup(id); await loadAll(); } catch (e) { alert(e?.message || "Erreur."); }
  }

  const setS = (k) => (e) => { setSettings((x) => ({ ...x, [k]: e.target.value })); setSaved(false); };

  if (loading) {
    return (
      <div>
        <Topbar title="Appels IVR" />
        <main><Loading label="Chargement des appels…" /></main>
      </div>
    );
  }
  if (loadError) {
    return (
      <div>
        <Topbar title="Appels IVR" />
        <main><ErrorState title="Impossible de charger les appels" message={loadError} onRetry={loadAll} /></main>
      </div>
    );
  }

  const k = callKpis(attempts);
  const outcomes = callOutcomes(attempts);

  return (
    <div>
      <Topbar title="Appels IVR" />
      <main className="space-y-6 p-6">
        <p className="text-sm text-slate2/60">
          Confirmation par voix enregistrée + touche du clavier. <strong className="text-ink">1</strong> confirme,
          <strong className="text-ink"> 2</strong> annule — jamais de synthèse vocale.
        </p>

        {/* KPIs */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <StatCard label="Appels passés" value={k.total} sub="toutes tentatives" />
          <StatCard label="Taux de réponse" value={k.answerRate + " %"} tone="ink" sub="décrochés" />
          <StatCard label="Taux de confirmation" value={k.confirmRate + " %"} tone="jade" sub="des décrochés" />
          <StatCard label="Coût total" value={fmtDA(k.cost)} tone="amber" sub="crédits IVR" />
          <StatCard label="Durée moyenne" value={fmtDuration(k.avgDur)} sub="par appel décroché" />
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Outcome donut */}
          <section className="card p-5">
            <h2 className="font-display text-base font-semibold text-ink">Résultats des appels</h2>
            <p className="mt-0.5 mb-4 text-xs text-slate2/60">Par touche pressée / issue.</p>
            {outcomes.length ? <Donut data={outcomes} centerLabel="appels" /> : <p className="py-10 text-center text-sm text-slate2/50">Aucun appel encore.</p>}
          </section>

          {/* Follow-ups (not spam) */}
          <section className="card p-5 lg:col-span-2">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-base font-semibold text-ink">Relances « pas du spam »</h2>
              <span className="rounded-full bg-amber-soft px-2 py-0.5 text-xs font-medium text-amber">{followups.length}</span>
            </div>
            <p className="mt-0.5 text-xs text-slate2/60">Sans réponse → SMS/WhatsApp de courtoisie, puis on rappelle.</p>
            {followups.length === 0 ? (
              <div className="mt-6 rounded-lg bg-jade-soft px-4 py-6 text-center text-sm text-jade">Aucune relance en attente.</div>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {followups.map((f) => (
                  <li key={f.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-mist px-4 py-3">
                    <div>
                      <p className="text-sm">
                        <span className="font-medium text-ink">{f.order_code}</span>
                        <span className="text-slate2/60"> · {f.customer}</span>
                        <span className="ml-2 rounded bg-mist px-1.5 py-0.5 text-[11px] uppercase text-slate2/60">{f.channel}</span>
                      </p>
                      <p className="mt-0.5 text-xs text-slate2/50">envoyé {f.sent_at?.slice(0, 16).replace("T", " ")} · rappel prévu {f.next_call_at?.slice(0, 16).replace("T", " ")}</p>
                    </div>
                    <button onClick={() => dismiss(f.id)} className="btn-ghost">Ignorer</button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Call log */}
        <section className="card overflow-x-auto">
          <div className="border-b border-mist px-5 py-4">
            <h2 className="font-display text-base font-semibold text-ink">Journal des appels</h2>
            <p className="mt-0.5 text-xs text-slate2/60">Une ligne par tentative — le webhook remplit le résultat.</p>
          </div>
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-mist text-left text-xs uppercase tracking-wide text-slate2/50">
                <th className="px-5 py-3 font-medium">Commande</th>
                <th className="px-3 py-3 font-medium">Tentative</th>
                <th className="px-3 py-3 font-medium">Résultat</th>
                <th className="px-3 py-3 font-medium">Durée</th>
                <th className="px-3 py-3 font-medium">Coût</th>
                <th className="px-3 py-3 font-medium">Opérateur</th>
                <th className="px-5 py-3 text-right font-medium">Heure</th>
              </tr>
            </thead>
            <tbody>
              {attempts.map((a) => (
                <tr key={a.id} className="border-b border-mist/60 last:border-0 hover:bg-paper">
                  <td className="px-5 py-3.5">
                    <p className="font-medium text-ink">{a.order_code}</p>
                    <p className="text-xs text-slate2/50">{a.customer}</p>
                  </td>
                  <td className="px-3 py-3.5 text-slate2/70">#{a.attempt_no}</td>
                  <td className="px-3 py-3.5"><ResultBadge result={a.result} /></td>
                  <td className="px-3 py-3.5 tabular-nums">{fmtDuration(a.duration_s)}</td>
                  <td className="px-3 py-3.5">{fmtDA(a.cost_da)}</td>
                  <td className="px-3 py-3.5 text-slate2/70">{a.provider || "—"}</td>
                  <td className="px-5 py-3.5 text-right text-xs text-slate2/50">{a.created_at?.slice(0, 16).replace("T", " ")}</td>
                </tr>
              ))}
              {attempts.length === 0 && (
                <tr><td colSpan={7} className="px-5 py-12 text-center text-sm text-slate2/50">Aucun appel enregistré pour l&rsquo;instant.</td></tr>
              )}
            </tbody>
          </table>
        </section>

        {/* Settings */}
        {settings && (
          <form onSubmit={saveSettings} className="card max-w-2xl space-y-4 p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-ink">Réglages des appels</h2>
              {saved && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-jade">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="h-4 w-4"><path d="M20 6L9 17l-5-5" /></svg>
                  Enregistré
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate2/60">Tentatives max</label>
                <input type="number" min="1" max="5" className="input" value={settings.retry_count} onChange={setS("retry_count")} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate2/60">Attente entre appels (min)</label>
                <input type="number" min="5" className="input" value={settings.retry_wait_min} onChange={setS("retry_wait_min")} />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate2/60">Modèle de relance (SMS/WhatsApp)</label>
              <textarea rows={3} className="input" value={settings.followup_template} onChange={setS("followup_template")} />
              <p className="mt-1 text-xs text-slate2/50">Variables : {"{shop}"}, {"{wait}"}.</p>
            </div>
            <div className="flex justify-end border-t border-mist pt-4">
              <button type="submit" className="btn-primary">Enregistrer</button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}

"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import Loading from "@/components/Loading";
import ErrorState from "@/components/ErrorState";
import Modal from "@/components/Modal";
import { client } from "@/lib/client";
import { setSession } from "@/lib/session";
import { MODULE_CATALOG } from "@/lib/nav";

const SUB_STATUSES = ["trialing", "active", "past_due", "canceled"];
const SHOP_STATUSES = [["trial", "Essai"], ["active", "Active"], ["suspended", "Suspendue"]];

function Bar({ used, limit }) {
  const cap = Number(limit) || 0;
  const pct = cap ? Math.min(100, Math.round((used / cap) * 100)) : 0;
  const tone = pct > 85 ? "bg-brick" : pct > 60 ? "bg-amber" : "bg-jade";
  return (
    <div>
      <div className="flex justify-between text-xs"><span className="text-slate2/60">{used} / {cap || "∞"}</span><span className="text-slate2/50">{pct}%</span></div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-mist"><div className={`h-full ${tone}`} style={{ width: pct + "%" }} /></div>
    </div>
  );
}

export default function SellerDetail() {
  const { id } = useParams();
  const router = useRouter();
  const [shop, setShop] = useState(null);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  // editable subscription form
  const [sub, setSub] = useState({ plan_id: "", status: "", end: "" });
  const [payOpen, setPayOpen] = useState(false);
  const [pay, setPay] = useState({ amount_da: "", provider: "manual", status: "paid" });

  async function load() {
    setLoading(true); setErr("");
    try {
      const [s, p] = await Promise.all([client.op.shop(id), client.op.plans()]);
      setShop(s);
      setPlans(p.results ?? p);
      setSub({ plan_id: s.plan_id ?? "", status: s.sub_status ?? "trialing", end: s.trial_ends ? String(s.trial_ends).slice(0, 10) : "" });
    } catch (e) { setErr(e?.message || "Accès refusé — compte opérateur requis."); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  function flash(t) { setMsg(t); setTimeout(() => setMsg(""), 1800); }

  async function saveSub() {
    setBusy(true);
    try {
      await client.op.updateSubscription(id, {
        plan: sub.plan_id ? Number(sub.plan_id) : undefined,
        status: sub.status,
        current_period_end: sub.end ? `${sub.end}T00:00:00Z` : undefined,
      });
      await load(); flash("Abonnement mis à jour ✓");
    } catch (e) { alert(e?.message || "Erreur."); } finally { setBusy(false); }
  }
  async function extend(days) {
    setBusy(true);
    try { await client.op.updateSubscription(id, { extend_days: days }); await load(); flash(`+${days} jours ✓`); }
    catch (e) { alert(e?.message || "Erreur."); } finally { setBusy(false); }
  }
  async function setShopStatus(status) {
    try { await client.op.updateShop(id, { status }); await load(); flash("État boutique mis à jour ✓"); }
    catch (e) { alert(e?.message || "Erreur."); }
  }
  async function toggleModule(key) {
    const has = (shop.modules || []).includes(key);
    const modules = has ? shop.modules.filter((m) => m !== key) : [...(shop.modules || []), key];
    try { await client.op.updateShop(id, { modules }); await load(); }
    catch (e) { alert(e?.message || "Erreur."); }
  }
  async function recordPayment() {
    setBusy(true);
    try {
      await client.op.recordPayment({ shop: Number(id), amount_da: Number(pay.amount_da) || 0, provider: pay.provider, status: pay.status, activate: true });
      setPayOpen(false); setPay({ amount_da: "", provider: "manual", status: "paid" }); await load(); flash("Paiement enregistré ✓");
    } catch (e) { alert(e?.message || "Erreur."); } finally { setBusy(false); }
  }
  async function impersonate() {
    if (!window.confirm("Se connecter en tant que ce vendeur ? Vous quitterez le panneau opérateur (déconnectez-vous pour revenir).")) return;
    try {
      const data = await client.op.impersonate(id);
      localStorage.setItem("codos_token", data.access);
      setSession({ role: data.role, shops: data.shops });
      router.push("/dashboard");
    } catch (e) { alert(e?.message || "Erreur."); }
  }

  if (loading) return <main><Loading label="Chargement du vendeur…" /></main>;
  if (err) return <main><ErrorState title="Impossible de charger" message={err} onRetry={load} /></main>;

  return (
    <main className="max-w-4xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/codos/sellers" className="text-sm font-medium text-jade hover:underline">← Vendeurs</Link>
        <div className="flex items-center gap-2">
          {msg && <span className="mr-2 text-xs font-medium text-jade">{msg}</span>}
          <button onClick={() => setPayOpen(true)} className="btn-ghost text-xs">+ Enregistrer un paiement</button>
          <button onClick={impersonate} className="rounded-lg bg-amber-soft px-3 py-1.5 text-xs font-medium text-amber hover:bg-amber-soft/80">Se connecter en tant que</button>
        </div>
      </div>

      {/* Shop identity */}
      <div className="card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold text-ink">{shop.name}</h2>
            <p className="text-xs text-slate2/50">/{shop.slug} · propriétaire {shop.owner || "—"}</p>
            <p className="mt-1 text-xs text-slate2/60">{[shop.phone, shop.address].filter(Boolean).join(" · ") || "Pas de coordonnées"} · créée {shop.created_at ? String(shop.created_at).slice(0, 10) : "—"}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {SHOP_STATUSES.map(([v, label]) => (
              <button key={v} onClick={() => setShopStatus(v)} disabled={shop.status === v}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${shop.status === v ? "bg-jade-soft text-jade" : "border border-mist text-slate2/70 hover:border-jade"}`}>
                {label}{shop.status === v ? " ✓" : ""}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Subscription management */}
        <div className="card space-y-4 p-5">
          <h3 className="font-display text-base font-semibold text-ink">Abonnement</h3>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate2/60">Plan</label>
            <select className="input" value={sub.plan_id} onChange={(e) => setSub((s) => ({ ...s, plan_id: e.target.value }))}>
              {plans.map((p) => <option key={p.id} value={p.id}>{p.name} — {Number(p.price_da_month) === 0 ? "Gratuit" : `${p.price_da_month} DA/mois`}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate2/60">Statut</label>
            <select className="input" value={sub.status} onChange={(e) => setSub((s) => ({ ...s, status: e.target.value }))}>
              {SUB_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate2/60">Fin de période / essai</label>
            <input type="date" className="input" value={sub.end} onChange={(e) => setSub((s) => ({ ...s, end: e.target.value }))} />
            <div className="mt-2 flex gap-2">
              <button className="btn-ghost text-xs" disabled={busy} onClick={() => extend(7)}>+7 j</button>
              <button className="btn-ghost text-xs" disabled={busy} onClick={() => extend(30)}>+30 j</button>
            </div>
          </div>
          <div className="flex justify-end border-t border-mist pt-4">
            <button className="btn-primary" disabled={busy} onClick={saveSub}>{busy ? "…" : "Enregistrer l'abonnement"}</button>
          </div>
        </div>

        {/* Usage / quotas */}
        <div className="card space-y-4 p-5">
          <h3 className="font-display text-base font-semibold text-ink">Consommation (ce mois)</h3>
          <div>
            <p className="mb-1 text-xs font-medium text-slate2/60">Commandes</p>
            <Bar used={shop.usage?.orders?.used ?? 0} limit={shop.usage?.orders?.limit} />
          </div>
          <div>
            <p className="mb-1 text-xs font-medium text-slate2/60">Appels IVR</p>
            <Bar used={shop.usage?.calls?.used ?? 0} limit={shop.usage?.calls?.limit} />
          </div>
          <p className="text-xs text-slate2/50">Plan actuel : <strong className="text-ink">{shop.plan || "—"}</strong> · statut {shop.sub_status || "—"}.</p>
        </div>
      </div>

      {/* Modules */}
      <div className="card p-5">
        <h3 className="font-display text-base font-semibold text-ink">Modules activés</h3>
        <p className="mt-0.5 text-xs text-slate2/60">Contrôlez les fonctionnalités disponibles pour cette boutique.</p>
        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          {MODULE_CATALOG.map((m) => {
            const on = (shop.modules || []).includes(m.key);
            return (
              <button key={m.key} onClick={() => toggleModule(m.key)}
                className={`flex items-center justify-between rounded-lg border px-3 py-2.5 text-left text-sm ${on ? "border-jade bg-jade-soft/50" : "border-mist"}`}>
                <span className={on ? "font-medium text-ink" : "text-slate2/70"}>{m.label}</span>
                <span className={`relative h-5 w-9 shrink-0 rounded-full ${on ? "bg-jade" : "bg-mist"}`}><span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${on ? "left-[18px]" : "left-0.5"}`} /></span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Record manual payment */}
      <Modal open={payOpen} onClose={() => setPayOpen(false)} title="Enregistrer un paiement" subtitle={`Pour ${shop.name} — passe l'abonnement en « active » (+30 j).`} size="sm">
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate2/60">Montant (DA)</label>
            <input type="number" min="0" className="input" value={pay.amount_da} onChange={(e) => setPay((p) => ({ ...p, amount_da: e.target.value }))} placeholder="6900" autoFocus />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate2/60">Moyen</label>
              <select className="input" value={pay.provider} onChange={(e) => setPay((p) => ({ ...p, provider: e.target.value }))}>
                <option value="manual">Manuel (espèces/virement)</option>
                <option value="chargily">Chargily</option>
                <option value="cib">CIB</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate2/60">Statut</label>
              <select className="input" value={pay.status} onChange={(e) => setPay((p) => ({ ...p, status: e.target.value }))}>
                <option value="paid">Payé</option>
                <option value="pending">En attente</option>
                <option value="failed">Échoué</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-mist pt-4">
            <button className="btn-ghost" onClick={() => setPayOpen(false)} disabled={busy}>Annuler</button>
            <button className="btn-primary" onClick={recordPayment} disabled={busy || !pay.amount_da}>{busy ? "…" : "Enregistrer"}</button>
          </div>
        </div>
      </Modal>
    </main>
  );
}

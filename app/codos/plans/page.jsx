"use client";
import { useEffect, useState } from "react";
import Loading from "@/components/Loading";
import ErrorState from "@/components/ErrorState";
import Modal from "@/components/Modal";
import { client } from "@/lib/client";
import { fmtDA } from "@/lib/format";

const EMPTY = { code: "", name: "", price_da_month: "", orders: "", calls: "", sms: "", is_active: true };

export default function CodosPlans() {
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [ferr, setFerr] = useState("");

  async function load() {
    setLoading(true); setErr("");
    try { const r = await client.op.plans(); setPlans(r.results ?? r); }
    catch (e) { setErr(e?.message || "Accès refusé — compte opérateur requis."); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  function openNew() { setEditing(null); setForm(EMPTY); setFerr(""); setOpen(true); }
  function openEdit(p) {
    setEditing(p);
    setForm({ code: p.code, name: p.name, price_da_month: p.price_da_month, orders: p.limits?.orders ?? "", calls: p.limits?.calls ?? "", sms: p.limits?.sms ?? "", is_active: p.is_active });
    setFerr(""); setOpen(true);
  }
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function save(e) {
    e.preventDefault();
    setSaving(true); setFerr("");
    const payload = {
      code: form.code.trim(), name: form.name.trim(),
      price_da_month: Number(form.price_da_month) || 0,
      limits: { orders: Number(form.orders) || 0, calls: Number(form.calls) || 0, sms: Number(form.sms) || 0 },
      is_active: form.is_active,
    };
    try {
      if (editing) await client.op.updatePlan(editing.id, payload);
      else await client.op.createPlan(payload);
      setOpen(false); await load();
    } catch (e2) {
      const b = e2?.body; const first = b && typeof b === "object" ? Object.values(b)[0]?.[0] : null;
      setFerr(first || e2?.message || "Impossible d'enregistrer le plan.");
    } finally { setSaving(false); }
  }

  if (loading) return <main><Loading label="Chargement des plans…" /></main>;
  if (err) return <main><ErrorState title="Impossible de charger" message={err} onRetry={load} /></main>;

  return (
    <main className="space-y-4 p-6">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate2/60">Plans, tarifs et quotas (freemium & payants).</p>
        <button className="btn-primary" onClick={openNew}>+ Nouveau plan</button>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {plans.map((p) => (
          <div key={p.id} className={`card p-5 ${p.is_active ? "" : "opacity-60"}`}>
            <div className="flex items-center justify-between">
              <p className="font-display text-lg font-semibold text-ink">{p.name}</p>
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${p.is_active ? "bg-jade-soft text-jade" : "bg-mist text-slate2/60"}`}>{p.is_active ? "Actif" : "Inactif"}</span>
            </div>
            <p className="mt-1 font-mono text-xs text-slate2/50">{p.code}</p>
            <p className="mt-2 font-display text-2xl font-bold text-ink">{Number(p.price_da_month) === 0 ? "Gratuit" : fmtDA(p.price_da_month)}<span className="text-sm font-normal text-slate2/50">{Number(p.price_da_month) ? " / mois" : ""}</span></p>
            <ul className="mt-3 space-y-1 text-sm text-slate2/80">
              <li>· {p.limits?.orders ?? "∞"} commandes / mois</li>
              <li>· {p.limits?.calls ?? "∞"} appels IVR / mois</li>
              <li>· {p.limits?.sms ?? "∞"} SMS / mois</li>
            </ul>
            <button onClick={() => openEdit(p)} className="btn-ghost mt-4 w-full">Modifier</button>
          </div>
        ))}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? "Modifier le plan" : "Nouveau plan"} subtitle="Tarif mensuel en DZD · quotas par mois." size="lg">
        <form onSubmit={save} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="mb-1 block text-xs font-medium text-slate2/60">Code</label><input className="input font-mono" value={form.code} onChange={set("code")} placeholder="pro" disabled={!!editing} /></div>
            <div><label className="mb-1 block text-xs font-medium text-slate2/60">Nom</label><input className="input" value={form.name} onChange={set("name")} placeholder="Pro" autoFocus /></div>
          </div>
          <div><label className="mb-1 block text-xs font-medium text-slate2/60">Prix / mois (DA)</label><input type="number" min="0" className="input" value={form.price_da_month} onChange={set("price_da_month")} placeholder="6900" /></div>
          <div className="grid grid-cols-3 gap-3">
            <div><label className="mb-1 block text-xs font-medium text-slate2/60">Commandes / mois</label><input type="number" min="0" className="input" value={form.orders} onChange={set("orders")} /></div>
            <div><label className="mb-1 block text-xs font-medium text-slate2/60">Appels / mois</label><input type="number" min="0" className="input" value={form.calls} onChange={set("calls")} /></div>
            <div><label className="mb-1 block text-xs font-medium text-slate2/60">SMS / mois</label><input type="number" min="0" className="input" value={form.sms} onChange={set("sms")} /></div>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-jade" checked={form.is_active} onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))} /> Plan actif (proposé aux vendeurs)</label>
          {ferr && <p className="text-xs text-brick">{ferr}</p>}
          <div className="flex justify-end gap-2 border-t border-mist pt-4">
            <button type="button" className="btn-ghost" onClick={() => setOpen(false)} disabled={saving}>Annuler</button>
            <button type="submit" className="btn-primary" disabled={saving}>{saving ? "Enregistrement…" : editing ? "Enregistrer" : "Créer le plan"}</button>
          </div>
        </form>
      </Modal>
    </main>
  );
}

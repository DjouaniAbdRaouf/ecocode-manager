"use client";
import { useEffect, useState } from "react";
import Topbar from "@/components/Topbar";
import Modal from "@/components/Modal";
import Loading from "@/components/Loading";
import ErrorState from "@/components/ErrorState";
import StatusBadge from "@/components/StatusBadge";
import { client } from "@/lib/client";
import { useActiveShop } from "@/lib/session";

// All grantable permissions — mirrors backend ShopMembership.PERMISSION_KEYS.
// Each maps to a sidebar section the staff member can access.
const ALL_PERMISSIONS = [
  { key: "dashboard", label: "Tableau de bord" },
  { key: "orders", label: "Commandes" },
  { key: "intake", label: "Intake" },
  { key: "products", label: "Produits" },
  { key: "inventory", label: "Stock" },
  { key: "pos", label: "Ventes (POS)" },
  { key: "reports", label: "Statistiques" },
  { key: "customers", label: "Clients" },
  { key: "shipping", label: "Livraison" },
  { key: "finance", label: "Argent COD" },
  { key: "calls", label: "Appels IVR" },
  { key: "whatsapp", label: "WhatsApp" },
];

const EMPTY_FORM = {
  email: "",
  full_name: "",
  phone: "",
  job_title: "",
  password: "",
  permissions: ["dashboard", "orders"],
};

export default function TeamPage() {
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);

  const activeShop = useActiveShop();

  async function load() {
    setLoading(true);
    setLoadError("");
    try {
      const res = await client.team.list();
      setMembers(res.results ?? res);
    } catch (e) {
      setLoadError(e?.message || "Impossible de charger l'équipe.");
    } finally {
      setLoading(false);
    }
  }

  // Reload when the active boutique changes — team membership is per-shop
  // (X-Shop-Id scoped), so switching stores must refetch the right roster.
  useEffect(() => { load(); }, [activeShop?.id]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const togglePerm = (key) => () =>
    setForm((f) => ({
      ...f,
      permissions: f.permissions.includes(key)
        ? f.permissions.filter((p) => p !== key)
        : [...f.permissions, key],
    }));

  function openNew() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setErr("");
    setOpen(true);
  }

  function openEdit(m) {
    setEditing(m);
    setForm({
      email: m.email,
      full_name: m.full_name,
      phone: m.phone || "",
      job_title: m.job_title || "",
      password: "",
      permissions: m.permissions || [],
    });
    setErr("");
    setOpen(true);
  }

  async function submit(e) {
    e.preventDefault();
    if (!form.email.trim() || !form.full_name.trim()) {
      setErr("Le nom et l'email sont obligatoires.");
      return;
    }
    const payload = {
      email: form.email.trim(),
      full_name: form.full_name.trim(),
      phone: form.phone,
      job_title: form.job_title,
      permissions: form.permissions,
    };
    if (form.password) payload.password = form.password;
    setErr("");
    setSaving(true);
    try {
      if (editing) await client.team.update(editing.id, payload);
      else await client.team.create(payload);
      setOpen(false);
      await load();
    } catch (e2) {
      const body = e2?.body;
      const first = body && typeof body === "object" ? Object.values(body)[0]?.[0] : null;
      setErr(first || e2?.message || "Impossible d'enregistrer l'employé.");
    } finally {
      setSaving(false);
    }
  }

  async function removeMember(m) {
    if (!confirm(`Supprimer ${m.full_name} de l'équipe ?`)) return;
    try {
      await client.team.remove(m.id);
      await load();
    } catch (e) {
      alert(e?.message || "Impossible de supprimer l'employé.");
    }
  }

  const permLabel = (key) => ALL_PERMISSIONS.find((p) => p.key === key)?.label ?? key;

  if (loading) {
    return (
      <div>
        <Topbar title="Équipe" />
        <main><Loading label="Chargement de l'équipe…" /></main>
      </div>
    );
  }

  if (loadError) {
    return (
      <div>
        <Topbar title="Équipe" />
        <main>
          <ErrorState title="Impossible de charger l'équipe" message={loadError} onRetry={load} />
        </main>
      </div>
    );
  }

  return (
    <div>
      <Topbar title="Équipe" />
      <main className="space-y-4 p-6">
        <div className="flex items-center justify-between">
          <p className="text-sm text-slate2/60">
            {members.length} membre(s) · gérez les accès de vos employés à chaque section.
          </p>
          <button className="btn-primary" onClick={openNew}>+ Ajouter un employé</button>
        </div>

        <div className="space-y-3">
          {members.map((m) => (
            <div key={m.id} className="card flex items-center justify-between gap-4 p-4">
              <div className="flex items-center gap-4">
                <span
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-jade-soft font-display font-bold text-jade"
                >
                  {m.full_name?.[0]?.toUpperCase() ?? "?"}
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-display text-base font-semibold text-ink">{m.full_name}</p>
                    {m.role === "owner" && (
                      <span className="rounded-full bg-jade-soft px-2 py-0.5 text-[11px] font-medium text-jade">Propriétaire</span>
                    )}
                    {m.role === "staff" && (
                      <span className="rounded-full bg-sky-soft px-2 py-0.5 text-[11px] font-medium text-sky">Employé</span>
                    )}
                  </div>
                  <p className="text-xs text-slate2/60">{m.email} {m.phone ? `· ${m.phone}` : ""}</p>
                  {m.job_title && <p className="text-xs text-slate2/50">{m.job_title}</p>}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="hidden flex-wrap justify-end gap-1 lg:flex">
                  {m.role === "owner" ? (
                    <span className="text-xs text-slate2/50">Tous les accès</span>
                  ) : (m.permissions || []).map((p) => (
                    <span key={p} className="rounded-md bg-paper px-2 py-0.5 text-[11px] text-slate2/70">{permLabel(p)}</span>
                  ))}
                </div>
                {m.role !== "owner" && (
                  <div className="flex gap-1">
                    <button onClick={() => openEdit(m)} className="btn-ghost text-sm">Modifier</button>
                    <button onClick={() => removeMember(m)} className="btn-ghost text-sm text-brick">Supprimer</button>
                  </div>
                )}
              </div>
            </div>
          ))}
          {members.length === 0 && (
            <div className="card p-10 text-center text-sm text-slate2/50">
              Aucun membre. Ajoutez votre premier employé.
            </div>
          )}
        </div>
      </main>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? "Modifier l'employé" : "Ajouter un employé"}
        subtitle={editing ? "Ajustez les accès et les informations." : "Créez un compte pour votre employé."}
      >
        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate2/60">Nom complet</label>
              <input className="input" value={form.full_name} onChange={set("full_name")} placeholder="Ahmed Benali" autoFocus />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate2/60">Email</label>
              <input className="input" type="email" value={form.email} onChange={set("email")} placeholder="ahmed@boutique.dz" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate2/60">Téléphone</label>
              <input className="input" value={form.phone} onChange={set("phone")} placeholder="0661 00 11 22" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate2/60">Poste</label>
              <input className="input" value={form.job_title} onChange={set("job_title")} placeholder="Agent de confirmation" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate2/60">
              Mot de passe {editing && <span className="text-slate2/40">(laisser vide pour ne pas changer)</span>}
            </label>
            <input className="input" type="password" value={form.password} onChange={set("password")} placeholder="••••••••" />
          </div>
          <div>
            <label className="mb-2 block text-xs font-medium text-slate2/60">Accès aux sections</label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {ALL_PERMISSIONS.map((p) => (
                <label key={p.key} className="flex cursor-pointer items-center gap-2 rounded-lg border border-mist px-3 py-2 hover:bg-paper">
                  <input
                    type="checkbox"
                    checked={form.permissions.includes(p.key)}
                    onChange={togglePerm(p.key)}
                    className="accent-jade"
                  />
                  <span className="text-sm text-slate2/80">{p.label}</span>
                </label>
              ))}
            </div>
          </div>
          {err && <p className="text-xs text-brick">{err}</p>}
          <div className="flex justify-end gap-2 border-t border-mist pt-4">
            <button type="button" className="btn-ghost" onClick={() => setOpen(false)} disabled={saving}>Annuler</button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? "Enregistrement…" : editing ? "Enregistrer" : "Ajouter"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
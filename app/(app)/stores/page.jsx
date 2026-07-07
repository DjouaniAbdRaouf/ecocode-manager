"use client";
import { useState } from "react";
import Topbar from "@/components/Topbar";
import Modal from "@/components/Modal";
import { WILAYAS } from "@/lib/mock";
import { useStore, switchStore, addStore, updateStore, fmtDA } from "@/lib/store";

const EMPTY = { name: "", wilaya: WILAYAS[0], phone: "", address: "", brandColor: "#2D9D78" };
const COLORS = ["#2D9D78", "#2563A8", "#D68A2B", "#C0453B", "#0F3D3E", "#7C3AED"];

export default function StoresPage() {
  const { stores, activeStoreId } = useStore();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [err, setErr] = useState("");

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  function openNew() {
    setEditing(null);
    setForm(EMPTY);
    setErr("");
    setOpen(true);
  }
  function openEdit(s) {
    setEditing(s);
    setForm({ name: s.name, wilaya: s.wilaya, phone: s.phone, address: s.address, brandColor: s.brandColor });
    setErr("");
    setOpen(true);
  }
  function submit(e) {
    e.preventDefault();
    if (!form.name.trim()) {
      setErr("Le nom de la boutique est obligatoire.");
      return;
    }
    if (editing) updateStore(editing.id, { ...form, name: form.name.trim() });
    else addStore(form);
    setOpen(false);
  }

  return (
    <div>
      <Topbar title="Boutiques" />
      <main className="space-y-4 p-6">
        <div className="flex items-center justify-between">
          <p className="text-sm text-slate2/60">
            {stores.length} boutique(s) · changez de boutique active — tout le tableau de bord suit.
          </p>
          <button className="btn-primary" onClick={openNew}>+ Nouvelle boutique</button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {stores.map((s) => {
            const isActive = s.id === activeStoreId;
            const orders = s.orders.length;
            const revenue = s.orders.reduce((a, o) => a + (o.total || 0), 0);
            return (
              <div key={s.id} className={`card p-5 ${isActive ? "ring-1 ring-jade" : ""}`}>
                <div className="flex items-start gap-3">
                  <span
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl font-display text-lg font-bold text-white"
                    style={{ backgroundColor: s.brandColor }}
                  >
                    {s.name[0]}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate font-display text-base font-semibold text-ink">{s.name}</p>
                      {isActive && <span className="rounded-full bg-jade-soft px-2 py-0.5 text-[11px] font-medium text-jade">Active</span>}
                    </div>
                    <p className="text-xs text-slate2/60">{s.wilaya} · Plan {s.plan}</p>
                  </div>
                </div>

                <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-paper py-2">
                    <dt className="text-[11px] text-slate2/60">Produits</dt>
                    <dd className="font-display text-sm font-bold text-ink">{s.products.length}</dd>
                  </div>
                  <div className="rounded-lg bg-paper py-2">
                    <dt className="text-[11px] text-slate2/60">Commandes</dt>
                    <dd className="font-display text-sm font-bold text-ink">{orders}</dd>
                  </div>
                  <div className="rounded-lg bg-paper py-2">
                    <dt className="text-[11px] text-slate2/60">CA</dt>
                    <dd className="font-display text-sm font-bold text-ink">{fmtDA(revenue)}</dd>
                  </div>
                </dl>

                <div className="mt-4 flex gap-2">
                  <button
                    onClick={() => switchStore(s.id)}
                    disabled={isActive}
                    className={isActive ? "btn-ghost flex-1" : "btn-primary flex-1"}
                  >
                    {isActive ? "Boutique active" : "Passer à cette boutique"}
                  </button>
                  <button onClick={() => openEdit(s)} className="btn-ghost">Modifier</button>
                </div>
              </div>
            );
          })}
        </div>
      </main>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? "Modifier la boutique" : "Nouvelle boutique"}
        subtitle={editing ? "Les infos servent d'en-tête aux bordereaux et à l'appel IVR." : "Elle démarre sur le plan Essai — vous pourrez la faire évoluer."}
      >
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate2/60">Nom de la boutique</label>
            <input className="input" value={form.name} onChange={set("name")} placeholder="Ma Boutique" autoFocus />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate2/60">Wilaya</label>
              <select className="input" value={form.wilaya} onChange={set("wilaya")}>
                {WILAYAS.map((w) => <option key={w}>{w}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate2/60">Téléphone</label>
              <input className="input" value={form.phone} onChange={set("phone")} placeholder="0661 00 11 22" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate2/60">Adresse</label>
            <input className="input" value={form.address} onChange={set("address")} placeholder="Cité El Bouni, Annaba" />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate2/60">Couleur de marque</label>
            <div className="flex gap-2">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, brandColor: c }))}
                  className={`h-8 w-8 rounded-full ${form.brandColor === c ? "ring-2 ring-offset-2 ring-ink" : ""}`}
                  style={{ backgroundColor: c }}
                  aria-label={c}
                />
              ))}
            </div>
          </div>
          {err && <p className="text-xs text-brick">{err}</p>}
          <div className="flex justify-end gap-2 border-t border-mist pt-4">
            <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Annuler</button>
            <button type="submit" className="btn-primary">{editing ? "Enregistrer" : "Créer la boutique"}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

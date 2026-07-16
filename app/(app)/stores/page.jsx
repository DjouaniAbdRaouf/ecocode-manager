"use client";
import { useEffect, useState } from "react";
import Topbar from "@/components/Topbar";
import Modal from "@/components/Modal";
import Loading from "@/components/Loading";
import ErrorState from "@/components/ErrorState";
import { client } from "@/lib/client";
import { fmtDA } from "@/lib/format";
import { useActiveShop, switchShop, setShops } from "@/lib/session";

const EMPTY = { name: "", wilaya_code: "", phone: "", address: "", brand_color: "#2D9D78" };
const COLORS = ["#2D9D78", "#2563A8", "#D68A2B", "#C0453B", "#0F3D3E", "#7C3AED"];

export default function StoresPage() {
  const [stores, setStores] = useState([]);
  const [wilayas, setWilayas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);

  const activeShop = useActiveShop();
  const activeId = activeShop?.id ?? null;

  async function loadAll() {
    setLoading(true);
    setLoadError("");
    try {
      const [shopsRes, wilayasRes] = await Promise.all([
        client.shops.list(),
        client.core.wilayas(),
      ]);
      const list = shopsRes.results ?? shopsRes;
      setStores(list);
      setWilayas(wilayasRes.results ?? wilayasRes);
      // Keep the shell's switcher in step with the freshly fetched list.
      setShops(list);
    } catch (e) {
      setLoadError(e?.message || "Impossible de charger les boutiques.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadAll(); }, []);

  const wilayaName = (code) => wilayas.find((w) => w.code === code)?.name_fr ?? (code ? `Wilaya ${code}` : "—");
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  function openNew() {
    setEditing(null);
    setForm(EMPTY);
    setErr("");
    setOpen(true);
  }
  function openEdit(s) {
    setEditing(s);
    setForm({ name: s.name, wilaya_code: s.wilaya_code ?? "", phone: s.phone ?? "", address: s.address ?? "", brand_color: s.brand_color });
    setErr("");
    setOpen(true);
  }

  async function submit(e) {
    e.preventDefault();
    if (!form.name.trim()) {
      setErr("Le nom de la boutique est obligatoire.");
      return;
    }
    const payload = {
      name: form.name.trim(),
      wilaya_code: form.wilaya_code ? Number(form.wilaya_code) : null,
      phone: form.phone,
      address: form.address,
      brand_color: form.brand_color,
    };
    setErr("");
    setSaving(true);
    try {
      if (editing) await client.shops.update(editing.id, payload);
      else await client.shops.create({ ...payload, business_type: "cod" });
      setOpen(false);
      await loadAll();
    } catch (e2) {
      const body = e2?.body;
      const first = body && typeof body === "object" ? Object.values(body)[0]?.[0] : null;
      setErr(first || e2?.message || "Impossible d'enregistrer la boutique.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div>
        <Topbar title="Boutiques" />
        <main><Loading label="Chargement des boutiques…" /></main>
      </div>
    );
  }

  if (loadError) {
    return (
      <div>
        <Topbar title="Boutiques" />
        <main>
          <ErrorState title="Impossible de charger les boutiques" message={loadError} onRetry={loadAll} />
        </main>
      </div>
    );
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
            const isActive = s.id === activeId;
            return (
              <div key={s.id} className={`card p-5 ${isActive ? "ring-1 ring-jade" : ""}`}>
                <div className="flex items-start gap-3">
                  <span
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl font-display text-lg font-bold text-white"
                    style={{ backgroundColor: s.brand_color }}
                  >
                    {s.name[0]}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate font-display text-base font-semibold text-ink">{s.name}</p>
                      {isActive && <span className="rounded-full bg-jade-soft px-2 py-0.5 text-[11px] font-medium text-jade">Active</span>}
                    </div>
                    <p className="text-xs text-slate2/60">{wilayaName(s.wilaya_code)} · {s.status}</p>
                  </div>
                </div>

                <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-paper py-2">
                    <dt className="text-[11px] text-slate2/60">Produits</dt>
                    <dd className="font-display text-sm font-bold text-ink">{s.products_count}</dd>
                  </div>
                  <div className="rounded-lg bg-paper py-2">
                    <dt className="text-[11px] text-slate2/60">Commandes</dt>
                    <dd className="font-display text-sm font-bold text-ink">{s.orders_count}</dd>
                  </div>
                  <div className="rounded-lg bg-paper py-2">
                    <dt className="text-[11px] text-slate2/60">CA</dt>
                    <dd className="font-display text-sm font-bold text-ink">{fmtDA(s.revenue)}</dd>
                  </div>
                </dl>

                <div className="mt-4 flex gap-2">
                  <button
                    onClick={() => switchShop(s.id)}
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
          {stores.length === 0 && (
            <div className="card col-span-full p-10 text-center text-sm text-slate2/50">
              Aucune boutique. Créez votre première boutique pour commencer.
            </div>
          )}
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
              <select className="input" value={form.wilaya_code} onChange={set("wilaya_code")}>
                <option value="">—</option>
                {wilayas.map((w) => <option key={w.code} value={w.code}>{w.name_fr}</option>)}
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
                  onClick={() => setForm((f) => ({ ...f, brand_color: c }))}
                  className={`h-8 w-8 rounded-full ${form.brand_color === c ? "ring-2 ring-offset-2 ring-ink" : ""}`}
                  style={{ backgroundColor: c }}
                  aria-label={c}
                />
              ))}
            </div>
          </div>
          {err && <p className="text-xs text-brick">{err}</p>}
          <div className="flex justify-end gap-2 border-t border-mist pt-4">
            <button type="button" className="btn-ghost" onClick={() => setOpen(false)} disabled={saving}>Annuler</button>
            <button type="submit" className="btn-primary" disabled={saving}>{saving ? "Enregistrement…" : editing ? "Enregistrer" : "Créer la boutique"}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

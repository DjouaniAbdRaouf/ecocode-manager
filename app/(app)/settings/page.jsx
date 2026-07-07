"use client";
import { useEffect, useState } from "react";
import Topbar from "@/components/Topbar";
import { WILAYAS } from "@/lib/mock";
import { MODULE_CATALOG } from "@/lib/nav";
import { NOTIF_META, NOTIF_CHANNELS } from "@/lib/notifications";
import { useStore, useActiveStore, updateUser, updateStore, toggleModule, toggleNotifCategory, toggleNotifChannel } from "@/lib/store";

function Toggle({ on, onClick, label }) {
  return (
    <button type="button" onClick={onClick} className={`flex items-center justify-between rounded-lg border px-4 py-3 text-left text-sm ${on ? "border-jade bg-jade-soft/50" : "border-mist"}`}>
      <span className={on ? "font-medium text-ink" : "text-slate2/70"}>{label}</span>
      <span className={`relative h-5 w-9 rounded-full transition-colors ${on ? "bg-jade" : "bg-mist"}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${on ? "left-[18px]" : "left-0.5"}`} />
      </span>
    </button>
  );
}

const COLORS = ["#2D9D78", "#2563A8", "#D68A2B", "#C0453B", "#0F3D3E", "#7C3AED"];

function Saved({ show }) {
  if (!show) return null;
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-jade">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="h-4 w-4"><path d="M20 6L9 17l-5-5" /></svg>
      Enregistré
    </span>
  );
}

export default function SettingsPage() {
  const { user } = useStore();
  const store = useActiveStore();

  const [profile, setProfile] = useState(user);
  const [shop, setShop] = useState(store);
  const [pwd, setPwd] = useState({ current: "", next: "", confirm: "" });
  const [savedProfile, setSavedProfile] = useState(false);
  const [savedShop, setSavedShop] = useState(false);
  const [pwdMsg, setPwdMsg] = useState("");

  // Re-sync the store form when the active boutique changes.
  useEffect(() => { setShop(store); setSavedShop(false); }, [store.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const setP = (k) => (e) => { setProfile((p) => ({ ...p, [k]: e.target.value })); setSavedProfile(false); };
  const setS = (k) => (e) => { setShop((s) => ({ ...s, [k]: e.target.value })); setSavedShop(false); };

  function saveProfile(e) {
    e.preventDefault();
    updateUser({ full_name: profile.full_name, email: profile.email, phone: profile.phone });
    setSavedProfile(true);
  }
  function saveShop(e) {
    e.preventDefault();
    updateStore(store.id, {
      name: shop.name, wilaya: shop.wilaya, phone: shop.phone, address: shop.address, brandColor: shop.brandColor,
    });
    setSavedShop(true);
  }
  function savePwd(e) {
    e.preventDefault();
    if (pwd.next.length < 6) return setPwdMsg("Le mot de passe doit faire au moins 6 caractères.");
    if (pwd.next !== pwd.confirm) return setPwdMsg("Les deux mots de passe ne correspondent pas.");
    setPwd({ current: "", next: "", confirm: "" });
    setPwdMsg("Mot de passe mis à jour.");
  }

  return (
    <div>
      <Topbar title="Profil & boutique" />
      <main className="grid max-w-4xl gap-6 p-6 lg:grid-cols-2">
        {/* Profile */}
        <form onSubmit={saveProfile} className="card space-y-4 p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-ink">Mon profil</h2>
            <Saved show={savedProfile} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate2/60">Nom complet</label>
            <input className="input" value={profile.full_name} onChange={setP("full_name")} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate2/60">Email de connexion</label>
            <input type="email" className="input" value={profile.email} onChange={setP("email")} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate2/60">Téléphone</label>
            <input className="input" value={profile.phone} onChange={setP("phone")} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate2/60">Rôle</label>
            <input className="input bg-paper text-slate2/60" value={profile.role} disabled />
          </div>
          <div className="flex justify-end border-t border-mist pt-4">
            <button type="submit" className="btn-primary">Enregistrer</button>
          </div>
        </form>

        {/* Active store */}
        <form onSubmit={saveShop} className="card space-y-4 p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-ink">Boutique active</h2>
            <Saved show={savedShop} />
          </div>
          <p className="-mt-2 text-xs text-slate2/60">Vous modifiez <strong className="text-ink">{store.name}</strong>. Changez de boutique en haut à droite.</p>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate2/60">Nom de la boutique</label>
            <input className="input" value={shop.name} onChange={setS("name")} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate2/60">Wilaya</label>
              <select className="input" value={shop.wilaya} onChange={setS("wilaya")}>
                {WILAYAS.map((w) => <option key={w}>{w}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate2/60">Téléphone</label>
              <input className="input" value={shop.phone} onChange={setS("phone")} />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate2/60">Adresse</label>
            <input className="input" value={shop.address} onChange={setS("address")} />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate2/60">Couleur de marque</label>
            <div className="flex gap-2">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => { setShop((s) => ({ ...s, brandColor: c })); setSavedShop(false); }}
                  className={`h-8 w-8 rounded-full ${shop.brandColor === c ? "ring-2 ring-offset-2 ring-ink" : ""}`}
                  style={{ backgroundColor: c }}
                  aria-label={c}
                />
              ))}
            </div>
          </div>
          <div className="flex justify-end border-t border-mist pt-4">
            <button type="submit" className="btn-primary">Enregistrer</button>
          </div>
        </form>

        {/* Password */}
        <form onSubmit={savePwd} className="card space-y-4 p-5 lg:col-span-2">
          <h2 className="font-display text-base font-semibold text-ink">Mot de passe</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate2/60">Mot de passe actuel</label>
              <input type="password" className="input" value={pwd.current} onChange={(e) => { setPwd((p) => ({ ...p, current: e.target.value })); setPwdMsg(""); }} placeholder="••••••••" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate2/60">Nouveau</label>
              <input type="password" className="input" value={pwd.next} onChange={(e) => { setPwd((p) => ({ ...p, next: e.target.value })); setPwdMsg(""); }} placeholder="••••••••" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate2/60">Confirmer</label>
              <input type="password" className="input" value={pwd.confirm} onChange={(e) => { setPwd((p) => ({ ...p, confirm: e.target.value })); setPwdMsg(""); }} placeholder="••••••••" />
            </div>
          </div>
          {pwdMsg && <p className={`text-xs ${pwdMsg.includes("mis à jour") ? "text-jade" : "text-brick"}`}>{pwdMsg}</p>}
          <div className="flex justify-end border-t border-mist pt-4">
            <button type="submit" className="btn-primary">Changer le mot de passe</button>
          </div>
        </form>

        {/* Modules */}
        <section className="card space-y-4 p-5 lg:col-span-2">
          <div>
            <h2 className="font-display text-base font-semibold text-ink">Modules de la boutique</h2>
            <p className="mt-0.5 text-xs text-slate2/60">
              Activez ce dont <strong className="text-ink">{store.name}</strong> a besoin. Le menu et les pages s&rsquo;adaptent —
              une boutique physique peut n&rsquo;utiliser que le stock, un vendeur en ligne que le COD.
            </p>
          </div>
          {["Vente en ligne (COD)", "Magasin physique"].map((group) => (
            <div key={group}>
              <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-slate2/50">{group}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {MODULE_CATALOG.filter((m) => m.group === group).map((m) => {
                  const on = (store.modules || []).includes(m.key);
                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => toggleModule(store.id, m.key)}
                      className={`flex items-center justify-between rounded-lg border px-4 py-3 text-left text-sm ${on ? "border-jade bg-jade-soft/50" : "border-mist"}`}
                    >
                      <span className={on ? "font-medium text-ink" : "text-slate2/70"}>{m.label}</span>
                      <span className={`relative h-5 w-9 rounded-full transition-colors ${on ? "bg-jade" : "bg-mist"}`}>
                        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${on ? "left-[18px]" : "left-0.5"}`} />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </section>

        {/* Notification preferences */}
        <section className="card space-y-4 p-5 lg:col-span-2">
          <div>
            <h2 className="font-display text-base font-semibold text-ink">Notifications</h2>
            <p className="mt-0.5 text-xs text-slate2/60">Choisissez les canaux et les événements qui vous alertent.</p>
          </div>
          <div>
            <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-slate2/50">Canaux</p>
            <div className="grid gap-2 sm:grid-cols-3">
              {NOTIF_CHANNELS.map((c) => (
                <Toggle key={c.key} label={c.label} on={!!store.notificationPrefs?.channels?.[c.key]} onClick={() => toggleNotifChannel(c.key)} />
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-slate2/50">Événements</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {Object.entries(NOTIF_META).filter(([k]) => k !== "system").map(([k, m]) => (
                <Toggle key={k} label={m.label} on={store.notificationPrefs?.categories?.[k] !== false} onClick={() => toggleNotifCategory(k)} />
              ))}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

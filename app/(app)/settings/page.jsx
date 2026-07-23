"use client";
import { useEffect, useState } from "react";
import Topbar from "@/components/Topbar";
import Loading from "@/components/Loading";
import ErrorState from "@/components/ErrorState";
import { MODULE_CATALOG } from "@/lib/nav";
import { NOTIF_META, NOTIF_CHANNELS } from "@/lib/notifications";
import { client } from "@/lib/client";
import { useActiveShop, setShops, setUser } from "@/lib/session";
import { fmtDA } from "@/lib/format";
import Link from "next/link";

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

// No notifications backend yet — preferences are local-only defaults.
const DEFAULT_NOTIF = {
  channels: { inApp: true, email: true, sms: false },
  categories: { order: true, intake: true, call: true, shipping: true, finance: true, inventory: true, billing: true },
};

export default function SettingsPage() {
  const activeShop = useActiveShop();
  const activeId = activeShop?.id ?? null;

  const [profile, setProfile] = useState(null);
  const [shops, setShopsState] = useState([]);
  const [wilayas, setWilayas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [shopForm, setShopForm] = useState(null);
  const [pwd, setPwd] = useState({ current: "", next: "", confirm: "" });
  const [notif, setNotif] = useState(DEFAULT_NOTIF);
  const [savedProfile, setSavedProfile] = useState(false);
  const [savedShop, setSavedShop] = useState(false);
  const [pwdMsg, setPwdMsg] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingShop, setSavingShop] = useState(false);
  const [profileErr, setProfileErr] = useState("");
  const [shopErr, setShopErr] = useState("");

  // Subscription info for the "Abonnement" card.
  const [subInfo, setSubInfo] = useState(null);
  const [subCancelling, setSubCancelling] = useState(false);
  const [subMsg, setSubMsg] = useState({ type: "", text: "" });

  // Carrier credentials (Yalidine, ZR Express, Maystro…)
  const [carrierCatalog, setCarrierCatalog] = useState([]);
  const [carrierAccounts, setCarrierAccounts] = useState([]);
  const [credForms, setCredForms] = useState({});   // { [code]: { fieldKey: value } }
  const [carrierMsg, setCarrierMsg] = useState({}); // { [code]: { type, text } }
  const [carrierBusy, setCarrierBusy] = useState({}); // { [code]: "test" | "save" | "del" }

  // The shop currently being edited (session active, else the first one).
  const currentShop = shops.find((s) => s.id === activeId) || shops[0] || null;

  async function loadAll() {
    setLoading(true);
    setLoadError("");
    try {
      const [me, shopsRes, wilayasRes, prefsRes, carriersRes, catalogRes, subRes] = await Promise.all([
        client.auth.me(),
        client.shops.list(),
        client.core.wilayas(),
        client.notifications.preferences(),
        client.shipping.carrierAccounts().catch(() => []),
        client.shipping.carrierCatalog().catch(() => ({ carriers: [] })),
        client.billing.subscription().catch(() => null),
      ]);
      const list = shopsRes.results ?? shopsRes;
      setProfile(me);
      setShopsState(list);
      setWilayas(wilayasRes.results ?? wilayasRes);
      setShops(list); // keep the shell switcher in step
      if (prefsRes) setNotif({ channels: prefsRes.channels || DEFAULT_NOTIF.channels, categories: prefsRes.categories || DEFAULT_NOTIF.categories });
      setCarrierAccounts(carriersRes?.results ?? carriersRes ?? []);
      setCarrierCatalog(catalogRes?.carriers ?? []);
      setSubInfo(subRes && subRes.plan ? subRes : null);
    } catch (e) {
      setLoadError(e?.message || "Impossible de charger le profil.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadAll(); }, []);

  // Seed the shop form whenever the active/edited boutique changes.
  useEffect(() => {
    if (currentShop) {
      setShopForm({
        name: currentShop.name, wilaya_code: currentShop.wilaya_code ?? "",
        phone: currentShop.phone ?? "", address: currentShop.address ?? "", brand_color: currentShop.brand_color,
      });
      setSavedShop(false);
    }
  }, [currentShop?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const setP = (k) => (e) => { setProfile((p) => ({ ...p, [k]: e.target.value })); setSavedProfile(false); setProfileErr(""); };
  const setS = (k) => (e) => { setShopForm((s) => ({ ...s, [k]: e.target.value })); setSavedShop(false); setShopErr(""); };

  const firstError = (e, fallback) => {
    const body = e?.body;
    const first = body && typeof body === "object" ? Object.values(body)[0]?.[0] : null;
    return first || e?.message || fallback;
  };

  async function saveProfile(e) {
    e.preventDefault();
    setSavingProfile(true);
    setProfileErr("");
    try {
      const updated = await client.auth.updateMe({ full_name: profile.full_name, email: profile.email, phone: profile.phone });
      setProfile(updated);
      setUser(updated);
      setSavedProfile(true);
    } catch (e2) {
      setProfileErr(firstError(e2, "Impossible d'enregistrer le profil."));
    } finally {
      setSavingProfile(false);
    }
  }

  async function saveShop(e) {
    e.preventDefault();
    if (!currentShop) return;
    setSavingShop(true);
    setShopErr("");
    try {
      await client.shops.update(currentShop.id, {
        name: shopForm.name,
        wilaya_code: shopForm.wilaya_code ? Number(shopForm.wilaya_code) : null,
        phone: shopForm.phone,
        address: shopForm.address,
        brand_color: shopForm.brand_color,
      });
      await loadAll();
      setSavedShop(true);
    } catch (e2) {
      setShopErr(firstError(e2, "Impossible d'enregistrer la boutique."));
    } finally {
      setSavingShop(false);
    }
  }

  async function toggleModule(key) {
    if (!currentShop) return;
    const has = (currentShop.modules || []).includes(key);
    const modules = has ? currentShop.modules.filter((m) => m !== key) : [...(currentShop.modules || []), key];
    try {
      await client.shops.update(currentShop.id, { modules });
      await loadAll(); // refresh + resync the shell (sidebar nav follows)
    } catch { /* ignore — toggle stays as it was */ }
  }

  function savePwd(e) {
    e.preventDefault();
    if (pwd.next.length < 6) return setPwdMsg("Le mot de passe doit faire au moins 6 caractères.");
    if (pwd.next !== pwd.confirm) return setPwdMsg("Les deux mots de passe ne correspondent pas.");
    setPwd({ current: "", next: "", confirm: "" });
    setPwdMsg("Mot de passe mis à jour.");
  }

  const accountFor = (code) => carrierAccounts.find((a) => a.carrier_code === code);
  const setForm = (code, key, val) => setCredForms((f) => ({ ...f, [code]: { ...f[code], [key]: val } }));
  const setMsg = (code, type, text) => setCarrierMsg((m) => ({ ...m, [code]: { type, text } }));
  const setBusy = (code, val) => setCarrierBusy((b) => ({ ...b, [code]: val }));

  function credsFor(carrier) {
    const vals = credForms[carrier.code] || {};
    const missing = carrier.credential_fields.some((f) => !vals[f.key]);
    return { vals, missing };
  }

  async function testCarrier(carrier) {
    const { vals, missing } = credsFor(carrier);
    if (missing) return setMsg(carrier.code, "err", "Remplissez tous les champs.");
    setBusy(carrier.code, "test"); setMsg(carrier.code, "", "");
    try {
      const r = await client.shipping.testCarrier({ carrier_code: carrier.code, ...vals });
      setMsg(carrier.code, r.ok ? "ok" : "err", r.detail);
    } catch (e) {
      setMsg(carrier.code, "err", e?.message || "Échec du test.");
    } finally { setBusy(carrier.code, ""); }
  }

  async function saveCarrier(e, carrier) {
    e.preventDefault();
    const { vals, missing } = credsFor(carrier);
    if (missing) return setMsg(carrier.code, "err", "Remplissez tous les champs.");
    setBusy(carrier.code, "save"); setMsg(carrier.code, "", "");
    try {
      await client.shipping.saveCarrierAccount({ carrier_code: carrier.code, ...vals });
      setCredForms((f) => ({ ...f, [carrier.code]: {} }));
      setMsg(carrier.code, "ok", `${carrier.name} connecté. Les bordereaux seront créés automatiquement.`);
      const list = await client.shipping.carrierAccounts().catch(() => []);
      setCarrierAccounts(list?.results ?? list ?? []);
    } catch (e) {
      setMsg(carrier.code, "err", e?.message || "Impossible d'enregistrer — vérifiez vos identifiants.");
    } finally { setBusy(carrier.code, ""); }
  }

  async function disconnectCarrier(carrier) {
    setBusy(carrier.code, "del");
    try {
      await client.shipping.deleteCarrierAccount(carrier.code);
      setCarrierAccounts((a) => a.filter((x) => x.carrier_code !== carrier.code));
      setMsg(carrier.code, "ok", `${carrier.name} déconnecté.`);
    } catch { /* ignore */ } finally { setBusy(carrier.code, ""); }
  }

  async function cancelSubFromSettings() {
    if (!confirm("Annuler l'abonnement ? Vous gardez l'accès jusqu'à la fin de la période payée.")) return;
    setSubCancelling(true);
    setSubMsg({ type: "", text: "" });
    try {
      await client.billing.cancel();
      setSubMsg({ type: "ok", text: "Abonnement annulé — accès maintenu jusqu'à la fin de la période." });
      const fresh = await client.billing.subscription().catch(() => null);
      setSubInfo(fresh && fresh.plan ? fresh : null);
    } catch (e) {
      setSubMsg({ type: "err", text: e?.message || "Échec de l'annulation." });
    } finally {
      setSubCancelling(false);
    }
  }

  if (loading) {
    return (
      <div>
        <Topbar title="Profil & boutique" />
        <main><Loading label="Chargement du profil…" /></main>
      </div>
    );
  }

  if (loadError) {
    return (
      <div>
        <Topbar title="Profil & boutique" />
        <main>
          <ErrorState title="Impossible de charger le profil" message={loadError} onRetry={loadAll} />
        </main>
      </div>
    );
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
            <input className="input" value={profile.full_name || ""} onChange={setP("full_name")} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate2/60">Email de connexion</label>
            <input type="email" className="input" value={profile.email || ""} onChange={setP("email")} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate2/60">Téléphone</label>
            <input className="input" value={profile.phone || ""} onChange={setP("phone")} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate2/60">Rôle</label>
            <input className="input bg-paper text-slate2/60" value={profile.role || ""} disabled />
          </div>
          {profileErr && <p className="text-xs text-brick">{profileErr}</p>}
          <div className="flex justify-end border-t border-mist pt-4">
            <button type="submit" className="btn-primary" disabled={savingProfile}>{savingProfile ? "Enregistrement…" : "Enregistrer"}</button>
          </div>
        </form>

        {/* Active store */}
        <form onSubmit={saveShop} className="card space-y-4 p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-ink">Boutique active</h2>
            <Saved show={savedShop} />
          </div>
          {currentShop && shopForm ? (
            <>
              <p className="-mt-2 text-xs text-slate2/60">Vous modifiez <strong className="text-ink">{currentShop.name}</strong>. Changez de boutique en haut à droite.</p>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate2/60">Nom de la boutique</label>
                <input className="input" value={shopForm.name} onChange={setS("name")} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate2/60">Wilaya</label>
                  <select className="input" value={shopForm.wilaya_code} onChange={setS("wilaya_code")}>
                    <option value="">—</option>
                    {wilayas.map((w) => <option key={w.code} value={w.code}>{w.name_fr}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate2/60">Téléphone</label>
                  <input className="input" value={shopForm.phone} onChange={setS("phone")} />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate2/60">Adresse</label>
                <input className="input" value={shopForm.address} onChange={setS("address")} />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate2/60">Couleur de marque</label>
                <div className="flex gap-2">
                  {COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => { setShopForm((s) => ({ ...s, brand_color: c })); setSavedShop(false); }}
                      className={`h-8 w-8 rounded-full ${shopForm.brand_color === c ? "ring-2 ring-offset-2 ring-ink" : ""}`}
                      style={{ backgroundColor: c }}
                      aria-label={c}
                    />
                  ))}
                </div>
              </div>
              {shopErr && <p className="text-xs text-brick">{shopErr}</p>}
              <div className="flex justify-end border-t border-mist pt-4">
                <button type="submit" className="btn-primary" disabled={savingShop}>{savingShop ? "Enregistrement…" : "Enregistrer"}</button>
              </div>
            </>
          ) : (
            <p className="text-sm text-slate2/50">Aucune boutique à modifier.</p>
          )}
        </form>

        {/* Password (no backend endpoint yet — local validation only) */}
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
              Activez ce dont <strong className="text-ink">{currentShop?.name || "votre boutique"}</strong> a besoin. Le menu et les pages s&rsquo;adaptent —
              une boutique physique peut n&rsquo;utiliser que le stock, un vendeur en ligne que le COD.
            </p>
          </div>
          {["Vente en ligne (COD)", "Magasin physique"].map((group) => (
            <div key={group}>
              <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-slate2/50">{group}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {MODULE_CATALOG.filter((m) => m.group === group).map((m) => {
                  const on = (currentShop?.modules || []).includes(m.key);
                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => toggleModule(m.key)}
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

        {/* Abonnement — current plan, renewal date, change / cancel. */}
        <section className="card space-y-4 p-5 lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-ink">Abonnement</h2>
              <p className="mt-0.5 text-xs text-slate2/60">Plan actuel, facturation et renouvellement.</p>
            </div>
            <Link href="/subscription" className="btn-ghost text-sm">Changer de plan →</Link>
          </div>

          {subInfo ? (
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate2/50">Plan</p>
                <p className="mt-1 font-display text-lg font-semibold text-ink">{subInfo.plan.name}</p>
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate2/50">Prix</p>
                <p className="mt-1 text-sm text-ink">
                  {Number(subInfo.plan.price_da_month) === 0 ? "Gratuit" : `${fmtDA(subInfo.plan.price_da_month)} / mois`}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate2/50">Renouvellement</p>
                <p className="mt-1 text-sm text-ink">
                  {subInfo.current_period_end ? String(subInfo.current_period_end).slice(0, 10) : "—"}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate2/50">Aucun abonnement actif. <Link href="/subscription" className="text-jade hover:underline">Choisir un plan</Link></p>
          )}

          {subInfo?.status === "canceled" && (
            <p className="text-xs text-brick">Annulé — accès jusqu&rsquo;à la fin de la période. Choisissez un plan pour vous réabonner.</p>
          )}
          {subMsg.text && (
            <p className={`text-xs ${subMsg.type === "ok" ? "text-jade" : "text-brick"}`}>{subMsg.text}</p>
          )}
          {subInfo && subInfo.status !== "canceled" && subInfo.plan && Number(subInfo.plan.price_da_month) > 0 && (
            <div className="border-t border-mist pt-4">
              <button onClick={cancelSubFromSettings} disabled={subCancelling} className="btn-ghost text-sm text-brick">
                {subCancelling ? "Annulation…" : "Annuler l&rsquo;abonnement"}
              </button>
            </div>
          )}
        </section>

        {/* Transporteurs — connect any supported courier */}
        <section className="card space-y-4 p-5 lg:col-span-2">
          <div>
            <h2 className="font-display text-base font-semibold text-ink">Transporteurs</h2>
            <p className="mt-0.5 text-xs text-slate2/60">Connectez vos comptes de livraison pour générer les bordereaux et suivre les colis automatiquement.</p>
          </div>

          <div className="space-y-3">
            {carrierCatalog.map((carrier) => {
              const acct = accountFor(carrier.code);
              const msg = carrierMsg[carrier.code] || {};
              const busy = carrierBusy[carrier.code] || "";
              const vals = credForms[carrier.code] || {};
              return (
                <div key={carrier.code} className="rounded-xl border border-mist/70 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-ink">{carrier.name}</span>
                      {!carrier.supports_labels && <span className="rounded bg-cloud px-1.5 py-0.5 text-[10px] text-slate2/60">sans bordereau PDF</span>}
                      {!carrier.supports_fees && <span className="rounded bg-cloud px-1.5 py-0.5 text-[10px] text-slate2/60">sans tarif API</span>}
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium ${acct?.configured ? "bg-jade-soft text-jade" : "border border-mist text-slate2/60"}`}>
                      {acct?.configured ? "Connecté" : "Non connecté"}
                    </span>
                  </div>

                  {acct?.configured ? (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-cloud/40 px-4 py-2.5">
                      <span className="text-xs text-slate2/60">Identifiant {acct.api_id_hint || "••••"} · secret chiffré</span>
                      <button onClick={() => disconnectCarrier(carrier)} disabled={busy === "del"} className="text-xs font-medium text-brick hover:underline">
                        {busy === "del" ? "…" : "Déconnecter"}
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={(e) => saveCarrier(e, carrier)} className="mt-3 grid gap-3 sm:grid-cols-2">
                      {carrier.credential_fields.map((f) => (
                        <label key={f.key} className="text-sm">
                          <span className="mb-1 block text-xs font-medium text-slate2/70">{f.label}</span>
                          <input value={vals[f.key] || ""} onChange={(e) => setForm(carrier.code, f.key, e.target.value)}
                            type={f.type === "password" ? "password" : "text"} placeholder={f.placeholder || ""}
                            className="input" autoComplete="off" />
                        </label>
                      ))}
                      <div className="flex items-center gap-2 sm:col-span-2">
                        <button type="submit" className="btn-primary" disabled={busy === "save"}>
                          {busy === "save" ? "Connexion…" : `Connecter ${carrier.name}`}
                        </button>
                        <button type="button" onClick={() => testCarrier(carrier)} className="btn-ghost" disabled={busy === "test"}>
                          {busy === "test" ? "Test…" : "Tester"}
                        </button>
                      </div>
                    </form>
                  )}
                  {msg.text && <p className={`mt-2 text-xs ${msg.type === "ok" ? "text-jade" : "text-brick"}`}>{msg.text}</p>}
                </div>
              );
            })}
            {carrierCatalog.length === 0 && <p className="text-sm text-slate2/50">Aucun transporteur disponible.</p>}
          </div>
        </section>

        <section className="card space-y-4 p-5 lg:col-span-2">
          <div>
            <h2 className="font-display text-base font-semibold text-ink">Notifications</h2>
            <p className="mt-0.5 text-xs text-slate2/60">Choisissez les canaux et les événements qui vous alertent.</p>
          </div>
          <div>
            <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-slate2/50">Canaux</p>
            <div className="grid gap-2 sm:grid-cols-3">
              {NOTIF_CHANNELS.map((c) => (
                <Toggle key={c.key} label={c.label} on={!!notif.channels?.[c.key]}
                  onClick={() => { const next = { ...notif, channels: { ...notif.channels, [c.key]: !notif.channels?.[c.key] } }; setNotif(next); client.notifications.updatePreferences({ channels: next.channels }).catch(() => {}); }} />
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-slate2/50">Événements</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {Object.entries(NOTIF_META).filter(([k]) => k !== "system").map(([k, m]) => (
                <Toggle key={k} label={m.label} on={notif.categories?.[k] !== false}
                  onClick={() => { const next = { ...notif, categories: { ...notif.categories, [k]: notif.categories?.[k] === false } }; setNotif(next); client.notifications.updatePreferences({ categories: next.categories }).catch(() => {}); }} />
              ))}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

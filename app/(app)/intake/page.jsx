"use client";
import { useEffect, useState } from "react";
import Topbar from "@/components/Topbar";
import StatCard from "@/components/StatCard";
import Modal from "@/components/Modal";
import Loading from "@/components/Loading";
import ErrorState from "@/components/ErrorState";
import { client } from "@/lib/client";
import { SOURCE_META, validateIntake, normalizePhone, resolveWilaya } from "@/lib/intake";
import FormatGuide from "@/components/FormatGuide";

function CopyBtn({ text }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => { navigator.clipboard?.writeText(text); setDone(true); setTimeout(() => setDone(false), 1200); }}
      className="rounded-md border border-mist px-2 py-1 text-xs font-medium text-slate2/70 hover:border-jade hover:text-ink"
    >
      {done ? "Copié ✓" : "Copier"}
    </button>
  );
}

export default function IntakePage() {
  const [sources, setSources] = useState([]);
  const [review, setReview] = useState([]);
  const [wilayas, setWilayas] = useState([]);
  const [carriers, setCarriers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [tab, setTab] = useState("review");

  // Fix flow
  const [fixing, setFixing] = useState(null);
  const [form, setForm] = useState(null);
  const [fixErr, setFixErr] = useState("");
  const [busy, setBusy] = useState(false);
  const liveV = form ? validateIntake(form) : null;
  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); setFixErr(""); };

  // Add source flow
  const [addOpen, setAddOpen] = useState(false);
  const [src, setSrc] = useState({ type: "hosted_form", name: "", gsheetUrl: "", pollInterval: 1 });

  async function loadAll() {
    setLoading(true);
    setLoadError("");
    try {
      const [srcRes, revRes, wRes, cRes] = await Promise.all([
        client.intake.sources(),
        client.intake.review(),
        client.core.wilayas(),
        client.shipping.carriers(),
      ]);
      setSources(srcRes.results ?? srcRes);
      setReview(revRes.results ?? revRes);
      setWilayas(wRes.results ?? wRes);
      setCarriers(cRes.results ?? cRes);
    } catch (e) {
      setLoadError(e?.message || "Impossible de charger l'intake.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadAll(); }, []);

  function openFix(item) {
    setFixing(item);
    // The backend stores the product under `product_name`, not `product`.
    // Normalize the form shape so the fix payload sends the right key.
    const fields = { ...item.fields };
    if (fields.product_name && !fields.product) fields.product = fields.product_name;
    setForm({ name: "", phone: "", product: "", price: "", wilaya: "", commune: "", address: "", carrier: carriers[0]?.name || "", ...fields });
    setFixErr("");
  }

  async function submitFix(e) {
    e.preventDefault();
    setBusy(true);
    setFixErr("");
    try {
      // The form uses `product` for the input, but the backend pipeline reads
      // `product_name`. Send both so the backend always finds the value.
      const payload = { ...form, product_name: form.product_name || form.product || "" };
      const res = await client.intake.fix(fixing.id, payload);
      if (res.outcome === "clean") { setFixing(null); setForm(null); await loadAll(); }
      else setFixErr(res.problem || "Certains champs sont encore invalides.");
    } catch (e2) {
      setFixErr(e2?.message || "Correction impossible.");
    } finally {
      setBusy(false);
    }
  }

  async function submitSource(e) {
    e.preventDefault();
    if (!src.name.trim()) return;
    setBusy(true);
    try {
      // For gsheet sources, accept the FULL Google Sheets URL (more natural
      // than asking for the raw ID). The backend's _extract_sheet_id handles it.
      let cfg = {};
      if (src.type === "gsheet") {
        const ref = (src.gsheetUrl || "").trim();
        if (!ref) { alert("Collez l'URL de votre Google Sheet."); setBusy(false); return; }
        // Extract gid if present (#gid=5770974) so multi-tab sheets work
        const gidMatch = ref.match(/[#&?]gid=(\d+)/);
        cfg = {
          gsheetId: ref,  // store the full URL — the task's _extract_sheet_id parses it
          pollInterval: Number(src.pollInterval) || 1,
          gid: gidMatch ? gidMatch[1] : "0",
        };
      }
      await client.intake.createSource({ type: src.type, name: src.name.trim(), config: cfg });
      setAddOpen(false);
      setSrc({ type: "hosted_form", name: "", gsheetUrl: "", pollInterval: 1 });
      setTab("sources");
      await loadAll();
    } catch (e2) {
      alert(e2?.message || "Création de la source impossible.");
    } finally {
      setBusy(false);
    }
  }

  // Format a last-poll ISO timestamp into a readable "il y a X min" string.
  const fmtAgo = (iso) => {
    if (!iso) return "jamais";
    const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
    if (mins < 1) return "à l'instant";
    if (mins < 60) return `il y a ${mins} min`;
    return `il y a ${Math.floor(mins / 60)} h`;
  };

  async function toggleSource(s) {
    try { await client.intake.updateSource(s.id, { is_active: !s.is_active }); await loadAll(); } catch (e) { alert(e?.message || "Erreur."); }
  }
  async function removeSource(id) {
    if (!window.confirm("Supprimer cette source ?")) return;
    try { await client.intake.deleteSource(id); await loadAll(); } catch (e) { alert(e?.message || "Erreur."); }
  }
  async function regenerate(id) {
    try { await client.intake.regenerateSecret(id); await loadAll(); } catch (e) { alert(e?.message || "Erreur."); }
  }

  const Err = ({ k }) => (liveV && liveV.errors[k] ? <p className="mt-1 text-xs text-brick">{liveV.errors[k]}</p> : null);

  if (loading) {
    return (
      <div>
        <Topbar title="Intake" />
        <main><Loading label="Chargement de l'intake…" /></main>
      </div>
    );
  }
  if (loadError) {
    return (
      <div>
        <Topbar title="Intake" />
        <main><ErrorState title="Impossible de charger l'intake" message={loadError} onRetry={loadAll} /></main>
      </div>
    );
  }

  return (
    <div>
      <Topbar title="Intake" />
      <main className="space-y-5 p-6">
        <p className="text-sm text-slate2/60">
          La porte d&rsquo;entrée : chaque source passe par <strong className="text-ink">map → normalise → valide → propre / à&nbsp;corriger / rejeté</strong>.
        </p>

        {/* Funnel */}
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard label="Sources actives" value={sources.filter((s) => s.is_active).length} tone="jade" sub={`${sources.length} au total`} />
          <StatCard label="À corriger" value={review.length} tone="amber" sub="fixables en un geste" />
          <StatCard label="Sources" value={sources.length} tone="ink" sub="canaux d'entrée" />
        </div>

        {/* Tabs */}
        <div className="flex gap-1 border-b border-mist">
          {[["review", `À corriger (${review.length})`], ["sources", `Sources (${sources.length})`]].map(([k, label]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`-mb-px border-b-2 px-4 py-2.5 text-sm font-medium ${
                tab === k ? "border-jade text-ink" : "border-transparent text-slate2/60 hover:text-ink"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Review queue */}
        {tab === "review" && (
          <div className="space-y-3">
            {review.length === 0 && (
              <div className="card p-10 text-center">
                <p className="font-display text-lg font-semibold text-ink">File vide 🎉</p>
                <p className="mt-1 text-sm text-slate2/60">Toutes les commandes entrantes sont propres.</p>
              </div>
            )}
            {review.length > 0 && (
              <div className="flex items-center justify-between rounded-lg bg-amber-50 px-4 py-2.5">
                <p className="text-sm text-slate2/70">{review.length} commande(s) à corriger — corrigez ou rejetez les doublons/test.</p>
                <button
                  onClick={async () => {
                    if (!window.confirm(`Rejeter les ${review.length} commandes (test/doublons) ?`)) return;
                    try { await client.intake.dismissAll(); await loadAll(); } catch (e) { alert(e?.message || "Erreur."); }
                  }}
                  className="rounded-md border border-brick/40 bg-white px-3 py-1.5 text-xs font-medium text-brick hover:bg-brick-soft"
                >
                  Tout rejeter
                </button>
              </div>
            )}
            {review.map((item) => (
              <div key={item.id} className="card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-brick-soft px-2.5 py-1 text-xs font-medium text-brick">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5"><path d="M12 9v4M12 17h.01M10.3 3.9l-8 14A2 2 0 004 21h16a2 2 0 001.7-3l-8-14a2 2 0 00-3.4 0z" /></svg>
                      {item.problem_text}
                    </span>
                    <p className="mt-2 text-xs text-slate2/50">{item.source} · reçu {item.receivedAt?.slice(0, 16).replace("T", " ")}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={async () => {
                        try { await client.intake.dismiss(item.id); await loadAll(); } catch (e) { alert(e?.message || "Erreur."); }
                      }}
                      className="text-xs text-slate2/50 hover:text-brick"
                    >
                      Rejeter
                    </button>
                    <button onClick={() => openFix(item)} className="btn-primary">Corriger</button>
                  </div>
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm sm:grid-cols-4">
                  {[["Client", item.fields?.name], ["Téléphone", item.fields?.phone], ["Produit", item.fields?.product_name], ["Wilaya", item.fields?.wilaya]].map(([k, v]) => (
                    <div key={k}>
                      <dt className="text-[11px] uppercase tracking-wide text-slate2/50">{k}</dt>
                      <dd className="text-slate2/90">{v || <span className="text-brick">—</span>}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
        )}

        {/* Sources */}
        {tab === "sources" && (
          <div className="space-y-3">
            <div className="flex justify-end">
              <button className="btn-primary" onClick={() => setAddOpen(true)}>+ Nouvelle source</button>
            </div>
            {sources.length === 0 && (
              <div className="card p-10 text-center text-sm text-slate2/50">Aucune source. Créez un canal d&rsquo;entrée (formulaire, webhook, Google Sheet…).</div>
            )}
            {sources.map((s) => {
              const meta = SOURCE_META[s.type] || { label: s.type, push: true };
              return (
                <div key={s.id} className="card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-jade-soft px-2 py-0.5 text-xs font-medium text-jade">{meta.label}</span>
                      <p className="font-medium text-ink">{s.name}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => toggleSource(s)}
                        className={s.is_active ? "rounded-full bg-jade-soft px-2.5 py-1 text-xs font-medium text-jade" : "rounded-full bg-mist px-2.5 py-1 text-xs text-slate2/60"}
                      >
                        {s.is_active ? "Active" : "Inactive"}
                      </button>
                      <button onClick={() => removeSource(s.id)} className="text-xs text-slate2/50 hover:text-brick">Supprimer</button>
                    </div>
                  </div>

                  <div className="mt-4 space-y-3 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-medium uppercase tracking-wide text-slate2/50">Clé secrète</span>
                      <code className="rounded bg-paper px-2 py-1 font-mono text-xs text-ink">{s.maskedKey}</code>
                      <button onClick={() => regenerate(s.id)} className="rounded-md border border-mist px-2 py-1 text-xs font-medium text-slate2/70 hover:border-jade hover:text-ink">
                        Régénérer
                      </button>
                    </div>

                    {meta.push !== false ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-medium uppercase tracking-wide text-slate2/50">Endpoint</span>
                        <code className="max-w-full truncate rounded bg-paper px-2 py-1 font-mono text-xs text-slate2/80">{s.endpoint}</code>
                        <CopyBtn text={s.endpoint} />
                      </div>
                    ) : (
                      <div className="space-y-2 text-xs text-slate2/70">
                        <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
                          <span>Google Sheet&nbsp;: <code className="max-w-[280px] truncate font-mono text-ink">{s.config?.gsheetId || "—"}</code></span>
                          <span>Poll&nbsp;: chaque {s.config?.pollInterval || "—"} min</span>
                        </div>
                        {/* Sync status — last poll, new count, or error */}
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                          {s.config?.last_error ? (
                            <span className="font-medium text-brick">⚠️ Erreur : {s.config.last_error}</span>
                          ) : (
                            <span className="text-slate2/60">Dernière synchro&nbsp;: {fmtAgo(s.config?.last_poll_at)}</span>
                          )}
                          {s.config?.last_poll_count > 0 && (
                            <span className="font-medium text-jade">+{s.config.last_poll_count} commande(s)</span>
                          )}
                          {s.config?.total_rows_seen != null && (
                            <span className="text-slate2/40">{s.config.total_rows_seen} ligne(s) lue(s)</span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Fix in one tap */}
      <Modal
        open={!!fixing}
        onClose={() => { setFixing(null); setForm(null); }}
        title="Corriger la commande"
        subtitle="Corrigez les champs ; le backend normalise, valide et crée la commande."
        size="lg"
      >
        {form && (
          <form onSubmit={submitFix} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate2/60">Client</label>
                <input className="input" value={form.name || ""} onChange={set("name")} />
                <Err k="name" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate2/60">Téléphone</label>
                <input className="input" value={form.phone || ""} onChange={set("phone")} />
                {form.phone && normalizePhone(form.phone) !== form.phone.replace(/\s/g, "") && (
                  <p className="mt-1 text-xs text-jade">→ normalisé : {normalizePhone(form.phone)}</p>
                )}
                <Err k="phone" />
              </div>
            </div>
            <div className="grid grid-cols-[1fr_110px] gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate2/60">Produit</label>
                <input className="input" value={form.product || ""} onChange={set("product")} />
                <Err k="product" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate2/60">Prix (DA)</label>
                <input type="number" min="0" className="input" value={form.price || ""} onChange={set("price")} />
                <Err k="price" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate2/60">Wilaya</label>
                <input list="intake-wilayas" className="input" value={form.wilaya || ""} onChange={set("wilaya")} />
                <datalist id="intake-wilayas">{wilayas.map((w) => <option key={w.code} value={w.name_fr} />)}</datalist>
                {form.wilaya && !resolveWilaya(form.wilaya) && <Err k="wilaya" />}
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate2/60">Commune</label>
                <input className="input" value={form.commune || ""} onChange={set("commune")} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate2/60">Adresse</label>
                <input className="input" value={form.address || ""} onChange={set("address")} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate2/60">Transporteur</label>
                <select className="input" value={form.carrier || ""} onChange={set("carrier")}>
                  {carriers.map((c) => <option key={c.id}>{c.name}</option>)}
                </select>
              </div>
            </div>

            {fixErr && <p className="text-xs text-brick">{fixErr}</p>}
            <div className="flex items-center justify-between border-t border-mist pt-4">
              <span className={`text-xs font-medium ${liveV?.ok ? "text-jade" : "text-slate2/50"}`}>
                {liveV?.ok ? "✓ Prêt à créer la commande" : "Corrigez les champs signalés"}
              </span>
              <div className="flex gap-2">
                <button type="button" className="btn-ghost" onClick={() => { setFixing(null); setForm(null); }} disabled={busy}>Annuler</button>
                <button type="submit" disabled={busy} className="btn-primary">{busy ? "Validation…" : "Valider & créer"}</button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      {/* New source */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Nouvelle source d'intake" subtitle="La clé secrète authentifie la source (gate 1).">
        <form onSubmit={submitSource} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate2/60">Type</label>
            <select className="input" value={src.type} onChange={(e) => setSrc((s) => ({ ...s, type: e.target.value }))}>
              {Object.entries(SOURCE_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate2/60">Nom</label>
            <input className="input" value={src.name} onChange={(e) => setSrc((s) => ({ ...s, name: e.target.value }))} placeholder="Landing page produit" autoFocus />
          </div>
          {src.type === "gsheet" && (
            <div className="space-y-3">
              <div className="grid grid-cols-[1fr_120px] gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate2/60">URL Google Sheet</label>
                  <input className="input" value={src.gsheetUrl} onChange={(e) => setSrc((s) => ({ ...s, gsheetUrl: e.target.value }))} placeholder="https://docs.google.com/spreadsheets/d/…" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate2/60">Poll (min)</label>
                  <input type="number" min="1" className="input" value={src.pollInterval} onChange={(e) => setSrc((s) => ({ ...s, pollInterval: e.target.value }))} />
                </div>
              </div>
              <FormatGuide kind="orders" />
            </div>
          )}
          <div className="flex justify-end gap-2 border-t border-mist pt-4">
            <button type="button" className="btn-ghost" onClick={() => setAddOpen(false)} disabled={busy}>Annuler</button>
            <button type="submit" className="btn-primary" disabled={busy}>{busy ? "Création…" : "Créer la source"}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

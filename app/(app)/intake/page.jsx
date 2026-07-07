"use client";
import { useState } from "react";
import Topbar from "@/components/Topbar";
import StatCard from "@/components/StatCard";
import Modal from "@/components/Modal";
import { CARRIERS, WILAYAS } from "@/lib/mock";
import { SOURCE_META, endpointUrl, validateIntake, normalizePhone, resolveWilaya } from "@/lib/intake";
import {
  useActiveStore, fmtDA,
  fixReviewItem, dismissReviewItem,
  addIntakeSource, rotateSecret, toggleIntakeSource, deleteIntakeSource,
} from "@/lib/store";

function maskSecret(s) {
  const [p, rest = ""] = s.split("_");
  return `${p}_••••••${rest.slice(-2)}`;
}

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
  const { intake } = useActiveStore();
  const [tab, setTab] = useState("review");

  // Fix flow
  const [fixing, setFixing] = useState(null);
  const [form, setForm] = useState(null);
  const live = form ? validateIntake(form) : null;
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  function openFix(item) {
    setFixing(item);
    setForm({ ...item.fields });
  }
  function submitFix(e) {
    e.preventDefault();
    const v = fixReviewItem(fixing.id, form);
    if (v.ok) { setFixing(null); setForm(null); }
    else setForm((f) => ({ ...f })); // keep open; live errors already show
  }

  // Add source flow
  const [addOpen, setAddOpen] = useState(false);
  const [src, setSrc] = useState({ type: "hosted_form", name: "", gsheetId: "", pollInterval: 5 });
  function submitSource(e) {
    e.preventDefault();
    if (!src.name.trim()) return;
    addIntakeSource(src);
    setAddOpen(false);
    setSrc({ type: "hosted_form", name: "", gsheetId: "", pollInterval: 5 });
    setTab("sources");
  }

  const Err = ({ k }) => (live && live.errors[k] ? <p className="mt-1 text-xs text-brick">{live.errors[k]}</p> : null);

  return (
    <div>
      <Topbar title="Intake" />
      <main className="space-y-5 p-6">
        <p className="text-sm text-slate2/60">
          La porte d&rsquo;entrée : chaque source passe par <strong className="text-ink">map → normalise → valide → propre / à&nbsp;corriger / rejeté</strong>.
        </p>

        {/* Funnel */}
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard label="Propres (commandes créées)" value={intake.counts.clean} tone="jade" sub="passées les 4 gates" />
          <StatCard label="À corriger" value={intake.review.length} tone="amber" sub="fixables en un geste" />
          <StatCard label="Rejetées (junk)" value={intake.counts.junk} tone="brick" sub="payload conservé" />
        </div>

        {/* Tabs */}
        <div className="flex gap-1 border-b border-mist">
          {[["review", `À corriger (${intake.review.length})`], ["sources", `Sources (${intake.sources.length})`]].map(([k, label]) => (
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
            {intake.review.length === 0 && (
              <div className="card p-10 text-center">
                <p className="font-display text-lg font-semibold text-ink">File vide 🎉</p>
                <p className="mt-1 text-sm text-slate2/60">Toutes les commandes entrantes sont propres.</p>
              </div>
            )}
            {intake.review.map((item) => (
              <div key={item.id} className="card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-brick-soft px-2.5 py-1 text-xs font-medium text-brick">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5"><path d="M12 9v4M12 17h.01M10.3 3.9l-8 14A2 2 0 004 21h16a2 2 0 001.7-3l-8-14a2 2 0 00-3.4 0z" /></svg>
                      {item.problem}
                    </span>
                    <p className="mt-2 text-xs text-slate2/50">{item.sourceName} · reçu {item.receivedAt}</p>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => dismissReviewItem(item.id)} className="btn-ghost">Rejeter</button>
                    <button onClick={() => openFix(item)} className="btn-primary">Corriger</button>
                  </div>
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm sm:grid-cols-4">
                  {[["Client", item.fields.name], ["Téléphone", item.fields.phone], ["Produit", item.fields.product], ["Wilaya", item.fields.wilaya]].map(([k, v]) => (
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
            {intake.sources.map((s) => {
              const meta = SOURCE_META[s.type];
              return (
                <div key={s.id} className="card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-jade-soft px-2 py-0.5 text-xs font-medium text-jade">{meta.label}</span>
                        <p className="font-medium text-ink">{s.name}</p>
                      </div>
                      <p className="mt-1 text-xs text-slate2/50">créée le {s.createdAt}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => toggleIntakeSource(s.id)}
                        className={s.active ? "rounded-full bg-jade-soft px-2.5 py-1 text-xs font-medium text-jade" : "rounded-full bg-mist px-2.5 py-1 text-xs text-slate2/60"}
                      >
                        {s.active ? "Active" : "Inactive"}
                      </button>
                      <button onClick={() => deleteIntakeSource(s.id)} className="text-xs text-slate2/50 hover:text-brick">Supprimer</button>
                    </div>
                  </div>

                  <div className="mt-4 space-y-3 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-medium uppercase tracking-wide text-slate2/50">Clé secrète</span>
                      <code className="rounded bg-paper px-2 py-1 font-mono text-xs text-ink">{maskSecret(s.secretKey)}</code>
                      <CopyBtn text={s.secretKey} />
                      <button onClick={() => rotateSecret(s.id)} className="rounded-md border border-mist px-2 py-1 text-xs font-medium text-slate2/70 hover:border-jade hover:text-ink">
                        Régénérer
                      </button>
                    </div>

                    {meta.push ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-medium uppercase tracking-wide text-slate2/50">Endpoint</span>
                        <code className="max-w-full truncate rounded bg-paper px-2 py-1 font-mono text-xs text-slate2/80">{endpointUrl(s.secretKey)}</code>
                        <CopyBtn text={endpointUrl(s.secretKey)} />
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-6 text-xs text-slate2/70">
                        <span>Google Sheet&nbsp;: <code className="font-mono text-ink">{s.config.gsheetId}</code></span>
                        <span>Poll&nbsp;: chaque {s.config.pollInterval} min</span>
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
        subtitle="Normalisé avant validation. Corrigez, on valide et on crée la commande."
        size="lg"
      >
        {form && (
          <form onSubmit={submitFix} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate2/60">Client</label>
                <input className="input" value={form.name} onChange={set("name")} />
                <Err k="name" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate2/60">Téléphone</label>
                <input className="input" value={form.phone} onChange={set("phone")} />
                {form.phone && normalizePhone(form.phone) !== form.phone.replace(/\s/g, "") && (
                  <p className="mt-1 text-xs text-jade">→ normalisé : {normalizePhone(form.phone)}</p>
                )}
                <Err k="phone" />
              </div>
            </div>
            <div className="grid grid-cols-[1fr_110px] gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate2/60">Produit</label>
                <input className="input" value={form.product} onChange={set("product")} />
                <Err k="product" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate2/60">Prix (DA)</label>
                <input type="number" min="0" className="input" value={form.price} onChange={set("price")} />
                <Err k="price" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate2/60">Wilaya</label>
                <input list="wilayas" className="input" value={form.wilaya} onChange={set("wilaya")} />
                <datalist id="wilayas">{WILAYAS.map((w) => <option key={w} value={w} />)}</datalist>
                {form.wilaya && !resolveWilaya(form.wilaya) && <Err k="wilaya" />}
                {form.wilaya && resolveWilaya(form.wilaya) && resolveWilaya(form.wilaya) !== form.wilaya && (
                  <p className="mt-1 text-xs text-jade">→ résolu : {resolveWilaya(form.wilaya)}</p>
                )}
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate2/60">Commune</label>
                <input className="input" value={form.commune} onChange={set("commune")} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate2/60">Adresse</label>
                <input className="input" value={form.address} onChange={set("address")} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate2/60">Transporteur</label>
                <select className="input" value={form.carrier} onChange={set("carrier")}>
                  {CARRIERS.map((c) => <option key={c}>{c}</option>)}
                </select>
              </div>
            </div>

            <details className="rounded-lg bg-paper px-3.5 py-2.5 text-xs text-slate2/60">
              <summary className="cursor-pointer font-medium">Payload d&rsquo;origine (conservé)</summary>
              <pre className="mt-2 overflow-x-auto">{JSON.stringify(fixing?.payload, null, 2)}</pre>
            </details>

            <div className="flex items-center justify-between border-t border-mist pt-4">
              <span className={`text-xs font-medium ${live?.ok ? "text-jade" : "text-slate2/50"}`}>
                {live?.ok ? "✓ Prêt à créer la commande" : "Corrigez les champs signalés"}
              </span>
              <div className="flex gap-2">
                <button type="button" className="btn-ghost" onClick={() => { setFixing(null); setForm(null); }}>Annuler</button>
                <button type="submit" disabled={!live?.ok} className="btn-primary">Valider &amp; créer</button>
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
            <div className="grid grid-cols-[1fr_120px] gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate2/60">ID Google Sheet</label>
                <input className="input" value={src.gsheetId} onChange={(e) => setSrc((s) => ({ ...s, gsheetId: e.target.value }))} placeholder="1A2b3C…" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate2/60">Poll (min)</label>
                <input type="number" min="1" className="input" value={src.pollInterval} onChange={(e) => setSrc((s) => ({ ...s, pollInterval: e.target.value }))} />
              </div>
            </div>
          )}
          <div className="flex justify-end gap-2 border-t border-mist pt-4">
            <button type="button" className="btn-ghost" onClick={() => setAddOpen(false)}>Annuler</button>
            <button type="submit" className="btn-primary">Créer la source</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

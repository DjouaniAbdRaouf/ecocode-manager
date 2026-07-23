"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { client as api } from "@/lib/client";
import Topbar from "@/components/Topbar";
import Loading from "@/components/Loading";
import ErrorState from "@/components/ErrorState";

export default function WhatsAppPage() {
  const [tab, setTab] = useState("templates");
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  function load() {
    setLoading(true);
    api.whatsapp
      .settings()
      .then((s) => setSettings(s))
      .catch((e) => setError(e.message || "Erreur de chargement"))
      .finally(() => setLoading(false));
  }
  useEffect(() => { load(); }, []);

  if (loading) return (<div><Topbar title="Messagerie WhatsApp" /><main><Loading label="Chargement…" /></main></div>);
  if (error) return (<div><Topbar title="Messagerie WhatsApp" /><main><ErrorState message={error} onRetry={load} /></main></div>);

  const active = settings?.is_active;
  const providerLabel = (
    {
      console: "Console (mode test)",
      meta: "Meta WhatsApp Business",
      twilio: "Twilio",
      dialog360: "360dialog",
    }[settings?.provider] || "Non configuré"
  );

  const TABS = [
    { key: "templates", label: "Modèles" },
    { key: "automations", label: "Automatisations" },
    { key: "messages", label: "Historique" },
  ];

  return (
    <div>
      <Topbar title="Messagerie WhatsApp" />
      <main className="space-y-5 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <p className="max-w-xl text-sm text-slate2/60">
            Automatisez vos confirmations de commande, relances et notifications de livraison sur WhatsApp.
          </p>
          <Link href="/whatsapp/settings" className="btn-ghost">Paramètres</Link>
        </div>

        {!active && (
          <div className="rounded-xl border border-amber/30 bg-amber-soft px-4 py-3 text-sm text-amber">
            La messagerie n&rsquo;est pas encore active. Configurez votre fournisseur dans{" "}
            <Link href="/whatsapp/settings" className="font-medium underline">Paramètres</Link>{" "}
            pour commencer à envoyer des messages. Fournisseur actuel : <strong>{providerLabel}</strong>.
          </div>
        )}

        {/* Tabs */}
        <div className="flex gap-1 border-b border-mist">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`-mb-px border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
                tab === t.key
                  ? "border-jade text-ink"
                  : "border-transparent text-slate2/60 hover:text-ink"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "templates" && <TemplatesTab />}
        {tab === "automations" && <AutomationsTab />}
        {tab === "messages" && <MessagesTab />}
      </main>
    </div>
  );
}

/* ---------------- shared ---------------- */

const EVENT_OPTIONS = [
  { value: "", label: "— Manuel (pas d'automatisation) —" },
  { value: "order.created", label: "Commande créée" },
  { value: "order.confirmed", label: "Commande confirmée" },
  { value: "order.shipped", label: "Commande expédiée" },
  { value: "order.delivered", label: "Commande livrée" },
  { value: "order.cancelled", label: "Commande annulée" },
  { value: "order.returned", label: "Commande retournée" },
];

const chip = "rounded-full px-2 py-0.5 text-[11px] font-medium";

/* ---------------- Templates tab ---------------- */

function TemplatesTab() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editRow, setEditRow] = useState(null);
  const [form, setForm] = useState({ name: "", body: "", interactive: false, automation: "" });

  async function load() {
    setLoading(true);
    setError("");
    try {
      const data = await api.whatsapp.templates();
      setRows(data.results || data);
    } catch (e) {
      setError(e.message || "Erreur de chargement");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); }, []);

  async function submit(e) {
    e.preventDefault();
    setError("");
    try {
      if (editRow) {
        await api.whatsapp.updateTemplate(editRow.id, form);
      } else {
        const tpl = await api.whatsapp.createTemplate(form);
        if (form.automation) {
          await api.whatsapp.createAutomation({ event: form.automation, template: tpl.id });
        }
      }
      setShowForm(false);
      setEditRow(null);
      setForm({ name: "", body: "", interactive: false, automation: "" });
      await load();
    } catch (e) {
      setError(e.message || "Erreur lors de l'enregistrement");
    }
  }

  async function remove(id) {
    if (!confirm("Supprimer ce modèle ? Les automatisations liées seront aussi supprimées.")) return;
    try {
      await api.whatsapp.removeTemplate(id);
      await load();
    } catch (e) {
      setError(e.message || "Erreur de suppression");
    }
  }

  function startEdit(tpl) {
    setEditRow(tpl);
    setForm({ name: tpl.name, body: tpl.body, interactive: tpl.interactive, automation: "" });
    setShowForm(true);
  }

  if (loading) return <Loading label="Chargement des modèles…" />;
  if (error && !rows.length) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate2/60">
          Les variables <code className="rounded bg-paper px-1 font-mono text-xs text-ink">{"{{customer_name}}"}</code>,{" "}
          <code className="rounded bg-paper px-1 font-mono text-xs text-ink">{"{{order_number}}"}</code>,{" "}
          <code className="rounded bg-paper px-1 font-mono text-xs text-ink">{"{{total}}"}</code> sont remplies automatiquement.
        </p>
        {!showForm && (
          <button
            onClick={() => { setEditRow(null); setForm({ name: "", body: "", interactive: false, automation: "" }); setShowForm(true); }}
            className="btn-primary"
          >
            + Nouveau modèle
          </button>
        )}
      </div>

      {showForm && (
        <form onSubmit={submit} className="card space-y-3 p-5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <label className="text-sm">
              <span className="mb-1 block text-xs font-medium text-slate2/70">Nom du modèle</span>
              <input required placeholder="Confirmation de commande" value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })} className="input" />
            </label>
            <label className="text-sm">
              <span className="mb-1 block text-xs font-medium text-slate2/70">Automatisation (optionnel)</span>
              <select value={form.automation} onChange={(e) => setForm({ ...form, automation: e.target.value })}
                className="input" disabled={!!editRow}>
                {EVENT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
          </div>
          <label className="block text-sm">
            <span className="mb-1 block text-xs font-medium text-slate2/70">Corps du message</span>
            <textarea required rows={4}
              placeholder="Bonjour {{customer_name}}, votre commande {{order_number}} d'un montant de {{total}} a bien été reçue."
              value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })}
              className="input font-mono" />
          </label>
          <label className="flex items-center gap-2 text-sm text-slate2/70">
            <input type="checkbox" className="h-4 w-4 accent-jade" checked={form.interactive}
              onChange={(e) => setForm({ ...form, interactive: e.target.checked })} />
            Ajouter les boutons ✅ Confirmer / ❌ Annuler (message interactif)
          </label>
          <div className="flex gap-2 border-t border-mist pt-3">
            <button type="submit" className="btn-primary">{editRow ? "Enregistrer" : "Créer le modèle"}</button>
            <button type="button" onClick={() => { setShowForm(false); setEditRow(null); }} className="btn-ghost">Annuler</button>
          </div>
        </form>
      )}

      {error && <p className="text-sm text-brick">{error}</p>}

      {rows.length === 0 && !showForm ? (
        <div className="card px-5 py-12 text-center text-sm text-slate2/50">
          Aucun modèle. Créez votre premier modèle pour automatiser vos messages.
        </div>
      ) : (
        <div className="grid gap-3">
          {rows.map((tpl) => (
            <div key={tpl.id} className="card p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-medium text-ink">{tpl.name}</h3>
                    {tpl.interactive && <span className={`${chip} bg-jade-soft text-jade`}>Boutons interactifs</span>}
                    {!tpl.is_active && <span className={`${chip} bg-mist text-slate2/60`}>Inactif</span>}
                  </div>
                  <p className="mt-1 whitespace-pre-wrap break-words font-mono text-sm text-slate2/70">{tpl.body}</p>
                </div>
                <div className="flex shrink-0 gap-3">
                  <button onClick={() => startEdit(tpl)} className="text-xs font-medium text-slate2/60 hover:text-ink">Modifier</button>
                  <button onClick={() => remove(tpl.id)} className="text-xs font-medium text-brick hover:underline">Supprimer</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------------- Automations tab ---------------- */

function AutomationsTab() {
  const [rows, setRows] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ event: "order.confirmed", template: "" });

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [auto, tpls] = await Promise.all([api.whatsapp.automations(), api.whatsapp.templates()]);
      setRows(auto.results || auto);
      setTemplates(tpls.results || tpls);
    } catch (e) {
      setError(e.message || "Erreur de chargement");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); }, []);

  async function submit(e) {
    e.preventDefault();
    setError("");
    try {
      await api.whatsapp.createAutomation(form);
      setForm({ event: "order.confirmed", template: "" });
      await load();
    } catch (e) {
      setError(e.message || "Erreur");
    }
  }

  async function toggle(row) {
    try {
      await api.whatsapp.updateAutomation(row.id, { is_active: !row.is_active });
      await load();
    } catch (e) {
      setError(e.message || "Erreur");
    }
  }

  async function remove(id) {
    if (!confirm("Supprimer cette automatisation ?")) return;
    try {
      await api.whatsapp.removeAutomation(id);
      await load();
    } catch (e) {
      setError(e.message || "Erreur");
    }
  }

  if (loading) return <Loading label="Chargement…" />;
  if (error && !rows.length) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="space-y-4">
      {error && <p className="text-sm text-brick">{error}</p>}

      {templates.length > 0 && (
        <form onSubmit={submit} className="card p-5">
          <h3 className="mb-3 font-display text-base font-semibold text-ink">Nouvelle automatisation</h3>
          <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-3">
            <label className="text-sm">
              <span className="mb-1 block text-xs font-medium text-slate2/70">Événement déclencheur</span>
              <select value={form.event} onChange={(e) => setForm({ ...form, event: e.target.value })} className="input">
                {EVENT_OPTIONS.filter((o) => o.value).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
            <label className="text-sm">
              <span className="mb-1 block text-xs font-medium text-slate2/70">Modèle à envoyer</span>
              <select required value={form.template} onChange={(e) => setForm({ ...form, template: e.target.value })} className="input">
                <option value="">— Choisir —</option>
                {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </label>
            <button type="submit" className="btn-primary">+ Créer</button>
          </div>
        </form>
      )}

      {rows.length === 0 ? (
        <div className="card px-5 py-12 text-center text-sm text-slate2/50">
          Aucune automatisation. Créez d&rsquo;abord un modèle, puis associez-le à un événement.
        </div>
      ) : (
        <div className="card divide-y divide-mist/70">
          {rows.map((row) => (
            <div key={row.id} className="flex items-center justify-between gap-3 p-4">
              <div>
                <div className="font-medium text-ink">
                  {EVENT_OPTIONS.find((o) => o.value === row.event)?.label || row.event}
                </div>
                <div className="text-sm text-slate2/50">→ {row.template_name || `Modèle #${row.template}`}</div>
              </div>
              <div className="flex items-center gap-3">
                <button onClick={() => toggle(row)}
                  className={`${chip} ${row.is_active ? "bg-jade-soft text-jade" : "bg-mist text-slate2/60"}`}>
                  {row.is_active ? "Active" : "En pause"}
                </button>
                <button onClick={() => remove(row.id)} className="text-xs font-medium text-brick hover:underline">Supprimer</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------------- Messages tab ---------------- */

const MSG_STATUS = {
  sent: { label: "Envoyé", cls: "bg-jade-soft text-jade" },
  delivered: { label: "Livré", cls: "bg-jade-soft text-jade" },
  read: { label: "Lu", cls: "bg-jade-soft text-jade" },
  queued: { label: "En file", cls: "bg-mist text-slate2/60" },
  received: { label: "Reçu", cls: "bg-amber-soft text-amber" },
  failed: { label: "Échec", cls: "bg-brick-soft text-brick" },
};

function MessagesTab() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const data = await api.whatsapp.messages();
      setRows(data.results || data);
    } catch (e) {
      setError(e.message || "Erreur de chargement");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); }, []);

  if (loading) return <Loading label="Chargement de l'historique…" />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate2/60">Historique de tous les messages envoyés et reçus via WhatsApp.</p>
      {rows.length === 0 ? (
        <div className="card px-5 py-12 text-center text-sm text-slate2/50">Aucun message pour le moment.</div>
      ) : (
        <div className="card divide-y divide-mist/70">
          {rows.map((msg) => {
            const st = MSG_STATUS[msg.status] || { label: msg.status, cls: "bg-mist text-slate2/60" };
            return (
              <div key={msg.id} className="p-4">
                <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-slate2/50">
                  <span className={msg.direction === "out" ? "text-jade" : "text-amber"}>
                    {msg.direction === "out" ? "→ Sortant" : "← Entrant"}
                  </span>
                  <span className="font-medium text-ink">{msg.customer_name || msg.customer}</span>
                  {msg.order_code && <span>· {msg.order_code}</span>}
                  <span>· {new Date(msg.created_at).toLocaleString("fr-FR")}</span>
                  <span className={`${chip} ${st.cls}`}>{st.label}</span>
                </div>
                <p className="whitespace-pre-wrap text-sm text-ink">{msg.body}</p>
                {msg.error && <p className="mt-1 text-xs text-brick">⚠️ {msg.error}</p>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

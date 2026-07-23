"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { client as api } from "@/lib/client";
import Topbar from "@/components/Topbar";
import Loading from "@/components/Loading";
import ErrorState from "@/components/ErrorState";

const PROVIDER_FIELDS = {
  console: [],
  meta: [
    { name: "phone_number_id", label: "Phone Number ID", placeholder: "103xxxxxx" },
    { name: "access_token", label: "Access Token (Permanent)", placeholder: "EAAG…" },
    { name: "verify_token", label: "Webhook Verify Token", placeholder: "votre-secret-webhook" },
  ],
  twilio: [
    { name: "account_sid", label: "Account SID", placeholder: "AC…" },
    { name: "auth_token", label: "Auth Token", placeholder: "••••" },
    { name: "from", label: "Numéro WhatsApp (from)", placeholder: "whatsapp:+213…" },
  ],
  dialog360: [
    { name: "api_key", label: "API Key (D360 API Key)", placeholder: "••••" },
    { name: "from", label: "Numéro WhatsApp (from)", placeholder: "213…" },
  ],
};

export default function WhatsAppSettingsPage() {
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [provider, setProvider] = useState("console");
  const [creds, setCreds] = useState({});
  const [senderPhone, setSenderPhone] = useState("");
  const [isActive, setIsActive] = useState(false);

  function load() {
    setLoading(true);
    api.whatsapp
      .settings()
      .then((s) => {
        setSettings(s);
        setProvider(s.provider || "console");
        setCreds(s.credentials || {});
        setSenderPhone(s.sender_phone || "");
        setIsActive(s.is_active || false);
      })
      .catch((e) => setError(e.message || "Erreur de chargement"))
      .finally(() => setLoading(false));
  }
  useEffect(() => { load(); }, []);

  async function submit(e) {
    e.preventDefault();
    setError("");
    setSaving(true);
    setSaved(false);
    try {
      await api.whatsapp.updateSettings({
        provider, credentials: creds, sender_phone: senderPhone, is_active: isActive,
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (e) {
      setError(e.message || "Erreur lors de l'enregistrement");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return (<div><Topbar title="Paramètres WhatsApp" /><main><Loading label="Chargement…" /></main></div>);
  if (error && !settings) return (<div><Topbar title="Paramètres WhatsApp" /><main><ErrorState message={error} onRetry={load} /></main></div>);

  const fields = PROVIDER_FIELDS[provider] || [];
  const webhookUrl =
    typeof window !== "undefined" ? `${window.location.origin}/api/v1/hooks/whatsapp` : "/api/v1/hooks/whatsapp";

  return (
    <div>
      <Topbar title="Paramètres WhatsApp" />
      <main className="mx-auto max-w-2xl space-y-5 p-6">
        <Link href="/whatsapp" className="inline-block text-sm font-medium text-jade hover:underline">← Retour à WhatsApp</Link>

        <form onSubmit={submit} className="card space-y-5 p-5">
          <div>
            <h2 className="font-display text-base font-semibold text-ink">Connexion WhatsApp Business</h2>
            <p className="mt-0.5 text-xs text-slate2/60">Connectez votre compte pour envoyer des messages automatiques.</p>
          </div>

          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate2/70">Fournisseur</span>
            <select value={provider} onChange={(e) => { setProvider(e.target.value); setCreds({}); }} className="input">
              <option value="console">Console (mode test — aucun envoi réel)</option>
              <option value="meta">Meta WhatsApp Business API</option>
              <option value="twilio">Twilio</option>
              <option value="dialog360">360dialog</option>
            </select>
            {provider === "console" && (
              <p className="mt-1.5 text-xs text-amber">
                En mode console, les messages sont enregistrés mais pas réellement envoyés. Utilisez-le pour tester vos modèles avant de connecter un vrai compte.
              </p>
            )}
          </label>

          {fields.length > 0 && (
            <div className="space-y-3 border-t border-mist pt-4">
              <h3 className="text-sm font-medium text-ink">Identifiants</h3>
              {fields.map((f) => (
                <label key={f.name} className="block">
                  <span className="mb-1 block text-xs font-medium text-slate2/70">{f.label}</span>
                  <input
                    type={f.name.includes("token") || f.name.includes("secret") || f.name.includes("key") ? "password" : "text"}
                    value={creds[f.name] || ""} onChange={(e) => setCreds({ ...creds, [f.name]: e.target.value })}
                    placeholder={f.placeholder} className="input" autoComplete="off" />
                </label>
              ))}
            </div>
          )}

          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate2/70">Numéro affiché (optionnel)</span>
            <input type="text" value={senderPhone} onChange={(e) => setSenderPhone(e.target.value)} placeholder="+213 7…" className="input" />
          </label>

          <label className="flex items-center gap-2 text-sm text-slate2/70">
            <input type="checkbox" className="h-4 w-4 accent-jade" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
            Activer la messagerie (les messages seront envoyés aux clients)
          </label>

          {provider !== "console" && (
            <div className="rounded-lg border border-mist bg-paper p-3 text-sm">
              <p className="mb-1 font-medium text-ink">URL de webhook</p>
              <p className="mb-2 text-xs text-slate2/50">Configurez ce lien dans la console de votre fournisseur.</p>
              <code className="block break-all rounded border border-mist bg-white px-2 py-1 font-mono text-xs text-ink">{webhookUrl}</code>
              {provider === "meta" && creds.verify_token && (
                <p className="mt-2 text-xs text-slate2/50">
                  Verify Token pour la validation Meta : <code className="rounded bg-white px-1 font-mono text-ink">{creds.verify_token}</code>
                </p>
              )}
            </div>
          )}

          {error && <p className="text-sm text-brick">{error}</p>}
          {saved && <p className="rounded-lg bg-jade-soft px-3 py-2 text-sm font-medium text-jade">✓ Paramètres enregistrés.</p>}

          <div className="border-t border-mist pt-4">
            <button type="submit" disabled={saving} className="btn-primary">{saving ? "Enregistrement…" : "Enregistrer"}</button>
          </div>
        </form>

        <div className="rounded-xl border border-jade-soft bg-jade-soft/40 p-4 text-sm">
          <p className="mb-1 font-medium text-ink">Bon à savoir</p>
          <ul className="list-inside list-disc space-y-1 text-slate2/70">
            <li>En Algérie, <strong>360dialog</strong> et <strong>Meta Business</strong> sont les solutions officielles pour WhatsApp Business API.</li>
            <li>Les modèles de messages marketing doivent être <strong>approuvés</strong> par WhatsApp avant l&rsquo;envoi.</li>
            <li>Les messages transactionnels (confirmation de commande) sont généralement approuvés en 24-48h.</li>
          </ul>
        </div>
      </main>
    </div>
  );
}

"use client";
import { useState } from "react";
import Link from "next/link";
import { client } from "@/lib/client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setLoading(true);
    try { await client.auth.forgotPassword(email); } catch {}
    setSent(true); // same message either way — never reveal if the email exists
    setLoading(false);
  }

  if (sent) {
    return (
      <div>
        <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-jade-soft">
          <svg viewBox="0 0 24 24" fill="none" stroke="#2D9D78" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5"><path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"/></svg>
        </div>
        <h1 className="font-display text-2xl font-semibold text-ink">Vérifiez votre boîte mail</h1>
        <p className="mt-2 text-sm text-slate2/70">
          Si un compte existe pour <span className="font-medium text-ink">{email}</span>, un lien de
          réinitialisation vient d&rsquo;être envoyé. Le lien expire dans 30 minutes.
        </p>
        <Link href="/login" className="btn-ghost mt-6 w-full">Retour à la connexion</Link>
      </div>
    );
  }

  return (
    <div>
      <h1 className="font-display text-2xl font-semibold text-ink">Mot de passe oublié</h1>
      <p className="mt-1 text-sm text-slate2/60">
        Entrez votre email — nous vous envoyons un lien de réinitialisation.
      </p>
      <form onSubmit={onSubmit} className="mt-8 space-y-4">
        <div>
          <label htmlFor="email" className="mb-1.5 block text-sm font-medium">Email</label>
          <input id="email" type="email" required className="input" placeholder="vous@boutique.dz"
                 value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <button type="submit" disabled={loading} className="btn-primary w-full">
          {loading ? "Envoi…" : "Envoyer le lien"}
        </button>
      </form>
      <Link href="/login" className="mt-6 block text-center text-sm font-medium text-jade hover:underline">
        ← Retour à la connexion
      </Link>
    </div>
  );
}

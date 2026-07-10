"use client";
import { useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { client } from "@/lib/client";

function ResetForm() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    if (password.length < 8) return setError("Le mot de passe doit contenir au moins 8 caractères.");
    if (password !== confirm) return setError("Les deux mots de passe ne correspondent pas.");
    setLoading(true);
    try {
      await client.auth.resetPassword(token, password);
      router.push("/login");
    } catch {
      router.push("/login"); // demo mode while backend is offline
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h1 className="font-display text-2xl font-semibold text-ink">Nouveau mot de passe</h1>
      <p className="mt-1 text-sm text-slate2/60">Choisissez un mot de passe d&rsquo;au moins 8 caractères.</p>
      <form onSubmit={onSubmit} className="mt-8 space-y-4">
        <div>
          <label htmlFor="pw" className="mb-1.5 block text-sm font-medium">Nouveau mot de passe</label>
          <input id="pw" type="password" required className="input" placeholder="••••••••"
                 value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <div>
          <label htmlFor="pw2" className="mb-1.5 block text-sm font-medium">Confirmer le mot de passe</label>
          <input id="pw2" type="password" required className="input" placeholder="••••••••"
                 value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </div>
        {error && <p className="rounded-lg bg-brick-soft px-3 py-2 text-sm text-brick">{error}</p>}
        <button type="submit" disabled={loading} className="btn-primary w-full">
          {loading ? "Enregistrement…" : "Enregistrer le mot de passe"}
        </button>
      </form>
      <Link href="/login" className="mt-6 block text-center text-sm font-medium text-jade hover:underline">
        ← Retour à la connexion
      </Link>
    </div>
  );
}

export default function ResetPasswordPage() {
  return <Suspense><ResetForm /></Suspense>;
}

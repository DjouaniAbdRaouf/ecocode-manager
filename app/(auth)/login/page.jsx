"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { client, isMock } from "@/lib/client";
import { setSession } from "@/lib/session";

export default function LoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await client.auth.login(email, password);
      localStorage.setItem("codos_token", data.access);
      setSession({ role: data.role, shops: data.shops });

      // If the seller picked a paid plan on the website (?plan=pro), send them
      // straight to the subscription page which auto-launches Chargily checkout.
      const plan = searchParams.get("plan");
      if (plan) {
        router.push(`/subscription?checkout=${encodeURIComponent(plan)}`);
        return;
      }

      // Operators land in the MagonShift panel; sellers in their shop dashboard.
      const isOperator = data.role === "operator_admin" || data.role === "operator_support";
      router.push(isOperator ? "/codos/overview" : "/dashboard");
    } catch (err) {
      // In mock mode fall through to the demo dashboard; in live mode surface
      // the real backend error so the connection is visible.
      if (isMock) router.push("/dashboard");
      else setError(err?.message || "Échec de la connexion.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h1 className="font-display text-2xl font-semibold text-ink">Connexion</h1>
      <p className="mt-1 text-sm text-slate2/60">Accédez à votre espace vendeur.</p>

      <form onSubmit={onSubmit} className="mt-8 space-y-4">
        <div>
          <label htmlFor="email" className="mb-1.5 block text-sm font-medium">Email</label>
          <input id="email" type="email" required className="input" placeholder="vous@boutique.dz"
                 value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="password" className="text-sm font-medium">Mot de passe</label>
            <Link href="/forgot-password" className="text-xs font-medium text-jade hover:underline">
              Mot de passe oublié ?
            </Link>
          </div>
          <input id="password" type="password" required className="input" placeholder="••••••••"
                 value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {error && <p className="rounded-lg bg-brick-soft px-3 py-2 text-sm text-brick">{error}</p>}
        <button type="submit" disabled={loading} className="btn-primary w-full">
          {loading ? "Connexion…" : "Se connecter"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-slate2/60">
        Pas encore de compte ? <Link href="/register" className="font-medium text-jade hover:underline">Créer un compte</Link>
      </p>
    </div>
  );
}

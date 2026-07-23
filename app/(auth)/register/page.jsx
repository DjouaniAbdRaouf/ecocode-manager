"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { client, isMock } from "@/lib/client";
import { setSession } from "@/lib/session";
import { WILAYAS } from "@/lib/mock";

const BUSINESS = [
  { key: "cod", label: "Vente en ligne (COD)" },
  { key: "retail", label: "Magasin physique" },
  { key: "both", label: "Les deux" },
];

export default function RegisterPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [f, setF] = useState({
    full_name: "", email: "", phone: "", shop_name: "",
    wilaya_code: "", business_type: "cod", password: "", confirm: "",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    if (f.password.length < 8) return setError("Le mot de passe doit contenir au moins 8 caractères.");
    if (f.password !== f.confirm) return setError("Les deux mots de passe ne correspondent pas.");
    setLoading(true);
    try {
      const { confirm, wilaya_code, ...rest } = f;
      const data = await client.auth.register({
        ...rest,
        wilaya_code: wilaya_code ? Number(wilaya_code) : null,
      });
      if (data?.access) localStorage.setItem("codos_token", data.access);
      setSession({ role: data.role, shops: data.shops });
      // If the seller picked a paid plan on the website (?plan=pro), send them
      // straight to the subscription page which auto-launches Chargily checkout.
      const plan = searchParams.get("plan");
      router.push(plan ? `/subscription?checkout=${encodeURIComponent(plan)}` : "/dashboard");
    } catch (err) {
      // In mock we still succeed; in live, surface the backend error (e.g. the
      // endpoint isn't implemented yet, or the email already exists).
      setError(err?.message || "Inscription impossible pour le moment.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h1 className="font-display text-2xl font-semibold text-ink">Créer un compte</h1>
      <p className="mt-1 text-sm text-slate2/60">Ouvrez votre espace vendeur en une minute.</p>

      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="full_name" className="mb-1.5 block text-sm font-medium">Nom complet</label>
            <input id="full_name" required className="input" placeholder="Sofiane Meziane" value={f.full_name} onChange={set("full_name")} />
          </div>
          <div>
            <label htmlFor="phone" className="mb-1.5 block text-sm font-medium">Téléphone</label>
            <input id="phone" className="input" placeholder="0661 00 11 22" value={f.phone} onChange={set("phone")} />
          </div>
        </div>

        <div>
          <label htmlFor="email" className="mb-1.5 block text-sm font-medium">Email</label>
          <input id="email" type="email" required className="input" placeholder="vous@boutique.dz" value={f.email} onChange={set("email")} />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="shop_name" className="mb-1.5 block text-sm font-medium">Nom de la boutique</label>
            <input id="shop_name" required className="input" placeholder="Trend Fashion" value={f.shop_name} onChange={set("shop_name")} />
          </div>
          <div>
            <label htmlFor="wilaya" className="mb-1.5 block text-sm font-medium">Wilaya</label>
            <select id="wilaya" className="input" value={f.wilaya_code} onChange={set("wilaya_code")}>
              <option value="">—</option>
              {WILAYAS.map((w, i) => <option key={w} value={i + 1}>{w}</option>)}
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium">Type d&rsquo;activité</label>
          <div className="grid grid-cols-3 gap-2">
            {BUSINESS.map((b) => (
              <button type="button" key={b.key} onClick={() => setF((x) => ({ ...x, business_type: b.key }))}
                className={`rounded-lg border px-2 py-2 text-xs font-medium ${f.business_type === b.key ? "border-jade bg-jade-soft/50 text-ink" : "border-mist text-slate2/70"}`}>
                {b.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="password" className="mb-1.5 block text-sm font-medium">Mot de passe</label>
            <input id="password" type="password" required className="input" placeholder="••••••••" value={f.password} onChange={set("password")} />
          </div>
          <div>
            <label htmlFor="confirm" className="mb-1.5 block text-sm font-medium">Confirmer</label>
            <input id="confirm" type="password" required className="input" placeholder="••••••••" value={f.confirm} onChange={set("confirm")} />
          </div>
        </div>

        {error && <p className="rounded-lg bg-brick-soft px-3 py-2 text-sm text-brick">{error}</p>}

        <button type="submit" disabled={loading} className="btn-primary w-full">
          {loading ? "Création…" : "Créer mon compte"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-slate2/60">
        Déjà un compte ? <Link href="/login" className="font-medium text-jade hover:underline">Se connecter</Link>
      </p>
    </div>
  );
}

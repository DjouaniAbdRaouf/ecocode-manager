import { Suspense } from "react";
import Logo from "@/components/Logo";

export default function AuthLayout({ children }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Brand panel */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-ink p-10 text-white lg:flex">
        <div className="flex items-center gap-2.5">
          <Logo />
          <span className="font-display text-lg font-semibold">MagonShift</span>
        </div>
        <div>
          <h2 className="max-w-md font-display text-4xl font-semibold leading-tight">
            Vos commandes confirmées avant d&rsquo;être expédiées.
          </h2>
          <p className="mt-4 max-w-md text-white/60">
            Commandes, appels de confirmation, livraison et cash COD — gérés depuis un seul tableau de bord.
          </p>
          {/* The press-1 / press-2 motif */}
          <div className="mt-8 flex gap-3">
            <span className="flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-sm text-white/80">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-jade font-display text-xs font-bold">1</span>
              Confirmer
            </span>
            <span className="flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-sm text-white/80">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-brick font-display text-xs font-bold">2</span>
              Annuler
            </span>
          </div>
        </div>
        <p className="text-xs text-white/40">Conçu pour le e-commerce algérien · COD first</p>
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-jade/20 blur-3xl" />
      </div>

      {/* Form panel */}
      <div className="flex items-center justify-center p-6">
        {/* Suspense boundary is required for useSearchParams() in login/register
            (Next.js 14 forces pages using it to be dynamic). */}
        <div className="w-full max-w-sm">
          <Suspense fallback={<div className="text-sm text-slate2/50">Chargement…</div>}>{children}</Suspense>
        </div>
      </div>
    </div>
  );
}

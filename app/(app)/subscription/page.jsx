"use client";
import Topbar from "@/components/Topbar";
import { useActiveStore } from "@/lib/store";
import { fmtDA } from "@/lib/mock";

function Meter({ label, used, limit }) {
  const pct = Math.min(100, Math.round((used / limit) * 100));
  const tone = pct > 85 ? "bg-brick" : pct > 60 ? "bg-amber" : "bg-jade";
  return (
    <div>
      <div className="flex items-center justify-between text-sm">
        <span>{label}</span>
        <span className="font-medium text-ink">{used} / {limit}</span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-mist">
        <div className={`h-full rounded-full ${tone}`} style={{ width: pct + "%" }} />
      </div>
    </div>
  );
}

export default function SubscriptionPage() {
  const s = useActiveStore().subscription;
  return (
    <div>
      <Topbar title="Abonnement" />
      <main className="space-y-6 p-6">
        {/* Current plan + usage */}
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="card p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-slate2/60">Plan actuel</p>
            <p className="mt-2 font-display text-2xl font-bold text-ink">{s.plan}</p>
            <p className="mt-1 text-sm text-slate2/60">{fmtDA(s.price)} / mois · renouvellement le {s.renewsAt}</p>
            <button className="btn-ghost mt-4 w-full">Gérer le paiement</button>
          </div>
          <div className="card space-y-5 p-5 lg:col-span-2">
            <p className="text-xs font-medium uppercase tracking-wide text-slate2/60">Consommation du mois</p>
            <Meter label="Commandes" used={s.usage.orders.used} limit={s.usage.orders.limit} />
            <Meter label="Appels de confirmation (IVR)" used={s.usage.calls.used} limit={s.usage.calls.limit} />
            <p className="text-xs text-slate2/50">Besoin de plus d&rsquo;appels ? Des crédits supplémentaires sont disponibles sur les plans payants.</p>
          </div>
        </div>

        {/* Plans */}
        <div>
          <h2 className="font-display text-base font-semibold text-ink">Changer de plan</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {s.plans.map((p) => {
              const current = p.name === s.plan;
              return (
                <div key={p.code} className={`card p-5 ${current ? "border-jade ring-1 ring-jade" : ""}`}>
                  <div className="flex items-center justify-between">
                    <p className="font-display text-lg font-semibold text-ink">{p.name}</p>
                    {current && <span className="rounded-full bg-jade-soft px-2.5 py-1 text-xs font-medium text-jade">Actuel</span>}
                  </div>
                  <p className="mt-2 font-display text-2xl font-bold text-ink">
                    {p.price === 0 ? "Gratuit" : fmtDA(p.price)}
                    {p.price > 0 && <span className="text-sm font-normal text-slate2/50"> / mois</span>}
                  </p>
                  <p className="mt-1 text-sm text-slate2/60">{p.blurb}</p>
                  <ul className="mt-4 space-y-1.5 text-sm text-slate2/80">
                    <li>· {p.orders} commandes / mois</li>
                    <li>· {p.calls} appels IVR / mois</li>
                    <li>· Suivi COD &amp; rapports</li>
                  </ul>
                  <button className={current ? "btn-ghost mt-5 w-full" : "btn-primary mt-5 w-full"} disabled={current}>
                    {current ? "Plan actuel" : "Choisir " + p.name}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </main>
    </div>
  );
}

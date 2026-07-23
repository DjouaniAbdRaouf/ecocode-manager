"use client";
import { useEffect, useState } from "react";
import Topbar from "@/components/Topbar";
import Loading from "@/components/Loading";
import ErrorState from "@/components/ErrorState";
import { client } from "@/lib/client";
import { fmtDA } from "@/lib/format";

function Meter({ label, used, limit }) {
  const cap = Number(limit) || 0;
  const pct = cap ? Math.min(100, Math.round((used / cap) * 100)) : 0;
  const tone = pct > 85 ? "bg-brick" : pct > 60 ? "bg-amber" : "bg-jade";
  return (
    <div>
      <div className="flex items-center justify-between text-sm">
        <span>{label}</span>
        <span className="font-medium text-ink">{used} / {cap || "—"}</span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-mist">
        <div className={`h-full rounded-full ${tone}`} style={{ width: pct + "%" }} />
      </div>
    </div>
  );
}

// Read a query param client-side (avoids useSearchParams() which forces the
// page to be dynamic and requires a Suspense boundary in Next.js 14).
function getQueryParam(name) {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get(name);
}

export default function SubscriptionPage() {
  const [plans, setPlans] = useState([]);
  const [sub, setSub] = useState(null);
  const [usage, setUsage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [pendingPlan, setPendingPlan] = useState(null); // plan.code being checked out
  const [autoCheckout, setAutoCheckout] = useState(getQueryParam("checkout")); // from website plan picker
  const [cancelling, setCancelling] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  const [toast, setToast] = useState(getQueryParam("paid") === "1" ? "Paiement réussi — abonnement activé." : "");

  async function loadAll() {
    setLoading(true);
    setLoadError("");
    try {
      const [plansRes, subRes, usageRes] = await Promise.all([
        client.billing.plans(),
        client.billing.subscription(),
        client.billing.usage(),
      ]);
      setPlans(plansRes.results ?? plansRes);
      setSub(subRes && subRes.plan ? subRes : null);
      setUsage(usageRes);
    } catch (e) {
      setLoadError(e?.message || "Impossible de charger l'abonnement.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadAll(); }, []);

  // Auto-launch checkout when arriving from the website plan picker (?checkout=pro).
  // Runs once after plans + subscription have loaded.
  useEffect(() => {
    if (!autoCheckout || loading) return;
    if (typeof window === "undefined") return;
    const code = autoCheckout;
    setAutoCheckout(null);
    // Clear the param so a page refresh doesn't re-trigger checkout.
    const url = new URL(window.location.href);
    url.searchParams.delete("checkout");
    window.history.replaceState({}, "", url.toString());
    choosePlan(code);
  }, [autoCheckout, loading]); // eslint-disable-line react-hooks/exhaustive-deps

  async function cancelSub() {
    if (!confirm("Annuler l'abonnement ? Vous gardez l'accès jusqu'à la fin de la période payée.")) return;
    setCancelling(true);
    setCheckoutError("");
    try {
      await client.billing.cancel();
      setToast("Abonnement annulé — vous gardez l'accès jusqu'à la fin de la période en cours.");
      await loadAll();
    } catch (e) {
      setCheckoutError(e?.message || "Échec de l'annulation.");
    } finally {
      setCancelling(false);
    }
  }

  async function choosePlan(planCode) {
    setPendingPlan(planCode);
    setCheckoutError("");
    try {
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const res = await client.billing.checkout(planCode, {
        success_url: `${origin}/subscription?paid=1`,
        failure_url: `${origin}/subscription?paid=0`,
      });
      // Free/trial plans activate immediately (no redirect).
      if (res?.activated) {
        setToast("Plan activé.");
        await loadAll();
      } else if (res?.checkout_url) {
        // Redirect to Chargily hosted checkout (CIB / Edahabia).
        window.location.href = res.checkout_url;
      } else {
        setCheckoutError("Aucune URL de paiement retournée.");
      }
    } catch (e) {
      setCheckoutError(e?.message || "Échec de la création du paiement.");
    } finally {
      setPendingPlan(null);
    }
  }

  if (loading) {
    return (
      <div>
        <Topbar title="Abonnement" />
        <main><Loading label="Chargement de l'abonnement…" /></main>
      </div>
    );
  }
  if (loadError) {
    return (
      <div>
        <Topbar title="Abonnement" />
        <main><ErrorState title="Impossible de charger l'abonnement" message={loadError} onRetry={loadAll} /></main>
      </div>
    );
  }

  const plan = sub?.plan;
  const limits = plan?.limits || {};
  const renews = sub?.current_period_end ? String(sub.current_period_end).slice(0, 10) : "—";

  return (
    <div>
      <Topbar title="Abonnement" />
      <main className="space-y-6 p-6">
        {toast && (
          <div className="rounded-lg border border-jade/30 bg-jade-soft px-4 py-3 text-sm text-jade">
            {toast}
          </div>
        )}
        {checkoutError && (
          <div className="rounded-lg border border-brick/30 bg-brick/5 px-4 py-3 text-sm text-brick">
            {checkoutError}
          </div>
        )}

        {/* Current plan + usage */}
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="card p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-slate2/60">Plan actuel</p>
            <p className="mt-2 font-display text-2xl font-bold text-ink">{plan?.name || "—"}</p>
            <p className="mt-1 text-sm text-slate2/60">
              {plan ? `${fmtDA(plan.price_da_month)} / mois` : "Aucun abonnement"}
              {sub?.status ? ` · ${sub.status}` : ""}{renews !== "—" ? ` · renouvellement le ${renews}` : ""}
            </p>
            {sub?.status === "canceled" && (
              <p className="mt-2 text-xs text-brick">Annulé — accès jusqu&rsquo;au {renews}. Choisissez un plan pour vous réabonner.</p>
            )}
            {sub && sub.status !== "canceled" && plan && Number(plan.price_da_month) > 0 && (
              <button onClick={cancelSub} disabled={cancelling} className="btn-ghost mt-4 text-brick">
                {cancelling ? "Annulation…" : "Annuler l&rsquo;abonnement"}
              </button>
            )}
          </div>
          <div className="card space-y-5 p-5 lg:col-span-2">
            <p className="text-xs font-medium uppercase tracking-wide text-slate2/60">Consommation du mois {usage?.period ? `(${usage.period})` : ""}</p>
            <Meter label="Commandes" used={usage?.orders_count ?? 0} limit={limits.orders} />
            <Meter label="Appels de confirmation (IVR)" used={usage?.calls_count ?? 0} limit={limits.calls} />
            <p className="text-xs text-slate2/50">Besoin de plus d&rsquo;appels ? Des crédits supplémentaires sont disponibles sur les plans payants.</p>
          </div>
        </div>

        {/* Plans */}
        <div>
          <h2 className="font-display text-base font-semibold text-ink">Changer de plan</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {plans.map((p) => {
              const current = p.code === plan?.code;
              const l = p.limits || {};
              const isPending = pendingPlan === p.code;
              return (
                <div key={p.code} className={`card p-5 ${current ? "border-jade ring-1 ring-jade" : ""}`}>
                  <div className="flex items-center justify-between">
                    <p className="font-display text-lg font-semibold text-ink">{p.name}</p>
                    {current && <span className="rounded-full bg-jade-soft px-2.5 py-1 text-xs font-medium text-jade">Actuel</span>}
                  </div>
                  <p className="mt-2 font-display text-2xl font-bold text-ink">
                    {Number(p.price_da_month) === 0 ? "Gratuit" : fmtDA(p.price_da_month)}
                    {Number(p.price_da_month) > 0 && <span className="text-sm font-normal text-slate2/50"> / mois</span>}
                  </p>
                  <ul className="mt-4 space-y-1.5 text-sm text-slate2/80">
                    <li>· {l.orders ?? "—"} commandes / mois</li>
                    <li>· {l.calls ?? "—"} appels IVR / mois</li>
                    <li>· Suivi COD & rapports</li>
                  </ul>
                  <button
                    className={current ? "btn-ghost mt-5 w-full" : "btn-primary mt-5 w-full"}
                    disabled={current || !!pendingPlan}
                    onClick={() => choosePlan(p.code)}
                  >
                    {isPending ? "Redirection…" : current ? "Plan actuel" : "Choisir " + p.name}
                  </button>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-slate2/50">
            Paiement sécurisé via Chargily Pay (CIB / Edahabia). Vous serez redirigé vers la page de paiement.
          </p>
        </div>
      </main>
    </div>
  );
}
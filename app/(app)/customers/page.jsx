"use client";
import Topbar from "@/components/Topbar";
import { useActiveStore } from "@/lib/store";

export default function CustomersPage() {
  const { customers } = useActiveStore();
  return (
    <div>
      <Topbar title="Clients" />
      <main className="space-y-4 p-6">
        <p className="text-sm text-slate2/60">
          Vos acheteurs, dédupliqués par numéro de téléphone. Les refus répétés sont signalés avant l&rsquo;expédition.
        </p>
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-mist text-left text-xs uppercase tracking-wide text-slate2/50">
                <th className="px-5 py-3 font-medium">Client</th>
                <th className="px-3 py-3 font-medium">Téléphone</th>
                <th className="px-3 py-3 font-medium">Wilaya</th>
                <th className="px-3 py-3 font-medium">Commandes</th>
                <th className="px-3 py-3 font-medium">Refus</th>
                <th className="px-5 py-3 text-right font-medium">Dernière commande</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => {
                const risky = c.refused >= 2;
                return (
                  <tr key={c.id} className="border-b border-mist/60 last:border-0 hover:bg-paper">
                    <td className="px-5 py-3.5">
                      <span className="font-medium text-ink">{c.name}</span>
                      {risky && (
                        <span className="ml-2 rounded-full bg-brick-soft px-2 py-0.5 text-[11px] font-medium text-brick">
                          Risque de refus
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3.5">{c.phone}</td>
                    <td className="px-3 py-3.5">{c.wilaya}</td>
                    <td className="px-3 py-3.5">{c.orders}</td>
                    <td className={`px-3 py-3.5 ${risky ? "font-semibold text-brick" : ""}`}>{c.refused}</td>
                    <td className="px-5 py-3.5 text-right text-slate2/60">{c.last}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}

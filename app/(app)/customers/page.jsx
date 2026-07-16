"use client";
import { useEffect, useState } from "react";
import Topbar from "@/components/Topbar";
import Loading from "@/components/Loading";
import ErrorState from "@/components/ErrorState";
import Pagination from "@/components/Pagination";
import SortHeader from "@/components/SortHeader";
import { client } from "@/lib/client";

const PAGE_SIZE = 20;

export default function CustomersPage() {
  const [customers, setCustomers] = useState([]);
  const [count, setCount] = useState(0);
  const [wilayas, setWilayas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [listLoading, setListLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [exporting, setExporting] = useState(false);

  const [q, setQ] = useState("");
  const [wilaya, setWilaya] = useState("all");
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState("-last_order_at");

  const params = () => ({
    page,
    search: q || undefined,
    wilaya_code: wilaya !== "all" ? wilaya : undefined,
    ordering: sort || undefined,
  });

  async function loadRefs() {
    try {
      const wilayasRes = await client.core.wilayas();
      setWilayas(wilayasRes.results ?? wilayasRes);
    } catch (e) {
      setLoadError(e?.message || "Impossible de charger les données.");
    }
  }

  async function loadCustomers() {
    setListLoading(true);
    setLoadError("");
    try {
      const res = await client.customers.list(params());
      setCustomers(res.results ?? res);
      setCount(res.count ?? (res.results ?? res).length);
    } catch (e) {
      setLoadError(e?.message || "Impossible de charger les clients.");
    } finally {
      setListLoading(false);
      setLoading(false);
    }
  }

  useEffect(() => { loadRefs(); }, []);
  useEffect(() => {
    const t = setTimeout(loadCustomers, q ? 300 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, wilaya, page, sort]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setPage(1); }, [q, wilaya]);

  const wilayaName = (code) => wilayas.find((w) => w.code === code)?.name_fr ?? "";

  async function exportCsv() {
    setExporting(true);
    try {
      await client.customers.export(params());
    } catch (e) {
      setLoadError(e?.message || "Export impossible.");
    } finally {
      setExporting(false);
    }
  }

  if (loading) {
    return (
      <div>
        <Topbar title="Clients" />
        <main><Loading label="Chargement des clients…" /></main>
      </div>
    );
  }

  if (loadError && customers.length === 0) {
    return (
      <div>
        <Topbar title="Clients" />
        <main>
          <ErrorState title="Impossible de charger les clients" message={loadError} onRetry={loadCustomers} />
        </main>
      </div>
    );
  }

  return (
    <div>
      <Topbar title="Clients" />
      <main className="space-y-4 p-6">
        <p className="text-sm text-slate2/60">
          Vos acheteurs, dédupliqués par numéro de téléphone. Les refus répétés sont signalés avant l&rsquo;expédition.
        </p>

        {/* Filters */}
        <div className="card flex flex-wrap items-end gap-3 p-4">
          <div className="min-w-56 flex-1">
            <label htmlFor="q" className="mb-1 block text-xs font-medium text-slate2/60">Recherche</label>
            <input id="q" className="input" placeholder="Nom, téléphone, commune…"
                   value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div>
            <label htmlFor="f-wilaya" className="mb-1 block text-xs font-medium text-slate2/60">Wilaya</label>
            <select id="f-wilaya" className="input w-48" value={wilaya} onChange={(e) => setWilaya(e.target.value)}>
              <option value="all">Toutes</option>
              {wilayas.map((w) => <option key={w.code} value={w.code}>{w.code} — {w.name_fr}</option>)}
            </select>
          </div>
          <button className="btn-ghost" onClick={exportCsv} disabled={exporting || count === 0}>
            {exporting ? "Export…" : "⭳ Exporter CSV"}
          </button>
        </div>

        <div className="card overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-mist text-left text-xs uppercase tracking-wide text-slate2/50">
                <SortHeader field="name" sort={sort} onSort={setSort} className="px-5">Client</SortHeader>
                <th className="px-3 py-3 font-medium">Téléphone</th>
                <th className="px-3 py-3 font-medium">Wilaya</th>
                <SortHeader field="orders_count" sort={sort} onSort={setSort}>Commandes</SortHeader>
                <SortHeader field="refused_count" sort={sort} onSort={setSort}>Refus</SortHeader>
                <SortHeader field="last_order_at" sort={sort} onSort={setSort} align="right" className="px-5">Dernière commande</SortHeader>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => {
                const risky = c.risky ?? (c.refused_count >= 2);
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
                    <td className="px-3 py-3.5">{c.phone_normalized}</td>
                    <td className="px-3 py-3.5">{wilayaName(c.wilaya_code)}</td>
                    <td className="px-3 py-3.5">{c.orders_count}</td>
                    <td className={`px-3 py-3.5 ${risky ? "font-semibold text-brick" : ""}`}>{c.refused_count}</td>
                    <td className="px-5 py-3.5 text-right text-slate2/60">{c.last_order_at?.slice(0, 10) ?? "—"}</td>
                  </tr>
                );
              })}
              {customers.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-sm text-slate2/50">
                    {listLoading ? "Chargement…" : "Aucun client ne correspond. Les clients sont créés automatiquement à partir des commandes."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination page={page} count={count} pageSize={PAGE_SIZE} onPage={setPage} />
      </main>
    </div>
  );
}

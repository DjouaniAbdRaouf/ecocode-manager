"use client";
import { useEffect, useRef, useState } from "react";
import Topbar from "@/components/Topbar";
import Loading from "@/components/Loading";
import ErrorState from "@/components/ErrorState";
import { client } from "@/lib/client";
import { fmtDA } from "@/lib/format";

const label = (v) => v.product_name + (v.variant_name ? ` · ${v.variant_name}` : "");

export default function PosPage() {
  const [locations, setLocations] = useState([]);
  const [locId, setLocId] = useState("");
  const [catalog, setCatalog] = useState([]);
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [cart, setCart] = useState([]);
  const [payment, setPayment] = useState("Espèces");
  const [receipt, setReceipt] = useState(null);
  const [q, setQ] = useState("");
  const [scan, setScan] = useState("");
  const [scanMsg, setScanMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const scanRef = useRef(null);

  async function loadBase() {
    setLoading(true);
    setLoadError("");
    try {
      const locRes = await client.inventory.locations();
      const locs = locRes.results ?? locRes;
      setLocations(locs);
      const first = locs[0]?.id ?? "";
      setLocId(String(first));
      await loadForLocation(first);
    } catch (e) {
      setLoadError(e?.message || "Impossible de charger le point de vente.");
    } finally {
      setLoading(false);
    }
  }

  async function loadForLocation(loc) {
    const [catRes, salesRes] = await Promise.all([
      client.inventory.posCatalog(loc ? { location: loc } : {}),
      client.inventory.sales(),
    ]);
    setCatalog(catRes.results ?? catRes);
    setSales(salesRes.results ?? salesRes);
  }

  useEffect(() => { loadBase(); }, []);

  // Keep the scanner input focused so a hardware reader "just works".
  useEffect(() => { scanRef.current?.focus(); }, [catalog, receipt]);

  async function changeLocation(v) {
    setLocId(v);
    setCart([]);
    setReceipt(null);
    try { await loadForLocation(v); } catch (e) { setScanMsg(e?.message || "Erreur"); }
  }

  const inCart = (id) => cart.find((c) => c.variant_id === id)?.qty || 0;

  function add(v) {
    const avail = v.available ?? 0;
    setCart((c) => {
      const ex = c.find((x) => x.variant_id === v.variant_id);
      if (ex) return ex.qty >= avail ? c : c.map((x) => (x.variant_id === v.variant_id ? { ...x, qty: x.qty + 1 } : x));
      return [...c, { variant_id: v.variant_id, name: label(v), unit_price: Number(v.price), qty: 1, avail }];
    });
  }

  function onScan(e) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const code = scan.trim();
    if (!code) return;
    const hit = catalog.find((v) => v.barcode && String(v.barcode) === code);
    if (hit) {
      add(hit);
      setScanMsg(`✓ ${label(hit)}`);
    } else {
      setScanMsg(`Code-barres inconnu : ${code}`);
    }
    setScan("");
  }

  const setQty = (id, d) => setCart((c) => c.flatMap((x) => {
    if (x.variant_id !== id) return [x];
    const qty = Math.max(0, Math.min(x.avail, x.qty + d));
    return qty === 0 ? [] : [{ ...x, qty }];
  }));

  const total = cart.reduce((a, c) => a + c.qty * c.unit_price, 0);
  const count = cart.reduce((a, c) => a + c.qty, 0);

  let sellable = catalog.filter((v) => (v.available ?? 0) > 0);
  if (q) sellable = sellable.filter((v) => (label(v) + " " + v.sku + " " + (v.barcode || "")).toLowerCase().includes(q.toLowerCase()));

  async function checkout() {
    if (!cart.length) return;
    setBusy(true);
    try {
      const sale = await client.inventory.recordSale({
        location: Number(locId),
        payment: payment === "Espèces" ? "cash" : "card",
        lines: cart.map((c) => ({ variant: c.variant_id, qty: c.qty, unit_price: c.unit_price })),
      });
      setReceipt(sale);
      setCart([]);
      await loadForLocation(locId); // refresh stock + sales
    } catch (e) {
      const body = e?.body;
      const first = body && typeof body === "object" ? (body.detail || Object.values(body)[0]?.[0]) : null;
      alert(first || e?.message || "Encaissement impossible.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div>
        <Topbar title="Ventes (POS)" />
        <main><Loading label="Chargement du point de vente…" /></main>
      </div>
    );
  }
  if (loadError) {
    return (
      <div>
        <Topbar title="Ventes (POS)" />
        <main><ErrorState title="Impossible de charger le point de vente" message={loadError} onRetry={loadBase} /></main>
      </div>
    );
  }

  return (
    <div>
      <Topbar title="Ventes (POS)" />
      <main className="grid gap-5 p-6 lg:grid-cols-[1fr_360px]">
        {/* Product picker */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <select className="input w-52" value={locId} onChange={(e) => changeLocation(e.target.value)}>
              {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
            <input className="input flex-1" placeholder="Rechercher un produit…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>

          {/* Barcode scanner field */}
          <div className="card flex flex-wrap items-center gap-3 p-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-ink text-white">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5"><path d="M3 5v14M7 5v14M11 5v14M15 5v14M19 5v14M21 5v14" /></svg>
            </span>
            <input
              ref={scanRef}
              className="input flex-1 font-mono"
              placeholder="Scannez un code-barres (ou tapez-le puis Entrée)…"
              value={scan}
              onChange={(e) => setScan(e.target.value)}
              onKeyDown={onScan}
              autoFocus
            />
            {scanMsg && <span className={`text-xs font-medium ${scanMsg.startsWith("✓") ? "text-jade" : "text-brick"}`}>{scanMsg}</span>}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {sellable.map((v) => (
              <button key={v.variant_id} onClick={() => add(v)} disabled={inCart(v.variant_id) >= (v.available ?? 0)}
                className="card p-3 text-left transition-colors hover:border-jade disabled:opacity-50">
                <div className="mb-2 flex h-20 w-full items-center justify-center rounded-md bg-mist text-slate2/40">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-6 w-6"><path d="M3 5h18v14H3zM3 15l5-5 4 4 3-3 6 6" /></svg>
                </div>
                <p className="line-clamp-2 text-sm font-medium text-ink">{label(v)}</p>
                {v.barcode && <p className="font-mono text-[10px] text-slate2/40">{v.barcode}</p>}
                <div className="mt-1 flex items-center justify-between">
                  <span className="text-sm font-semibold text-jade">{fmtDA(v.price)}</span>
                  <span className="text-[11px] text-slate2/50">stock {v.available ?? 0}</span>
                </div>
              </button>
            ))}
            {sellable.length === 0 && <p className="col-span-full py-10 text-center text-sm text-slate2/50">Aucun produit vendable à cet emplacement. Ajoutez du stock (module Stock).</p>}
          </div>
        </div>

        {/* Cart / checkout */}
        <aside className="card flex h-fit flex-col p-5 lg:sticky lg:top-24">
          <h2 className="font-display text-base font-semibold text-ink">Panier</h2>
          {cart.length === 0 ? (
            <p className="mt-6 mb-6 text-center text-sm text-slate2/50">Scannez ou ajoutez des produits pour encaisser.</p>
          ) : (
            <ul className="mt-3 divide-y divide-mist/70">
              {cart.map((c) => (
                <li key={c.variant_id} className="flex items-center gap-2 py-2.5 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-ink">{c.name}</p>
                    <p className="text-xs text-slate2/50">{fmtDA(c.unit_price)}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button onClick={() => setQty(c.variant_id, -1)} className="flex h-6 w-6 items-center justify-center rounded border border-mist text-slate2/70 hover:border-jade">−</button>
                    <span className="w-6 text-center tabular-nums">{c.qty}</span>
                    <button onClick={() => setQty(c.variant_id, +1)} disabled={c.qty >= c.avail} className="flex h-6 w-6 items-center justify-center rounded border border-mist text-slate2/70 hover:border-jade disabled:opacity-40">+</button>
                  </div>
                  <span className="w-20 text-right font-medium tabular-nums">{fmtDA(c.qty * c.unit_price)}</span>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-3 flex items-center justify-between border-t border-mist pt-3">
            <span className="text-sm text-slate2/70">Total ({count})</span>
            <span className="font-display text-xl font-bold text-ink">{fmtDA(total)}</span>
          </div>
          <div className="mt-3 flex gap-2">
            {["Espèces", "Carte"].map((p) => (
              <button key={p} onClick={() => setPayment(p)} className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium ${payment === p ? "border-jade bg-jade-soft/50 text-ink" : "border-mist text-slate2/70"}`}>{p}</button>
            ))}
          </div>
          <button className="btn-primary mt-3 w-full" disabled={!cart.length || busy} onClick={checkout}>{busy ? "Encaissement…" : `Encaisser ${total ? fmtDA(total) : ""}`}</button>

          {receipt && (
            <div className="mt-4 rounded-lg bg-jade-soft px-4 py-3 text-sm text-jade">
              Vente <strong>{receipt.code}</strong> encaissée · {fmtDA(receipt.total)} · {receipt.payment} ✓
            </div>
          )}
        </aside>

        {/* Recent sales */}
        <section className="card overflow-x-auto lg:col-span-2">
          <div className="border-b border-mist px-5 py-4">
            <h2 className="font-display text-base font-semibold text-ink">Ventes récentes</h2>
            <p className="mt-0.5 text-xs text-slate2/60">Chaque vente décrémente le stock (mouvement de sortie).</p>
          </div>
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-mist text-left text-xs uppercase tracking-wide text-slate2/50">
                <th className="px-5 py-3 font-medium">Vente</th>
                <th className="px-3 py-3 font-medium">Articles</th>
                <th className="px-3 py-3 font-medium">Paiement</th>
                <th className="px-3 py-3 font-medium">Total</th>
                <th className="px-5 py-3 text-right font-medium">Quand</th>
              </tr>
            </thead>
            <tbody>
              {sales.map((s) => (
                <tr key={s.id} className="border-b border-mist/60 last:border-0 hover:bg-paper">
                  <td className="px-5 py-3.5 font-medium text-ink">{s.code}</td>
                  <td className="px-3 py-3.5 text-slate2/70">{(s.lines || []).reduce((a, l) => a + l.qty, 0)} article(s)</td>
                  <td className="px-3 py-3.5">{s.payment}</td>
                  <td className="px-3 py-3.5 font-medium">{fmtDA(s.total)}</td>
                  <td className="px-5 py-3.5 text-right text-xs text-slate2/50">{s.created_at?.slice(0, 16).replace("T", " ")}</td>
                </tr>
              ))}
              {sales.length === 0 && (
                <tr><td colSpan={5} className="px-5 py-10 text-center text-sm text-slate2/50">Aucune vente encore.</td></tr>
              )}
            </tbody>
          </table>
        </section>
      </main>
    </div>
  );
}

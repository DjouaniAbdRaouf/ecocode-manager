"use client";
import { useState } from "react";
import Topbar from "@/components/Topbar";
import { fmtDA } from "@/lib/mock";
import { useActiveStore, recordSale } from "@/lib/store";
import { allVariants, variantLabel, stockRows } from "@/lib/inventory";

export default function PosPage() {
  const store = useActiveStore();
  const { inventory, products } = store;
  const [locId, setLocId] = useState(inventory.locations[0]?.id);
  const [cart, setCart] = useState([]);
  const [payment, setPayment] = useState("Espèces");
  const [receipt, setReceipt] = useState(null);
  const [q, setQ] = useState("");

  const variants = allVariants(products);
  // available per variant at the selected location
  const availByV = {};
  stockRows(inventory, products).filter((r) => r.locationId === Number(locId)).forEach((r) => { availByV[r.variantId] = r.available; });

  let sellable = variants.filter((v) => v.active && (availByV[v.id] ?? 0) > 0);
  if (q) sellable = sellable.filter((v) => (variantLabel(v) + " " + v.sku).toLowerCase().includes(q.toLowerCase()));

  const inCart = (id) => cart.find((c) => c.variantId === id)?.qty || 0;
  function add(v) {
    const avail = availByV[v.id] ?? 0;
    setCart((c) => {
      const ex = c.find((x) => x.variantId === v.id);
      if (ex) return ex.qty >= avail ? c : c.map((x) => (x.variantId === v.id ? { ...x, qty: x.qty + 1 } : x));
      return [...c, { variantId: v.id, name: variantLabel(v), unitPrice: v.basePrice, qty: 1, avail }];
    });
  }
  const setQty = (id, d) => setCart((c) => c.flatMap((x) => {
    if (x.variantId !== id) return [x];
    const qty = Math.max(0, Math.min(x.avail, x.qty + d));
    return qty === 0 ? [] : [{ ...x, qty }];
  }));

  const total = cart.reduce((a, c) => a + c.qty * c.unitPrice, 0);
  const count = cart.reduce((a, c) => a + c.qty, 0);

  function checkout() {
    const sale = recordSale({ locationId: locId, lines: cart.map((c) => ({ variantId: c.variantId, qty: c.qty, unitPrice: c.unitPrice })), payment });
    setReceipt(sale);
    setCart([]);
  }

  return (
    <div>
      <Topbar title="Ventes (POS)" />
      <main className="grid gap-5 p-6 lg:grid-cols-[1fr_360px]">
        {/* Product picker */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <select className="input w-52" value={locId} onChange={(e) => { setLocId(e.target.value); setCart([]); }}>
              {inventory.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
            <input className="input flex-1" placeholder="Rechercher un produit…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {sellable.map((v) => (
              <button key={v.id} onClick={() => add(v)} disabled={inCart(v.id) >= (availByV[v.id] ?? 0)}
                className="card p-3 text-left transition-colors hover:border-jade disabled:opacity-50">
                {v.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={v.image} alt="" className="mb-2 h-20 w-full rounded-md border border-mist object-cover" />
                ) : (
                  <div className="mb-2 flex h-20 w-full items-center justify-center rounded-md bg-mist text-slate2/40">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-6 w-6"><path d="M3 5h18v14H3zM3 15l5-5 4 4 3-3 6 6" /></svg>
                  </div>
                )}
                <p className="line-clamp-2 text-sm font-medium text-ink">{variantLabel(v)}</p>
                <div className="mt-1 flex items-center justify-between">
                  <span className="text-sm font-semibold text-jade">{fmtDA(v.basePrice)}</span>
                  <span className="text-[11px] text-slate2/50">stock {availByV[v.id] ?? 0}</span>
                </div>
              </button>
            ))}
            {sellable.length === 0 && <p className="col-span-full py-10 text-center text-sm text-slate2/50">Aucun produit vendable à cet emplacement.</p>}
          </div>
        </div>

        {/* Cart / checkout */}
        <aside className="card flex h-fit flex-col p-5 lg:sticky lg:top-24">
          <h2 className="font-display text-base font-semibold text-ink">Panier</h2>
          {cart.length === 0 ? (
            <p className="mt-6 mb-6 text-center text-sm text-slate2/50">Ajoutez des produits pour encaisser.</p>
          ) : (
            <ul className="mt-3 divide-y divide-mist/70">
              {cart.map((c) => (
                <li key={c.variantId} className="flex items-center gap-2 py-2.5 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-ink">{c.name}</p>
                    <p className="text-xs text-slate2/50">{fmtDA(c.unitPrice)}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button onClick={() => setQty(c.variantId, -1)} className="flex h-6 w-6 items-center justify-center rounded border border-mist text-slate2/70 hover:border-jade">−</button>
                    <span className="w-6 text-center tabular-nums">{c.qty}</span>
                    <button onClick={() => setQty(c.variantId, +1)} disabled={c.qty >= c.avail} className="flex h-6 w-6 items-center justify-center rounded border border-mist text-slate2/70 hover:border-jade disabled:opacity-40">+</button>
                  </div>
                  <span className="w-20 text-right font-medium tabular-nums">{fmtDA(c.qty * c.unitPrice)}</span>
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
          <button className="btn-primary mt-3 w-full" disabled={!cart.length} onClick={checkout}>Encaisser {total ? fmtDA(total) : ""}</button>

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
              {(inventory.sales || []).map((s) => (
                <tr key={s.id} className="border-b border-mist/60 last:border-0 hover:bg-paper">
                  <td className="px-5 py-3.5 font-medium text-ink">{s.code}</td>
                  <td className="px-3 py-3.5 text-slate2/70">{s.lines.reduce((a, l) => a + l.qty, 0)} article(s)</td>
                  <td className="px-3 py-3.5">{s.payment}</td>
                  <td className="px-3 py-3.5 font-medium">{fmtDA(s.total)}</td>
                  <td className="px-5 py-3.5 text-right text-xs text-slate2/50">{s.at}</td>
                </tr>
              ))}
              {(!inventory.sales || inventory.sales.length === 0) && (
                <tr><td colSpan={5} className="px-5 py-10 text-center text-sm text-slate2/50">Aucune vente encore.</td></tr>
              )}
            </tbody>
          </table>
        </section>
      </main>
    </div>
  );
}

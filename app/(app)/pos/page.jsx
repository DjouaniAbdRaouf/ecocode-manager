"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Topbar from "@/components/Topbar";
import Modal from "@/components/Modal";
import Loading from "@/components/Loading";
import ErrorState from "@/components/ErrorState";
import { client } from "@/lib/client";
import { fmtDA } from "@/lib/format";

const label = (v) => v.product_name + (v.variant_name ? ` · ${v.variant_name}` : "");

export default function PosPage() {
  const router = useRouter();
  const [locations, setLocations] = useState([]);
  const [locId, setLocId] = useState("");
  const [catalog, setCatalog] = useState([]);
  const [sales, setSales] = useState([]);
  const [heldSales, setHeldSales] = useState([]);
  const [session, setSession] = useState(null); // open register session at this location, or null
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [cart, setCart] = useState([]);
  const [cartDiscount, setCartDiscount] = useState(0);
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [payMethod, setPayMethod] = useState("cash"); // cash | card | mixed
  const [tendered, setTendered] = useState("");
  const [mixedCash, setMixedCash] = useState("");
  const [mixedCard, setMixedCard] = useState("");
  const [resumingId, setResumingId] = useState(null); // held sale being finalized

  const [receipt, setReceipt] = useState(null);
  const [q, setQ] = useState("");
  const [scan, setScan] = useState("");
  const [scanMsg, setScanMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [payErr, setPayErr] = useState("");
  const [onlyInStock, setOnlyInStock] = useState(false);
  const scanRef = useRef(null);

  // Quick "Add stock" modal — opens when tapping an out-of-stock product.
  const [stockTarget, setStockTarget] = useState(null);
  const [stockQty, setStockQty] = useState(10);
  const [stockBusy, setStockBusy] = useState(false);
  const [stockErr, setStockErr] = useState("");

  // Custom / free-text item modal
  const [customOpen, setCustomOpen] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customPrice, setCustomPrice] = useState("");
  const [customQty, setCustomQty] = useState(1);

  // Register open/close
  const [openRegOpen, setOpenRegOpen] = useState(false);
  const [openFloat, setOpenFloat] = useState(0);
  const [openedBy, setOpenedBy] = useState("");
  const [regBusy, setRegBusy] = useState(false);
  const [regErr, setRegErr] = useState("");
  const [closeRegOpen, setCloseRegOpen] = useState(false);
  const [closingCount, setClosingCount] = useState("");
  const [closedReport, setClosedReport] = useState(null);

  // Refund modal
  const [refundTarget, setRefundTarget] = useState(null); // sale being refunded
  const [refundQtys, setRefundQtys] = useState({}); // { saleLineId: qty }
  const [refundReason, setRefundReason] = useState("");
  const [refundBusy, setRefundBusy] = useState(false);
  const [refundErr, setRefundErr] = useState("");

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
    const [catRes, salesRes, heldRes, sessRes] = await Promise.all([
      client.inventory.posCatalog(loc ? { location: loc } : {}),
      client.inventory.sales(),
      client.inventory.sales({ status: "held" }),
      loc ? client.inventory.currentRegisterSession({ location: loc }) : Promise.resolve(null),
    ]);
    setCatalog(catRes.results ?? catRes);
    setSales((salesRes.results ?? salesRes).filter((s) => s.status !== "held"));
    setHeldSales(heldRes.results ?? heldRes);
    // Only treat it as an open session if it's a real one (has an id) — a 204
    // gives null; any other empty shape shouldn't count as "register open".
    setSession(sessRes?.id ? sessRes : null);
  }

  useEffect(() => { loadBase(); }, []);
  useEffect(() => { scanRef.current?.focus(); }, [catalog, receipt]);

  async function changeLocation(v) {
    setLocId(v);
    resetCart();
    try { await loadForLocation(v); } catch (e) { setScanMsg(e?.message || "Erreur"); }
  }

  function resetCart() {
    setCart([]);
    setCartDiscount(0);
    setCustomerPhone(""); setCustomerName("");
    setPayMethod("cash"); setTendered(""); setMixedCash(""); setMixedCard("");
    setResumingId(null);
    setReceipt(null);
    setPayErr("");
  }

  function add(v) {
    const avail = v.available ?? 0;
    if (avail <= 0) {
      setStockTarget({ variant_id: v.variant_id, name: label(v) });
      setStockQty(10);
      setStockErr("");
      return;
    }
    setCart((c) => {
      const ex = c.find((x) => x.variant_id === v.variant_id);
      if (ex) return ex.qty >= avail ? c : c.map((x) => (x.variant_id === v.variant_id ? { ...x, qty: x.qty + 1 } : x));
      return [...c, { variant_id: v.variant_id, name: label(v), unit_price: Number(v.price), qty: 1, avail, discount: 0 }];
    });
  }

  function addCustomItem() {
    if (!customName.trim() || !customPrice || Number(customPrice) <= 0) return;
    setCart((c) => [...c, {
      variant_id: null, name: customName.trim(), unit_price: Number(customPrice),
      qty: Number(customQty) || 1, avail: Infinity, discount: 0, custom: true,
    }]);
    setCustomOpen(false);
    setCustomName(""); setCustomPrice(""); setCustomQty(1);
  }

  function onScan(e) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const code = scan.trim();
    if (!code) return;
    const hit = catalog.find((v) => v.barcode && String(v.barcode) === code);
    if (hit) { add(hit); setScanMsg(`✓ ${label(hit)}`); }
    else setScanMsg(`Code-barres inconnu : ${code}`);
    setScan("");
  }

  const cartKey = (c) => c.variant_id ?? c.name;
  const setQty = (key, d) => setCart((c) => c.flatMap((x) => {
    if (cartKey(x) !== key) return [x];
    const max = x.avail === Infinity ? 999 : x.avail;
    const qty = Math.max(0, Math.min(max, x.qty + d));
    return qty === 0 ? [] : [{ ...x, qty }];
  }));
  const setLineDiscount = (key, val) => setCart((c) => c.map((x) => (cartKey(x) === key ? { ...x, discount: Math.max(0, Number(val) || 0) } : x)));
  const removeLine = (key) => setCart((c) => c.filter((x) => cartKey(x) !== key));

  const subtotal = cart.reduce((a, c) => a + c.qty * c.unit_price, 0);
  const lineDiscounts = cart.reduce((a, c) => a + (c.discount || 0), 0);
  const total = Math.max(0, subtotal - lineDiscounts - (Number(cartDiscount) || 0));
  const count = cart.reduce((a, c) => a + c.qty, 0);
  const changeDue = payMethod === "cash" && tendered ? Math.max(0, Number(tendered) - total) : 0;

  let sellable = catalog;
  if (onlyInStock) sellable = sellable.filter((v) => (v.available ?? 0) > 0);
  if (q) sellable = sellable.filter((v) => (label(v) + " " + v.sku + " " + (v.barcode || "")).toLowerCase().includes(q.toLowerCase()));
  const inStockCount = catalog.filter((v) => (v.available ?? 0) > 0).length;
  const outOfStockCount = catalog.length - inStockCount;

  async function quickAddStock() {
    if (!stockTarget) return;
    setStockBusy(true);
    setStockErr("");
    try {
      await client.inventory.adjust({ variant: stockTarget.variant_id, location: Number(locId), qty: stockQty, reason: "ajout_pos" });
      setStockTarget(null);
      await loadForLocation(locId);
    } catch (e) {
      const body = e?.body;
      setStockErr((body && (body.detail || Object.values(body)[0]?.[0])) || e?.message || "Impossible d'ajouter le stock.");
    } finally {
      setStockBusy(false);
    }
  }

  function holdSale() {
    if (!cart.length) return;
    setBusy(true);
    client.inventory.recordSale({
      location: Number(locId), status: "held",
      lines: cart.map((c) => ({ variant: c.variant_id, name: c.custom ? c.name : undefined, qty: c.qty, unit_price: c.unit_price, discount: c.discount || 0 })),
    }).then(() => { resetCart(); return loadForLocation(locId); })
      .catch((e) => alert(e?.message || "Mise en attente impossible."))
      .finally(() => setBusy(false));
  }

  function resumeHeld(sale) {
    setCart(sale.lines.map((l) => ({
      variant_id: l.variant, name: l.variant_name, unit_price: Number(l.unit_price),
      qty: l.qty, avail: l.variant ? 9999 : Infinity, discount: Number(l.discount || 0), custom: !l.variant,
    })));
    setCartDiscount(Number(sale.discount_total || 0));
    setResumingId(sale.id);
    setReceipt(null);
    setPayErr("");
  }

  async function discardHeld(id) {
    if (!confirm("Supprimer cette vente en attente ?")) return;
    try { await client.inventory.discardSale(id); await loadForLocation(locId); }
    catch (e) { alert(e?.message || "Suppression impossible."); }
  }

  function buildPaymentPayload() {
    const payload = { payment: payMethod };
    if (payMethod === "mixed") {
      payload.cash_amount = Number(mixedCash) || 0;
      payload.card_amount = Number(mixedCard) || 0;
    }
    if (payMethod === "cash" && tendered) payload.amount_tendered = Number(tendered);
    return payload;
  }

  async function checkout() {
    if (!cart.length && !resumingId) return;
    setPayErr("");
    setBusy(true);
    try {
      let sale;
      const payment = buildPaymentPayload();
      if (resumingId) {
        sale = await client.inventory.completeSale(resumingId, payment);
      } else {
        sale = await client.inventory.recordSale({
          location: Number(locId), session: session?.id,
          lines: cart.map((c) => ({ variant: c.variant_id, name: c.custom ? c.name : undefined, qty: c.qty, unit_price: c.unit_price, discount: c.discount || 0 })),
          discount_total: Number(cartDiscount) || 0,
          customer_phone: customerPhone || undefined, customer_name: customerName || undefined,
          ...payment,
        });
      }
      setReceipt(sale);
      resetCartKeepReceipt();
      await loadForLocation(locId);
    } catch (e) {
      const body = e?.body;
      setPayErr((body && (body.detail || Object.values(body)[0]?.[0])) || e?.message || "Encaissement impossible.");
    } finally {
      setBusy(false);
    }
  }

  function resetCartKeepReceipt() {
    setCart([]); setCartDiscount(0); setCustomerPhone(""); setCustomerName("");
    setPayMethod("cash"); setTendered(""); setMixedCash(""); setMixedCard(""); setResumingId(null);
  }

  function printReceipt() {
    window.print();
  }

  // ---- Register (cash drawer) -------------------------------------------
  async function openRegister() {
    setRegBusy(true); setRegErr("");
    try {
      const s = await client.inventory.openRegisterSession({ location: Number(locId), opening_float: Number(openFloat) || 0, opened_by: openedBy });
      setSession(s);
      setOpenRegOpen(false);
      setOpenFloat(0); setOpenedBy("");
    } catch (e) {
      setRegErr(e?.message || "Impossible d'ouvrir la caisse.");
    } finally {
      setRegBusy(false);
    }
  }

  async function closeRegister() {
    if (!session) return;
    setRegBusy(true); setRegErr("");
    try {
      const s = await client.inventory.closeRegisterSession(session.id, { closing_count: Number(closingCount) || 0 });
      setClosedReport(s);
      setSession(null);
      setClosingCount("");
    } catch (e) {
      setRegErr(e?.message || "Impossible de clôturer la caisse.");
    } finally {
      setRegBusy(false);
    }
  }

  // ---- Refunds -------------------------------------------------------------
  function openRefund(sale) {
    setRefundTarget(sale);
    setRefundQtys(Object.fromEntries(sale.lines.filter((l) => l.refundable_qty > 0).map((l) => [l.id, 0])));
    setRefundReason("");
    setRefundErr("");
  }

  async function submitRefund() {
    if (!refundTarget) return;
    const lines = Object.entries(refundQtys).filter(([, qty]) => qty > 0).map(([sale_line, qty]) => ({ sale_line: Number(sale_line), qty }));
    if (!lines.length) { setRefundErr("Indiquez au moins une quantité à rembourser."); return; }
    setRefundBusy(true); setRefundErr("");
    try {
      await client.inventory.refundSale(refundTarget.id, { lines, reason: refundReason });
      setRefundTarget(null);
      await loadForLocation(locId);
    } catch (e) {
      const body = e?.body;
      setRefundErr((body && (body.detail || Object.values(body)[0]?.[0])) || e?.message || "Remboursement impossible.");
    } finally {
      setRefundBusy(false);
    }
  }

  if (loading) {
    return (<div><Topbar title="Ventes (POS)" /><main><Loading label="Chargement du point de vente…" /></main></div>);
  }
  if (loadError) {
    return (<div><Topbar title="Ventes (POS)" /><main><ErrorState title="Impossible de charger le point de vente" message={loadError} onRetry={loadBase} /></main></div>);
  }
  if (catalog.length === 0) {
    return (
      <div>
        <Topbar title="Ventes (POS)" />
        <main>
          <ErrorState title="Aucun produit à vendre" message="Ajoutez d'abord des produits dans le catalogue (page Produits)." onRetry={loadBase} />
          <div className="flex justify-center"><button className="btn-primary" onClick={() => router.push("/products")}>→ Aller aux Produits</button></div>
        </main>
      </div>
    );
  }

  return (
    <div>
      <div className="print:hidden">
        <Topbar title="Ventes (POS)" />
      </div>
      <main className="grid gap-5 p-6 print:hidden lg:grid-cols-[1fr_380px]">
        {/* Register bar */}
        <div className="lg:col-span-2">
          <div className={`card flex flex-wrap items-center justify-between gap-3 p-4 ${session ? "border-jade/40 bg-jade-soft/20" : "border-amber/40 bg-amber-soft/30"}`}>
            <div className="flex items-center gap-3">
              <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${session ? "bg-jade text-white" : "bg-amber text-white"}`}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5"><path d="M3 10h18M5 10V6a2 2 0 012-2h10a2 2 0 012 2v4m-14 0v8a2 2 0 002 2h10a2 2 0 002-2v-8" /></svg>
              </span>
              {session ? (
                <div className="text-sm">
                  <p className="font-medium text-ink">Caisse ouverte {session.opened_by ? `· ${session.opened_by}` : ""}</p>
                  <p className="text-xs text-slate2/60">Fond de caisse {fmtDA(session.opening_float)} · depuis {session.opened_at?.slice(11, 16)}</p>
                </div>
              ) : (
                <div className="text-sm">
                  <p className="font-medium text-ink">Caisse fermée</p>
                  <p className="text-xs text-slate2/60">Ouvrez la caisse avant d'encaisser (fond de caisse initial).</p>
                </div>
              )}
            </div>
            {session ? (
              <button className="btn-ghost" onClick={() => setCloseRegOpen(true)}>Clôturer la caisse</button>
            ) : (
              <button className="btn-primary" onClick={() => setOpenRegOpen(true)}>Ouvrir la caisse</button>
            )}
          </div>
        </div>

        {/* Product picker */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <select className="input w-52" value={locId} onChange={(e) => changeLocation(e.target.value)}>
              {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
            <input className="input flex-1" placeholder="Rechercher un produit…" value={q} onChange={(e) => setQ(e.target.value)} />
            <label className="flex items-center gap-2 text-xs text-slate2/60">
              <input type="checkbox" checked={onlyInStock} onChange={(e) => setOnlyInStock(e.target.checked)} />
              En stock seulement
            </label>
          </div>

          <div className="card flex flex-wrap items-center gap-3 p-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-ink text-white">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5"><path d="M3 5v14M7 5v14M11 5v14M15 5v14M19 5v14M21 5v14" /></svg>
            </span>
            <input ref={scanRef} className="input flex-1 font-mono" placeholder="Scannez un code-barres (ou tapez-le puis Entrée)…"
              value={scan} onChange={(e) => setScan(e.target.value)} onKeyDown={onScan} autoFocus />
            {scanMsg && <span className={`text-xs font-medium ${scanMsg.startsWith("✓") ? "text-jade" : "text-brick"}`}>{scanMsg}</span>}
            <button className="btn-ghost text-sm" onClick={() => setCustomOpen(true)}>+ Article libre</button>
          </div>

          {outOfStockCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-soft px-4 py-2 text-xs text-amber">
              <span>{inStockCount} en stock · {outOfStockCount} rupture(s) — cliquez un produit en rupture pour ajouter du stock.</span>
            </div>
          )}

          {heldSales.length > 0 && (
            <div className="card p-3">
              <p className="mb-2 px-1 text-xs font-medium uppercase tracking-wide text-slate2/50">Ventes en attente ({heldSales.length})</p>
              <div className="flex flex-wrap gap-2">
                {heldSales.map((s) => (
                  <div key={s.id} className="flex items-center gap-2 rounded-lg border border-mist px-3 py-1.5 text-sm">
                    <button onClick={() => resumeHeld(s)} className="font-medium text-jade hover:underline">{s.code} · {fmtDA(s.total)}</button>
                    <button onClick={() => discardHeld(s.id)} className="text-slate2/40 hover:text-brick" aria-label="Supprimer">✕</button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {sellable.map((v) => {
              const avail = v.available ?? 0;
              const out = avail <= 0;
              return (
                <button key={v.variant_id} onClick={() => add(v)}
                  className={`card p-3 text-left transition-colors hover:border-jade ${out ? "opacity-60" : ""}`}
                  title={out ? "Rupture — cliquez pour ajouter du stock" : "Ajouter au panier"}>
                  <div className="mb-2 flex h-20 w-full items-center justify-center rounded-md bg-mist text-slate2/40">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-6 w-6"><path d="M3 5h18v14H3zM3 15l5-5 4 4 3-3 6 6" /></svg>
                  </div>
                  <p className="line-clamp-2 text-sm font-medium text-ink">{label(v)}</p>
                  {v.barcode && <p className="font-mono text-[10px] text-slate2/40">{v.barcode}</p>}
                  <div className="mt-1 flex items-center justify-between">
                    <span className="text-sm font-semibold text-jade">{fmtDA(v.price)}</span>
                    <span className={`text-[11px] ${out ? "font-semibold text-brick" : "text-slate2/50"}`}>{out ? "Rupture" : `stock ${avail}`}</span>
                  </div>
                </button>
              );
            })}
            {sellable.length === 0 && (
              <p className="col-span-full py-10 text-center text-sm text-slate2/50">
                Aucun produit ne correspond. {onlyInStock ? "Désactivez « En stock seulement » pour tout voir." : "Ajoutez-en depuis la page Produits."}
              </p>
            )}
          </div>
        </div>

        {/* Cart / checkout */}
        <aside className="card flex h-fit flex-col p-5 lg:sticky lg:top-24">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-ink">Panier</h2>
            {resumingId && <span className="rounded-full bg-amber-soft px-2 py-0.5 text-[11px] font-medium text-amber">Reprise vente en attente</span>}
          </div>

          {cart.length === 0 ? (
            <p className="mt-6 mb-6 text-center text-sm text-slate2/50">Scannez ou ajoutez des produits pour encaisser.</p>
          ) : (
            <ul className="mt-3 divide-y divide-mist/70">
              {cart.map((c) => {
                const key = cartKey(c);
                return (
                  <li key={key} className="py-2.5 text-sm">
                    <div className="flex items-center gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-ink">{c.name}{c.custom && <span className="ml-1.5 text-[10px] text-slate2/40">libre</span>}</p>
                        <p className="text-xs text-slate2/50">{fmtDA(c.unit_price)}</p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button onClick={() => setQty(key, -1)} className="flex h-6 w-6 items-center justify-center rounded border border-mist text-slate2/70 hover:border-jade">−</button>
                        <span className="w-6 text-center tabular-nums">{c.qty}</span>
                        <button onClick={() => setQty(key, +1)} disabled={c.qty >= c.avail} className="flex h-6 w-6 items-center justify-center rounded border border-mist text-slate2/70 hover:border-jade disabled:opacity-40">+</button>
                      </div>
                      <span className="w-20 text-right font-medium tabular-nums">{fmtDA(c.qty * c.unit_price - c.discount)}</span>
                      <button onClick={() => removeLine(key)} className="text-slate2/30 hover:text-brick" aria-label="Retirer">✕</button>
                    </div>
                    <div className="mt-1 flex items-center justify-end gap-1.5 text-xs text-slate2/50">
                      <span>Remise</span>
                      <input type="number" min="0" value={c.discount || ""} onChange={(e) => setLineDiscount(key, e.target.value)}
                        placeholder="0" className="w-16 rounded border border-mist px-1.5 py-0.5 text-right text-xs" />
                      <span>DA</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {/* Customer (optional) */}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <input className="input text-sm" placeholder="Téléphone client" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} />
            <input className="input text-sm" placeholder="Nom (optionnel)" value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
          </div>

          <div className="mt-3 space-y-1.5 border-t border-mist pt-3 text-sm">
            <div className="flex items-center justify-between text-slate2/60"><span>Sous-total</span><span>{fmtDA(subtotal)}</span></div>
            <div className="flex items-center justify-between text-slate2/60">
              <span>Remise panier</span>
              <input type="number" min="0" value={cartDiscount || ""} onChange={(e) => setCartDiscount(Math.max(0, Number(e.target.value) || 0))}
                placeholder="0" className="w-20 rounded border border-mist px-1.5 py-0.5 text-right text-xs" />
            </div>
          </div>
          <div className="mt-2 flex items-center justify-between border-t border-mist pt-3">
            <span className="text-sm text-slate2/70">Total ({count})</span>
            <span className="font-display text-xl font-bold text-ink">{fmtDA(total)}</span>
          </div>

          {/* Payment method */}
          <div className="mt-3 flex gap-2">
            {[["cash", "Espèces"], ["card", "Carte"], ["mixed", "Mixte"]].map(([k, l]) => (
              <button key={k} onClick={() => setPayMethod(k)} className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium ${payMethod === k ? "border-jade bg-jade-soft/50 text-ink" : "border-mist text-slate2/70"}`}>{l}</button>
            ))}
          </div>

          {payMethod === "cash" && (
            <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
              <label className="col-span-2 flex items-center justify-between gap-2">
                <span className="text-xs text-slate2/60">Montant reçu</span>
                <input type="number" min="0" className="input w-32 text-right" value={tendered} onChange={(e) => setTendered(e.target.value)} placeholder={fmtDA(total)} />
              </label>
              {tendered && (
                <p className="col-span-2 text-right text-sm">
                  Monnaie à rendre : <span className="font-semibold text-jade">{fmtDA(changeDue)}</span>
                </p>
              )}
            </div>
          )}
          {payMethod === "mixed" && (
            <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
              <label className="flex flex-col gap-1"><span className="text-xs text-slate2/60">Espèces</span><input type="number" min="0" className="input" value={mixedCash} onChange={(e) => setMixedCash(e.target.value)} /></label>
              <label className="flex flex-col gap-1"><span className="text-xs text-slate2/60">Carte</span><input type="number" min="0" className="input" value={mixedCard} onChange={(e) => setMixedCard(e.target.value)} /></label>
              <p className="col-span-2 text-right text-xs text-slate2/50">Somme : {fmtDA(Number(mixedCash || 0) + Number(mixedCard || 0))} / {fmtDA(total)}</p>
            </div>
          )}

          {payErr && <p className="mt-2 text-xs text-brick">{payErr}</p>}

          <div className="mt-3 flex gap-2">
            {!resumingId && (
              <button className="btn-ghost" disabled={!cart.length || busy} onClick={holdSale}>Mettre en attente</button>
            )}
            <button className="btn-primary flex-1" disabled={(!cart.length && !resumingId) || busy} onClick={checkout}>
              {busy ? "Encaissement…" : `Encaisser ${total ? fmtDA(total) : ""}`}
            </button>
          </div>

          {receipt && (
            <div className="mt-4 rounded-lg bg-jade-soft px-4 py-3 text-sm text-jade">
              <p>Vente <strong>{receipt.code}</strong> encaissée · {fmtDA(receipt.total)} ✓</p>
              <button onClick={printReceipt} className="mt-2 text-xs font-medium underline">Imprimer le reçu</button>
            </div>
          )}
        </aside>

        {/* Recent sales */}
        <section className="card overflow-x-auto lg:col-span-2">
          <div className="border-b border-mist px-5 py-4">
            <h2 className="font-display text-base font-semibold text-ink">Ventes récentes</h2>
            <p className="mt-0.5 text-xs text-slate2/60">Chaque vente décrémente le stock. Cliquez « Rembourser » pour un retour partiel ou total.</p>
          </div>
          <table className="w-full min-w-[680px] text-sm">
            <thead>
              <tr className="border-b border-mist text-left text-xs uppercase tracking-wide text-slate2/50">
                <th className="px-5 py-3 font-medium">Vente</th>
                <th className="px-3 py-3 font-medium">Articles</th>
                <th className="px-3 py-3 font-medium">Paiement</th>
                <th className="px-3 py-3 font-medium">Total</th>
                <th className="px-3 py-3 font-medium">Statut</th>
                <th className="px-5 py-3 text-right font-medium">Quand</th>
              </tr>
            </thead>
            <tbody>
              {sales.map((s) => {
                const refundable = s.status === "completed" || s.status === "partial_refund";
                return (
                  <tr key={s.id} className="border-b border-mist/60 last:border-0 hover:bg-paper">
                    <td className="px-5 py-3.5 font-medium text-ink">{s.code}</td>
                    <td className="px-3 py-3.5 text-slate2/70">{(s.lines || []).reduce((a, l) => a + l.qty, 0)} article(s)</td>
                    <td className="px-3 py-3.5 capitalize">{s.payment}</td>
                    <td className="px-3 py-3.5 font-medium">{fmtDA(s.total)}</td>
                    <td className="px-3 py-3.5">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        s.status === "refunded" ? "bg-brick-soft text-brick" :
                        s.status === "partial_refund" ? "bg-amber-soft text-amber" : "bg-jade-soft text-jade"
                      }`}>{{ completed: "Encaissée", refunded: "Remboursée", partial_refund: "Remb. partiel", voided: "Annulée" }[s.status] || s.status}</span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-3">
                        <span className="text-xs text-slate2/50">{s.created_at?.slice(0, 16).replace("T", " ")}</span>
                        {refundable && <button onClick={() => openRefund(s)} className="text-xs font-medium text-brick hover:underline">Rembourser</button>}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {sales.length === 0 && (
                <tr><td colSpan={6} className="px-5 py-10 text-center text-sm text-slate2/50">Aucune vente encore.</td></tr>
              )}
            </tbody>
          </table>
        </section>
      </main>

      {/* Printable receipt (screen-hidden, print-only) */}
      {receipt && (
        <div className="hidden print:block print:p-6">
          <h1 className="text-center text-lg font-bold">Reçu de vente</h1>
          <p className="text-center text-sm">{receipt.code} · {receipt.created_at?.slice(0, 16).replace("T", " ")}</p>
          <hr className="my-3" />
          <table className="w-full text-sm">
            <tbody>
              {(receipt.lines || []).map((l) => (
                <tr key={l.id}>
                  <td>{l.qty}× {l.variant_name}</td>
                  <td className="text-right">{fmtDA(l.line_total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <hr className="my-3" />
          <div className="flex justify-between text-sm"><span>Sous-total</span><span>{fmtDA(receipt.subtotal)}</span></div>
          {Number(receipt.discount_total) > 0 && <div className="flex justify-between text-sm"><span>Remise</span><span>-{fmtDA(receipt.discount_total)}</span></div>}
          <div className="flex justify-between text-base font-bold"><span>Total</span><span>{fmtDA(receipt.total)}</span></div>
          <div className="mt-2 flex justify-between text-sm capitalize"><span>Paiement</span><span>{receipt.payment}</span></div>
          {receipt.change_due > 0 && <div className="flex justify-between text-sm"><span>Monnaie rendue</span><span>{fmtDA(receipt.change_due)}</span></div>}
        </div>
      )}

      {/* Quick "Add stock" */}
      <Modal open={!!stockTarget} onClose={() => !stockBusy && setStockTarget(null)} title="Ajouter du stock" subtitle={stockTarget?.name} size="sm">
        <p className="text-sm text-slate2/70">Ce produit n'a pas de stock à cet emplacement. Combien d'unités voulez-vous ajouter ?</p>
        <div className="mt-4">
          <label className="mb-1 block text-xs font-medium text-slate2/60">Quantité à ajouter</label>
          <input type="number" min="1" className="input" value={stockQty} onChange={(e) => setStockQty(Number(e.target.value) || 0)} autoFocus />
        </div>
        {stockErr && <p className="mt-2 text-xs text-brick">{stockErr}</p>}
        <div className="mt-6 flex justify-end gap-2 border-t border-mist pt-4">
          <button type="button" className="btn-ghost" onClick={() => setStockTarget(null)} disabled={stockBusy}>Annuler</button>
          <button type="button" className="btn-primary" onClick={quickAddStock} disabled={stockBusy || stockQty <= 0}>{stockBusy ? "Ajout…" : "Ajouter au stock"}</button>
        </div>
      </Modal>

      {/* Custom / free-text item */}
      <Modal open={customOpen} onClose={() => setCustomOpen(false)} title="Article personnalisé" subtitle="Pour un produit hors catalogue" size="sm">
        <div className="space-y-3">
          <label className="block"><span className="mb-1 block text-xs font-medium text-slate2/60">Nom</span><input className="input" value={customName} onChange={(e) => setCustomName(e.target.value)} autoFocus /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block"><span className="mb-1 block text-xs font-medium text-slate2/60">Prix (DA)</span><input type="number" min="0" className="input" value={customPrice} onChange={(e) => setCustomPrice(e.target.value)} /></label>
            <label className="block"><span className="mb-1 block text-xs font-medium text-slate2/60">Quantité</span><input type="number" min="1" className="input" value={customQty} onChange={(e) => setCustomQty(e.target.value)} /></label>
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-2 border-t border-mist pt-4">
          <button type="button" className="btn-ghost" onClick={() => setCustomOpen(false)}>Annuler</button>
          <button type="button" className="btn-primary" onClick={addCustomItem} disabled={!customName.trim() || !customPrice}>Ajouter au panier</button>
        </div>
      </Modal>

      {/* Open register */}
      <Modal open={openRegOpen} onClose={() => !regBusy && setOpenRegOpen(false)} title="Ouvrir la caisse" subtitle={locations.find((l) => String(l.id) === locId)?.name} size="sm">
        <div className="space-y-3">
          <label className="block"><span className="mb-1 block text-xs font-medium text-slate2/60">Fond de caisse (DA)</span><input type="number" min="0" className="input" value={openFloat} onChange={(e) => setOpenFloat(e.target.value)} autoFocus /></label>
          <label className="block"><span className="mb-1 block text-xs font-medium text-slate2/60">Caissier (optionnel)</span><input className="input" value={openedBy} onChange={(e) => setOpenedBy(e.target.value)} /></label>
        </div>
        {regErr && <p className="mt-2 text-xs text-brick">{regErr}</p>}
        <div className="mt-6 flex justify-end gap-2 border-t border-mist pt-4">
          <button type="button" className="btn-ghost" onClick={() => setOpenRegOpen(false)} disabled={regBusy}>Annuler</button>
          <button type="button" className="btn-primary" onClick={openRegister} disabled={regBusy}>{regBusy ? "Ouverture…" : "Ouvrir la caisse"}</button>
        </div>
      </Modal>

      {/* Close register — X-report live, then Z-report on submit */}
      <Modal open={closeRegOpen} onClose={() => !regBusy && setCloseRegOpen(false)} title="Clôturer la caisse" subtitle={session?.location_name} size="sm">
        {session && (
          <div className="space-y-2 text-sm">
            <div className="flex justify-between text-slate2/70"><span>Fond de caisse</span><span>{fmtDA(session.opening_float)}</span></div>
            <div className="flex justify-between text-slate2/70"><span>Ventes espèces</span><span>{fmtDA(session.cash_sales)}</span></div>
            <div className="flex justify-between text-slate2/70"><span>Ventes carte</span><span>{fmtDA(session.card_sales)}</span></div>
            <div className="flex justify-between text-slate2/70"><span>Remboursements</span><span>-{fmtDA(session.refunds_total)}</span></div>
            <div className="flex justify-between border-t border-mist pt-2 font-semibold text-ink"><span>Attendu en caisse</span><span>{fmtDA(Number(session.opening_float) + session.cash_sales - session.refunds_total)}</span></div>
            <label className="mt-3 block"><span className="mb-1 block text-xs font-medium text-slate2/60">Montant compté en caisse</span><input type="number" min="0" className="input" value={closingCount} onChange={(e) => setClosingCount(e.target.value)} autoFocus /></label>
          </div>
        )}
        {regErr && <p className="mt-2 text-xs text-brick">{regErr}</p>}
        <div className="mt-6 flex justify-end gap-2 border-t border-mist pt-4">
          <button type="button" className="btn-ghost" onClick={() => setCloseRegOpen(false)} disabled={regBusy}>Annuler</button>
          <button type="button" className="btn-primary" onClick={closeRegister} disabled={regBusy}>{regBusy ? "Clôture…" : "Clôturer"}</button>
        </div>
      </Modal>

      {/* Z-report result */}
      <Modal open={!!closedReport} onClose={() => { setClosedReport(null); setCloseRegOpen(false); }} title="Rapport de clôture (Z)" size="sm">
        {closedReport && (
          <div className="space-y-2 text-sm">
            <div className="flex justify-between text-slate2/70"><span>Attendu</span><span>{fmtDA(closedReport.expected_cash)}</span></div>
            <div className="flex justify-between text-slate2/70"><span>Compté</span><span>{fmtDA(closedReport.closing_count)}</span></div>
            <div className={`flex justify-between border-t border-mist pt-2 text-base font-bold ${closedReport.difference < 0 ? "text-brick" : closedReport.difference > 0 ? "text-amber" : "text-jade"}`}>
              <span>{closedReport.difference === 0 ? "Caisse juste" : closedReport.difference > 0 ? "Excédent" : "Manquant"}</span>
              <span>{fmtDA(Math.abs(closedReport.difference))}</span>
            </div>
          </div>
        )}
        <div className="mt-6 flex justify-end border-t border-mist pt-4">
          <button type="button" className="btn-primary" onClick={() => { setClosedReport(null); setCloseRegOpen(false); }}>Fermer</button>
        </div>
      </Modal>

      {/* Refund */}
      <Modal open={!!refundTarget} onClose={() => !refundBusy && setRefundTarget(null)} title="Rembourser" subtitle={refundTarget?.code} size="sm">
        {refundTarget && (
          <div className="space-y-3">
            {refundTarget.lines.filter((l) => l.refundable_qty > 0).map((l) => (
              <div key={l.id} className="flex items-center justify-between gap-3 text-sm">
                <div className="min-w-0 flex-1"><p className="truncate">{l.variant_name}</p><p className="text-xs text-slate2/50">{l.refundable_qty} restant(s) sur {l.qty}</p></div>
                <input type="number" min="0" max={l.refundable_qty} className="input w-20 text-right"
                  value={refundQtys[l.id] || ""} onChange={(e) => setRefundQtys((q) => ({ ...q, [l.id]: Math.max(0, Math.min(l.refundable_qty, Number(e.target.value) || 0)) }))} />
              </div>
            ))}
            {refundTarget.lines.every((l) => l.refundable_qty <= 0) && <p className="text-sm text-slate2/50">Tous les articles ont déjà été remboursés.</p>}
            <label className="block pt-2"><span className="mb-1 block text-xs font-medium text-slate2/60">Motif (optionnel)</span><input className="input" value={refundReason} onChange={(e) => setRefundReason(e.target.value)} /></label>
          </div>
        )}
        {refundErr && <p className="mt-2 text-xs text-brick">{refundErr}</p>}
        <div className="mt-6 flex justify-end gap-2 border-t border-mist pt-4">
          <button type="button" className="btn-ghost" onClick={() => setRefundTarget(null)} disabled={refundBusy}>Annuler</button>
          <button type="button" className="btn-primary" onClick={submitRefund} disabled={refundBusy}>{refundBusy ? "Remboursement…" : "Rembourser"}</button>
        </div>
      </Modal>
    </div>
  );
}

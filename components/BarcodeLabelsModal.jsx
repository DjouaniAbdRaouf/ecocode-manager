"use client";
import { useState } from "react";
import JsBarcode from "jsbarcode";
import Modal from "@/components/Modal";
import Barcode from "@/components/Barcode";
import { fmtDA } from "@/lib/format";

const vLabel = (v) => v.name || "Standard";
const vPrice = (product, v) => (v.price_override != null ? Number(v.price_override) : Number(product.price || 0));

// Build a self-contained print window with a sheet of labels and render the
// barcodes into it (isolated from the app so only the labels print).
function printLabels(product, items) {
  const w = window.open("", "_blank", "width=800,height=600");
  if (!w) return;
  const labelHtml = items.flatMap(({ v, copies }) =>
    Array.from({ length: copies }).map(() => `
      <div class="label">
        <div class="name">${escapeHtml(product.name)}</div>
        <div class="variant">${escapeHtml(v.name || "")}</div>
        <svg class="bc" data-value="${escapeHtml(v.barcode)}"></svg>
        <div class="price">${fmtDA(vPrice(product, v))}</div>
      </div>`)
  ).join("");

  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Étiquettes — ${escapeHtml(product.name)}</title>
    <style>
      * { box-sizing: border-box; }
      body { margin: 0; font-family: system-ui, sans-serif; }
      .sheet { display: flex; flex-wrap: wrap; gap: 3mm; padding: 8mm; }
      .label { width: 45mm; border: 1px dashed #ccc; border-radius: 4px; padding: 2mm;
        text-align: center; page-break-inside: avoid; }
      .name { font-size: 10px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .variant { font-size: 9px; color: #555; min-height: 11px; }
      .price { font-size: 12px; font-weight: 800; }
      .bc { width: 100%; height: 40px; }
      @media print { .label { border-color: transparent; } @page { margin: 6mm; } }
    </style></head><body><div class="sheet">${labelHtml}</div></body></html>`);
  w.document.close();

  // Render each barcode into the new window's SVGs, then print.
  w.document.querySelectorAll("svg.bc").forEach((svg) => {
    try {
      JsBarcode(svg, svg.getAttribute("data-value"), {
        format: "CODE128", height: 40, width: 1.4, fontSize: 11, margin: 2, displayValue: true,
      });
    } catch { /* skip unencodable */ }
  });
  setTimeout(() => { w.focus(); w.print(); }, 300);
}

function escapeHtml(s) {
  return String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

export default function BarcodeLabelsModal({ product, onClose }) {
  const variants = product?.variants || [];
  const [copies, setCopies] = useState(Object.fromEntries(variants.map((v) => [v.id, 1])));

  const total = variants.reduce((a, v) => a + (Number(copies[v.id]) || 0), 0);

  function doPrint() {
    const items = variants
      .filter((v) => v.barcode && (Number(copies[v.id]) || 0) > 0)
      .map((v) => ({ v, copies: Number(copies[v.id]) || 0 }));
    if (items.length) printLabels(product, items);
  }

  return (
    <Modal open onClose={onClose} title="Étiquettes code-barres" subtitle={product?.name} size="lg">
      <p className="text-sm text-slate2/70">
        Chaque variante a un code-barres unique. Choisissez combien d&rsquo;étiquettes imprimer par variante,
        collez-les sur les produits — au point de vente, il suffira de scanner.
      </p>

      <div className="mt-4 max-h-[52vh] space-y-3 overflow-y-auto pr-1">
        {variants.map((v) => (
          <div key={v.id} className="flex items-center gap-4 rounded-lg border border-mist p-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-ink">{vLabel(v)}</p>
              <p className="text-xs text-slate2/50">{fmtDA(vPrice(product, v))} · {v.sku}</p>
              {v.barcode
                ? <Barcode value={v.barcode} height={38} />
                : <p className="mt-1 text-xs text-brick">Pas de code-barres.</p>}
            </div>
            <label className="flex shrink-0 flex-col items-end gap-1 text-xs text-slate2/60">
              Copies
              <input type="number" min="0" className="input w-20 text-right"
                value={copies[v.id] ?? 1}
                onChange={(e) => setCopies((c) => ({ ...c, [v.id]: Math.max(0, Number(e.target.value) || 0) }))} />
            </label>
          </div>
        ))}
        {variants.length === 0 && <p className="py-6 text-center text-sm text-slate2/50">Aucune variante.</p>}
      </div>

      <div className="mt-6 flex items-center justify-between border-t border-mist pt-4">
        <span className="text-xs text-slate2/50">{total} étiquette(s) à imprimer</span>
        <div className="flex gap-2">
          <button className="btn-ghost" onClick={onClose}>Fermer</button>
          <button className="btn-primary" onClick={doPrint} disabled={total === 0}>⭳ Imprimer les étiquettes</button>
        </div>
      </div>
    </Modal>
  );
}

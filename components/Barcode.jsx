"use client";
import { useEffect, useRef } from "react";
import JsBarcode from "jsbarcode";

// Renders a scannable barcode as inline SVG. CODE128 encodes any string (our
// EAN-13 values, legacy/manual codes, alphanumeric SKUs) and is read by every
// POS scanner — so we never hit "invalid EAN13" errors on odd values.
export default function Barcode({ value, height = 46, width = 1.6, fontSize = 13, className = "" }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!ref.current || !value) return;
    try {
      JsBarcode(ref.current, String(value), {
        format: "CODE128", height, width, fontSize, margin: 4, displayValue: true,
      });
    } catch {
      /* unencodable value — leave the svg empty rather than crash */
    }
  }, [value, height, width, fontSize]);
  return <svg ref={ref} className={className} />;
}

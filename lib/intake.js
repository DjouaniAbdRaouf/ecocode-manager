// Intake pipeline helpers — the front door. Mirrors the backend's core helpers
// (normalize_phone, resolve_wilaya) and the validate gate. ORDER MATTERS:
// always normalize before validating. Pure functions, no side effects.
import { WILAYAS } from "@/lib/mock";

const stripAccents = (s) =>
  String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

// +213 / 00213 / 213 / spaces / dashes → canonical 0XXXXXXXXX
export function normalizePhone(raw) {
  if (!raw) return "";
  let s = String(raw).replace(/[\s\-().]/g, "");
  if (s.startsWith("+213")) s = "0" + s.slice(4);
  else if (s.startsWith("00213")) s = "0" + s.slice(5);
  else if (s.startsWith("213") && s.length === 12) s = "0" + s.slice(3);
  return s;
}

export const isValidMobile = (s) => /^0[567]\d{8}$/.test(normalizePhone(s));

// "Anaba" / "SETIF" / "  Oran " → canonical wilaya name, or null if unresolved.
export function resolveWilaya(raw) {
  if (!raw) return null;
  const t = stripAccents(raw);
  return WILAYAS.find((w) => stripAccents(w) === t) || null;
}

// The validate gate. Returns normalized fields + per-field errors + a summary.
export function validateIntake(f) {
  const errors = {};
  if (!String(f.name || "").trim()) errors.name = "Nom du client requis";
  if (!String(f.product_name || f.product || "").trim()) errors.product = "Produit requis";

  const phone = normalizePhone(f.phone);
  if (!isValidMobile(phone)) errors.phone = "Téléphone DZ invalide (05 / 06 / 07)";

  const wilaya = resolveWilaya(f.wilaya);
  if (!wilaya) errors.wilaya = "Wilaya introuvable dans la table";

  const price = Number(f.price);
  if (!(price > 0)) errors.price = "Prix doit être > 0";

  return {
    ok: Object.keys(errors).length === 0,
    errors,
    normalized: { ...f, phone, wilaya: wilaya || f.wilaya, price: price || 0 },
  };
}

export const SOURCE_META = {
  hosted_form: { label: "Formulaire hébergé", push: true },
  webhook: { label: "Webhook", push: true },
  api: { label: "API", push: true },
  gsheet: { label: "Google Sheets", push: false },
};

// Public endpoint a push source posts to (gate 1 authenticates via secret_key).
export function endpointUrl(secretKey) {
  const base = (typeof process !== "undefined" && process.env.NEXT_PUBLIC_API_URL) || "http://localhost:8000/api/v1";
  return `${base}/in/${secretKey}/order`;
}

export function genSecret(type) {
  const prefix = { hosted_form: "hf", webhook: "wh", api: "api", gsheet: "gs" }[type] || "src";
  const rand = Array.from({ length: 10 }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join("");
  return `${prefix}_${rand}`;
}

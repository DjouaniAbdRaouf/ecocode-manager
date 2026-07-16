// fetch wrapper used only by the LIVE client (lib/api.js). Adds the JWT and the
// X-Shop-Id multi-tenant header, and throws a typed ApiError carrying both the
// HTTP status and the parsed DRF error body so callers can branch on either.
import { API_BASE } from "./data-source";

export class ApiError extends Error {
  constructor(status, body) {
    super((body && body.detail) || `HTTP ${status}`);
    this.name = "ApiError";
    this.status = status;
    this.body = body; // { detail } or { field: [errors] }
  }
}

const TOKEN_KEY = "codos_token";
const SHOP_KEY = "codos_shop_id";
const SHOP_MODULES_KEY = "codos_shop_modules";

export const getToken = () => (typeof window === "undefined" ? null : localStorage.getItem(TOKEN_KEY));
export const setToken = (t) => typeof window !== "undefined" && (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY));
export const getShopId = () => (typeof window === "undefined" ? null : localStorage.getItem(SHOP_KEY));
export const setShopId = (id) => typeof window !== "undefined" && (id ? localStorage.setItem(SHOP_KEY, String(id)) : localStorage.removeItem(SHOP_KEY));

// Enabled modules for the active shop (from the login/register response). Lets
// live pages gate optional features (inventory, pos…) without the mock store.
export const getShopModules = () => {
  if (typeof window === "undefined") return [];
  try { return JSON.parse(localStorage.getItem(SHOP_MODULES_KEY)) || []; } catch { return []; }
};
export const setShopModules = (mods) =>
  typeof window !== "undefined" &&
  (Array.isArray(mods) ? localStorage.setItem(SHOP_MODULES_KEY, JSON.stringify(mods)) : localStorage.removeItem(SHOP_MODULES_KEY));

// path may include a querystring. opts: { method, body, auth=true, shopScoped=true, form }
export async function http(path, { method = "GET", body, auth = true, shopScoped = true, form } = {}) {
  const headers = {};
  if (!form) headers["Content-Type"] = "application/json";
  const token = auth ? getToken() : null;
  if (token) headers.Authorization = "Bearer " + token;
  const shopId = shopScoped ? getShopId() : null;
  if (shopId) headers["X-Shop-Id"] = shopId;

  const res = await fetch(API_BASE + path, {
    method,
    headers,
    body: form ? form : body ? JSON.stringify(body) : undefined,
  });

  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}

// Fetch a file (CSV export) with the auth + shop headers and trigger a browser
// download. Can't use a plain <a href> because the endpoint needs the JWT.
export async function downloadFile(path, filename) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = "Bearer " + token;
  const shopId = getShopId();
  if (shopId) headers["X-Shop-Id"] = shopId;

  const res = await fetch(API_BASE + path, { headers });
  if (!res.ok) throw new ApiError(res.status, await res.json().catch(() => ({})));
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename || "export.csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// Build ?a=1&b=2 from an object, skipping empty values.
export function qs(params = {}) {
  const p = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") p.append(k, v);
  });
  const s = p.toString();
  return s ? `?${s}` : "";
}

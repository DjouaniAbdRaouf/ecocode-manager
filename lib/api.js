// Thin client for the Django API (DRF + SimpleJWT).
// While the backend isn't running, pages fall back to lib/mock.js data.

const BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";

function getToken() {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("codos_token");
}

export async function api(path, { method = "GET", body, auth = true } = {}) {
  const headers = { "Content-Type": "application/json" };
  const token = auth ? getToken() : null;
  if (token) headers.Authorization = "Bearer " + token;

  const res = await fetch(BASE + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const detail = await res.json().catch(() => ({}));
    throw new Error(detail.detail || "Erreur " + res.status);
  }
  return res.json();
}

// Auth endpoints (match README-BACKEND.md)
export const login = (email, password) =>
  api("/auth/login", { method: "POST", body: { email, password }, auth: false });
export const forgotPassword = (email) =>
  api("/auth/forgot-password", { method: "POST", body: { email }, auth: false });
export const resetPassword = (token, password) =>
  api("/auth/reset-password", { method: "POST", body: { token, password }, auth: false });

// Products / catalog
export const listProducts = () => api("/products");
export const createProduct = (data) => api("/products", { method: "POST", body: data });
export const updateProductApi = (id, data) => api(`/products/${id}`, { method: "PATCH", body: data });

// Per-product IVR clip → POST /products/{id}/call-config (multipart upload).
// Sends the recorded blob as `audio_file`; skips the JSON helper for FormData.
export async function uploadCallConfig(productId, blob, options = { 1: "confirm", 2: "cancel" }) {
  const token = typeof window !== "undefined" ? localStorage.getItem("codos_token") : null;
  const fd = new FormData();
  fd.append("audio_file", blob, `ivr-product-${productId}.webm`);
  fd.append("options", JSON.stringify(options));
  const res = await fetch(`${BASE}/products/${productId}/call-config`, {
    method: "POST",
    headers: token ? { Authorization: "Bearer " + token } : {},
    body: fd,
  });
  if (!res.ok) throw new Error("Échec de l'upload du clip");
  return res.json();
}

// Orders
export const listOrders = (query = "") => api(`/orders${query}`);
export const createOrder = (data) => api("/orders", { method: "POST", body: data });
export const updateOrder = (id, data) => api(`/orders/${id}`, { method: "PATCH", body: data });
export const confirmCall = (id) => api(`/orders/${id}/confirm-call`, { method: "POST" });
export const shipOrder = (id) => api(`/orders/${id}/ship`, { method: "POST" });

"use client";
// Live session state for the app SHELL (sidebar nav, store switcher, plan badge).
// Populated from the /auth/login|register response — NOT the mock store — so the
// shell reflects the real signed-in user in live mode. Persisted to localStorage
// so it survives a refresh, and mirrored into the X-Shop-Id header + shop-modules
// used by the API layer.
//
// SSR-safe: state starts empty and is only read from localStorage inside an
// effect (see hydrate() + <SessionHydrator/>), so the first client render matches
// the server render (empty) and there's no hydration mismatch.
import { useSyncExternalStore } from "react";
import { setShopId, setShopModules } from "./http";
import { switchStore as switchMockStore } from "./store";

const KEY = "codos_session";

// Normalize a shop from either the live backend shape (brand_color, status,
// wilaya_code) or the mock shape (brandColor, plan, wilaya) into one the shell
// components can read uniformly.
function normalizeShop(s = {}) {
  return {
    id: s.id,
    name: s.name || "Boutique",
    slug: s.slug || "",
    brandColor: s.brand_color || s.brandColor || "#2D9D78",
    modules: s.modules || [],
    status: s.status || "active",
    wilaya: s.wilaya || (s.wilaya_code ? `Wilaya ${s.wilaya_code}` : ""),
    plan: s.plan || s.status || "—",
    // Per-shop membership of the signed-in user — drives the sidebar gate
    // (see lib/nav.js navForShop). Absent (older sessions / shop-management
    // responses) means owner-level access, matching pre-employee behavior.
    membershipRole: s.membership_role || s.membershipRole || null,
    permissions: s.permissions || [],
  };
}

let state = { user: null, role: null, shops: [], activeShopId: null };

const listeners = new Set();
function emit() { listeners.forEach((l) => l()); }
function setState(next) { state = next; emit(); }
function subscribe(l) { listeners.add(l); return () => listeners.delete(l); }
function getSnapshot() { return state; }

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify({
      user: state.user, role: state.role, shops: state.shops, activeShopId: state.activeShopId,
    }));
  } catch { /* storage unavailable — session stays in memory only */ }
}

// Keep the API layer's tenant header + module gate in sync with the active shop.
function syncApiScope() {
  const active = state.shops.find((s) => s.id === state.activeShopId);
  setShopId(active ? active.id : null);
  setShopModules(active ? active.modules : null);
}

// Called by the login/register pages with the auth response
// ({ role, shops, user? }). Sets the active shop to the first one.
export function setSession({ role, shops, user } = {}) {
  const norm = (shops || []).map(normalizeShop);
  setState({ user: user || state.user, role: role ?? state.role, shops: norm, activeShopId: norm[0]?.id ?? null });
  syncApiScope();
  persist();
}

// Replace the shops list (e.g. after creating/editing a boutique) while keeping
// the current active shop selected when it still exists.
export function setShops(shops) {
  // Never DOWNGRADE membership info. Callers push the /shops/ list in here
  // (Settings, Boutiques); if a response arrives without membership_role, keep
  // what login already told us. Losing it reads as "unknown" -> owner, which
  // would hand a staff member the full sidebar. See lib/nav.js navForShop.
  const previous = new Map(state.shops.map((s) => [s.id, s]));
  const norm = (shops || []).map((s) => {
    const next = normalizeShop(s);
    if (!next.membershipRole) {
      const old = previous.get(next.id);
      if (old?.membershipRole) {
        next.membershipRole = old.membershipRole;
        next.permissions = old.permissions;
      }
    }
    return next;
  });
  const stillActive = norm.some((s) => s.id === state.activeShopId);
  setState({ ...state, shops: norm, activeShopId: stillActive ? state.activeShopId : (norm[0]?.id ?? null) });
  syncApiScope();
  persist();
}

// Update the cached profile (e.g. after saving it on the settings page).
export function setUser(user) {
  setState({ ...state, user: user || null });
  persist();
}

export function switchShop(id) {
  if (!state.shops.some((s) => s.id === id)) return;
  setState({ ...state, activeShopId: id });
  syncApiScope();
  persist();
  switchMockStore(id); // keep any not-yet-migrated mock-data pages in step (no-op in live)
}

export function clearSession() {
  setState({ user: null, role: null, shops: [], activeShopId: null });
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  setShopId(null);
  setShopModules(null);
}

// Read persisted session from localStorage. MUST only run in an effect (never at
// module load) to keep the first client render equal to the server render.
export function hydrate() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (!saved?.shops?.length) return;
    setState({
      user: saved.user ?? null,
      role: saved.role ?? null,
      shops: saved.shops.map(normalizeShop),
      activeShopId: saved.activeShopId ?? saved.shops[0]?.id ?? null,
    });
    syncApiScope();
  } catch { /* corrupt payload — ignore, stay logged-out in the shell */ }
}

export function useSession() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
export function useShops() {
  return useSession().shops;
}
export function useActiveShop() {
  const s = useSession();
  return s.shops.find((x) => x.id === s.activeShopId) || null;
}

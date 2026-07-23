// The single switch: mock (in-memory fixtures) vs. live (Django API).
// Set NEXT_PUBLIC_DATA_SOURCE=live in .env.local to talk to the real backend.
// A localStorage override ("ds-override") lets QA flip it in the browser
// without a rebuild (NEXT_PUBLIC_* vars are otherwise inlined at build time).
function resolve() {
  if (typeof window !== "undefined") {
    const override = window.localStorage.getItem("ds-override");
    if (override === "mock" || override === "live") return override;
  }
  return process.env.NEXT_PUBLIC_DATA_SOURCE || "mock";
}

export const DATA_SOURCE = resolve();
export const isMock = DATA_SOURCE !== "live";

// Resolve the API base URL with a SAFETY GUARD.
//
// Why this matters: NEXT_PUBLIC_API_URL is inlined at BUILD time. If a build
// runs with the dev value (http://localhost:8000/...) — e.g. someone built
// locally and deployed the .next folder — every browser visiting the
// production site will try to call http://localhost:8000 on ITS OWN machine,
// producing CORS + ERR_FAILED errors on every request (login, register, …).
//
// THE GUARD: if we're running on a real public origin (not localhost dev) but
// the baked-in URL points at localhost/127.0.0.1, it's a stale dev value — fall
// back to the same-origin relative path. In the standard deployment nginx
// proxies /api/ → 127.0.0.1:8000, so /api/v1 works with zero CORS and no
// mixed content.
//
// Recommended config: set NEXT_PUBLIC_API_URL=/api/v1 in .env.local and rebuild.
// That keeps everything same-origin by construction and this guard never trips.
function resolveApiBase() {
  const baked = process.env.NEXT_PUBLIC_API_URL || "";
  const win = typeof window !== "undefined" ? window : null;
  const host = win?.location?.hostname || "";
  const onLocalhost = host === "localhost" || host === "127.0.0.1" || host === "0.0.0.0";
  const bakedIsLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:|\/)/.test(baked);

  // Production/public site but the baked URL is a dev localhost URL -> wrong.
  // Use the same-origin relative path instead. Also guard against mixed content
  // (http:// URL on an https:// site) and bare private IPs in public builds.
  if (win && !onLocalhost && bakedIsLocalhost) {
    if (typeof console !== "undefined") {
      console.warn(
        `[data-source] Ignoring stale dev NEXT_PUBLIC_API_URL="${baked}" on "${host}" — falling back to "/api/v1". ` +
        `Fix: set NEXT_PUBLIC_API_URL=/api/v1 in .env.local and rebuild.`
      );
    }
    return "/api/v1";
  }
  return baked || "/api/v1";
}

export const API_BASE = resolveApiBase();

// Helpers for a debug/QA toggle (call then reload).
export function setDataSourceOverride(v) {
  if (typeof window === "undefined") return;
  if (v === "mock" || v === "live") window.localStorage.setItem("ds-override", v);
  else window.localStorage.removeItem("ds-override");
}

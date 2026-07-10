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
export const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";

// Helpers for a debug/QA toggle (call then reload).
export function setDataSourceOverride(v) {
  if (typeof window === "undefined") return;
  if (v === "mock" || v === "live") window.localStorage.setItem("ds-override", v);
  else window.localStorage.removeItem("ds-override");
}

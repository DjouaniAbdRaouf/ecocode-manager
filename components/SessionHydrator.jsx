"use client";
import { useEffect } from "react";
import { hydrate } from "@/lib/session";

// Restores the persisted session from localStorage on mount. Runs in an effect
// (not at module load) so the first client render matches the server render.
export default function SessionHydrator() {
  useEffect(() => { hydrate(); }, []);
  return null;
}

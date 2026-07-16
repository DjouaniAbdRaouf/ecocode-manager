"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import MobileNav from "@/components/MobileNav";
import NotificationBell from "@/components/NotificationBell";
import { client } from "@/lib/client";
import { useShops, useActiveShop, switchShop, clearSession } from "@/lib/session";

// Neutral placeholder while the session hydrates (hard refresh) or when logged out,
// so the header never reads properties off a null active shop.
const PLACEHOLDER = { id: null, name: "—", brandColor: "#94a3b8", wilaya: "", plan: "" };

// The store switcher lives here: picking another boutique flips the active shop
// in the live session (and the X-Shop-Id header), so live pages refetch for it.
export default function Topbar({ title }) {
  const router = useRouter();

  const stores = useShops();
  const active = useActiveShop() || PLACEHOLDER;

  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const onClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  function handleLogout() {
    client.auth.logout();
    clearSession();
    router.replace("/login");
  }

  return (
    <header className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-mist bg-paper/90 px-4 py-4 backdrop-blur sm:px-6">
      <div className="flex min-w-0 items-center gap-2">
        <MobileNav />
        <h1 className="truncate font-display text-lg font-semibold text-ink sm:text-xl">
          {title}
        </h1>
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        {active.plan && (
          <span className="hidden rounded-full bg-jade-soft px-3 py-1 text-xs font-medium text-jade sm:inline">
            Plan {active.plan}
          </span>
        )}

        <NotificationBell />

        {/* Store switcher */}
        <div className="relative" ref={ref}>
          <button
            onClick={() => setOpen((o) => !o)}
            className="flex items-center gap-2.5 rounded-lg border border-mist bg-white px-2.5 py-1.5 text-left hover:border-jade"
            aria-haspopup="listbox"
            aria-expanded={open}
          >
            <span
              className="flex h-8 w-8 items-center justify-center rounded-full font-display text-sm font-semibold text-white"
              style={{ backgroundColor: active.brandColor }}
            >
              {active.name[0]}
            </span>

            <span className="hidden sm:block">
              <span className="block text-sm font-semibold leading-none text-ink">
                {active.name}
              </span>
              <span className="mt-0.5 block text-[11px] text-slate2/60">
                {active.wilaya}
              </span>
            </span>

            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="h-4 w-4 text-slate2/50"
            >
              <path d="M6 9l6 6 6-6" />
            </svg>
          </button>

          {open && (
            <div
              className="absolute right-0 z-20 mt-2 w-64 overflow-hidden rounded-xl border border-mist bg-white shadow-card"
              role="listbox"
            >
              <p className="px-4 pb-1 pt-3 text-[11px] font-medium uppercase tracking-wide text-slate2/50">
                Mes boutiques
              </p>

              {stores.map((s) => {
                const isActive = s.id === active.id;

                return (
                  <button
                    key={s.id}
                    role="option"
                    aria-selected={isActive}
                    onClick={() => {
                      switchShop(s.id);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-paper ${
                      isActive ? "bg-paper" : ""
                    }`}
                  >
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-display text-xs font-semibold text-white"
                      style={{ backgroundColor: s.brandColor }}
                    >
                      {s.name[0]}
                    </span>

                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-ink">
                        {s.name}
                      </span>
                      <span className="block text-[11px] text-slate2/60">
                        {s.wilaya} · Plan {s.plan}
                      </span>
                    </span>

                    {isActive && (
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        className="h-4 w-4 text-jade"
                      >
                        <path d="M20 6L9 17l-5-5" />
                      </svg>
                    )}
                  </button>
                );
              })}

              <div className="border-t border-mist">
                <Link
                  href="/stores"
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-jade hover:bg-paper"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    className="h-4 w-4"
                  >
                    <path d="M12 5v14M5 12h14" />
                  </svg>

                  Gérer les boutiques
                </Link>
              </div>

              {/* Logout */}
              <div className="border-t border-mist">
                <button
                  onClick={handleLogout}
                  className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm font-medium text-red-600 hover:bg-paper"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    className="h-4 w-4"
                  >
                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                    <path d="M16 17l5-5-5-5" />
                    <path d="M21 12H9" />
                  </svg>

                  Déconnexion
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
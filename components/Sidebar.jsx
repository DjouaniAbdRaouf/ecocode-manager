"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { navForModules } from "@/lib/nav";
import { useActiveShop } from "@/lib/session";

export default function Sidebar() {
  const path = usePathname();
  const NAV = navForModules(useActiveShop()?.modules);
  return (
    <aside className="fixed inset-y-0 left-0 z-20 hidden w-60 flex-col bg-ink text-white md:flex">
      <div className="flex items-center gap-2.5 px-6 py-6">
        {/* Keypad-key logo mark */}
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-jade font-display text-lg font-bold">1</span>
        <div>
          <p className="font-display text-lg font-semibold leading-none">CODOS</p>
          <p className="mt-0.5 text-[11px] text-white/50">Espace vendeur</p>
        </div>
      </div>
      <nav className="mt-2 flex-1 space-y-1 px-3">
        {NAV.map((item) => {
          const active = path.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${
                active ? "bg-white/10 font-semibold text-white" : "text-white/65 hover:bg-white/5 hover:text-white"
              }`}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]">
                <path d={item.icon} />
              </svg>
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-white/10 p-4">
        <Link href="/login" className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-white/65 hover:bg-white/5 hover:text-white">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]">
            <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9" />
          </svg>
          Se déconnecter
        </Link>
      </div>
    </aside>
  );
}

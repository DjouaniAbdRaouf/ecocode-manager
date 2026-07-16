"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { client } from "@/lib/client";
import { NOTIF_META } from "@/lib/notifications";

export default function NotificationBell() {
  const [notifications, setNotifications] = useState([]);
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const unread = notifications.filter((n) => !n.read).length;

  const refresh = useCallback(async () => {
    try {
      const res = await client.notifications.list();
      setNotifications(res.results ?? res ?? []);
    } catch {
      // Endpoint not available yet (backend module pending) — show empty, never
      // crash the shell, and never fall back to stale mock data.
      setNotifications([]);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  useEffect(() => {
    const onClick = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  async function markAll() {
    setNotifications((ns) => ns.map((n) => ({ ...n, read: true })));
    try { await client.notifications.readAll(); } catch { /* optimistic */ }
  }
  async function markOne(id) {
    setNotifications((ns) => ns.map((n) => (n.id === id ? { ...n, read: true } : n)));
    try { await client.notifications.read(id); } catch { /* optimistic */ }
  }

  const recent = notifications.slice(0, 6);

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => { if (!o) refresh(); return !o; })}
        aria-label="Notifications"
        className="relative rounded-lg p-2 text-slate2/70 hover:bg-mist hover:text-ink"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
          <path d="M18 8a6 6 0 00-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0" />
        </svg>
        {unread > 0 && (
          <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-brick px-1 text-[10px] font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-20 mt-2 w-80 overflow-hidden rounded-xl border border-mist bg-white shadow-card">
          <div className="flex items-center justify-between border-b border-mist px-4 py-3">
            <p className="font-display text-sm font-semibold text-ink">Notifications</p>
            {unread > 0 && (
              <button onClick={markAll} className="text-xs font-medium text-jade hover:underline">
                Tout marquer lu
              </button>
            )}
          </div>

          <ul className="max-h-96 divide-y divide-mist/70 overflow-y-auto">
            {recent.length === 0 && <li className="px-4 py-8 text-center text-sm text-slate2/50">Aucune notification.</li>}
            {recent.map((n) => {
              const m = NOTIF_META[n.category] || NOTIF_META.system;
              return (
                <li key={n.id}>
                  <Link
                    href={n.href || "#"}
                    onClick={() => { markOne(n.id); setOpen(false); }}
                    className={`flex gap-3 px-4 py-3 hover:bg-paper ${n.read ? "" : "bg-jade-soft/30"}`}
                  >
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" style={{ backgroundColor: m.color + "1A", color: m.color }}>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-4 w-4"><path d={m.icon} /></svg>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium text-ink">{n.title}</span>
                        {!n.read && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-jade" />}
                      </span>
                      {n.body && <span className="mt-0.5 block truncate text-xs text-slate2/60">{n.body}</span>}
                      <span className="mt-0.5 block text-[11px] text-slate2/40">{n.at}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>

          <Link href="/notifications" onClick={() => setOpen(false)} className="block border-t border-mist px-4 py-2.5 text-center text-sm font-medium text-jade hover:bg-paper">
            Tout voir →
          </Link>
        </div>
      )}
    </div>
  );
}

"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import Topbar from "@/components/Topbar";
import Loading from "@/components/Loading";
import ErrorState from "@/components/ErrorState";
import { client } from "@/lib/client";
import { NOTIF_META } from "@/lib/notifications";

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [cat, setCat] = useState("all");
  const [unreadOnly, setUnreadOnly] = useState(false);

  async function load() {
    setLoading(true);
    setLoadError("");
    try {
      const res = await client.notifications.list();
      setNotifications(res.results ?? res);
    } catch (e) {
      setLoadError(e?.message || "Impossible de charger les notifications.");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); }, []);

  async function markRead(id) {
    setNotifications((ns) => ns.map((n) => (n.id === id ? { ...n, read: true } : n)));
    try { await client.notifications.read(id); } catch { /* optimistic */ }
  }
  async function markAll() {
    setNotifications((ns) => ns.map((n) => ({ ...n, read: true })));
    try { await client.notifications.readAll(); } catch { /* optimistic */ }
  }
  async function dismiss(id) {
    setNotifications((ns) => ns.filter((n) => n.id !== id));
    try { await client.notifications.dismiss(id); } catch { /* optimistic */ }
  }

  if (loading) {
    return (<div><Topbar title="Notifications" /><main><Loading label="Chargement des notifications…" /></main></div>);
  }
  if (loadError) {
    return (<div><Topbar title="Notifications" /><main><ErrorState title="Impossible de charger" message={loadError} onRetry={load} /></main></div>);
  }

  let list = notifications;
  if (cat !== "all") list = list.filter((n) => n.category === cat);
  if (unreadOnly) list = list.filter((n) => !n.read);
  const unread = notifications.filter((n) => !n.read).length;
  const cats = [...new Set(notifications.map((n) => n.category))];

  return (
    <div>
      <Topbar title="Notifications" />
      <main className="mx-auto max-w-3xl space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate2/60">{unread} non lue(s) sur {notifications.length}</p>
          {unread > 0 && <button onClick={markAll} className="btn-ghost">Tout marquer lu</button>}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => setCat("all")} className={chip(cat === "all")}>Toutes</button>
          {cats.map((c) => (
            <button key={c} onClick={() => setCat(c)} className={chip(cat === c)}>{NOTIF_META[c]?.label || c}</button>
          ))}
          <label className="ml-auto flex items-center gap-2 text-sm text-slate2/70">
            <input type="checkbox" className="h-4 w-4 accent-jade" checked={unreadOnly} onChange={(e) => setUnreadOnly(e.target.checked)} />
            Non lues
          </label>
        </div>

        <div className="card divide-y divide-mist/70">
          {list.length === 0 && <p className="px-5 py-12 text-center text-sm text-slate2/50">Aucune notification.</p>}
          {list.map((n) => {
            const m = NOTIF_META[n.category] || NOTIF_META.system;
            return (
              <div key={n.id} className={`flex items-start gap-3 px-5 py-3.5 ${n.read ? "" : "bg-jade-soft/25"}`}>
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" style={{ backgroundColor: m.color + "1A", color: m.color }}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-4 w-4"><path d={m.icon} /></svg>
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-ink">{n.title}</p>
                    {!n.read && <span className="h-1.5 w-1.5 rounded-full bg-jade" />}
                  </div>
                  {n.body && <p className="mt-0.5 text-xs text-slate2/60">{n.body}</p>}
                  <p className="mt-0.5 text-[11px] text-slate2/40">{NOTIF_META[n.category]?.label} · {n.at?.slice(0, 16).replace("T", " ")}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {n.href && <Link href={n.href} onClick={() => markRead(n.id)} className="text-xs font-medium text-jade hover:underline">Ouvrir</Link>}
                  {!n.read && <button onClick={() => markRead(n.id)} className="text-xs text-slate2/50 hover:text-ink">Lu</button>}
                  <button onClick={() => dismiss(n.id)} className="text-slate2/40 hover:text-brick" aria-label="Supprimer">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4"><path d="M18 6L6 18M6 6l12 12" /></svg>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <p className="text-center text-xs text-slate2/50">
          Gérez les catégories et canaux (email, SMS) dans <Link href="/settings" className="font-medium text-jade hover:underline">Profil &amp; boutique</Link>.
        </p>
      </main>
    </div>
  );
}

const chip = (on) =>
  `rounded-full px-3 py-1 text-xs font-medium ${on ? "bg-ink text-white" : "border border-mist text-slate2/70 hover:border-jade"}`;

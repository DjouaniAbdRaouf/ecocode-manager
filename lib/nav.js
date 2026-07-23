// Shared nav list — used by the desktop Sidebar and the mobile drawer so both
// stay in sync. Icons are single SVG path `d` strings.
//
// Two independent gates decide whether a seller sees an item (see navForShop):
//   `module`    null = module always available; otherwise the active shop must
//               have that module enabled (lib/store.js `modules`, arch §3.1).
//   `perm`      the staff permission key this section needs (mirrors backend
//               ShopMembership.PERMISSION_KEYS). Owners have every permission;
//               a staff member only sees it if it's in their granted list.
//   `ownerOnly` account-level pages (boutiques, abonnement, équipe) — hidden
//               from staff entirely; only the shop owner manages them.
export const NAV = [
  { href: "/dashboard", label: "Tableau de bord", module: null, perm: "dashboard", icon: "M3 12l9-9 9 9M5 10v10h14V10" },
  { href: "/orders", label: "Commandes", module: "cod", perm: "orders", icon: "M6 6h15l-1.5 9H8L6 3H3M9 20a1 1 0 100-2 1 1 0 000 2zm9 0a1 1 0 100-2 1 1 0 000 2z" },
  { href: "/intake", label: "Intake", module: "intake", perm: "intake", icon: "M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2" },
  { href: "/products", label: "Produits", module: null, perm: "products", icon: "M21 8l-9-5-9 5 9 5 9-5zm-18 4l9 5 9-5M3 16l9 5 9-5" },
  { href: "/inventory", label: "Stock", module: "inventory", perm: "inventory", icon: "M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" },
  { href: "/pos", label: "Ventes (POS)", module: "pos", perm: "pos", icon: "M2 3h2l2.4 12.2a2 2 0 002 1.6h9.7a2 2 0 002-1.6L23 6H6M9 21a1 1 0 100-2 1 1 0 000 2zm9 0a1 1 0 100-2 1 1 0 000 2z" },
  { href: "/reports", label: "Statistiques", module: "cod", perm: "reports", icon: "M3 3v18h18M18 17V9M13 17V5M8 17v-3" },
  { href: "/customers", label: "Clients", module: "cod", perm: "customers", icon: "M17 21v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2M12 11a4 4 0 100-8 4 4 0 000 8zM23 21v-2a4 4 0 00-3-3.87" },
  { href: "/shipping", label: "Livraison", module: "shipping", perm: "shipping", icon: "M1 3h15v13H1zM16 8h4l3 3v5h-7M5.5 20a2 2 0 100-4 2 2 0 000 4zm12 0a2 2 0 100-4 2 2 0 000 4z" },
  { href: "/finance", label: "Argent COD", module: "finance", perm: "finance", icon: "M12 1v22M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6" },
  { href: "/calls", label: "Appels IVR", module: "calls", perm: "calls", icon: "M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72c.13.96.36 1.9.7 2.81a2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.9.34 1.85.57 2.81.7A2 2 0 0122 16.92z" },
  { href: "/whatsapp", label: "WhatsApp", module: "whatsapp", perm: "whatsapp", icon: "M12 2a10 10 0 00-9 14.3L2 22l5.8-1A10 10 0 1012 2zm5 13.5c-.2.6-1.3 1.2-1.7 1.2-.5.1-1 .1-1.6-.1-.4-.1-.9-.3-1.5-.5-2.6-1.1-4.3-3.8-4.4-4-.1-.2-1-1.4-1-2.6s.6-1.8.9-2c.2-.2.4-.3.6-.3h.4c.2 0 .4 0 .5.5l.7 1.6c.1.1.1.3 0 .5l-.3.4-.3.3c-.1.1-.3.3-.1.5.2.4.7 1.2 1.5 1.9 1 .9 1.9 1.1 2.2 1.3.2 0 .4 0 .5-.1l.7-.8c.2-.2.4-.2.5-.1l1.5.7c.2.1.4.2.4.3.1.1.1.6 0 1z" },
  { href: "/stores", label: "Boutiques", module: null, ownerOnly: true, icon: "M3 9l1-5h16l1 5M4 9v11h16V9M4 9h16M9 20v-6h6v6" },
  { href: "/subscription", label: "Abonnement", module: null, ownerOnly: true, icon: "M2 7h20v10H2zM2 11h20" },
  { href: "/team", label: "Équipe", module: null, ownerOnly: true, icon: "M17 20h5v-2a4 4 0 00-3-3.87M9 20H4v-2a4 4 0 013-3.87m6-1.13a4 4 0 100-8 4 4 0 000 8z" },
  { href: "/settings", label: "Profil & boutique", module: null, icon: "M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z" },
];

// All modules a shop can enable, with labels (mirrors backend core/modules.py).
export const MODULE_CATALOG = [
  { key: "cod", label: "Commandes COD", group: "Vente en ligne (COD)" },
  { key: "intake", label: "Intake (sources & correction)", group: "Vente en ligne (COD)" },
  { key: "calls", label: "Appels IVR", group: "Vente en ligne (COD)" },
  { key: "shipping", label: "Livraison & suivi", group: "Vente en ligne (COD)" },
  { key: "finance", label: "Argent COD", group: "Vente en ligne (COD)" },
  { key: "whatsapp", label: "Messagerie WhatsApp", group: "Vente en ligne (COD)" },
  { key: "inventory", label: "Stock & achats", group: "Magasin physique" },
  { key: "pos", label: "Ventes directes (POS)", group: "Magasin physique" },
];

export const navForModules = (modules) =>
  NAV.filter((item) => !item.module || (modules || []).includes(item.module));

// Nav for the active shop, gated by BOTH the shop's modules and the signed-in
// user's membership on that shop. Owners (or a shop with no membership info —
// e.g. an older cached session) see everything the modules allow. A staff
// member additionally only sees sections in their granted `permissions`, and
// never the owner-only account pages.
export const navForShop = (shop) => {
  const byModule = navForModules(shop?.modules);
  const isOwner = !shop || !shop.membershipRole || shop.membershipRole === "owner";
  if (isOwner) return byModule;
  const perms = shop.permissions || [];
  return byModule.filter(
    (item) => !item.ownerOnly && (!item.perm || perms.includes(item.perm))
  );
};

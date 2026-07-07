// Notification categories → label, accent color, and icon (SVG path). One place
// so the bell, the /notifications page, and preferences stay consistent.
export const NOTIF_META = {
  order:     { label: "Commandes", color: "#2D9D78", icon: "M6 6h15l-1.5 9H8L6 3H3M9 20a1 1 0 100-2 1 1 0 000 2zm9 0a1 1 0 100-2 1 1 0 000 2z" },
  intake:    { label: "Intake", color: "#D68A2B", icon: "M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2" },
  call:      { label: "Appels IVR", color: "#2563A8", icon: "M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72c.13.96.36 1.9.7 2.81a2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.9.34 1.85.57 2.81.7A2 2 0 0122 16.92z" },
  shipping:  { label: "Livraison", color: "#2563A8", icon: "M1 3h15v13H1zM16 8h4l3 3v5h-7M5.5 20a2 2 0 100-4 2 2 0 000 4zm12 0a2 2 0 100-4 2 2 0 000 4z" },
  finance:   { label: "Argent COD", color: "#2D9D78", icon: "M12 1v22M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6" },
  inventory: { label: "Stock", color: "#C0453B", icon: "M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10" },
  billing:   { label: "Abonnement", color: "#D68A2B", icon: "M2 7h20v10H2zM2 11h20" },
  system:    { label: "Système", color: "#5B6675", icon: "M12 8v4l3 3M12 3a9 9 0 100 18 9 9 0 000-18z" },
};

// Channels a notification can be delivered on (in-app always; email/SMS optional).
export const NOTIF_CHANNELS = [
  { key: "inApp", label: "Dans l'app" },
  { key: "email", label: "Email" },
  { key: "sms", label: "SMS" },
];

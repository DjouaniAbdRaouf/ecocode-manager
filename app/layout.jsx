import "./globals.css";

export const metadata = {
  title: "MagonShift — Tableau de bord vendeur",
  description: "Commandes, confirmations, livraisons et cash COD — en un seul endroit.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}

/**
 * Collapsible sheet/CSV column reference + downloadable template link.
 * Helps users know exactly how to name columns before importing products or
 * hooking up an orders intake sheet.
 *
 * Props:
 *   kind: "products" | "orders"
 *   className?: string
 */
"use client";
import { useState } from "react";

const GUIDES = {
  products: {
    title: "Format attendu — Produits",
    templateUrl: "/templates/products-template.csv",
    intro:
      "Le fichier peut être un CSV ou un Google Sheet. L'en-tête est optionnel — sans en-tête, l'ordre des colonnes doit être : nom, sku, prix, coût, stock.",
    columns: [
      { field: "name", aliases: "nom, produit, désignation", req: true, example: "Sweat à capuche noir", note: "Nom affiché dans le catalogue et le POS." },
      { field: "sku", aliases: "code, référence, ref", req: true, example: "SWT-NOIR-01", note: "Identifiant unique par boutique. Les doublons sont ignorés à l'import." },
      { field: "price", aliases: "prix, prix de vente", req: true, example: "4200", note: "Prix de vente en DZD (nombre entier ou décimal)." },
      { field: "cost", aliases: "coût, cout, achat, prix d'achat", req: false, example: "2300", note: "Prix d'achat / coût de revient (utilisé pour les marges)." },
      { field: "stock", aliases: "quantité, qte, qty, quantity", req: false, example: "25", note: "Stock initial — alimente directement le module Stock (entrée)." },
    ],
  },
  orders: {
    title: "Format attendu — Commandes (Intake)",
    templateUrl: "/templates/orders-template.csv",
    intro:
      "Pour une source Google Sheets d'intake de commandes. Configurez ensuite le mappage colonnes → champs si vos en-têtes diffèrent.",
    columns: [
      { field: "name", aliases: "Nom complet, client, nom", req: true, example: "Ahmed Benali", note: "Nom complet du client." },
      { field: "phone", aliases: "Téléphone, tel, gsm", req: true, example: "0661234567", note: "Numéro de téléphone algérien. Normalisé automatiquement." },
      { field: "wilaya", aliases: "Wilaya, governorate, région", req: true, example: "Alger", note: "Nom de wilaya (FR/AR/latinisé) ou code (01–58)." },
      { field: "commune", aliases: "Commune, ville, daïra", req: false, example: "Bab Ezzouar", note: "Commune / ville de livraison." },
      { field: "product_name", aliases: "Produit, article, désignation", req: true, example: "T-shirt blanc", note: "Nom du produit commandé (rapproché plus tard d'un SKU)." },
      { field: "price", aliases: "Prix, montant, total", req: true, example: "2500", note: "Prix total de la commande en DZD." },
      { field: "qty", aliases: "Quantité, qte, qty", req: false, example: "1", note: "Quantité (1 par défaut si absent)." },
      { field: "address", aliases: "Adresse, livraison, rue", req: false, example: "Cité 1000 logements bât C", note: "Adresse de livraison détaillée." },
    ],
  },
};

export default function FormatGuide({ kind, className = "" }) {
  const [open, setOpen] = useState(false);
  const guide = GUIDES[kind];
  if (!guide) return null;

  return (
    <div className={`rounded-lg border border-mist bg-paper ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left"
      >
        <span className="flex items-center gap-2 text-xs font-medium text-slate2/70">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4 text-jade">
            <path d="M2 3h6a4 4 0 014 4v14a3 3 0 00-3-3H2z" />
            <path d="M22 3h-6a4 4 0 00-4 4v14a3 3 0 013-3h7z" />
          </svg>
          {guide.title}
          <span className="font-normal text-slate2/40">— cliquez pour voir les colonnes</span>
        </span>
        <svg
          viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
          className={`h-4 w-4 text-slate2/50 transition-transform ${open ? "rotate-180" : ""}`}
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div className="space-y-3 border-t border-mist px-4 py-3">
          <p className="text-xs leading-relaxed text-slate2/60">{guide.intro}</p>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-mist text-[10px] uppercase tracking-wide text-slate2/40">
                  <th className="px-2 py-1.5 font-medium">Champ</th>
                  <th className="px-2 py-1.5 font-medium">Alias acceptés (en-têtes)</th>
                  <th className="px-2 py-1.5 font-medium">Requis</th>
                  <th className="px-2 py-1.5 font-medium">Exemple</th>
                  <th className="px-2 py-1.5 font-medium">Note</th>
                </tr>
              </thead>
              <tbody>
                {guide.columns.map((c) => (
                  <tr key={c.field} className="border-b border-mist/40 last:border-0 align-top">
                    <td className="px-2 py-1.5">
                      <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] text-ink">{c.field}</code>
                    </td>
                    <td className="px-2 py-1.5 text-slate2/60">{c.aliases}</td>
                    <td className="px-2 py-1.5">
                      {c.req ? (
                        <span className="font-medium text-brick">Oui</span>
                      ) : (
                        <span className="text-slate2/40">Non</span>
                      )}
                    </td>
                    <td className="px-2 py-1.5 text-slate2/70">{c.example}</td>
                    <td className="px-2 py-1.5 text-slate2/50">{c.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <a
              href={guide.templateUrl}
              download
              className="inline-flex items-center gap-1.5 rounded-md border border-jade/40 bg-jade-soft px-3 py-1.5 text-xs font-medium text-jade hover:bg-jade-soft/70"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5">
                <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3" />
              </svg>
              Télécharger le modèle CSV
            </a>
            <span className="text-[11px] text-slate2/40">
              Astuce : pour Google Sheets, partagez en « Tous les utilisateurs disposant du lien » (Lecteur).
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
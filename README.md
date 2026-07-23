# MagonShift — Seller Dashboard (Next.js)

> Repository: **magonshift-dashboard-front** · Live: <https://app.magonshift.com>

Frontend for the COD Commerce OS seller dashboard. French UI, DZD amounts,
brand carried from the proposal (ink teal + jade, keypad-chip statuses).

## Run

```bash
npm install
cp .env.local.example .env.local   # set NEXT_PUBLIC_API_URL when Django is up
npm run dev                        # http://localhost:3000
```

No backend yet? Pages render with mock data from `lib/mock.js`, and login
falls through to the dashboard in demo mode.

## Pages

| Route | What |
|---|---|
| `/login`, `/forgot-password`, `/reset-password?token=…` | Auth flow (JWT via `lib/api.js`) |
| `/dashboard` | KPIs + dernières commandes + panneau Argent COD |
| `/orders` | Table + filtres + **modale « Nouvelle commande »** (produit × qté → total auto) |
| `/intake` | **Porte d'entrée** : sources (secret + endpoint) + file « corriger en un geste » → crée la commande |
| `/products` | Produits + **ajout/édition** + **enregistrement du clip IVR par produit** (micro ou fichier) |
| `/reports` | **Statistiques** : KPIs + commandes/jour, statuts, top produits, wilayas, transporteurs (calcul en direct) |
| `/shipping` | **Livraison** : expéditions + suivi (timeline), action « Expédier », comptes transporteurs |
| `/finance` | **Argent COD** : en attente / encaissé / versé / perte, réconciliation, versements |
| `/calls` | **Appels IVR** : KPIs, résultats (touche pressée), journal, relances « pas du spam », réglages |
| `/customers` | Clients dédupliqués par téléphone + risque de refus |
| `/stores` | **Boutiques** : liste, KPIs, bascule de boutique active, ajout/édition |
| `/subscription` | Plan actuel, consommation, changement de plan |
| `/settings` | **Profil & boutique** : profil utilisateur, infos boutique active, mot de passe |

## Connect to Django

Endpoints expected are listed in `BACKEND_ARCHITECTURE.md` (`/api/v1/...`,
SimpleJWT). Replace the mock imports page by page with `api()` calls —
the mock shapes already mirror the serializers.

## Structure

```
app/(auth)/…        login / forgot / reset
app/(app)/…         dashboard, orders, products, customers, subscription
components/         Sidebar, Topbar, StatCard, StatusBadge, Modal, RecordClip
lib/api.js          fetch client (JWT) + products / orders / call-config endpoints
lib/store.js        in-memory store (useSyncExternalStore) keeping products,
                    orders & IVR clips in sync across pages — swap for api() calls
lib/mock.js         demo data — same shapes as the API
```

## Gérer produits, commandes & IVR

- **Produits** → « + Nouveau produit » (nom, SKU unique, prix, stock, actif),
  « Modifier », bascule Actif/Inactif, et **« Enregistrer IVR »** : enregistre au
  micro (`MediaRecorder`) ou importe un fichier audio le clip de confirmation
  d'appel, joué au client — script boutique + nom du produit seulement.
- **Commandes** → « + Nouvelle commande » : client, téléphone (validé 05/06/07),
  produit + quantité (total calculé), wilaya/commune/adresse, transporteur, statut.
- L'état vit dans `lib/store.js` (session en mémoire). Pour brancher Django,
  remplacer les mutateurs par les appels de `lib/api.js` (`createProduct`,
  `uploadCallConfig`, `createOrder`, …).

## Multi-boutiques (une seule vue, plusieurs commerces)

- Le vendeur peut posséder **plusieurs boutiques**. Le sélecteur en haut à droite
  (dans `Topbar`) change la **boutique active** (`activeStoreId`) — et **tout le
  tableau de bord suit** : commandes, produits, clients, KPIs, argent COD et
  abonnement viennent tous de la boutique active (`useActiveStore()`).
- `/stores` liste les boutiques avec leurs KPIs et permet de basculer, créer
  ou modifier une boutique (nom, wilaya, téléphone, adresse, couleur de marque).
- `/settings` gère le **profil utilisateur**, les **infos de la boutique active**
  et le **mot de passe**.
- Chaque boutique porte ses propres `products / orders / customers / summary /
  subscription` dans `lib/store.js` — c'est le `shop_id` multi-tenant du backend,
  côté front.

## Statistiques (`/reports`)

- `lib/stats.js` : fonctions pures qui dérivent les métriques des commandes
  (KPIs, commandes/jour, statuts, top produits, wilayas, transporteurs) — sans
  dépendance, faciles à tester ; côté Django ce sera l'endpoint `reports/*`.
- `components/Charts.jsx` : graphiques SVG/CSS **sans librairie externe**
  (barres, donut, barres empilées) avec survol. Couleurs de statut alignées sur
  `StatusBadge` — une commande « Retournée » est la même teinte brique partout.
- Tout est recalculé pour la **boutique active** : changez de boutique, les
  chiffres suivent.

## Intake — la porte d'entrée (`/intake`)

Suit le pipeline de l'archi : **map → normalise → valide → propre / à corriger / rejeté**.

- `lib/intake.js` : helpers purs `normalizePhone` (+213/espaces → `0XXXXXXXXX`),
  `resolveWilaya` (accents/casse → nom canonique), `validateIntake` (gate de
  validation). **On normalise avant de valider.**
- **Sources** : formulaire hébergé / webhook / API / Google Sheets, chacune avec
  sa **clé secrète** (masquée, copie, régénération) et son **endpoint public**
  `/in/{secret}/order` (gate 1). Toggle actif/inactif, ajout, suppression.
- **File « à corriger »** : chaque ligne qui a échoué la validation, avec le
  problème, un aperçu des champs et le **payload d'origine conservé**. Le bouton
  **Corriger** ouvre l'édition avec validation en direct (téléphone normalisé,
  wilaya résolue) → **crée la commande** (`status=to_confirm`) qui apparaît alors
  dans Commandes et les Statistiques. « Rejeter » l'envoie en junk.
## Livraison (`/shipping`)

Suit le flux `commande confirmée → expédiée → suivi → livrée/retournée`.

- `lib/shipping.js` : statuts d'expédition (`created / in_transit / delivered /
  returned / lost`), mapping vers le statut de commande, génération de n° de suivi.
- **À expédier** : les commandes confirmées par IVR ; « Expédier » crée un
  `Shipment` (bordereau + n° de suivi) et passe la commande en `shipped`.
- **Expéditions** : chaque colis avec son COD ; « Suivi » ouvre la **timeline**
  (`TrackingEvent`) + des boutons qui simulent un événement transporteur (le sync
  Celery) et **répercutent le statut sur la commande** (donc sur les Statistiques).
- **Comptes transporteurs** (`ShopCarrierAccount`) : clés API par transporteur,
  masquées, activables, connexion/retrait.
- Chaque `Shipment` porte `cod / carrierFee / returnFee`.

## Argent COD (`/finance`)

La fin du flux : `COD encaissé → réconcilié → versé au vendeur`.

- `lib/finance.js` : dérive un `CodEntry` par expédition. L'état suit le colis +
  les versements : `pending_at_carrier → collected → remitted` (branche
  `returned_loss`). Une seule source de vérité = les expéditions.
- **Tuiles** en attente / encaissé (transporteur) / versé / perte, + donut de
  répartition du cash.
- **À réconcilier** : pour chaque transporteur qui détient du COD encaissé,
  « Enregistrer le versement » crée une `CarrierRemittance` et passe ces entrées
  de *encaissé* à *versé*.
- **Entrées COD** (une ligne par expédition) + **Versements** (les lots reçus).
- Tout est recalculé en direct : expédier/livrer un colis met à jour le cash.

**Flux complet couvert de bout en bout** : `intake → commande → IVR → expédition
→ suivi → COD réconcilié`.

## Appels IVR (`/calls`)

La feature signature : voix enregistrée + touche (DTMF), jamais de synthèse vocale.

- `lib/calls.js` : `CALL_RESULT` (confirmé/annulé/rappel/sans réponse/échec avec
  couleur + chiffre), KPIs (réponse, confirmation, coût, durée), répartition.
- **KPIs + donut** des résultats ; le chiffre pressé s'affiche en **puce clavier**
  (comme `StatusBadge`).
- **Journal** : une ligne par `CallAttempt` (tentative, résultat, durée, coût,
  opérateur, heure).
- **Relances « pas du spam »** (`FollowUp`) : sans réponse → SMS/WhatsApp, puis
  « Rappeler maintenant » crée une tentative confirmée et passe la commande en
  `confirmed`.
- **Réglages** (`CallSettings`) : nb de tentatives, attente, modèle de relance.

Dernière étape MVP restante : **panneau opérateur** (staff : boutiques, plans,
paiements, usage, MRR/churn).

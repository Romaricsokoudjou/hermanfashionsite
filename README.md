# HERMAN FASHION — Site web officiel

Plateforme Full Stack du **CFP HERMAN FASHION** (formation aux métiers de la beauté et du bien-être, Douala) :
vitrine institutionnelle, catalogue des formations, inscription en ligne, espace apprenant, validation des paiements
en espèces par l'administration, messagerie service client, registre des visiteurs, suivi des diplômés et rapports chiffrés.

## Stack

| Couche | Choix |
|---|---|
| Framework | Next.js 16 (App Router, Server Actions) · React 19 · TypeScript |
| Design | Tailwind CSS 4 · Cormorant Garamond + Manrope · palette orange / blanc / noir |
| Base de données | PostgreSQL via Drizzle ORM (PGlite embarqué si `DATABASE_URL` est vide) |
| Authentification | Sessions JWT signées (cookie httpOnly) · mots de passe bcrypt · rôles apprenant / admin |
| Médias | Vercel Blob (si configuré) ou dossier `public/uploads` |

## Démarrage local

```bash
npm install
cp .env.example .env.local   # facultatif en local
npm run dev                  # http://localhost:3000
```

Au premier lancement, la base est créée et initialisée automatiquement (tarifs, 9 formations, 2 centres, FAQ, galerie).
Administrateur initial : `admin@hermanfashion.cm` (ou `ADMIN_EMAIL`). Son mot de passe est `ADMIN_PASSWORD` s'il est défini
*avant* le premier démarrage ; sinon un mot de passe aléatoire est généré et affiché une seule fois dans les journaux du serveur.
Il se change ensuite dans l'administration → « Changer mon mot de passe ».
Mot de passe oublié : dans Vercel, ajoutez `ADMIN_RESET_EMAIL` (e-mail d'un administrateur) et `ADMIN_RESET_PASSWORD`
(nouveau mot de passe, 8 caractères minimum), puis redéployez. Le changement est appliqué une seule fois ; supprimez ensuite ces deux variables.

## Mise en ligne recommandée : Vercel + Neon (≈ 15 minutes)

1. Créez une base PostgreSQL gratuite sur **neon.tech** et copiez la chaîne de connexion.
2. Poussez ce dossier sur GitHub, puis importez le dépôt sur **vercel.com**.
3. Dans *Settings → Environment Variables*, renseignez : `DATABASE_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`,
   `NEXT_PUBLIC_SITE_URL`. `AUTH_SECRET` est facultatif : sans elle, le site crée sa propre clé au premier démarrage.
4. Dans *Storage*, créez un **Blob store** et liez-le au projet (ajoute `BLOB_READ_WRITE_TOKEN`) : **obligatoire** pour que
   l'administration puisse envoyer des photos (sur Vercel, le disque du serveur n'est pas conservé).
5. Déployez. Les tables sont créées et remplies au premier démarrage.
6. Branchez votre nom de domaine dans *Settings → Domains*.

## Hébergement sur serveur (VPS)

```bash
npm ci && npm run build
AUTH_SECRET=... ADMIN_PASSWORD=... npm start   # idéalement avec PM2 derrière Nginx (HTTPS)
```
Sans `DATABASE_URL`, les données sont stockées dans `.data/pglite` (à sauvegarder régulièrement).

## Premiers réglages dans l'administration (`/admin`)

1. **Contenus & coordonnées** : téléphone, WhatsApp (active le bouton flottant), e-mail, horaires, conditions d'admission,
   histoire et équipe (ces sections restent masquées tant qu'elles sont vides).
2. **Formations** : cocher pour chaque spécialité les durées confirmées par la direction, compléter objectifs, compétences
   et contenu (un élément par ligne), remplacer les photos si souhaité.
3. **Références administratives** : vérifier le numéro d'arrêté pré-rempli (relevé sur la banderole de l'établissement).
4. **Photos & vidéos** : ajouter les vidéos de présentation, d'immersion et de témoignages (fichier ou lien YouTube/Facebook/TikTok).
5. **Témoignages** : uniquement des témoignages authentiques ; la section apparaît dès le premier témoignage publié.

## Gérer le site sans développeur

- **Images du site** (`/admin/images`) : chaque photo des bannières et des pages (accueil, établissement, formations,
  connexion, inscription, accueil des visiteurs, image de partage) se remplace depuis le téléphone ou la galerie, avec sa
  description. Les textes de la bannière d'accueil (titre, sous-titre, boutons, étiquette) se modifient au même endroit.
- **Photos & vidéos** (`/admin/galerie`) : ajout en lot, titre, description, catégorie, ordre, remplacement, suppression.
- **Bouton WhatsApp** : flottant, aux couleurs de l'emblème ; numéro dans *Contenus & coordonnées* (valeur de départ
  +237 674 407 046).

## Registre des visiteurs, diplômés et rapports

- **Registre des visiteurs** (`/admin/visiteurs`) : page publique `/visite` ouverte par le QR code de l'affiche
  (`/admin/visiteurs/affiche`, une affiche par centre possible), saisie manuelle à l'accueil, suivi (nouveau, rappelé,
  inscrit, sans suite), export Excel. Un même numéro enregistré deux fois en moins de 30 minutes n'est compté qu'une fois.
- **Diplômés** : dans un dossier validé, *Marquer diplômé* (date et promotion) ; l'apprenant reçoit une notification.
- **Rapports** (`/admin/rapports`) : récapitulatif par période ou par mois (visiteurs, demandes, validations, diplômés,
  encaissements, reste à percevoir, formations), rapport rédigé automatiquement, bouton *Copier pour une IA* (texte prêt
  à coller dans ChatGPT, Claude ou Gemini) et fichier de données JSON.

## Parcours d'inscription et de paiement (V1)

Candidat : crée son compte → choisit formation + durée → consulte le récapitulatif → soumet sa demande (référence `HF-AAAA-XXXX`)
→ règle en espèces auprès de la direction.
Administration : *Inscriptions & paiements* → ouvre le dossier → **Confirmer le paiement** (montant, tranche, date, n° de reçu).
Le statut se met à jour automatiquement (en attente → paiement partiel → paiement confirmé) et l'apprenant est notifié.
La direction **valide** ensuite l'inscription. Un paiement saisi par erreur peut être supprimé (montants recalculés).

## Architecture

```
src/
  app/(site)/        pages publiques + espace apprenant (/espace)
  app/admin/         tableau de bord administrateur
  app/actions/       Server Actions (auth, apprenant, admin) — toutes les autorisations sont vérifiées côté serveur
  db/                schéma Drizzle, connexion, données initiales
  lib/               auth, accès aux données, logique d'inscription, IA, stockage
  components/        interface (header, cartes, formulaires, bouton WhatsApp…)
drizzle/             migrations SQL
```

### Évolutions prévues (déjà anticipées dans le code)

- **Mobile Money / carte** : table `payments.method` (`orange_money`, `mtn_momo`, `carte`) — brancher un fournisseur
  (CinetPay, NotchPay…) qui appellera `recomputeEnrollment` après confirmation.
- **Parrainage** : colonnes `users.referralCode` et `users.referredById` déjà présentes ; le mode de paiement choisi
  (unique / tranches) est enregistré sur chaque inscription pour le calcul futur des commissions.
- Attestations numériques, suivi pédagogique, espace formateur : nouveaux rôles sur `users.role`.

## Commandes utiles

```bash
npm run dev            # développement
npm run build          # build de production
npm run start          # serveur de production
npx drizzle-kit generate --name <nom>   # nouvelle migration après modification de src/db/schema.ts
```

## Applis, salon et paiements à distance

- **Appli Herman Fashion** (publique) : le site s'installe comme une appli sur Android (bannière « Télécharger l'appli » à l'ouverture, et bouton dans Mon espace → Mon profil). Sur iPhone : Partager → Sur l'écran d'accueil.
- **Appli Herman Fashion Admin** : s'installe depuis l'administration (bannière, ou Mon compte → Application). Icône à part, ouvre seulement l'administration.
- **Notifications sonores** : Mon compte → Notifications sonores. Les clés sont créées automatiquement (ou `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY`). Sur iPhone, il faut iOS 16.4 ou plus et l'appli installée sur l'écran d'accueil.
- **Caisse du salon** : Administration → Salon (caisse) pour créer un compte caissière ; elle se connecte et arrive sur `/caisse`.
- **Captures de paiement** : numéros Orange Money / MTN dans Contenus & coordonnées ; les captures arrivent dans Inscriptions & paiements. Elles demandent le stockage Vercel Blob (`BLOB_READ_WRITE_TOKEN`) pour être conservées.

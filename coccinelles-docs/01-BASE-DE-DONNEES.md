# 🗄️ 01 — BASE DE DONNÉES (MySQL / MariaDB)
# Fichier : 01-BASE-DE-DONNEES.md
# Description : Modèle de données réel du projet — 24 tables, relations,
# migrations, configuration Sequelize
# Source de vérité : database/schema.sql (non recopié ici, pour éviter tout écart)

---

## 📋 LES 24 TABLES

| # | Table | Rôle | Liée à |
|---|---|---|---|
| 1 | `users` | Tous les comptes : parents, admins, super admins (mot de passe bcrypt ou compte Google) | — |
| 2 | `enfants` | Enfants d'un parent : identité, groupe, santé (allergies, médicaments, médecin), jours de présence | users |
| 3 | `inscriptions` | Demande d'inscription d'un enfant et son statut (en attente → accepté / refusé / liste d'attente…) | enfants, users |
| 4 | `inscription_documents` | Pièces justificatives jointes à une demande d'inscription | inscriptions |
| 5 | `absences` | Absences déclarées par les parents (motif, justificatif, validation par l'équipe) | enfants, users |
| 6 | `suivi_quotidien` | Journal du jour d'un enfant : repas, siestes, biberons, selles, humeur, activités, température | enfants, users |
| 7 | `emargements` | Pointage arrivée / départ de chaque enfant (sert aux rapports de présence) | enfants, users |
| 8 | `documents` | Documents échangés avec les familles (catégorie, visibilité parent) | users, enfants, inscriptions |
| 9 | `messages` | Messagerie interne parent ↔ équipe, avec fil de réponses et pièce jointe | users, messages |
| 10 | `notifications` | Notifications dans l'application, traduisibles (code + paramètres) | users |
| 11 | `actualites` | Articles publiés sur le site public | users |
| 12 | `menus` | Menus (déjeuner + goûter du lundi au vendredi) — cycle de 4 semaines | users |
| 13 | `galerie_albums` | Albums photos (visibles parents et/ou public) | users |
| 14 | `galerie_photos` | Photos : 3 fichiers par photo (original, web, miniature) | galerie_albums, users |
| 15 | `photo_enfants` | Table pivot : quels enfants apparaissent sur quelle photo | galerie_photos, enfants |
| 16 | `consentements_photo` | Consentement RGPD photo par enfant (date + IP de preuve) | enfants, users |
| 17 | `cms_pages` | Contenu modifiable des pages du site (présentation, tarifs, mentions…) | users |
| 18 | `equipe_membres` | Membres de l'équipe affichés sur le site (photo, fonction, ordre) | — |
| 19 | `deux_facteurs` | Code de connexion à 6 chiffres (empreinte seulement), compteur d'erreurs, blocage | users |
| 20 | `parametres` | Interrupteurs du super admin (espace parents, création de comptes) | users |
| 21 | `documents_publics` | Documentation PDF téléchargeable par tous (page Présentation) | — |
| 22 | `fermetures` | Calendrier des fermetures de la crèche (page Présentation) | — |
| 23 | `partenaires` | Partenaires de la crèche : nom, catégorie, logo, lien (page Présentation) | — |
| 24 | `appareils_confiance` | « Faire confiance à cet appareil » : plus de code email pendant 30 j (parents) / 24 h (équipe) — empreinte de la clé seulement | users |

> Le plan initial prévoyait 15 tables. Se sont ajoutées en cours de projet :
> `inscription_documents`, `emargements`, `equipe_membres`, `deux_facteurs`, `parametres`,
> puis `documents_publics`, `fermetures`, `partenaires` (sections de la page Présentation)
> et `appareils_confiance` (double authentification).

---

## 🔗 RELATIONS PRINCIPALES

```
users (1) ────< (N) enfants (1) ────< (N) inscriptions ────< (N) inscription_documents
  │                   │                        │
  │                   ├────< absences          └────< documents
  │                   ├────< suivi_quotidien
  │                   ├────< emargements
  │                   ├────< consentements_photo
  │                   └────< photo_enfants >──── galerie_photos >──── galerie_albums
  │
  ├────< messages (expéditeur / destinataire ; réponse → messages.parent_id)
  ├────< notifications
  ├────< documents
  ├──── (1) deux_facteurs
  └──── auteur / rédacteur de : actualites, menus, galerie_albums, cms_pages, parametres
```

### Règles de suppression (clés étrangères)
| Cas | Règle | Pourquoi |
|---|---|---|
| Suppression d'un compte parent | `CASCADE` vers enfants, messages, notifications, deux_facteurs | Droit à l'effacement (RGPD) : aucune donnée orpheline |
| Suppression d'un enfant | `CASCADE` vers émargements, consentements | Idem |
| Suppression d'un album | `CASCADE` vers ses photos | Pas de photo sans album |
| Auteur d'une page CMS ou d'un réglage supprimé | `SET NULL` | Le contenu reste, seul l'auteur disparaît |
| Document lié à une inscription supprimée | `SET NULL` | Le document reste consultable |
| Auteur d'un suivi, d'un émargement, d'une actualité, d'un menu, d'un album ou d'une photo supprimé | `SET NULL` (migration 011) | Les données des enfants et les contenus restent ; seul le lien vers l'auteur disparaît. Avant la migration 011 : `CASCADE` (anomalie AN-02) |
| Compte de l'équipe ayant échangé des messages ou déposé des documents | Suppression **refusée** par l'API (409), désactivation proposée | Les messages et documents seraient effacés en cascade |
| Période d'absence ou de fermeture | `CHECK (date_fin >= date_debut)` (migration 011) | La base refuse une fin avant le début, même hors de l'API |

---

## 🧠 CHOIX DE CONCEPTION À EXPLIQUER

1. **Une seule table `users` avec un champ `role`** (`parent`, `admin`, `super_admin`) :
   les trois profils partagent la connexion, seuls les droits changent.
2. **`deux_facteurs` est une table séparée** de `users` : aucune requête sur les
   utilisateurs ne peut exposer un code ou un compteur ; on ne stocke qu'une
   **empreinte HMAC** du code, jamais le code lui-même.
3. **`consentements_photo` garde la date et l'IP** du consentement : preuve en cas
   de contrôle (RGPD). Sans consentement, la photo est servie **floutée**.
4. **`galerie_photos` stocke 3 chemins** (original, web, miniature) générés par
   Sharp : la galerie charge les miniatures, le téléchargement l'original.
5. **`notifications.code` + `params`** : le texte est retrouvé dans la langue du
   lecteur (FR / EN) au lieu d'être figé en français.
6. **`menus` en cycle de 4 semaines** : 4 menus à saisir pour toute l'année ; la
   semaine affichée est calculée à partir de la date.
7. **`users.refresh_token`** : le jeton de rafraîchissement est stocké pour
   pouvoir **révoquer** une session (déconnexion, changement de mot de passe).
8. **`parametres` (clé / valeur)** : réglages modifiables sans redéployer
   (lancement en deux temps : site vitrine, puis inscriptions en mars 2027).

---

## 🔄 MIGRATIONS (database/migrations/)

`schema.sql` crée une base neuve. Pour une base **déjà en service** (locale ou
Alwaysdata), chaque évolution est livrée sous forme de migration à exécuter une
seule fois, dans l'ordre :

| Migration | Contenu |
|---|---|
| `001_connexion_google.sql` | `users.google_id`, mot de passe facultatif (comptes Google) |
| `002_biberons_detail.sql` | Détail des biberons dans le suivi quotidien |
| `003_selles_detail.sql` | Détail des selles dans le suivi quotidien |
| `004_notifications_code.sql` | `notifications.code` + `params` (notifications traduites) |
| `005_parametres.sql` | Table `parametres` (interrupteurs du super admin) — `INSERT IGNORE`, relançable |
| `006_deux_facteurs.sql` | Table `deux_facteurs` + déconnexion de toutes les sessions |
| `007_menus_allergenes.sql` | `menus.lundi_allergenes` … `vendredi_allergenes` : allergènes présents chaque jour |
| `008_presentation_contenus.sql` | Tables `documents_publics`, `fermetures`, `partenaires` (page Présentation, gérées par le super admin) |
| `009_appareils_confiance.sql` | Table `appareils_confiance` (« Faire confiance à cet appareil ») |
| `010_suppression_compte.sql` | `users.suppression_demandee_le` : « Supprimer mon compte » (parent dont un enfant est accepté) |
| `011_integrite_donnees_equipe.sql` | 6 colonnes d'auteur en `ON DELETE SET NULL` (AN-02) ; `CHECK` sur les dates d'absences et de fermetures (AN-05) — relançable |
| `012_collation_unicode.sql` | Base et 24 tables en `utf8mb4_unicode_ci` (identique MySQL / MariaDB) — relançable, opération lourde |

`schema.alwaysdata.sql` : même schéma, adapté à l'hébergeur (MariaDB, sans
`CREATE DATABASE`).

**Suivi des migrations (depuis la migration 011)** : la table technique
`schema_migrations` (hors des 24 tables métier) enregistre les migrations
appliquées. `backend/scripts/migrer.js` les applique dans l'ordre, ne rejoue
jamais une migration terminée, reprend une migration interrompue seulement si elle
est marquée « IDEMPOTENTE : oui », et s'arrête si un fichier déjà exécuté a changé.
Une base créée avant ce suivi est d'abord « référencée » (`migrer.js reference 010`).
Détails : `DP-10-CORRECTIONS-ET-NON-REGRESSION/MIGRATIONS-ET-INTEGRITE.md`.

---

## ⚙️ CONFIGURATION SEQUELIZE (backend/src/config/database.js)

```javascript
const sequelize = new Sequelize(DB_NAME, DB_USER, DB_PASSWORD, {
  host, port,
  dialect: 'mysql',                         // MySQL 8 en local, MariaDB sur Alwaysdata
  logging: NODE_ENV === 'development' ? console.log : false,
  pool:   { max: 10, min: 0, acquire: 30000, idle: 10000 },
  define: { underscored: true, timestamps: true,
            createdAt: 'created_at', updatedAt: 'updated_at' }
});
```
- 24 modèles : 23 fichiers dans `backend/src/models/` + la table pivot
  `photo_enfants`, définie dans `models/index.js` (avec les associations).
- **Requêtes paramétrées** par Sequelize : protection contre l'injection SQL.
- **Transactions** avec verrou de ligne là où deux requêtes simultanées
  pourraient tricher (ex. vérification du code 2FA).

---

## 📌 RÈGLES IMPORTANTES BDD

1. Clés étrangères avec `ON DELETE CASCADE` (données qui appartiennent au compte ou à l'enfant) ou `SET NULL` (lien d'auteur) : jamais de données orphelines, jamais de perte des données d'une famille à la suppression d'un compte de l'équipe.
2. Jamais de mot de passe en clair : **bcrypt (coût 12)** ; jamais de code 2FA en clair : **HMAC-SHA256**.
3. Index sur les colonnes souvent filtrées (`user_id`, `enfant_id`, `statut`, dates).
4. `created_at` sur toutes les tables sauf `parametres` ; `updated_at` sauf sur `documents`, `galerie_photos`, `inscription_documents`, `messages`, `notifications`, `appareils_confiance` et `photo_enfants`.
5. Désactivation (`actif = FALSE`) plutôt que suppression quand l'historique compte.
6. RGPD : un compte supprimé emporte ses données ; les comptes non confirmés
   sont supprimés automatiquement au bout de 24 h.
7. Toute évolution du schéma = mise à jour de `schema.sql` **et**
   `schema.alwaysdata.sql` **et** une nouvelle migration numérotée.

---

## 📜 SCHÉMA SQL COMPLET

Le schéma complet n'est **plus recopié** dans ce document : la copie précédente
s'était arrêtée avant la migration 007 et reproduisait l'erreur AN-01 (constat A2
de DP-06). Références à jour :

- `database/schema.sql` : installation initiale (MySQL 8, `CREATE DATABASE` inclus) ;
- `database/schema.alwaysdata.sql` : même contenu sans `CREATE DATABASE` / `USE` (phpMyAdmin) ;
- `coccinelles-docs/DP-06-BASE-DE-DONNEES/MPD.sql` : structure réelle de la base Docker au 26/11/2026 (avant la migration 011).

Installation vérifiée le 27/11/2026 sur MySQL 8.0.46, MariaDB 11.4 et MariaDB 10.11
(24 tables métier + `schema_migrations`, aucune erreur) : voir
`DP-10-CORRECTIONS-ET-NON-REGRESSION/MIGRATIONS-ET-INTEGRITE.md`.

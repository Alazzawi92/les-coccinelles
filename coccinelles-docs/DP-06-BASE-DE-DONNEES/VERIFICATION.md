# Vérification de cohérence — Base de données

**Projet :** Les Coccinelles · **Commit analysé :** `e67fb63` · **Date de l'analyse :** 26/11/2026

> **Périmètre.** Ce contrôle compare `database/schema.sql`, `database/schema.alwaysdata.sql`,
> `database/migrations/`, `backend/src/models/`, les associations Sequelize, la base Docker
> actuelle et la documentation Markdown (`coccinelles-docs/`).
> **Aucune correction n'a été apportée.** Les anomalies et pistes d'amélioration sont
> seulement décrites. La base Docker a été lue en lecture seule ; les essais d'exécution des
> scripts ont eu lieu dans des conteneurs **jetables**, supprimés ensuite.

## 1. Méthode et vérifications réalisées

| # | Vérification | Outil | Résultat |
|---|---|---|---|
| V1 | Inventaire des tables, colonnes, index et clés de la base Docker | `information_schema`, `mysqldump --no-data` (lecture seule) | 24 tables, 249 colonnes, 70 index, 32 FK |
| V2 | Comparaison `schema.sql` ↔ `schema.alwaysdata.sql` | `diff` en ignorant les espaces | Identiques, sauf les lignes 1-7 de `schema.sql` (en-tête, `CREATE DATABASE`, `USE`) |
| V3 | Exécution de `schema.sql` sur une base neuve | Conteneur `mysql:8.0` jetable | **Échec** : `ERROR 1064 at line 271`, **11 tables** créées sur 24 |
| V4 | Exécution de `schema.alwaysdata.sql` sur une base neuve | Conteneur `mariadb:10.11` jetable | **Même échec** sur `notifications`, **11 tables** créées |
| V5 | Exécution d'une **copie corrigée** de `schema.sql` (scratchpad, source inchangée), puis comparaison avec la base Docker | Conteneur jetable + `diff` des structures | 24 tables ; mêmes colonnes, types, clés et index. Écarts : collation, position de 3 colonnes, nom d'1 contrainte, 1 commentaire (voir A3, A4) |
| V6 | Exécution de `MPD.sql` (ce dossier) | Conteneur jetable + `diff` | Structure **identique** à la base Docker (seule différence d'affichage : `CHARACTER SET` explicite sur 3 colonnes) |
| V7 | Comparaison automatique **modèles Sequelize ↔ colonnes réelles** | Script temporaire exécuté dans le conteneur backend, puis supprimé | **24 modèles, 249 attributs, aucun écart** (présence, type, `NULL`, valeurs `ENUM`, longueurs) |
| V8 | Inventaire des associations | Lecture de `models/index.js` | 53 associations ; comparaison avec les 32 FK au § 5 |
| V9 | Rendu des diagrammes Mermaid de ce dossier | Chrome sans interface + Mermaid 11 | 10 diagrammes sur 10 rendus sans erreur |
| V10 | Historique des fichiers SQL | `git log -S`, `git log --diff-filter=A` | Dates d'introduction citées ci-dessous |

---

## 2. Nombre exact de tables et de modèles

| Source | Tables / modèles | Commentaire |
|---|---|---|
| Base Docker (`information_schema`) | **24 tables** | Référence de l'état réel |
| `database/schema.sql` — instructions `CREATE TABLE` | **24** | En-tête du fichier (ligne 3) : « **20 tables** » → **faux** |
| `database/schema.sql` — tables réellement créées sur base neuve | **11** | Arrêt sur l'erreur A1 |
| `database/schema.alwaysdata.sql` | 24 déclarées / 11 créées | Même contenu, même erreur |
| `backend/src/models/*.js` | **23 fichiers** | + `photo_enfants`, défini dans `index.js` (ligne 100) = **24 modèles** |
| Modèles exportés par `models/index.js` | **23** | `PhotoEnfant` non exporté (utilisé seulement via `belongsToMany`) |
| `coccinelles-docs/01-BASE-DE-DONNEES.md` — liste (lignes 9-36) | 24 tables | Correct |
| `01-BASE-DE-DONNEES.md` — bloc « SCHÉMA SQL COMPLET » (lignes 154-570) | **20 `CREATE TABLE`** | Incomplet (voir A2) |
| `01-BASE-DE-DONNEES.md`, ligne 132 | « **19 modèles** » | **Faux** : 23 fichiers, 24 modèles |
| `coccinelles-docs/CLAUDE.md`, `09-SYNTHESE-SOUTENANCE.md`, `README.md` | 24 tables | Correct |

---

## 3. Anomalies constatées

Niveaux : 🔴 **bloquant** (empêche une installation ou entraîne une perte de données),
🟠 **important**, 🟡 **mineur** (qualité, documentation).

### A1 🔴 `schema.sql` et `schema.alwaysdata.sql` ne s'exécutent plus sur une base neuve

- **Où** : `database/schema.sql`, lignes 276 à 285 (même erreur dans `schema.alwaysdata.sql`
  et dans la copie de `01-BASE-DE-DONNEES.md`, lignes 419 à 442).
- **Constat** : les colonnes `code` et `params` ont été insérées **à l'intérieur** de la
  liste `ENUM(` de la colonne `type` :

```sql
  type        ENUM(
  code           VARCHAR(60),                             -- Clé de traduction (notifications.<code>)
  params         JSON,                                    -- Valeurs du texte traduit
                'info',                                   -- Information générale
```

- **Preuve (V3, V4)** : MySQL 8.0 → `ERROR 1064 (42000) at line 271: You have an error in
  your SQL syntax … near 'code VARCHAR(60), params JSON,'`. Seules les **11 premières
  tables** sont créées (`users` à `menus`), et les 13 suivantes manquent, dont
  `notifications`, la galerie, `consentements_photo`, `deux_facteurs`, `parametres` et
  `appareils_confiance`. Résultat identique sur MariaDB 10.11.
- **Origine** : commit `eed83f8` (29/10/2026), le même qui ajoute la migration 004. La
  migration est correcte : c'est la reprise dans le schéma complet qui est mal placée.
- **Impact** : les bases **existantes** (Docker local, AlwaysData) ne sont pas touchées,
  car elles ont été créées avant ce commit puis mises à jour par les migrations. En
  revanche, une **nouvelle installation** échoue : `docker compose up` sur un volume vide
  (le fichier est monté dans `/docker-entrypoint-initdb.d/`), un nouveau poste ou une
  restauration complète.
- **Piste** : déplacer les deux colonnes après `) DEFAULT 'info',` (ordre de la base
  réelle : `type`, `code`, `params`, `lue`), puis rejouer le script dans un conteneur
  jetable, comme en V3.

### A2 🟠 `01-BASE-DE-DONNEES.md` annonce 24 tables mais sa « copie intégrale » n'en contient que 20

- **Question posée** : pourquoi le document annonce-t-il 24 tables alors que son bloc SQL
  semble incomplet ?
- **Constat** : la ligne 5 annonce « `database/schema.sql` (copié intégralement en fin de
  document) », et l'en-tête du bloc (ligne 159) indique « 24 tables ». Pourtant le bloc
  (lignes 154 à 570) ne contient que **20** `CREATE TABLE`.
- **Ce qui manque** (comparaison avec `schema.sql`) :
  - les tables `documents_publics`, `fermetures`, `partenaires` (migration 008) et
    `appareils_confiance` (migration 009) ;
  - les 5 colonnes `menus.*_allergenes` (migration 007) ;
  - la colonne `users.suppression_demandee_le` (migration 010).
- **Explication** : la copie correspond au schéma **après la migration 006 et avant la
  migration 007**. Elle contient `deux_facteurs` (006) et `parametres` (005), mais rien de
  ce qui vient de 007, 008, 009 ou 010. Les commits suivants (`e5ed4b8`, `aa6ced8`,
  `98b8226`, `94ec0e5`) ont mis à jour la **liste** des tables (lignes 9-36) et le
  **tableau des migrations** (lignes 102-113), mais pas la copie SQL. Le titre « 24 tables »
  est donc juste, et c'est la copie qui est restée en retard.
- **Constat associé** : la copie reproduit aussi l'erreur A1 (lignes 427-428).
- **Piste** : ne plus recopier le schéma dans la documentation et renvoyer vers
  `database/schema.sql` ou vers `MPD.sql`, ou bien générer la copie automatiquement.

### A3 🟡 Collations différentes entre le script et la base Docker

- **Constat** : `schema.sql` (ligne 6) demande `utf8mb4_unicode_ci`, mais **23 tables** de la
  base Docker sont en `utf8mb4_0900_ai_ci`. Seule `inscription_documents` est en
  `utf8mb4_unicode_ci` : c'est la seule table dont le `CREATE TABLE` précise la collation
  (`schema.sql`, ligne 200).
- **Cause** : `docker-compose.yml` crée la base par la variable `MYSQL_DATABASE`, avec la
  collation par défaut du serveur, **avant** d'exécuter le script. Le
  `CREATE DATABASE IF NOT EXISTS … COLLATE utf8mb4_unicode_ci` n'a donc aucun effet.
- **Impact actuel** : aucun constaté. Les jointures avec `inscription_documents` portent
  sur des clés entières. Une comparaison de **textes** entre deux tables de collations
  différentes pourrait provoquer l'erreur MySQL « Illegal mix of collations ». La collation
  `0900` est propre à MySQL 8, alors que la production tourne sur MariaDB.
- **Piste** : préciser `DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci` sur chaque table,
  ou `--collation-server` dans `docker-compose.yml`.

### A4 🟠 Historique des migrations incomplet et migrations non rejouables

- **Évolutions sans migration** : les colonnes `suivi_quotidien.siestes`,
  `inscriptions.preinscription`, `messages.piece_jointe` / `piece_jointe_nom` et les tables
  `emargements`, `inscription_documents`, `equipe_membres` ont été ajoutées à `schema.sql`
  le 16/07/2026 (commit `745dc47`), et `enfants.jours_presence` le 10/08/2026 (`3b4b3b7`).
  La première migration date du 13/10/2026 (`dc2e2e1`).
- **Traces dans la base Docker (V5)** : `jours_presence` est en dernière position, avec un
  commentaire SQL absent de tous les scripts ; `piece_jointe` et `piece_jointe_nom` sont
  placées après `created_at` ; la contrainte de `inscription_documents` s'appelle
  `fk_insc_doc_inscription` (au lieu d'un nom automatique) et son index n'est pas
  `idx_insc_doc_inscription`. Ces éléments montrent des modifications manuelles (`ALTER`)
  qui ne sont pas conservées dans le dépôt.
- **Pas de suivi des migrations appliquées** : aucune table n'enregistre quelles
  migrations ont été exécutées sur chaque base. Seul l'ordre des numéros et la discipline
  de l'opérateur le garantissent.
- **Migrations non idempotentes** : `ALTER TABLE … ADD COLUMN` (001, 002, 003, 004, 007,
  010) échoue si on la relance, car la colonne existe déjà. Les migrations 005, 006, 008
  et 009 utilisent `CREATE TABLE IF NOT EXISTS` et sont relançables ; 005 utilise aussi
  `INSERT IGNORE`. Appliquer 001 sur une base créée avec le `schema.sql` actuel échouerait
  (`google_id` existe déjà). C'est cohérent avec la règle « migration = base existante
  uniquement », mais rien ne l'empêche techniquement.
- **Migrations 002 / 003** : la table de nombres générée va de 0 à 19. Une ligne qui aurait
  plus de 20 biberons ou 20 selles ne serait reprise qu'en partie. Ce cas est irréaliste
  pour une journée de crèche, mais c'est une limite du script.
- **Piste** : un outil de migration versionné (Sequelize CLI / Umzug, avec une table
  `SequelizeMeta`), des migrations « montée / descente », et un script de reprise pour les
  évolutions antérieures à 001.

### A5 🔴 Supprimer un compte de l'équipe supprime ses contenus (cascade sur les auteurs)

- **Constat** : six clés étrangères d'**auteur** sont en `ON DELETE CASCADE` :
  `actualites.auteur_id`, `menus.redige_par`, `galerie_albums.cree_par`,
  `galerie_photos.cree_par`, `suivi_quotidien.redige_par` et `emargements.signe_par`.
- **Chemin réel dans le code** : `DELETE /api/users/:id`, réservé au super admin
  (`routes/user.routes.js`, ligne 88), appelle `user.destroy()` pour un compte qui n'est pas
  un parent (`controllers/userController.js`, ligne 217).
- **Conséquence déduite du schéma** : supprimer le compte d'une auxiliaire supprimerait
  **tous** les suivis quotidiens qu'elle a rédigés et les émargements qu'elle a saisis
  (données des familles), ainsi que ses actualités, ses menus et ses albums. Les fichiers
  des photos resteraient sur le disque, sans aucune ligne en base pour les référencer.
- **Non testé** : ce scénario n'a pas été exécuté (opération destructrice, et l'analyse
  devait rester en lecture seule). La conclusion repose sur les contraintes relevées dans
  `information_schema.REFERENTIAL_CONSTRAINTS`.
- **Contraste** : pour `inscriptions.traite_par`, `absences.valide_par`,
  `cms_pages.modifie_par` et `parametres.modifie_par`, le schéma utilise bien `SET NULL`.
- **Piste** : passer ces colonnes en nullable avec `ON DELETE SET NULL`, ou en `RESTRICT`,
  et désactiver le compte (`actif = 0`) plutôt que le supprimer.
- **Détail du code** : le commentaire de `supprimerUser` (lignes 201-202) et le test des
  lignes 211-213 prévoient qu'un admin puisse supprimer des parents, alors que la route
  n'accepte que `super_admin` : ce test ne peut jamais s'appliquer.

### A6 🟠 L'intégrité repose sur le SQL ; les modèles ne la décrivent pas

- **Constat** : aucun modèle ne déclare `references` ni `onDelete`, et aucune association de
  `models/index.js` ne précise `onDelete`. Les clés étrangères et les cascades n'existent que
  dans les scripts SQL.
- **Risque** : `database/seeds/index.js` (ligne 148) appelle
  `sequelize.sync({ force: false, alter: false })`. Sur une base incomplète (cas A1 : 11
  tables), cette commande **créerait les 13 tables manquantes à partir des modèles**, avec
  les règles par défaut de Sequelize, qui peuvent différer de celles du schéma (cascades,
  index, unicités composites). **Non testé** dans cette analyse.
- **Validation des ENUM** : un attribut `DataTypes.ENUM` n'est pas vérifié par
  `validate()`. Un test du 26/11/2026 (DP-03, § 1.5) a montré que
  `Inscription.build({ statut: 'nimporte_quoi' }).validate()` **accepte** la valeur. Seul le
  mode strict de MySQL la refuse, avec une erreur 500 et non une erreur 400 claire.
- **Piste** : déclarer `validate: { isIn: [[...]] }` sur les ENUM, et ne jamais utiliser
  `sync` hors d'une base de test.

### A7 🟡 Incohérences de types et de représentation

| Élément | Constat | Piste |
|---|---|---|
| Jours de présence | `enfants.jours_presence` est un tableau `JSON` ; `inscriptions.jours_souhaites` est un `VARCHAR(100)` séparé par des virgules (`inscription.validator.js`, ligne 89). Une même notion a deux formats | Unifier le format |
| Allergènes du menu | `menus.*_allergenes` : clés séparées par des virgules dans un `VARCHAR(255)`. Ce n'est pas la 1ʳᵉ forme normale, et rien ne contrôle en base que les clés font partie des 14 allergènes réglementaires | Table de référence `allergenes` + table associative, si des recherches deviennent nécessaires |
| Photo de l'équipe | `equipe_membres.photo` est un `VARCHAR(500)` qui contient un **texte JSON** `{web, miniature}` (commentaire de `schema.sql`, ligne 372) | Colonne `JSON` ou deux colonnes |
| Longueur des chemins | `users.avatar`, `enfants.photo`, `absences.justificatif`, `actualites.image`, `galerie_albums.couverture` : `VARCHAR(255)` ; les autres chemins : `VARCHAR(500)` | Harmoniser |
| Booléens nullables | `actif`, `publie`, `lu`, `lue`, `consenti`, `visible_*` ont une valeur par défaut, mais acceptent `NULL` : un 3ᵉ état est possible | `NOT NULL DEFAULT …` |
| Horodatages | `created_at` et `updated_at` acceptent `NULL` ; `parametres` n'a pas de `created_at` ; `documents`, `galerie_photos`, `inscription_documents`, `messages`, `notifications` et `appareils_confiance` n'ont pas de `updated_at`. Les modèles le reflètent (V7), mais `01-BASE-DE-DONNEES.md` (ligne 145) affirme « `created_at` / `updated_at` sur toutes les tables » | Corriger la documentation |
| Colonnes héritées | `suivi_quotidien.sieste_debut` / `sieste_fin` (remplacées par `siestes`), `biberon_ml` (remplacée par `biberons`), et `biberon_nb`, `selles`, `selles_nb`, recalculées par le serveur à partir des tableaux JSON : ce sont des données **dérivées**, stockées en double | Documenter ou supprimer après reprise |
| Contrôles de cohérence | Aucune contrainte `CHECK` : `date_fin >= date_debut` (absences, fermetures), plage de `temperature`, `tentatives >= 0`. Le contrôle des dates existe dans le code à la création (`absence.routes.js`, lignes 16-18 ; `fermeture.routes.js`, lignes 18-20), mais **`PUT /api/absences/:id` n'a pas de validateur** (`absence.routes.js`, ligne 45) | Ajouter des `CHECK` (pris en charge par MySQL 8.0.16+ et MariaDB) et le validateur manquant |

### A8 🟡 Numérotation et en-têtes de `schema.sql`

- L'en-tête (ligne 3) annonce « 20 tables », alors que le fichier en contient 24.
- Les commentaires « TABLE n » sont incohérents : 8 et 9 apparaissent deux fois (lignes 189,
  202, 223, 240), 15 aussi (350, 365), il n'y a pas de 16, la 18 (ligne 380) précède la 17
  (ligne 394), et on saute ensuite à 21-24.
- L'`INSERT INTO cms_pages` final (ligne 465) n'a pas de `IGNORE`. Comme `slug` est
  `UNIQUE`, une **seconde exécution** du script s'arrêterait sur un doublon, alors que les
  `CREATE TABLE IF NOT EXISTS` laissent penser que le script est relançable. Ce point est
  déduit du schéma, sans exécution.

### A9 🟡 Opérations en plusieurs écritures sans transaction

- `inscriptionController.creer` (lignes 141 à 157) : `Inscription.create` est suivi de
  `InscriptionDocument.create` pour chaque pièce, **sans transaction**. Si une pièce
  échouait, la demande resterait enregistrée avec des pièces manquantes, alors que la règle
  RG08 en exige 6.
- La transaction est en revanche bien utilisée là où elle est critique : suppression de
  compte (`suppressionCompte.service.js`, lignes 99-106) et vérification du code 2FA, avec
  verrou de ligne (`deuxFacteursController.js`, lignes 50-73).

---

## 4. Concordance modèles Sequelize ↔ schéma SQL (V7)

La vérification a été faite par un script temporaire, exécuté dans le conteneur backend
puis supprimé. Pour chacun des 24 modèles et des 249 attributs, il compare l'attribut à la
colonne réelle (`information_schema.COLUMNS`) : existence, famille de type, `allowNull` ↔
`IS_NULLABLE`, valeurs `ENUM` et longueur des `VARCHAR` / `CHAR`. Il recherche aussi les
colonnes de la base absentes des modèles.

**Résultat : aucun écart.** Les 24 tables ont un modèle, les 249 colonnes ont un attribut,
et types, `NULL`, `ENUM` et longueurs concordent.

Limites de cette vérification : les **valeurs par défaut** ne sont pas comparées une à une,
pas plus que les **index** et les **clés étrangères**. Les modèles ne déclarent ni index ni
FK (voir A6).

---

## 5. Associations Sequelize ↔ clés étrangères

| Clé étrangère SQL | Association(s) déclarée(s) | Constat |
|---|---|---|
| `enfants.user_id` | `User.hasMany(Enfant)` / `Enfant.belongsTo(User, 'parent')` | ✅ |
| `inscriptions.user_id`, `.enfant_id`, `.traite_par` | `hasMany` + `belongsTo` (`parent`, `enfant`, `admin`) | ✅ (`traite_par` : `belongsTo` seul) |
| `inscription_documents.inscription_id` | `Inscription.hasMany(…, 'pieces')` / `belongsTo` | ✅ |
| `absences.*` (3 FK) | `hasMany` + `belongsTo` (`parent`, `validateur`, `enfant`) | ✅ |
| `suivi_quotidien.enfant_id`, `.redige_par` | `Enfant.hasMany(…, 'suivis')`, `belongsTo` (`enfant`, `auteur`) | ✅ |
| `emargements.enfant_id`, `.signe_par` | `hasMany` + `belongsTo` (`enfant`, `signataire`) | ✅ |
| `documents.*` (3 FK) | `hasMany` × 3 + `belongsTo` × 3 | ✅ |
| `messages.expediteur_id`, `.destinataire_id`, `.parent_id` | 2 `User.hasMany`, 3 `belongsTo`, `Message.hasMany(…, 'reponses')` | ✅ (réflexive) |
| `notifications.user_id` | `hasMany` + `belongsTo` | ✅ |
| `actualites.auteur_id`, `menus.redige_par` | `hasMany` + `belongsTo` | ✅ |
| `galerie_albums.cree_par`, `galerie_photos.album_id`, `.cree_par` | `hasMany` + `belongsTo` | ✅ |
| `photo_enfants.photo_id`, `.enfant_id` | 2 `belongsToMany` via `PhotoEnfant` | ✅ |
| `consentements_photo.enfant_id` (UNIQUE), `.user_id` | `Enfant.hasOne(Consentement)` + `belongsTo` ; `User.hasMany` | ✅ `hasOne` cohérent avec l'unicité |
| `cms_pages.modifie_par` | `hasMany` + `belongsTo` | ✅ |
| `parametres.modifie_par` | `Parametre.belongsTo(User)` seulement | ✅ (pas d'inverse, non nécessaire) |
| `deux_facteurs.user_id` | **Aucune association** | 🟡 Relation manquante côté ORM : la table est lue par `findByPk(user.id)`, ce qui fonctionne, mais `include` est impossible |
| `appareils_confiance.user_id` | **Aucune association** | 🟡 Même remarque (lecture par `where: { user_id }`) |

**Bilan** : 30 FK sur 32 ont leur association, et toutes les associations correspondent à
une FK réelle. Les deux manquantes (`DeuxFacteurs`, `AppareilConfiance`) n'empêchent aucun
fonctionnement : ces tables sont toujours lues par la clé du compte. Il n'y a **aucune
relation manquante côté base** : toute colonne `*_id` ou d'auteur a sa clé étrangère.

---

## 6. Index : redondants, manquants, à composer

| Constat | Détail | Piste |
|---|---|---|
| 🟡 Index **redondant** | `users.idx_users_email` duplique l'index unique `users.email` | Supprimer `idx_users_email` |
| 🟡 Index peu sélectif | `notifications.idx_notifications_lue` (booléen). Les requêtes filtrent toujours sur `user_id` d'abord (`notificationController.js`, lignes 8, 18, 27, 34) | Index composite `(user_id, lue)` à la place des deux index séparés |
| 🟡 Index **manquant** probable | `absences` : la recherche des absences d'un jour filtre sur `date_debut <= ? AND date_fin >= ?` (`absenceController.js`, lignes 134-141). Aucun index sur ces dates | Index `(date_debut, date_fin)`, **à confirmer par `EXPLAIN`** quand la volumétrie augmentera |
| 🟡 Index composite utile | `inscriptions` : vérification d'une demande active par `(enfant_id, statut)` (`inscriptionController.js`, lignes 123-125). Seul `enfant_id` est indexé (index automatique de la FK) | `(enfant_id, statut)`, optionnel |
| ✅ Index d'unicité métier | `unique_suivi`, `unique_emargement`, `unique_semaine`, `consentements_photo.enfant_id` | Ils servent aussi d'index de recherche |
| ✅ FK toutes indexées | Exigence d'InnoDB, vérifiée : 32 FK, toutes couvertes par un index | — |

Aucun `EXPLAIN` n'a été exécuté pour ce dossier. Avec les volumes actuels (base de
développement : quelques dizaines de lignes par table), aucun problème de performance
n'est mesurable : ces pistes visent la montée en charge.

---

## 7. Incohérences entre la documentation et le code

| Document, ligne | Affirmation | État réel | Piste |
|---|---|---|---|
| `01-BASE-DE-DONNEES.md`, l. 5 et 154 | « copié intégralement » | Copie arrêtée avant la migration 007 (A2) | Renvoyer vers `schema.sql` / `MPD.sql` |
| `01-BASE-DE-DONNEES.md`, l. 132-133 | « 19 modèles … `photo_enfants` n'a pas de modèle propre » | 23 fichiers + 1 modèle défini dans `index.js` = 24 | Corriger |
| `01-BASE-DE-DONNEES.md`, l. 145 | « `created_at` / `updated_at` sur toutes les tables » | Faux pour 8 tables (A7) | Corriger |
| `01-BASE-DE-DONNEES.md`, l. 144 | Index « sur … dates » | Index sur `date_suivi`, `date_presence`, `date_fin` (fermetures) ; aucun sur les dates d'absence | Préciser |
| `01-BASE-DE-DONNEES.md`, l. 47-61 | Schéma des relations | `appareils_confiance` absent ; liens `users → absences / suivi / emargements` (auteur, validateur) non représentés | Remplacer par le diagramme global de `DIAGRAMMES.md` |
| `01-BASE-DE-DONNEES.md`, l. 63-70 | Règles de suppression | Exactes, mais la cascade sur les **auteurs** (A5) n'est pas signalée | Ajouter |
| `01-BASE-DE-DONNEES.md`, l. 115-116 | « `schema.alwaysdata.sql` : même schéma, adapté (MariaDB, sans `CREATE DATABASE`) » | Exact : seule différence = lignes 1-7 | — |
| `database/schema.sql`, l. 3 | « 20 tables » | 24 | Corriger |
| `01-BASE-DE-DONNEES.md`, l. 148 | Comptes non confirmés supprimés au bout de 24 h | **Exact** : `nettoyage.service.js`, lignes 17-30 (toutes les heures) | — |

---

## 8. Pistes d'amélioration (synthèse, sans correction appliquée)

Classées par priorité :

1. 🔴 **Réparer `schema.sql` / `schema.alwaysdata.sql`** (A1), puis ajouter un contrôle
   automatique : chargement du schéma dans un conteneur MySQL jetable à chaque push
   (intégration continue).
2. 🔴 **Revoir les cascades sur les auteurs** (A5) : `SET NULL` ou `RESTRICT`, et
   désactivation plutôt que suppression des comptes de l'équipe.
3. 🟠 **Outil de migration versionné** (A4), avec une table de suivi des migrations
   appliquées et des scripts relançables.
4. 🟠 **Validation des ENUM dans les modèles** ou par express-validator (A6), pour obtenir
   une erreur 400 au lieu d'une erreur 500.
5. 🟠 **Mettre à jour `01-BASE-DE-DONNEES.md`** (A2, § 7).
6. 🟡 Une transaction dans `inscriptionController.creer` (A9).
7. 🟡 Contraintes `CHECK` sur les dates et les plages ; validateur sur
   `PUT /api/absences/:id` (A7).
8. 🟡 Index : supprimer `idx_users_email`, créer `(user_id, lue)` sur `notifications`,
   étudier `(date_debut, date_fin)` sur `absences` (§ 6).
9. 🟡 Collation explicite sur toutes les tables (A3) ; relever la version de MariaDB en
   production.
10. 🟡 Agrégation en une seule requête `GROUP BY statut` pour les statistiques
    d'inscription (aujourd'hui 7 requêtes `COUNT`, voir `EXTRAITS-CODE.md`, § 11).
11. 🟡 Déclarer les associations `User.hasOne(DeuxFacteurs)` et
    `User.hasMany(AppareilConfiance)` (§ 5).

---

## 9. Points vérifiés et conformes

- Les **24 tables** de la base Docker ont chacune un modèle Sequelize, et les 249 colonnes
  concordent avec les modèles (V7).
- Les **32 clés étrangères** sont toutes indexées et cohérentes avec la nullabilité : tous
  les `SET NULL` portent sur des colonnes nullables.
- Les **règles « une fois par jour »** et l'**unicité du consentement** sont garanties par
  la base, et pas seulement par le code.
- Les **secrets de connexion** (code 2FA, clé d'appareil) ne sont stockés que sous forme
  d'empreinte (`CHAR(64)`).
- L'**effacement RGPD** d'un compte parent est complet en base (cascades) et sur disque
  (service), dans une transaction. Il a été testé manuellement le 26/11/2026
  (`EXTRAITS-CODE.md`, § 15).
- `schema.sql` et `schema.alwaysdata.sql` sont **identiques**, à l'en-tête près.
- Le code d'accès aux données n'emploie que des requêtes paramétrées (Sequelize, et
  `replacements` pour l'unique requête SQL brute).

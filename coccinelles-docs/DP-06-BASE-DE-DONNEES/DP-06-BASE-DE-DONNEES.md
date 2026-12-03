# DP-06 — Concevoir la base relationnelle et développer les composants d'accès aux données

| | |
|---|---|
| **Titre visé** | Concepteur Développeur d'Applications (CDA — RNCP37873) |
| **Candidate** | Sabah AL-AZZAWI |
| **Projet** | Les Coccinelles — plateforme web d'une crèche (site public, espace parents, back office) |
| **Activité-type 2** | Concevoir et développer une application sécurisée organisée en couches |
| **Exemple professionnel** | Concevoir la base relationnelle et développer les composants d'accès aux données |
| **Commit Git analysé** | `e67fb63` (branche `main`, 26/11/2026 12:32) — « fix(securite): champs enfant en liste blanche, fichiers d'autrui protégés » |
| **Date de l'analyse** | 26 novembre 2026 |
| **Soutenance** | 15 décembre 2026 |

> **Méthode.** Tous les chiffres de ce dossier ont été obtenus à partir du code source du
> commit `e67fb63` et de la base MySQL du conteneur Docker de développement
> (`coccinelles-mysql`), interrogée **en lecture seule** (`information_schema`,
> `mysqldump --no-data`). Aucune donnée n'a été lue ni modifiée dans les tables, et aucun
> fichier source n'a été changé.
> Les modèles MCD, MLD et MPD de ce dossier ont été **reconstitués à partir de l'existant**.
> Ils servent à documenter l'architecture actuelle, et non une conception antérieure au code.

## Fichiers du dossier

| Fichier | Contenu |
|---|---|
| `DP-06-BASE-DE-DONNEES.md` | Ce document : chiffres clés, dictionnaire des données, contraintes, relations, migrations, MySQL / MariaDB, justification des choix |
| `MCD.md` | Modèle conceptuel (Merise) : entités, associations, cardinalités, règles de gestion |
| `MLD.md` | Modèle logique relationnel |
| `MPD.sql` | Modèle physique réel (structure de la base Docker, sans données) |
| `DIAGRAMMES.md` | Diagrammes Mermaid (global et par domaine) |
| `EXTRAITS-CODE.md` | Extraits réels du code d'accès aux données (Sequelize) |
| `VERIFICATION.md` | Contrôle de cohérence entre schémas, migrations, modèles, base et documentation |

---

## 1. Chiffres clés (vérifiés)

| Élément | Valeur | Source de la mesure |
|---|---|---|
| Tables dans la base Docker | **24** | `information_schema.TABLES` |
| `CREATE TABLE` dans `database/schema.sql` | **24** | Lecture du fichier |
| Tables réellement créées par `schema.sql` sur une base neuve | **11** | Test dans un conteneur MySQL 8.0 jetable : erreur de syntaxe sur `notifications` (voir `VERIFICATION.md`, anomalie A1) |
| Colonnes | **249** | `information_schema.COLUMNS` |
| Clés primaires | **24** (dont 1 composite : `photo_enfants`, et 2 clés naturelles : `deux_facteurs.user_id`, `parametres.cle`) | `information_schema.STATISTICS` |
| Clés étrangères | **32** : **25** `ON DELETE CASCADE`, **7** `ON DELETE SET NULL` | `information_schema.REFERENTIAL_CONSTRAINTS` |
| Contraintes `UNIQUE` (hors clés primaires) | **8** | `information_schema.STATISTICS` |
| Index au total (PK + UNIQUE + index simples) | **70** (24 PK, 8 UNIQUE, 38 non uniques) | `information_schema.STATISTICS` |
| Colonnes de type `JSON` | **6** | `information_schema.COLUMNS` |
| Fichiers de modèle Sequelize | **23** (`backend/src/models/*.js`, hors `index.js`) | Lecture du dossier |
| Modèles Sequelize au total | **24** : les 23 fichiers + `photo_enfants`, défini directement dans `models/index.js` (ligne 100) | Lecture du code |
| Modèles exportés par `models/index.js` | **23** (`PhotoEnfant` n'est pas exporté) | `models/index.js` lignes 125-150 |
| Associations Sequelize | **53** : 22 `hasMany`, 28 `belongsTo`, 1 `hasOne`, 2 `belongsToMany` | `models/index.js` |
| Migrations SQL | **10** (`001` à `010`) | `database/migrations/` |
| Moteur / jeu de caractères | InnoDB, `utf8mb4` (24 tables) | `information_schema.TABLES` |
| SGBD de développement | MySQL **8.0.46** (image Docker `mysql:8.0`) | `SELECT VERSION()` |
| SGBD de production | MariaDB (hébergeur AlwaysData) — version non vérifiée dans le cadre de cette analyse | Configuration du projet |
| ORM | Sequelize `^6.32.0`, pilote `mysql2` `^3.0.0`, dialecte `mysql` | `backend/package.json`, `config/database.js` |

---

## 2. Organisation des 24 tables par domaine fonctionnel

| Domaine | Tables |
|---|---|
| Utilisateurs et authentification | `users`, `deux_facteurs`, `appareils_confiance` |
| Enfants et inscriptions | `enfants`, `inscriptions`, `inscription_documents` |
| Suivi quotidien, absences et présences | `suivi_quotidien`, `absences`, `emargements` |
| Messagerie et notifications | `messages`, `notifications` |
| Documents et justificatifs | `documents`, `inscription_documents`*, `absences.justificatif`* |
| Galerie et consentement parental | `galerie_albums`, `galerie_photos`, `photo_enfants`, `consentements_photo` |
| Contenus du site public | `actualites`, `menus`, `cms_pages`, `equipe_membres`, `documents_publics`, `fermetures`, `partenaires` |
| Paramètres de l'application | `parametres` |

\* Les pièces justificatives d'inscription (`inscription_documents`) et le justificatif
d'absence (colonne `absences.justificatif`) relèvent aussi du domaine « Documents » : ils
sont cités deux fois, sans être comptés deux fois.

Quatre tables n'ont **aucune clé étrangère** : `equipe_membres`, `documents_publics`,
`fermetures` et `partenaires`. Ce sont des contenus éditoriaux indépendants des comptes.

---

## 3. Clés primaires et clés étrangères

### 3.1 Clés primaires
- **21 tables** ont une clé technique `id INT AUTO_INCREMENT`.
- `deux_facteurs` : la clé primaire est `user_id` (au plus **une** ligne par compte : c'est une relation 1–0..1 avec `users`).
- `parametres` : la clé primaire est `cle VARCHAR(50)` (clé naturelle du réglage, ex. `espace_parents_ouvert`).
- `photo_enfants` : clé primaire **composite** `(photo_id, enfant_id)` (table associative).

### 3.2 Les 32 clés étrangères et leur règle de suppression

| Table | Colonne | Référence | ON DELETE | NULL autorisé |
|---|---|---|---|---|
| `enfants` | `user_id` | `users.id` | CASCADE | non |
| `inscriptions` | `enfant_id` | `enfants.id` | CASCADE | non |
| `inscriptions` | `user_id` | `users.id` | CASCADE | non |
| `inscriptions` | `traite_par` | `users.id` | **SET NULL** | oui |
| `inscription_documents` | `inscription_id` | `inscriptions.id` | CASCADE | non |
| `absences` | `enfant_id` | `enfants.id` | CASCADE | non |
| `absences` | `user_id` | `users.id` | CASCADE | non |
| `absences` | `valide_par` | `users.id` | **SET NULL** | oui |
| `suivi_quotidien` | `enfant_id` | `enfants.id` | CASCADE | non |
| `suivi_quotidien` | `redige_par` | `users.id` | CASCADE | non |
| `emargements` | `enfant_id` | `enfants.id` | CASCADE | non |
| `emargements` | `signe_par` | `users.id` | CASCADE | non |
| `documents` | `user_id` | `users.id` | CASCADE | non |
| `documents` | `enfant_id` | `enfants.id` | **SET NULL** | oui |
| `documents` | `inscription_id` | `inscriptions.id` | **SET NULL** | oui |
| `messages` | `expediteur_id` | `users.id` | CASCADE | non |
| `messages` | `destinataire_id` | `users.id` | CASCADE | non |
| `messages` | `parent_id` | `messages.id` | **SET NULL** | oui |
| `notifications` | `user_id` | `users.id` | CASCADE | non |
| `actualites` | `auteur_id` | `users.id` | CASCADE | non |
| `menus` | `redige_par` | `users.id` | CASCADE | non |
| `cms_pages` | `modifie_par` | `users.id` | **SET NULL** | oui |
| `galerie_albums` | `cree_par` | `users.id` | CASCADE | non |
| `galerie_photos` | `album_id` | `galerie_albums.id` | CASCADE | non |
| `galerie_photos` | `cree_par` | `users.id` | CASCADE | non |
| `photo_enfants` | `photo_id` | `galerie_photos.id` | CASCADE | non |
| `photo_enfants` | `enfant_id` | `enfants.id` | CASCADE | non |
| `consentements_photo` | `enfant_id` | `enfants.id` | CASCADE | non |
| `consentements_photo` | `user_id` | `users.id` | CASCADE | non |
| `deux_facteurs` | `user_id` | `users.id` | CASCADE | non (PK) |
| `appareils_confiance` | `user_id` | `users.id` | CASCADE | non |
| `parametres` | `modifie_par` | `users.id` | **SET NULL** | oui |

**Règle de cohérence observée :** chaque `SET NULL` porte sur une colonne nullable. Une
colonne `NOT NULL` ne pourrait pas recevoir `NULL`, et MySQL refuserait donc la contrainte.

### 3.3 Lecture des règles de suppression
- **CASCADE depuis `users` et `enfants`** : supprimer un compte parent efface ses enfants,
  et avec eux les inscriptions, pièces, absences, suivis, émargements, consentements,
  messages, notifications, codes 2FA et appareils de confiance. C'est le support technique
  du **droit à l'effacement (RGPD)**, complété en code par le service
  `suppressionCompte.service.js` pour les fichiers sur disque (voir `EXTRAITS-CODE.md`, §15).
- **SET NULL** : la donnée reste, seul le lien disparaît. Une inscription traitée garde son
  historique quand le compte de l'admin qui l'a traitée est supprimé. Une réponse garde son
  texte quand le message d'origine est supprimé.
- **Point d'attention** (détaillé dans `VERIFICATION.md`, anomalie A5) : les colonnes
  d'**auteur** (`actualites.auteur_id`, `menus.redige_par`, `galerie_albums.cree_par`,
  `galerie_photos.cree_par`, `suivi_quotidien.redige_par`, `emargements.signe_par`) sont en
  `CASCADE`. Supprimer le compte d'un membre de l'équipe supprime donc aussi les contenus
  qu'il a rédigés.

---

## 4. Contraintes UNIQUE et NOT NULL

### 4.1 Les 8 contraintes UNIQUE

| Table | Contrainte | Colonne(s) | Règle métier garantie |
|---|---|---|---|
| `users` | `email` | `email` | Un email = un seul compte |
| `users` | `google_id` | `google_id` | Un compte Google relié à un seul compte local (plusieurs `NULL` autorisés) |
| `cms_pages` | `slug` | `slug` | Une seule page par adresse (ex. `accueil`) |
| `consentements_photo` | `enfant_id` | `enfant_id` | **Un seul** consentement photo par enfant |
| `menus` | `unique_semaine` | `semaine_debut` | Un seul menu par semaine |
| `suivi_quotidien` | `unique_suivi` | `(enfant_id, date_suivi)` | Un seul suivi par enfant et par jour (clé composite) |
| `emargements` | `unique_emargement` | `(enfant_id, date_presence)` | Un seul pointage par enfant et par jour (clé composite) |
| `appareils_confiance` | `unique_cle` | `cle_empreinte` | Une empreinte d'appareil ne peut pas être enregistrée deux fois |

### 4.2 NOT NULL
Les colonnes obligatoires (`NOT NULL`) sont les identifiants, les clés étrangères
obligatoires, les données sans lesquelles une ligne n'a pas de sens (ex. `enfants.prenom`,
`enfants.date_naissance`, `enfants.sexe`, `absences.date_debut` / `date_fin` / `motif`,
`messages.sujet` / `contenu`, `galerie_photos.chemin_*`), ainsi que les compteurs et ordres
d'affichage (`deux_facteurs.tentatives`, `documents_publics.ordre`, `partenaires.ordre`).
Le détail colonne par colonne figure dans le dictionnaire (§ 7).

Les modèles Sequelize reprennent ces obligations avec `allowNull: false`. La concordance
modèle ↔ base est contrôlée dans `VERIFICATION.md` (§ 4).

---

## 5. Index

Les 70 index se répartissent ainsi : 24 clés primaires, 8 index uniques et 38 index
simples. Les index simples sont de deux sortes :

- **Index nommés** déclarés dans `schema.sql` sur les colonnes filtrées le plus souvent :
  `idx_users_role`, `idx_enfants_user`, `idx_inscriptions_statut`, `idx_inscriptions_user`,
  `idx_absences_enfant`, `idx_absences_statut`, `idx_suivi_date`, `idx_emargements_date`,
  `idx_documents_user`, `idx_documents_enfant`, `idx_insc_doc_inscription` (nommé
  `fk_insc_doc_inscription` dans la base Docker), `idx_messages_destinataire`,
  `idx_messages_expediteur`, `idx_notifications_user`, `idx_notifications_lue`,
  `idx_actualites_publie`, `idx_menus_publie`, `idx_photos_album`, `idx_equipe_actif`,
  `idx_fermetures_fin`, `idx_appareils_user`, `idx_users_email`.
- **Index créés automatiquement par InnoDB** sur une clé étrangère qui n'a pas d'index
  explicite (ex. `absences.user_id`, `absences.valide_par`, `inscriptions.enfant_id`,
  `messages.parent_id`, `photo_enfants.enfant_id`…). InnoDB exige un index sur toute
  colonne référençante.

Les index manquants, redondants ou à composer sont analysés dans `VERIFICATION.md` (§ 6).

---

## 6. Relations et cardinalités

| Relation | Cardinalité | Mise en œuvre |
|---|---|---|
| Un parent (`users`) possède des enfants | 1 — 0..N | `enfants.user_id` NOT NULL |
| Un enfant fait l'objet de demandes d'inscription | 1 — 0..N | `inscriptions.enfant_id` |
| Un parent dépose des demandes | 1 — 0..N | `inscriptions.user_id` |
| Un membre de l'équipe traite des demandes | 0..1 — 0..N | `inscriptions.traite_par` nullable |
| Une demande comporte des pièces justificatives | 1 — 0..N (6 exigées par le code) | `inscription_documents.inscription_id` |
| Un enfant a des absences, des suivis, des émargements | 1 — 0..N | `enfant_id` NOT NULL |
| Un enfant a au plus un consentement photo | 1 — 0..1 | `consentements_photo.enfant_id` UNIQUE |
| Une photo montre des enfants / un enfant figure sur des photos | N — N | Table associative `photo_enfants` |
| Un album contient des photos | 1 — 0..N | `galerie_photos.album_id` |
| Un compte envoie / reçoit des messages | 1 — 0..N (×2) | `expediteur_id`, `destinataire_id` |
| Un message répond à un autre message | 0..1 — 0..N (réflexive) | `messages.parent_id` nullable |
| Un compte a au plus un état 2FA | 1 — 0..1 | `deux_facteurs.user_id` = PK |
| Un compte a des appareils de confiance | 1 — 0..N | `appareils_confiance.user_id` |
| Un compte reçoit des notifications | 1 — 0..N | `notifications.user_id` |
| Un compte rédige actualités, menus, albums, photos | 1 — 0..N | colonnes d'auteur NOT NULL |
| Un compte modifie des pages CMS / des paramètres | 0..1 — 0..N | `modifie_par` nullable |

Ces relations sont représentées en Mermaid dans `DIAGRAMMES.md`, et en notation Merise
dans `MCD.md`.

---

## 7. Dictionnaire complet des données

Le dictionnaire est généré à partir de `information_schema.COLUMNS` (types **réels** de la
base Docker). Les descriptions reprennent les commentaires de `database/schema.sql`.
Conventions : « **non** » = `NOT NULL` ; « — » = pas de valeur par défaut ; `tinyint(1)` est
la représentation MySQL du type `BOOLEAN`.

### `absences`

| Colonne | Type | NULL | Défaut | Clé / contrainte | Description |
|---|---|---|---|---|---|
| `id` | `int` | **non** | — | PK, AUTO_INCREMENT | Identifiant technique (clé primaire) |
| `enfant_id` | `int` | **non** | — | FK → enfants.id (CASCADE) | Enfant absent |
| `user_id` | `int` | **non** | — | FK → users.id (CASCADE) | Parent déclarant |
| `date_debut` | `date` | **non** | — | — | Premier jour d'absence |
| `date_fin` | `date` | **non** | — | — | Dernier jour d'absence |
| `motif` | `enum('maladie','vacances','rendez_vous','autre')` | **non** | — | — | Motif de l'absence |
| `description` | `text` | oui | NULL | — | Détail optionnel du motif |
| `justificatif` | `varchar(255)` | oui | NULL | — | Chemin vers le justificatif joint |
| `statut` | `enum('en_attente','validee','refusee')` | oui | en_attente | — | État de traitement par l'équipe |
| `valide_par` | `int` | oui | NULL | FK → users.id (SET NULL) | Admin ayant validé l'absence |
| `date_validation` | `datetime` | oui | NULL | — | Date de validation |
| `created_at` | `datetime` | oui | CURRENT_TIMESTAMP | — | Date de création |
| `updated_at` | `datetime` | oui | CURRENT_TIMESTAMP | ON UPDATE CURRENT_TIMESTAMP | Date de dernière modification |

Index : `idx_absences_enfant` (enfant_id) · `idx_absences_statut` (statut) · `PRIMARY` (id) · `user_id` (user_id) · `valide_par` (valide_par)

### `actualites`

| Colonne | Type | NULL | Défaut | Clé / contrainte | Description |
|---|---|---|---|---|---|
| `id` | `int` | **non** | — | PK, AUTO_INCREMENT | Identifiant technique (clé primaire) |
| `titre` | `varchar(255)` | **non** | — | — | Titre de l'actualité |
| `contenu` | `text` | **non** | — | — | Contenu complet |
| `extrait` | `text` | oui | NULL | — | Résumé court pour la liste |
| `image` | `varchar(255)` | oui | NULL | — | Chemin vers l'image principale |
| `publie` | `tinyint(1)` | oui | 0 | — | Visible sur le site public |
| `date_publication` | `datetime` | oui | NULL | — | Date de publication souhaitée |
| `auteur_id` | `int` | **non** | — | FK → users.id (CASCADE) | Admin auteur |
| `created_at` | `datetime` | oui | CURRENT_TIMESTAMP | — | Date de création |
| `updated_at` | `datetime` | oui | CURRENT_TIMESTAMP | ON UPDATE CURRENT_TIMESTAMP | Date de dernière modification |

Index : `auteur_id` (auteur_id) · `idx_actualites_publie` (publie) · `PRIMARY` (id)

### `appareils_confiance`

| Colonne | Type | NULL | Défaut | Clé / contrainte | Description |
|---|---|---|---|---|---|
| `id` | `int` | **non** | — | PK, AUTO_INCREMENT | Identifiant technique (clé primaire) |
| `user_id` | `int` | **non** | — | FK → users.id (CASCADE) | Compte concerné |
| `cle_empreinte` | `char(64)` | **non** | — | UNIQUE `unique_cle` | Empreinte HMAC de la clé gardée par le navigateur |
| `expire_le` | `datetime` | **non** | — | — | Fin de la confiance (30 jours ou 24 heures) |
| `created_at` | `datetime` | oui | CURRENT_TIMESTAMP | — | Date de la confiance (sert à recalculer la durée selon le rôle) |

Index : `idx_appareils_user` (user_id) · `PRIMARY` (id) · `unique_cle` (cle_empreinte) — UNIQUE

### `cms_pages`

| Colonne | Type | NULL | Défaut | Clé / contrainte | Description |
|---|---|---|---|---|---|
| `id` | `int` | **non** | — | PK, AUTO_INCREMENT | Identifiant technique (clé primaire) |
| `slug` | `varchar(100)` | **non** | — | UNIQUE `slug` | Identifiant URL (ex: 'accueil') |
| `titre` | `varchar(255)` | **non** | — | — | Titre de la page |
| `contenu` | `longtext` | oui | NULL | — | Contenu JSON ou HTML |
| `meta_description` | `varchar(255)` | oui | NULL | — | Description SEO |
| `publie` | `tinyint(1)` | oui | 1 | — | Page active ou non |
| `modifie_par` | `int` | oui | NULL | FK → users.id (SET NULL) | Dernier admin à avoir modifié |
| `created_at` | `datetime` | oui | CURRENT_TIMESTAMP | — | Date de création |
| `updated_at` | `datetime` | oui | CURRENT_TIMESTAMP | ON UPDATE CURRENT_TIMESTAMP | Date de dernière modification |

Index : `modifie_par` (modifie_par) · `PRIMARY` (id) · `slug` (slug) — UNIQUE

### `consentements_photo`

| Colonne | Type | NULL | Défaut | Clé / contrainte | Description |
|---|---|---|---|---|---|
| `id` | `int` | **non** | — | PK, AUTO_INCREMENT | Identifiant technique (clé primaire) |
| `enfant_id` | `int` | **non** | — | FK → enfants.id (CASCADE), UNIQUE `enfant_id` | 1 consentement par enfant |
| `user_id` | `int` | **non** | — | FK → users.id (CASCADE) | Parent qui a donné le consentement |
| `consenti` | `tinyint(1)` | oui | 0 | — | Oui ou Non |
| `date_consentement` | `datetime` | oui | NULL | — | Date du consentement |
| `ip_adresse` | `varchar(45)` | oui | NULL | — | Adresse IP pour traçabilité RGPD |
| `created_at` | `datetime` | oui | CURRENT_TIMESTAMP | — | Date de création |
| `updated_at` | `datetime` | oui | CURRENT_TIMESTAMP | ON UPDATE CURRENT_TIMESTAMP | Date de dernière modification |

Index : `enfant_id` (enfant_id) — UNIQUE · `PRIMARY` (id) · `user_id` (user_id)

### `deux_facteurs`

| Colonne | Type | NULL | Défaut | Clé / contrainte | Description |
|---|---|---|---|---|---|
| `user_id` | `int` | **non** | — | PK, FK → users.id (CASCADE) | Compte concerné |
| `code_empreinte` | `char(64)` | oui | NULL | — | Empreinte du code en cours (jamais le code lui-même) |
| `expire_le` | `datetime` | oui | NULL | — | Fin de validité du code |
| `envoye_le` | `datetime` | oui | NULL | — | Dernier envoi (limite les renvois) |
| `tentatives` | `int` | **non** | 0 | — | Codes faux sur le compte depuis la dernière réussite ou le dernier blocage |
| `bloque_jusqu` | `datetime` | oui | NULL | — | Blocage temporaire après trop d'erreurs |
| `created_at` | `datetime` | oui | CURRENT_TIMESTAMP | — | Date de création |
| `updated_at` | `datetime` | oui | CURRENT_TIMESTAMP | ON UPDATE CURRENT_TIMESTAMP | Date de dernière modification |

Index : `PRIMARY` (user_id)

### `documents`

| Colonne | Type | NULL | Défaut | Clé / contrainte | Description |
|---|---|---|---|---|---|
| `id` | `int` | **non** | — | PK, AUTO_INCREMENT | Identifiant technique (clé primaire) |
| `user_id` | `int` | **non** | — | FK → users.id (CASCADE) | Utilisateur qui a uploadé |
| `enfant_id` | `int` | oui | NULL | FK → enfants.id (SET NULL) | Lié à un enfant (optionnel) |
| `inscription_id` | `int` | oui | NULL | FK → inscriptions.id (SET NULL) | Lié à une inscription (optionnel) |
| `nom_fichier` | `varchar(255)` | **non** | — | — | Nom original du fichier |
| `chemin_fichier` | `varchar(500)` | **non** | — | — | Chemin de stockage sécurisé |
| `type_mime` | `varchar(100)` | **non** | — | — | Type MIME (application/pdf...) |
| `taille` | `int` | **non** | — | — | Taille du fichier en octets |
| `categorie` | `enum('identite','medical','caf','autre')` | oui | autre | — | Catégorie du document |
| `description` | `varchar(255)` | oui | NULL | — | Description optionnelle |
| `visible_parent` | `tinyint(1)` | oui | 1 | — | Visible par le parent |
| `created_at` | `datetime` | oui | CURRENT_TIMESTAMP | — | Date de création |

Index : `idx_documents_enfant` (enfant_id) · `idx_documents_user` (user_id) · `inscription_id` (inscription_id) · `PRIMARY` (id)

### `documents_publics`

| Colonne | Type | NULL | Défaut | Clé / contrainte | Description |
|---|---|---|---|---|---|
| `id` | `int` | **non** | — | PK, AUTO_INCREMENT | Identifiant technique (clé primaire) |
| `titre` | `varchar(150)` | **non** | — | — | Ex : « Règlement de fonctionnement » |
| `description` | `varchar(255)` | oui | NULL | — | Courte phrase facultative |
| `fichier` | `varchar(500)` | **non** | — | — | Chemin : /uploads/documentation/<nom>.pdf |
| `nom_original` | `varchar(255)` | oui | NULL | — | Nom du fichier envoyé (affiché à l'admin) |
| `taille` | `int` | oui | NULL | — | Taille en octets |
| `ordre` | `int` | **non** | 0 | — | Ordre d'affichage |
| `created_at` | `datetime` | oui | CURRENT_TIMESTAMP | — | Date de création |
| `updated_at` | `datetime` | oui | CURRENT_TIMESTAMP | ON UPDATE CURRENT_TIMESTAMP | Date de dernière modification |

Index : `PRIMARY` (id)

### `emargements`

| Colonne | Type | NULL | Défaut | Clé / contrainte | Description |
|---|---|---|---|---|---|
| `id` | `int` | **non** | — | PK, AUTO_INCREMENT | Identifiant technique (clé primaire) |
| `enfant_id` | `int` | **non** | — | FK → enfants.id (CASCADE), UNIQUE `unique_emargement` | Enfant concerné |
| `date_presence` | `date` | **non** | — | UNIQUE `unique_emargement` | Date de présence |
| `heure_arrivee` | `time` | oui | NULL | — | Heure d'arrivée à la crèche |
| `heure_depart` | `time` | oui | NULL | — | Heure de départ de la crèche |
| `signe_par` | `int` | **non** | — | FK → users.id (CASCADE) | Admin / puéricultrice qui a pointé |
| `note` | `text` | oui | NULL | — | Remarque optionnelle |
| `created_at` | `datetime` | oui | CURRENT_TIMESTAMP | — | Date de création |
| `updated_at` | `datetime` | oui | CURRENT_TIMESTAMP | ON UPDATE CURRENT_TIMESTAMP | Date de dernière modification |

Index : `idx_emargements_date` (date_presence) · `PRIMARY` (id) · `signe_par` (signe_par) · `unique_emargement` (enfant_id,date_presence) — UNIQUE

### `enfants`

| Colonne | Type | NULL | Défaut | Clé / contrainte | Description |
|---|---|---|---|---|---|
| `id` | `int` | **non** | — | PK, AUTO_INCREMENT | Identifiant technique (clé primaire) |
| `user_id` | `int` | **non** | — | FK → users.id (CASCADE) | Parent lié (clé étrangère) |
| `prenom` | `varchar(100)` | **non** | — | — | Prénom de l'enfant |
| `nom` | `varchar(100)` | **non** | — | — | Nom de l'enfant |
| `date_naissance` | `date` | **non** | — | — | Date de naissance |
| `sexe` | `enum('M','F')` | **non** | — | — | Masculin ou Féminin |
| `groupe` | `varchar(50)` | oui | NULL | — | Groupe à la crèche (bébés, moyens...) |
| `allergies` | `text` | oui | NULL | — | Allergies connues (données santé) |
| `medicaments` | `text` | oui | NULL | — | Traitements médicaux en cours |
| `medecin_nom` | `varchar(200)` | oui | NULL | — | Nom du médecin traitant |
| `medecin_tel` | `varchar(20)` | oui | NULL | — | Téléphone du médecin |
| `photo` | `varchar(255)` | oui | NULL | — | Photo de l'enfant (chemin) |
| `actif` | `tinyint(1)` | oui | 1 | — | Enfant actuellement inscrit |
| `created_at` | `datetime` | oui | CURRENT_TIMESTAMP | — | Date de création |
| `updated_at` | `datetime` | oui | CURRENT_TIMESTAMP | ON UPDATE CURRENT_TIMESTAMP | Date de dernière modification |
| `jours_presence` | `json` | oui | NULL | — | Jours habituels de garde (ex: ["lundi","mercredi"]) ; NULL = tous les jours ouvrés |

Index : `idx_enfants_user` (user_id) · `PRIMARY` (id)

### `equipe_membres`

| Colonne | Type | NULL | Défaut | Clé / contrainte | Description |
|---|---|---|---|---|---|
| `id` | `int` | **non** | — | PK, AUTO_INCREMENT | Identifiant technique (clé primaire) |
| `prenom` | `varchar(100)` | **non** | — | — | Prénom du membre |
| `nom` | `varchar(100)` | **non** | — | — | Nom du membre |
| `titre` | `varchar(200)` | **non** | — | — | Fonction (ex: Directrice, Éducatrice) |
| `photo` | `varchar(500)` | oui | NULL | — | JSON {web, miniature} des chemins d'image |
| `ordre` | `int` | oui | 0 | — | Ordre d'affichage |
| `actif` | `tinyint(1)` | oui | 1 | — | Visible sur le site public |
| `created_at` | `datetime` | oui | CURRENT_TIMESTAMP | — | Date de création |
| `updated_at` | `datetime` | oui | CURRENT_TIMESTAMP | ON UPDATE CURRENT_TIMESTAMP | Date de dernière modification |

Index : `idx_equipe_actif` (actif) · `PRIMARY` (id)

### `fermetures`

| Colonne | Type | NULL | Défaut | Clé / contrainte | Description |
|---|---|---|---|---|---|
| `id` | `int` | **non** | — | PK, AUTO_INCREMENT | Identifiant technique (clé primaire) |
| `date_debut` | `date` | **non** | — | — | Premier jour de fermeture |
| `date_fin` | `date` | **non** | — | — | Dernier jour (= date_debut pour 1 jour) |
| `motif` | `varchar(150)` | **non** | — | — | Ex : « Vacances de Noël », « Pont de l'Ascension » |
| `created_at` | `datetime` | oui | CURRENT_TIMESTAMP | — | Date de création |
| `updated_at` | `datetime` | oui | CURRENT_TIMESTAMP | ON UPDATE CURRENT_TIMESTAMP | Date de dernière modification |

Index : `idx_fermetures_fin` (date_fin) · `PRIMARY` (id)

### `galerie_albums`

| Colonne | Type | NULL | Défaut | Clé / contrainte | Description |
|---|---|---|---|---|---|
| `id` | `int` | **non** | — | PK, AUTO_INCREMENT | Identifiant technique (clé primaire) |
| `titre` | `varchar(255)` | **non** | — | — | Titre de l'album |
| `description` | `text` | oui | NULL | — | Description de l'album |
| `couverture` | `varchar(255)` | oui | NULL | — | Photo de couverture (chemin) |
| `visible_parents` | `tinyint(1)` | oui | 1 | — | Visible dans l'espace parents |
| `visible_public` | `tinyint(1)` | oui | 0 | — | Visible sur le site public |
| `cree_par` | `int` | **non** | — | FK → users.id (CASCADE) | Admin créateur |
| `created_at` | `datetime` | oui | CURRENT_TIMESTAMP | — | Date de création |
| `updated_at` | `datetime` | oui | CURRENT_TIMESTAMP | ON UPDATE CURRENT_TIMESTAMP | Date de dernière modification |

Index : `cree_par` (cree_par) · `PRIMARY` (id)

### `galerie_photos`

| Colonne | Type | NULL | Défaut | Clé / contrainte | Description |
|---|---|---|---|---|---|
| `id` | `int` | **non** | — | PK, AUTO_INCREMENT | Identifiant technique (clé primaire) |
| `album_id` | `int` | **non** | — | FK → galerie_albums.id (CASCADE) | Album d'appartenance |
| `chemin_original` | `varchar(500)` | **non** | — | — | Photo originale (haute résolution) |
| `chemin_web` | `varchar(500)` | **non** | — | — | Version optimisée pour le web |
| `chemin_miniature` | `varchar(500)` | **non** | — | — | Miniature (thumbnail) |
| `legende` | `text` | oui | NULL | — | Légende optionnelle |
| `cree_par` | `int` | **non** | — | FK → users.id (CASCADE) | Admin qui a uploadé la photo |
| `created_at` | `datetime` | oui | CURRENT_TIMESTAMP | — | Date de création |

Index : `cree_par` (cree_par) · `idx_photos_album` (album_id) · `PRIMARY` (id)

### `inscription_documents`

| Colonne | Type | NULL | Défaut | Clé / contrainte | Description |
|---|---|---|---|---|---|
| `id` | `int` | **non** | — | PK, AUTO_INCREMENT | Identifiant technique (clé primaire) |
| `inscription_id` | `int` | **non** | — | FK → inscriptions.id (CASCADE) | Dossier d'inscription concerné |
| `label` | `varchar(255)` | oui | NULL | — | Libellé de la pièce (ex: Carnet de santé) |
| `fichier_path` | `varchar(500)` | oui | NULL | — | Chemin relatif /uploads/justificatifs/xxx.pdf |
| `fichier_nom` | `varchar(255)` | oui | NULL | — | Nom original du fichier |
| `created_at` | `datetime` | **non** | CURRENT_TIMESTAMP | — | Date de création |

Index : `fk_insc_doc_inscription` (inscription_id) · `PRIMARY` (id)

### `inscriptions`

| Colonne | Type | NULL | Défaut | Clé / contrainte | Description |
|---|---|---|---|---|---|
| `id` | `int` | **non** | — | PK, AUTO_INCREMENT | Identifiant technique (clé primaire) |
| `enfant_id` | `int` | **non** | — | FK → enfants.id (CASCADE) | Enfant concerné par l'inscription |
| `user_id` | `int` | **non** | — | FK → users.id (CASCADE) | Parent demandeur |
| `statut` | `enum('en_attente','en_cours','incomplet','accepte','refuse','liste_attente')` | oui | en_attente | — | État du dossier (voir règles de gestion) |
| `date_debut_souhaitee` | `date` | oui | NULL | — | Date souhaitée de début |
| `jours_souhaites` | `varchar(100)` | oui | NULL | — | Jours souhaités (lundi, mardi...) |
| `temps_accueil` | `enum('temps_plein','temps_partiel','occasionnel')` | oui | NULL | — | Type d'accueil souhaité |
| `commentaire_parent` | `text` | oui | NULL | — | Message du parent |
| `preinscription` | `json` | oui | NULL | — | Fiche pré-inscription complète (parents, contacts, employeurs) |
| `commentaire_admin` | `text` | oui | NULL | — | Note interne de l'admin |
| `traite_par` | `int` | oui | NULL | FK → users.id (SET NULL) | Admin ayant traité le dossier |
| `date_traitement` | `datetime` | oui | NULL | — | Date de traitement |
| `created_at` | `datetime` | oui | CURRENT_TIMESTAMP | — | Date de création |
| `updated_at` | `datetime` | oui | CURRENT_TIMESTAMP | ON UPDATE CURRENT_TIMESTAMP | Date de dernière modification |

Index : `enfant_id` (enfant_id) · `idx_inscriptions_statut` (statut) · `idx_inscriptions_user` (user_id) · `PRIMARY` (id) · `traite_par` (traite_par)

### `menus`

| Colonne | Type | NULL | Défaut | Clé / contrainte | Description |
|---|---|---|---|---|---|
| `id` | `int` | **non** | — | PK, AUTO_INCREMENT | Identifiant technique (clé primaire) |
| `semaine_debut` | `date` | **non** | — | UNIQUE `unique_semaine` | Lundi de la semaine concernée |
| `lundi_midi` | `text` | oui | NULL | — | Menu du lundi midi |
| `lundi_gouter` | `text` | oui | NULL | — | Goûter du lundi |
| `mardi_midi` | `text` | oui | NULL | — | Menu du mardi midi |
| `mardi_gouter` | `text` | oui | NULL | — | Goûter du mardi |
| `mercredi_midi` | `text` | oui | NULL | — | Menu du mercredi midi |
| `mercredi_gouter` | `text` | oui | NULL | — | Goûter du mercredi |
| `jeudi_midi` | `text` | oui | NULL | — | Menu du jeudi midi |
| `jeudi_gouter` | `text` | oui | NULL | — | Goûter du jeudi |
| `vendredi_midi` | `text` | oui | NULL | — | Menu du vendredi midi |
| `vendredi_gouter` | `text` | oui | NULL | — | Goûter du vendredi |
| `lundi_allergenes` | `varchar(255)` | oui | NULL | — | Allergènes présents le lundi (clés séparées par des virgules) |
| `mardi_allergenes` | `varchar(255)` | oui | NULL | — | Allergènes présents le mardi |
| `mercredi_allergenes` | `varchar(255)` | oui | NULL | — | Allergènes présents le mercredi |
| `jeudi_allergenes` | `varchar(255)` | oui | NULL | — | Allergènes présents le jeudi |
| `vendredi_allergenes` | `varchar(255)` | oui | NULL | — | Allergènes présents le vendredi |
| `publie` | `tinyint(1)` | oui | 0 | — | Visible sur le site |
| `redige_par` | `int` | **non** | — | FK → users.id (CASCADE) | Admin auteur |
| `created_at` | `datetime` | oui | CURRENT_TIMESTAMP | — | Date de création |
| `updated_at` | `datetime` | oui | CURRENT_TIMESTAMP | ON UPDATE CURRENT_TIMESTAMP | Date de dernière modification |

Index : `idx_menus_publie` (publie) · `PRIMARY` (id) · `redige_par` (redige_par) · `unique_semaine` (semaine_debut) — UNIQUE

### `messages`

| Colonne | Type | NULL | Défaut | Clé / contrainte | Description |
|---|---|---|---|---|---|
| `id` | `int` | **non** | — | PK, AUTO_INCREMENT | Identifiant technique (clé primaire) |
| `expediteur_id` | `int` | **non** | — | FK → users.id (CASCADE) | Qui envoie le message |
| `destinataire_id` | `int` | **non** | — | FK → users.id (CASCADE) | Qui reçoit le message |
| `sujet` | `varchar(255)` | **non** | — | — | Sujet du message |
| `contenu` | `text` | **non** | — | — | Corps du message |
| `lu` | `tinyint(1)` | oui | 0 | — | Message lu par le destinataire |
| `date_lecture` | `datetime` | oui | NULL | — | Date et heure de lecture |
| `parent_id` | `int` | oui | NULL | FK → messages.id (SET NULL) | ID du message parent (fil de discussion) |
| `created_at` | `datetime` | oui | CURRENT_TIMESTAMP | — | Date de création |
| `piece_jointe` | `varchar(500)` | oui | NULL | — | Chemin vers la pièce jointe (optionnel) |
| `piece_jointe_nom` | `varchar(255)` | oui | NULL | — | Nom original de la pièce jointe |

Index : `idx_messages_destinataire` (destinataire_id) · `idx_messages_expediteur` (expediteur_id) · `parent_id` (parent_id) · `PRIMARY` (id)

### `notifications`

| Colonne | Type | NULL | Défaut | Clé / contrainte | Description |
|---|---|---|---|---|---|
| `id` | `int` | **non** | — | PK, AUTO_INCREMENT | Identifiant technique (clé primaire) |
| `user_id` | `int` | **non** | — | FK → users.id (CASCADE) | Destinataire de la notification |
| `titre` | `varchar(255)` | **non** | — | — | Titre court |
| `message` | `text` | **non** | — | — | Contenu complet |
| `type` | `enum('info','inscription','message','absence','document','alerte')` | oui | info | — | Catégorie de la notification |
| `code` | `varchar(60)` | oui | NULL | — | Clé de traduction (notifications.<code>) |
| `params` | `json` | oui | NULL | — | Valeurs du texte traduit |
| `lue` | `tinyint(1)` | oui | 0 | — | Notification lue ou non |
| `lien` | `varchar(255)` | oui | NULL | — | Lien vers la page concernée |
| `created_at` | `datetime` | oui | CURRENT_TIMESTAMP | — | Date de création |

Index : `idx_notifications_lue` (lue) · `idx_notifications_user` (user_id) · `PRIMARY` (id)

### `parametres`

| Colonne | Type | NULL | Défaut | Clé / contrainte | Description |
|---|---|---|---|---|---|
| `cle` | `varchar(50)` | **non** | — | PK | Nom du réglage |
| `valeur` | `varchar(255)` | **non** | — | — | Valeur ('1' / '0' pour un interrupteur) |
| `modifie_par` | `int` | oui | NULL | FK → users.id (SET NULL) | Dernier super admin à l'avoir changé |
| `updated_at` | `datetime` | oui | CURRENT_TIMESTAMP | ON UPDATE CURRENT_TIMESTAMP | Date de dernière modification |

Index : `modifie_par` (modifie_par) · `PRIMARY` (cle)

### `partenaires`

| Colonne | Type | NULL | Défaut | Clé / contrainte | Description |
|---|---|---|---|---|---|
| `id` | `int` | **non** | — | PK, AUTO_INCREMENT | Identifiant technique (clé primaire) |
| `nom` | `varchar(150)` | **non** | — | — | Ex : « CAF de la Charente-Maritime » |
| `categorie` | `varchar(100)` | oui | NULL | — | Ex : « Culture », « Petite enfance » (facultatif) |
| `logo` | `varchar(500)` | oui | NULL | — | Chemin : /uploads/partenaires/<nom>.png (facultatif) |
| `lien` | `varchar(500)` | oui | NULL | — | Site web du partenaire (facultatif) |
| `ordre` | `int` | **non** | 0 | — | Ordre d'affichage |
| `created_at` | `datetime` | oui | CURRENT_TIMESTAMP | — | Date de création |
| `updated_at` | `datetime` | oui | CURRENT_TIMESTAMP | ON UPDATE CURRENT_TIMESTAMP | Date de dernière modification |

Index : `PRIMARY` (id)

### `photo_enfants`

| Colonne | Type | NULL | Défaut | Clé / contrainte | Description |
|---|---|---|---|---|---|
| `photo_id` | `int` | **non** | — | PK, FK → galerie_photos.id (CASCADE) | Référence à la photo |
| `enfant_id` | `int` | **non** | — | PK, FK → enfants.id (CASCADE) | Référence à l'enfant |

Index : `enfant_id` (enfant_id) · `PRIMARY` (photo_id,enfant_id)

### `suivi_quotidien`

| Colonne | Type | NULL | Défaut | Clé / contrainte | Description |
|---|---|---|---|---|---|
| `id` | `int` | **non** | — | PK, AUTO_INCREMENT | Identifiant technique (clé primaire) |
| `enfant_id` | `int` | **non** | — | FK → enfants.id (CASCADE), UNIQUE `unique_suivi` | Enfant concerné |
| `date_suivi` | `date` | **non** | — | UNIQUE `unique_suivi` | Date du suivi |
| `repas_matin` | `enum('tout','peu','rien','absent')` | oui | absent | — | Petit déjeuner |
| `repas_midi` | `enum('tout','peu','rien','absent')` | oui | absent | — | Déjeuner |
| `repas_gouter` | `enum('tout','peu','rien','absent')` | oui | absent | — | Goûter |
| `repas_note` | `text` | oui | NULL | — | Remarque sur les repas |
| `sieste_debut` | `time` | oui | NULL | — | Heure de début de sieste (legacy) |
| `sieste_fin` | `time` | oui | NULL | — | Heure de fin de sieste (legacy) |
| `sieste_note` | `text` | oui | NULL | — | Remarque sur la sieste |
| `siestes` | `json` | oui | NULL | — | Tableau de siestes [{debut, fin}] (multiple) |
| `activites` | `text` | oui | NULL | — | Description des activités du jour |
| `humeur` | `enum('joyeux','calme','fatigue','pleureur','autre')` | oui | NULL | — | Humeur générale |
| `biberon_nb` | `tinyint unsigned` | oui | 0 | — | Nombre de biberons donnés |
| `biberon_ml` | `smallint unsigned` | oui | NULL | — | Quantité en ml par biberon (optionnel) |
| `biberons` | `json` | oui | NULL | — | Tableau [{heure, ml}] : un élément par biberon |
| `selles` | `tinyint(1)` | oui | 0 | — | A eu des selles oui/non (hygiène) |
| `selles_nb` | `tinyint unsigned` | oui | 0 | — | Nombre de selles dans la journée |
| `selles_details` | `json` | oui | NULL | — | Tableau [{heure, type}] : normale / molle / liquide |
| `temperature` | `decimal(4,1)` | oui | NULL | — | Température si fièvre (ex: 38.5) |
| `note_generale` | `text` | oui | NULL | — | Message général pour les parents |
| `redige_par` | `int` | **non** | — | FK → users.id (CASCADE) | Puéricultrice / admin auteur |
| `created_at` | `datetime` | oui | CURRENT_TIMESTAMP | — | Date de création |
| `updated_at` | `datetime` | oui | CURRENT_TIMESTAMP | ON UPDATE CURRENT_TIMESTAMP | Date de dernière modification |

Index : `idx_suivi_date` (date_suivi) · `PRIMARY` (id) · `redige_par` (redige_par) · `unique_suivi` (enfant_id,date_suivi) — UNIQUE

### `users`

| Colonne | Type | NULL | Défaut | Clé / contrainte | Description |
|---|---|---|---|---|---|
| `id` | `int` | **non** | — | PK, AUTO_INCREMENT | Identifiant technique (clé primaire) |
| `email` | `varchar(255)` | **non** | — | UNIQUE `email` | Email de connexion (unique) |
| `password` | `varchar(255)` | oui | NULL | — | Mot de passe hashé (bcrypt), NULL si compte Google |
| `google_id` | `varchar(255)` | oui | NULL | UNIQUE `google_id` | Identifiant Google (connexion avec Google) |
| `role` | `enum('parent','admin','super_admin')` | oui | parent | — | Rôle utilisateur |
| `prenom` | `varchar(100)` | **non** | — | — | Prénom |
| `nom` | `varchar(100)` | **non** | — | — | Nom de famille |
| `telephone` | `varchar(20)` | oui | NULL | — | Numéro de téléphone |
| `adresse` | `text` | oui | NULL | — | Adresse postale complète |
| `avatar` | `varchar(255)` | oui | NULL | — | Chemin vers la photo de profil |
| `actif` | `tinyint(1)` | oui | 1 | — | Compte actif ou désactivé |
| `suppression_demandee_le` | `datetime` | oui | NULL | — | Demande « Supprimer mon compte » (NULL = aucune) |
| `email_verifie` | `tinyint(1)` | oui | 0 | — | Email confirmé ou non |
| `token_reset` | `varchar(255)` | oui | NULL | — | Token de réinitialisation mot de passe |
| `token_expire` | `datetime` | oui | NULL | — | Expiration du token reset |
| `refresh_token` | `varchar(500)` | oui | NULL | — | JWT refresh token stocké |
| `created_at` | `datetime` | oui | CURRENT_TIMESTAMP | — | Date de création |
| `updated_at` | `datetime` | oui | CURRENT_TIMESTAMP | ON UPDATE CURRENT_TIMESTAMP | Date de dernière modification |

Index : `email` (email) — UNIQUE · `google_id` (google_id) — UNIQUE · `idx_users_email` (email) · `idx_users_role` (role) · `PRIMARY` (id)

---

## 8. Migrations SQL et leurs objectifs

`database/schema.sql` décrit la base complète, pour une installation neuve. Une base
**déjà en service** (Docker local ou AlwaysData) évolue par des migrations numérotées,
exécutées une seule fois et dans l'ordre (en production, via phpMyAdmin).

| N° | Fichier | Objectif | Opérations | Commit d'ajout |
|---|---|---|---|---|
| 001 | `001_connexion_google.sql` | Connexion « Se connecter avec Google » | `ALTER TABLE users` : `password` devient nullable, ajout de `google_id UNIQUE` | `dc2e2e1` |
| 002 | `002_biberons_detail.sql` | Détail de chaque biberon (heure, ml) | Ajout de `suivi_quotidien.biberons JSON` + **reprise des données** (`JSON_ARRAYAGG`) | `a065514` |
| 003 | `003_selles_detail.sql` | Détail de chaque selle (heure, type) | Ajout de `suivi_quotidien.selles_details JSON` + reprise des données | `a065514` |
| 004 | `004_notifications_code.sql` | Notifications traduisibles FR / EN | Ajout de `notifications.code` et `params JSON` | `eed83f8` |
| 005 | `005_parametres.sql` | Interrupteurs du super admin | `CREATE TABLE parametres` + `INSERT IGNORE` des 2 réglages (relançable) | `2dc64b6` |
| 006 | `006_deux_facteurs.sql` | Double authentification par email | `CREATE TABLE deux_facteurs` + `UPDATE users SET refresh_token = NULL` (ferme toutes les sessions) | `b41f2bf` |
| 007 | `007_menus_allergenes.sql` | Allergènes du menu par jour | 5 colonnes `*_allergenes VARCHAR(255)` | `e5ed4b8` |
| 008 | `008_presentation_contenus.sql` | Sections de la page Présentation | `CREATE TABLE documents_publics`, `fermetures`, `partenaires` | `aa6ced8` |
| 009 | `009_appareils_confiance.sql` | « Faire confiance à cet appareil » | `CREATE TABLE appareils_confiance` (empreinte UNIQUE, index `user_id`) | `98b8226` |
| 010 | `010_suppression_compte.sql` | « Supprimer mon compte » (RGPD) | Ajout de `users.suppression_demandee_le DATETIME NULL` | `94ec0e5` |

Les migrations **002** et **003** ne changent pas seulement la structure : elles
**transforment les données existantes**. L'ancien compteur (`biberon_nb` × `biberon_ml`)
est converti en tableau JSON, grâce à une table de nombres générée à la volée
(`SELECT 0 UNION ALL SELECT 1 …`). Un extrait est commenté dans `EXTRAITS-CODE.md` (§ 14).

Les évolutions antérieures au 13/10/2026 (date de la migration 001) n'ont pas de fichier de
migration. Ce sont `siestes`, `preinscription`, `piece_jointe`, les tables `emargements`,
`inscription_documents` et `equipe_membres` (ajoutées à `schema.sql` le 16/07/2026), ainsi
que `jours_presence` (10/08/2026). Voir `VERIFICATION.md`, anomalie A4.

---

## 9. MySQL en développement, MariaDB en production

| Aspect | Développement (Docker) | Production (AlwaysData) | Constat |
|---|---|---|---|
| SGBD | MySQL 8.0.46 (`mysql:8.0`) | MariaDB (version non relevée dans cette analyse) | Deux moteurs compatibles pour le SQL employé |
| Script de création | `database/schema.sql`, monté dans `/docker-entrypoint-initdb.d/` (`docker-compose.yml`, ligne 22) | `database/schema.alwaysdata.sql`, importé via phpMyAdmin | Les deux fichiers sont **identiques**, sauf les lignes 1 à 7 de `schema.sql` (en-tête, `CREATE DATABASE`, `USE`) : la base AlwaysData est créée depuis le panneau de l'hébergeur |
| Accès applicatif | Sequelize, dialecte `mysql`, pilote `mysql2` | Identique | Un seul code d'accès aux données pour les deux environnements |
| Type `JSON` | Type natif, binaire, validé par MySQL | **Alias** de `LONGTEXT` avec contrôle `CHECK (json_valid(...))` | Vérifié sur un conteneur MariaDB 10.11 jetable : `jours_presence` devient `longtext … CHECK (json_valid(jours_presence))`. Le comportement applicatif est le même (Sequelize sérialise et désérialise) |
| Collation effective | `utf8mb4_0900_ai_ci` (23 tables) et `utf8mb4_unicode_ci` (`inscription_documents`) | Celle du script importé (`utf8mb4_unicode_ci` pour `inscription_documents` ; défaut du serveur pour les autres), non relevée | La base Docker a été créée par la variable `MYSQL_DATABASE` avant le script : `CREATE DATABASE IF NOT EXISTS … unicode_ci` n'a donc rien fait (anomalie A3) |
| Mode SQL | `STRICT_TRANS_TABLES`, `ONLY_FULL_GROUP_BY`, `NO_ZERO_DATE`… | Non relevé | En mode strict, une valeur hors `ENUM` est **refusée** par MySQL |
| `JSON_ARRAYAGG` (migrations 002 / 003) | Disponible | Disponible depuis MariaDB 10.5 | Exécution en production non vérifiée dans cette analyse |
| Fonctions propres à un seul moteur | Aucune dans le code applicatif | — | Le code n'emploie que des requêtes Sequelize, une requête paramétrée `LIKE` (`suppressionCompte.service.js`, ligne 55) et des transactions standard |

**Conséquence :** le même schéma et le même code fonctionnent sur les deux moteurs.
L'écart à surveiller concerne surtout les collations (tri, comparaison des accents) et la
version de MariaDB en production, qui reste à relever pour la soutenance.

---

## 10. Justification des choix de conception

1. **Une base relationnelle (SQL), et non une base NoSQL.** Les données de la crèche sont
   fortement liées et soumises à des règles d'intégrité : un enfant appartient à un parent,
   une inscription concerne un enfant, une photo montre des enfants dont il faut connaître
   le consentement. Le modèle relationnel apporte :
   - des **clés étrangères** qui empêchent les données orphelines ;
   - des **contraintes d'unicité** qui portent des règles métier (un suivi par enfant et par
     jour, un consentement par enfant) ;
   - des **suppressions en cascade** qui rendent l'effacement RGPD complet et vérifiable ;
   - des **transactions ACID** (InnoDB), utilisées pour la suppression d'un compte et la
     vérification du code 2FA ;
   - des **jointures** pour croiser les données (photo → enfants → consentement).

   Le projet **n'utilise pas de base NoSQL**. Les 6 colonnes `JSON` ne constituent pas une
   base NoSQL : ce sont des colonnes d'une table relationnelle, rattachées à une ligne
   identifiée par sa clé primaire et soumises aux mêmes contraintes et transactions que les
   autres colonnes. Elles servent à stocker des listes de détail qui ne sont jamais
   interrogées séparément (biberons, selles et siestes de la journée, jours de présence,
   fiche de pré-inscription, paramètres de traduction d'une notification).
2. **Une seule table `users` avec un `role` ENUM** (`parent`, `admin`, `super_admin`). Les
   trois profils partagent l'authentification, seuls les droits changent. Les droits sont
   contrôlés par les middlewares `verifierToken` et `verifierRole`.
3. **Les secrets de connexion sont isolés hors de `users`.** `deux_facteurs` et
   `appareils_confiance` sont des tables séparées. Elles ne contiennent que des
   **empreintes** HMAC (`CHAR(64)`), jamais le code ni la clé en clair : une requête sur les
   utilisateurs ne peut pas les exposer.
4. **Le consentement photo est une table dédiée** (`consentements_photo`). La contrainte
   `UNIQUE enfant_id` garantit un seul consentement par enfant ; la date et l'adresse IP
   servent de preuve. Sans consentement, le code sert une photo floutée.
5. **Une table associative `photo_enfants`** (clé composite) traduit l'association N–N
   « apparaître sur ». Une photo de groupe reste à la crèche quand une famille est
   supprimée : seul le lien vers l'enfant disparaît, par cascade.
6. **Les contraintes composites portent les règles « une fois par jour »**
   (`unique_suivi`, `unique_emargement`). La règle est garantie par la base, même en cas de
   double clic ou de requêtes simultanées.
7. **Des historiques préservés par `SET NULL`.** Une inscription ou une absence validée
   garde sa trace quand le compte du validateur est supprimé.
8. **Une désactivation plutôt qu'une suppression quand l'historique compte**
   (`enfants.actif`, `users.actif`, `equipe_membres.actif`).
9. **Des paramètres clé / valeur** (`parametres`) : ouverture de l'espace parents et de la
   création de comptes, sans redéploiement (lancement en deux temps, inscriptions en
   mars 2027).
10. **Un ORM (Sequelize) pour la couche d'accès aux données.** Les requêtes sont
    paramétrées, ce qui protège contre l'injection SQL. Le même code sert MySQL et MariaDB.
    Les associations sont déclarées une seule fois (`models/index.js`) et réutilisées dans
    les jointures (`include`).
11. **Normalisation et écarts assumés.** Le schéma respecte la troisième forme normale pour
    les entités principales. Quelques écarts sont volontaires et documentés : les menus ont
    une colonne par jour (structure fixe du lundi au vendredi), et les allergènes sont des
    clés séparées par des virgules (`lait,gluten`), lues uniquement pour l'affichage et le
    PDF. Ces choix simplifient la saisie et l'affichage ; leurs limites sont présentées dans
    `VERIFICATION.md`.

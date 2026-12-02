# Migrations et intégrité référentielle — DP-10

**Projet :** Les Coccinelles · **Branche :** `fix/stabilisation-securite-cda` (base : `e67fb63`) · **Date :** 27/11/2026

> Tous les essais ont eu lieu dans des conteneurs **jetables** (`--rm`, données en `tmpfs`).
> La base Docker de développement (`coccinelles-mysql`, volume `code_mysql_data`) et la base
> de production AlwaysData n'ont été ni lues, ni modifiées. Aucune migration n'a été exécutée
> sur une base réelle.

## 1. Deux usages distincts des scripts SQL

| Situation | Script | Effet |
|---|---|---|
| **Installation initiale** (base vide : nouveau poste, volume Docker vide, restauration complète) | `database/schema.sql` (MySQL, avec `CREATE DATABASE`) ou `database/schema.alwaysdata.sql` (base créée par l'hébergeur, import phpMyAdmin) | Crée les 24 tables métier + la table technique `schema_migrations`, et y enregistre les migrations 001 à 012 comme déjà incluses |
| **Mise à niveau** d'une base existante (Docker local, AlwaysData) | `database/migrations/NNN_*.sql`, appliquées par `backend/scripts/migrer.js` | N'applique que les migrations absentes de `schema_migrations` |

Les deux fichiers de schéma sont identiques à partir de la table 1 ; seul l'en-tête diffère
(contrôle par `diff`, voir `PREUVES-TECHNIQUES.md`).

## 2. Nouvelles migrations

| Fichier | Rôle | Relançable | Données modifiées |
|---|---|---|---|
| `011_integrite_donnees_equipe.sql` | AN-02 : 6 colonnes d'auteur rendues nullables, contraintes recréées en `ON DELETE SET NULL` avec un nom fixe. AN-05 : `CHECK (date_fin >= date_debut)` sur `absences` et `fermetures` | Oui (« IDEMPOTENTE : oui ») | Aucune (structure seulement) |
| `012_collation_unicode.sql` | Constat A3 : base et 24 tables en `utf8mb4_unicode_ci`, collation commune à MySQL 8 et MariaDB | Oui | Aucune ; **reconstruction** de chaque table (opération lourde) |

Les migrations historiques **001 à 010 n'ont pas été modifiées** (règle : ne pas réécrire une
migration déjà appliquée). Le contrôle d'empreinte de `migrer.js` arrête d'ailleurs l'outil si
un fichier déjà exécuté change.

### 2.1 Pourquoi lire le nom des contraintes dans `information_schema`

Les clés d'origine ont été créées sans nom : MySQL et MariaDB les ont appelées
`suivi_quotidien_ibfk_2`, etc. Ce numéro dépend de l'ordre de création et peut différer d'une
base à l'autre. La migration lit donc le nom réel, le supprime par une requête préparée, puis
recrée une contrainte au nom fixe :

```sql
SET @fk := (SELECT CONSTRAINT_NAME FROM information_schema.KEY_COLUMN_USAGE
            WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'suivi_quotidien'
              AND COLUMN_NAME = 'redige_par' AND REFERENCED_TABLE_NAME = 'users' LIMIT 1);
SET @q := IF(@fk IS NULL, 'DO 0', CONCAT('ALTER TABLE suivi_quotidien DROP FOREIGN KEY `', @fk, '`'));
PREPARE m011 FROM @q; EXECUTE m011; DEALLOCATE PREPARE m011;
ALTER TABLE suivi_quotidien MODIFY redige_par INT NULL;
ALTER TABLE suivi_quotidien ADD CONSTRAINT fk_suivi_redige_par
  FOREIGN KEY (redige_par) REFERENCES users(id) ON DELETE SET NULL;
```

Relancée, la migration retrouve `fk_suivi_redige_par`, la supprime et la recrée : le résultat
est identique. Le même principe s'applique aux contraintes `CHECK` (table
`information_schema.CHECK_CONSTRAINTS`, présente sur MySQL ≥ 8.0.16 et MariaDB ≥ 10.2).

## 3. Règles d'intégrité référentielle (après correction)

Les 20 clés étrangères qui pointent vers `users`, relevées dans `information_schema` après
installation (identiques sur les trois moteurs testés) :

| Colonne | Nature du lien | `ON DELETE` avant | `ON DELETE` après | Justification |
|---|---|---|---|---|
| `enfants.user_id` | Propriété (famille) | CASCADE | CASCADE | Effacement RGPD du compte parent |
| `inscriptions.user_id` | Propriété | CASCADE | CASCADE | Idem |
| `absences.user_id` | Propriété | CASCADE | CASCADE | Idem |
| `documents.user_id` | Propriété (déposant) | CASCADE | CASCADE | Idem ; pour l'équipe, la suppression est refusée par l'API s'il existe des documents |
| `messages.expediteur_id`, `messages.destinataire_id` | Participation | CASCADE | CASCADE | Effacement RGPD ; pour l'équipe, suppression refusée par l'API s'il existe des messages |
| `notifications.user_id` | Propriété | CASCADE | CASCADE | Données du compte |
| `consentements_photo.user_id` | Propriété | CASCADE | CASCADE | Consentement du parent |
| `deux_facteurs.user_id`, `appareils_confiance.user_id` | Technique | CASCADE | CASCADE | Données de connexion du compte |
| `inscriptions.traite_par`, `absences.valide_par` | Auteur d'une action | SET NULL | SET NULL | Déjà correct |
| `cms_pages.modifie_par`, `parametres.modifie_par` | Auteur | SET NULL | SET NULL | Déjà correct |
| **`suivi_quotidien.redige_par`** | **Auteur** | **CASCADE** | **SET NULL** | Journal de l'enfant conservé (AN-02) |
| **`emargements.signe_par`** | **Auteur** | **CASCADE** | **SET NULL** | Présences conservées (facturation) |
| **`actualites.auteur_id`** | **Auteur** | **CASCADE** | **SET NULL** | Contenu public conservé |
| **`menus.redige_par`** | **Auteur** | **CASCADE** | **SET NULL** | Menus conservés |
| **`galerie_albums.cree_par`** | **Auteur** | **CASCADE** | **SET NULL** | Albums conservés |
| **`galerie_photos.cree_par`** | **Auteur** | **CASCADE** | **SET NULL** | Photos conservées (plus de fichiers orphelins sur le disque) |

Bilan structurel : 32 clés étrangères, dont 19 `CASCADE` et 13 `SET NULL` (avant : 25 et 7).

**Choix retenu (et alternative écartée).** `RESTRICT` sur les colonnes d'auteur aurait empêché
toute suppression d'un compte de l'équipe ayant rédigé un seul suivi, y compris une invitation
erronée sans importance. `SET NULL` conserve la donnée et permet la suppression ; la traçabilité
de « qui a fait quoi » est préservée tant que le compte existe. C'est pourquoi l'API privilégie
la **désactivation** (`actif = 0`) dès qu'un compte de l'équipe a un historique de messages ou
de documents (ces deux tables restent en `CASCADE` pour l'effacement RGPD des parents).

Côté Sequelize, les 6 attributs passent en `allowNull: true` ; la comparaison automatique
modèles ↔ colonnes (T-BD-06) reste sans écart (24 modèles, 249 attributs).

## 4. Contraintes `CHECK`

| Contrainte | Table | Règle | Moteurs |
|---|---|---|---|
| `chk_absences_dates` | `absences` | `date_fin >= date_debut` | MySQL ≥ 8.0.16 (erreur 3819), MariaDB ≥ 10.2 (erreur 4025) |
| `chk_fermetures_dates` | `fermetures` | `date_fin >= date_debut` | Idem |

Avant de les ajouter sur une base existante, deux requêtes de contrôle doivent renvoyer 0 (elles
figurent en tête de la migration 011 et dans le guide de mise en production). Si une ligne
incohérente existe, l'ajout de la contrainte échoue **sans rien modifier** : la migration
s'arrête, la ligne est à corriger à la main.

## 5. Suivi des migrations : `schema_migrations` et `migrer.js`

| Colonne | Rôle |
|---|---|
| `version` (clé primaire) | Nom du fichier |
| `statut` | `en_cours` (en cours ou interrompue) / `terminee` |
| `debut_le`, `fin_le` | Horodatage ; `fin_le` NULL = interrompue |
| `empreinte` | SHA-256 du fichier exécuté |

Comportement de `backend/scripts/migrer.js` (vérifié, § 7) :

| Cas | Comportement |
|---|---|
| `--base=<nom>` absent ou différent de `DB_NAME` | Refus (code 2) : protection contre un mauvais `.env` |
| Base antérieure au suivi | `reference 010` enregistre 001 à 010 sans les exécuter |
| Migration `terminee` | Jamais rejouée |
| Fichier d'une migration terminée modifié | Arrêt (empreinte différente) |
| Migration `en_cours` (interrompue) et « IDEMPOTENTE : oui » | Reprise |
| Migration `en_cours` non relançable (001-004, 007, 010 : `ADD COLUMN`) | Arrêt, vérification manuelle demandée |
| Erreur SQL | Arrêt immédiat ; les suivantes ne sont pas exécutées |
| `--simulation` | Liste ce qui serait exécuté, sans rien exécuter |

Les migrations 011 et 012 écrivent aussi elles-mêmes leur ligne de suivi : exécutées à la main
dans phpMyAdmin (sans l'outil), elles restent tracées.

**Table technique hors périmètre métier.** `schema_migrations` est la 25ᵉ table de la base. Elle
ne contient aucune donnée personnelle et n'a pas de modèle Sequelize. Le décompte « 24 tables »
du cahier des charges et de T-BD-04 porte sur les tables métier.

## 6. Collations

| Base | Avant | Après 012 |
|---|---|---|
| Docker locale (relevé DP-06, reproduit par `MPD.sql`) | 23 tables `utf8mb4_0900_ai_ci` + 1 `utf8mb4_unicode_ci` | `utf8mb4_unicode_ci` partout (base comprise) |
| MariaDB 11.4 neuve, schéma `e67fb63` | Tables sans collation explicite : `utf8mb4_uca1400_ai_ci` (défaut de MariaDB 11.4) + `inscription_documents` en `utf8mb4_unicode_ci` | `utf8mb4_unicode_ci` partout |
| Production AlwaysData | **Non vérifiée** (aucun accès) | À contrôler avant 012 (guide, étape 2) |

Constat nouveau : MariaDB 11.4 n'utilise pas la même collation par défaut que MariaDB 10.x ni que
MySQL 8. Préciser la collation dans chaque `CREATE TABLE` (nouveau `schema.sql`) supprime cette
dépendance au moteur.

## 7. Résultats des essais d'installation et de mise à niveau

Scripts : `test-sql.sh` (installation) et `test-migrations.sh` (mise à niveau), copiés dans
`journaux/` avec leurs sorties complètes.

### 7.1 Installation sur base neuve (T-NR-01, T-BD-04, T-BD-05)

| Moteur | `schema.sql` | `schema.alwaysdata.sql` | 2ᵉ exécution | Tables métier | Colonnes | FK | CHECK | Index | Collation |
|---|---|---|---|---|---|---|---|---|---|
| MySQL 8.0.46 | code 0 | code 0 | code 0 | 24 (+1 technique) | 249 | 32 | 2 | 70 | `utf8mb4_unicode_ci` |
| MariaDB 11.4.13 | code 0 | code 0 | code 0 | 24 (+1) | 249 | 32 | 2 | 70 | `utf8mb4_unicode_ci` |
| MariaDB 10.11.19 | code 0 | code 0 | code 0 | 24 (+1) | 249 | 32 | 2 | 70 | `utf8mb4_unicode_ci` |

Rappel de l'état initial (DP-07, T-BD-04 / T-BD-05) : `ERROR 1064 at line 271`, 11 tables sur 24.
Les nombres de colonnes (249), de clés (32) et d'index (70) sont ceux de la base Docker réelle
relevés dans DP-06 (V1) : aucune colonne, clé ou index n'a été perdu ou ajouté.

### 7.2 Mise à niveau d'une base existante (T-NR-02)

| Contrôle | MySQL 8.0 (base = `MPD.sql`) | MariaDB 11.4 (base = schéma AlwaysData `e67fb63` réparé AN-01) |
|---|---|---|
| Contrôles préalables (dates incohérentes, emails en double) | 0 / 0 / 0 | 0 / 0 / 0 |
| Refus sans `--base` | Oui (code 2) | Oui (code 2) |
| `reference 010` puis `appliquer` | 011 et 012 terminées, code 0 | 011 et 012 terminées, code 0 |
| Relance | « Base à jour. » (rien rejoué) | Idem |
| Interruption simulée de 011 | Reprise et succès | Idem |
| Interruption simulée de 004 (non relançable) | Arrêt, message explicite, code 1 | Idem |
| Empreinte modifiée (012) | Arrêt, code 1 | Idem |
| Collation après | `utf8mb4_unicode_ci` (base et tables) | Idem |
| `DELETE FROM users` de l'auteur (SQL direct) | 6 contenus conservés, auteur `NULL` | Idem |
| `CHECK` actif | Erreur 3819 | Erreur 4025 |
| Structure comparée à une installation neuve (colonnes, types, `NULL`, FK et règles, index uniques) | **Identique** | **Identique** |

## 8. Opérations potentiellement destructives (non exécutées sur une base réelle)

| Opération | Risque | Mesure |
|---|---|---|
| `ALTER TABLE … DROP FOREIGN KEY` (011) | Fenêtre de quelques millisecondes sans contrainte | Aucune écriture applicative pendant la migration (site en maintenance ou trafic nul) |
| `ALTER TABLE … MODIFY … NULL` (011) | Aucun : élargissement | — |
| `ALTER TABLE … CONVERT TO` (012) | Reconstruction de la table ; erreur 1062 possible si deux valeurs uniques deviennent égales | Sauvegarde préalable ; requête de contrôle des doublons ; la table en échec reste dans son état antérieur |
| `reference 010` | Déclare appliquées des migrations sans vérifier la base | À exécuter seulement après la vérification de l'étape 2 du guide |

La procédure complète figure dans `GUIDE-MISE-A-JOUR-PRODUCTION.md`.

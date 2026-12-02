-- ============================================================
-- VERSION PHPMYADMIN pour la base de production « alazzawi_coccinelles »
-- Générée depuis database/migrations/011_integrite_donnees_equipe.sql (contenu identique, seul le nom
-- de la base est écrit en toutes lettres devant chaque table).
-- Exécution : phpMyAdmin → base alazzawi_coccinelles sélectionnée → onglet SQL → coller → Go.
-- ============================================================
-- ============================================================
-- MIGRATION : 011_integrite_donnees_equipe.sql
-- IDEMPOTENTE : oui (peut être relancée sans effet de bord, y compris
--               après une interruption)
-- RÔLE      : Intégrité des données lors de la suppression d'un compte
--             de l'équipe (anomalie AN-02) et cohérence des périodes
--             (anomalie AN-05).
--
--  1. Les 6 colonnes d'AUTEUR suivantes passaient en ON DELETE CASCADE :
--     supprimer le compte d'une auxiliaire effaçait les suivis quotidiens
--     et les émargements des enfants, ses actualités, menus, albums et
--     photos. Elles deviennent NULLABLES avec ON DELETE SET NULL : la
--     donnée métier est conservée, seul le lien vers l'auteur disparaît.
--       suivi_quotidien.redige_par   emargements.signe_par
--       actualites.auteur_id         menus.redige_par
--       galerie_albums.cree_par      galerie_photos.cree_par
--     Les contraintes reçoivent un nom fixe (fk_...) : leur nom
--     automatique (xxx_ibfk_n) diffère d'une base à l'autre, il est donc
--     lu dans information_schema avant d'être supprimé.
--
--  2. Contraintes CHECK (date_fin >= date_debut) sur absences et
--     fermetures (MySQL >= 8.0.16, MariaDB >= 10.2).
--
-- AVANT D'EXÉCUTER (base existante, locale ou AlwaysData) :
--   - faire une sauvegarde complète (mysqldump / export phpMyAdmin) ;
--   - vérifier qu'aucune ligne ne viole les nouvelles contraintes. Les
--     deux requêtes suivantes doivent renvoyer 0 ; sinon la migration
--     s'arrête sur l'ajout de la contrainte (erreur 3819 / 4025) sans
--     rien perdre, et les lignes sont à corriger à la main :
--       SELECT COUNT(*) FROM absences   WHERE date_fin < date_debut;
--       SELECT COUNT(*) FROM fermetures WHERE date_fin < date_debut;
-- Aucune donnée n'est supprimée ni modifiée par ce script.
-- ============================================================

-- ── Suivi des migrations (table technique, créée si absente) ──
CREATE TABLE IF NOT EXISTS alazzawi_coccinelles.schema_migrations (
  version      VARCHAR(100) PRIMARY KEY,
  statut       ENUM('en_cours','terminee') NOT NULL DEFAULT 'en_cours',
  debut_le     DATETIME DEFAULT CURRENT_TIMESTAMP,
  fin_le       DATETIME NULL,
  empreinte    CHAR(64) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO alazzawi_coccinelles.schema_migrations (version, statut, debut_le, fin_le)
  VALUES ('011_integrite_donnees_equipe.sql', 'en_cours', NOW(), NULL)
  ON DUPLICATE KEY UPDATE statut = 'en_cours', debut_le = NOW(), fin_le = NULL;

-- ── 1. suivi_quotidien.redige_par ──
SET @fk := (SELECT CONSTRAINT_NAME FROM information_schema.KEY_COLUMN_USAGE
            WHERE TABLE_SCHEMA = 'alazzawi_coccinelles' AND TABLE_NAME = 'suivi_quotidien'
              AND COLUMN_NAME = 'redige_par' AND REFERENCED_TABLE_NAME = 'users' LIMIT 1);
SET @q := IF(@fk IS NULL, 'DO 0', CONCAT('ALTER TABLE alazzawi_coccinelles.suivi_quotidien DROP FOREIGN KEY `', @fk, '`'));
PREPARE m011 FROM @q; EXECUTE m011; DEALLOCATE PREPARE m011;
ALTER TABLE alazzawi_coccinelles.suivi_quotidien MODIFY redige_par INT NULL;
ALTER TABLE alazzawi_coccinelles.suivi_quotidien ADD CONSTRAINT fk_suivi_redige_par
  FOREIGN KEY (redige_par) REFERENCES alazzawi_coccinelles.users(id) ON DELETE SET NULL;

-- ── 2. emargements.signe_par ──
SET @fk := (SELECT CONSTRAINT_NAME FROM information_schema.KEY_COLUMN_USAGE
            WHERE TABLE_SCHEMA = 'alazzawi_coccinelles' AND TABLE_NAME = 'emargements'
              AND COLUMN_NAME = 'signe_par' AND REFERENCED_TABLE_NAME = 'users' LIMIT 1);
SET @q := IF(@fk IS NULL, 'DO 0', CONCAT('ALTER TABLE alazzawi_coccinelles.emargements DROP FOREIGN KEY `', @fk, '`'));
PREPARE m011 FROM @q; EXECUTE m011; DEALLOCATE PREPARE m011;
ALTER TABLE alazzawi_coccinelles.emargements MODIFY signe_par INT NULL;
ALTER TABLE alazzawi_coccinelles.emargements ADD CONSTRAINT fk_emargements_signe_par
  FOREIGN KEY (signe_par) REFERENCES alazzawi_coccinelles.users(id) ON DELETE SET NULL;

-- ── 3. actualites.auteur_id ──
SET @fk := (SELECT CONSTRAINT_NAME FROM information_schema.KEY_COLUMN_USAGE
            WHERE TABLE_SCHEMA = 'alazzawi_coccinelles' AND TABLE_NAME = 'actualites'
              AND COLUMN_NAME = 'auteur_id' AND REFERENCED_TABLE_NAME = 'users' LIMIT 1);
SET @q := IF(@fk IS NULL, 'DO 0', CONCAT('ALTER TABLE alazzawi_coccinelles.actualites DROP FOREIGN KEY `', @fk, '`'));
PREPARE m011 FROM @q; EXECUTE m011; DEALLOCATE PREPARE m011;
ALTER TABLE alazzawi_coccinelles.actualites MODIFY auteur_id INT NULL;
ALTER TABLE alazzawi_coccinelles.actualites ADD CONSTRAINT fk_actualites_auteur
  FOREIGN KEY (auteur_id) REFERENCES alazzawi_coccinelles.users(id) ON DELETE SET NULL;

-- ── 4. menus.redige_par ──
SET @fk := (SELECT CONSTRAINT_NAME FROM information_schema.KEY_COLUMN_USAGE
            WHERE TABLE_SCHEMA = 'alazzawi_coccinelles' AND TABLE_NAME = 'menus'
              AND COLUMN_NAME = 'redige_par' AND REFERENCED_TABLE_NAME = 'users' LIMIT 1);
SET @q := IF(@fk IS NULL, 'DO 0', CONCAT('ALTER TABLE alazzawi_coccinelles.menus DROP FOREIGN KEY `', @fk, '`'));
PREPARE m011 FROM @q; EXECUTE m011; DEALLOCATE PREPARE m011;
ALTER TABLE alazzawi_coccinelles.menus MODIFY redige_par INT NULL;
ALTER TABLE alazzawi_coccinelles.menus ADD CONSTRAINT fk_menus_redige_par
  FOREIGN KEY (redige_par) REFERENCES alazzawi_coccinelles.users(id) ON DELETE SET NULL;

-- ── 5. galerie_albums.cree_par ──
SET @fk := (SELECT CONSTRAINT_NAME FROM information_schema.KEY_COLUMN_USAGE
            WHERE TABLE_SCHEMA = 'alazzawi_coccinelles' AND TABLE_NAME = 'galerie_albums'
              AND COLUMN_NAME = 'cree_par' AND REFERENCED_TABLE_NAME = 'users' LIMIT 1);
SET @q := IF(@fk IS NULL, 'DO 0', CONCAT('ALTER TABLE alazzawi_coccinelles.galerie_albums DROP FOREIGN KEY `', @fk, '`'));
PREPARE m011 FROM @q; EXECUTE m011; DEALLOCATE PREPARE m011;
ALTER TABLE alazzawi_coccinelles.galerie_albums MODIFY cree_par INT NULL;
ALTER TABLE alazzawi_coccinelles.galerie_albums ADD CONSTRAINT fk_albums_cree_par
  FOREIGN KEY (cree_par) REFERENCES alazzawi_coccinelles.users(id) ON DELETE SET NULL;

-- ── 6. galerie_photos.cree_par ──
SET @fk := (SELECT CONSTRAINT_NAME FROM information_schema.KEY_COLUMN_USAGE
            WHERE TABLE_SCHEMA = 'alazzawi_coccinelles' AND TABLE_NAME = 'galerie_photos'
              AND COLUMN_NAME = 'cree_par' AND REFERENCED_TABLE_NAME = 'users' LIMIT 1);
SET @q := IF(@fk IS NULL, 'DO 0', CONCAT('ALTER TABLE alazzawi_coccinelles.galerie_photos DROP FOREIGN KEY `', @fk, '`'));
PREPARE m011 FROM @q; EXECUTE m011; DEALLOCATE PREPARE m011;
ALTER TABLE alazzawi_coccinelles.galerie_photos MODIFY cree_par INT NULL;
ALTER TABLE alazzawi_coccinelles.galerie_photos ADD CONSTRAINT fk_photos_cree_par
  FOREIGN KEY (cree_par) REFERENCES alazzawi_coccinelles.users(id) ON DELETE SET NULL;

-- ── 7. CHECK : date de fin jamais avant la date de début ──
-- (supprimée puis recréée si elle existe déjà : relance sans erreur)
SET @ck := (SELECT COUNT(*) FROM information_schema.CHECK_CONSTRAINTS
            WHERE CONSTRAINT_SCHEMA = 'alazzawi_coccinelles' AND CONSTRAINT_NAME = 'chk_absences_dates');
SET @q := IF(@ck = 0, 'DO 0', 'ALTER TABLE alazzawi_coccinelles.absences DROP CONSTRAINT chk_absences_dates');
PREPARE m011 FROM @q; EXECUTE m011; DEALLOCATE PREPARE m011;
ALTER TABLE alazzawi_coccinelles.absences ADD CONSTRAINT chk_absences_dates CHECK (date_fin >= date_debut);

SET @ck := (SELECT COUNT(*) FROM information_schema.CHECK_CONSTRAINTS
            WHERE CONSTRAINT_SCHEMA = 'alazzawi_coccinelles' AND CONSTRAINT_NAME = 'chk_fermetures_dates');
SET @q := IF(@ck = 0, 'DO 0', 'ALTER TABLE alazzawi_coccinelles.fermetures DROP CONSTRAINT chk_fermetures_dates');
PREPARE m011 FROM @q; EXECUTE m011; DEALLOCATE PREPARE m011;
ALTER TABLE alazzawi_coccinelles.fermetures ADD CONSTRAINT chk_fermetures_dates CHECK (date_fin >= date_debut);

-- ── Fin : migration enregistrée comme terminée ──
UPDATE alazzawi_coccinelles.schema_migrations SET statut = 'terminee', fin_le = NOW()
  WHERE version = '011_integrite_donnees_equipe.sql';

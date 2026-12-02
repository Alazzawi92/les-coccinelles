-- ============================================================
-- VERSION PHPMYADMIN pour la base de production « alazzawi_coccinelles »
-- Générée depuis database/migrations/012_collation_unicode.sql (contenu identique, seul le nom
-- de la base est écrit en toutes lettres devant chaque table).
-- Exécution : phpMyAdmin → base alazzawi_coccinelles sélectionnée → onglet SQL → coller → Go.
-- ============================================================
-- ============================================================
-- MIGRATION : 012_collation_unicode.sql
-- IDEMPOTENTE : oui (CONVERT TO sur une table déjà convertie ne change rien)
-- RÔLE      : Harmoniser la collation de la base et des 24 tables sur
--             utf8mb4_unicode_ci (constat A3 de DP-06).
--             La base Docker locale est en utf8mb4_0900_ai_ci (collation
--             propre à MySQL 8, inconnue de MariaDB) sauf
--             inscription_documents, déjà en utf8mb4_unicode_ci.
--             utf8mb4_unicode_ci existe à l'identique sur MySQL 8 et
--             MariaDB : un export local se réimporte en production.
--
-- ⚠️ OPÉRATION LOURDE : chaque ALTER TABLE ... CONVERT TO reconstruit
--    la table (verrou pendant la copie). Quelques secondes avec les
--    volumes de la crèche, mais à faire en période calme, après une
--    sauvegarde complète.
-- ⚠️ Risque théorique : deux valeurs d'une colonne UNIQUE (users.email,
--    cms_pages.slug...) différentes pour l'ancienne collation mais égales
--    pour la nouvelle. La conversion de CETTE table échoue alors (erreur
--    1062), sans perte : la table reste dans son ancien état. Requête de
--    contrôle préalable, à lancer AVANT (doit renvoyer 0 ligne) :
--      SELECT LOWER(email) e, COUNT(*) FROM users GROUP BY e HAVING COUNT(*) > 1;
-- Aucune donnée n'est supprimée.
-- ============================================================

CREATE TABLE IF NOT EXISTS alazzawi_coccinelles.schema_migrations (
  version      VARCHAR(100) PRIMARY KEY,
  statut       ENUM('en_cours','terminee') NOT NULL DEFAULT 'en_cours',
  debut_le     DATETIME DEFAULT CURRENT_TIMESTAMP,
  fin_le       DATETIME NULL,
  empreinte    CHAR(64) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO alazzawi_coccinelles.schema_migrations (version, statut, debut_le, fin_le)
  VALUES ('012_collation_unicode.sql', 'en_cours', NOW(), NULL)
  ON DUPLICATE KEY UPDATE statut = 'en_cours', debut_le = NOW(), fin_le = NULL;

-- Collation par défaut de la base (tables créées plus tard)
ALTER DATABASE alazzawi_coccinelles CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Tables (toutes les clés étrangères portent sur des entiers :
-- la conversion ne touche aucune colonne de jointure)
ALTER TABLE alazzawi_coccinelles.users                 CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE alazzawi_coccinelles.enfants               CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE alazzawi_coccinelles.inscriptions          CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE alazzawi_coccinelles.absences              CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE alazzawi_coccinelles.suivi_quotidien       CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE alazzawi_coccinelles.emargements           CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE alazzawi_coccinelles.documents             CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE alazzawi_coccinelles.inscription_documents CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE alazzawi_coccinelles.messages              CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE alazzawi_coccinelles.actualites            CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE alazzawi_coccinelles.menus                 CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE alazzawi_coccinelles.notifications         CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE alazzawi_coccinelles.galerie_albums        CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE alazzawi_coccinelles.galerie_photos        CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE alazzawi_coccinelles.photo_enfants         CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE alazzawi_coccinelles.consentements_photo   CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE alazzawi_coccinelles.cms_pages             CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE alazzawi_coccinelles.equipe_membres        CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE alazzawi_coccinelles.deux_facteurs         CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE alazzawi_coccinelles.parametres            CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE alazzawi_coccinelles.documents_publics     CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE alazzawi_coccinelles.fermetures            CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE alazzawi_coccinelles.partenaires           CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE alazzawi_coccinelles.appareils_confiance   CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE alazzawi_coccinelles.schema_migrations     CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

UPDATE alazzawi_coccinelles.schema_migrations SET statut = 'terminee', fin_le = NOW()
  WHERE version = '012_collation_unicode.sql';

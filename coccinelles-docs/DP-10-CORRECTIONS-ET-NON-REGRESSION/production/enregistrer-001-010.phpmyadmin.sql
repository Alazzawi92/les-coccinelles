-- Enregistre les migrations 001 à 010 comme déjà appliquées (base alazzawi_coccinelles)
-- À exécuter APRÈS la migration 011 (qui crée la table schema_migrations).
INSERT IGNORE INTO alazzawi_coccinelles.schema_migrations (version, statut, fin_le) VALUES
('001_connexion_google.sql','terminee',NOW()), ('002_biberons_detail.sql','terminee',NOW()),
('003_selles_detail.sql','terminee',NOW()),    ('004_notifications_code.sql','terminee',NOW()),
('005_parametres.sql','terminee',NOW()),       ('006_deux_facteurs.sql','terminee',NOW()),
('007_menus_allergenes.sql','terminee',NOW()), ('008_presentation_contenus.sql','terminee',NOW()),
('009_appareils_confiance.sql','terminee',NOW()), ('010_suppression_compte.sql','terminee',NOW());
SELECT version, statut FROM alazzawi_coccinelles.schema_migrations ORDER BY version;

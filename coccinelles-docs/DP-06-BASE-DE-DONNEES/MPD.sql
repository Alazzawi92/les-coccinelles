-- ============================================================================
-- MPD.sql — Modèle physique de données — Les Coccinelles
-- Dossier professionnel CDA (RNCP37873) — Activité-type 2
-- ----------------------------------------------------------------------------
-- Source      : structure RÉELLE de la base Docker de développement
--               (MySQL 8.0.46, base coccinelles_db), extraite en lecture seule
--               avec « mysqldump --no-data » le 26/11/2026.
-- Commit Git  : e67fb63 (branche main)
-- Contenu     : 24 tables, 32 clés étrangères (25 CASCADE, 7 SET NULL),
--               8 contraintes UNIQUE (hors clés primaires).
-- Exclusions  : aucune donnée, aucun mot de passe, aucune information de
--               connexion. Les compteurs AUTO_INCREMENT ont été retirés.
-- Remarque    : ce fichier documente l'architecture actuelle ; il ne
--               remplace pas database/schema.sql (voir VERIFICATION.md).
--               Les noms de contraintes « *_ibfk_N » sont ceux générés
--               automatiquement par MySQL.
-- Ordre       : tables classées par dépendance (une table référencée est
--               toujours créée avant la table qui la référence).
-- ============================================================================

SET NAMES utf8mb4;

CREATE DATABASE IF NOT EXISTS coccinelles_db CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE coccinelles_db;


-- ════════════════════════════════════════════════════════════════════════════
-- UTILISATEURS ET AUTHENTIFICATION
-- ════════════════════════════════════════════════════════════════════════════

-- ── users ──
CREATE TABLE IF NOT EXISTS `users` (
  `id` int NOT NULL AUTO_INCREMENT,
  `email` varchar(255) NOT NULL,
  `password` varchar(255) DEFAULT NULL,
  `google_id` varchar(255) DEFAULT NULL,
  `role` enum('parent','admin','super_admin') DEFAULT 'parent',
  `prenom` varchar(100) NOT NULL,
  `nom` varchar(100) NOT NULL,
  `telephone` varchar(20) DEFAULT NULL,
  `adresse` text,
  `avatar` varchar(255) DEFAULT NULL,
  `actif` tinyint(1) DEFAULT '1',
  `suppression_demandee_le` datetime DEFAULT NULL,
  `email_verifie` tinyint(1) DEFAULT '0',
  `token_reset` varchar(255) DEFAULT NULL,
  `token_expire` datetime DEFAULT NULL,
  `refresh_token` varchar(500) DEFAULT NULL,
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `email` (`email`),
  UNIQUE KEY `google_id` (`google_id`),
  KEY `idx_users_email` (`email`),
  KEY `idx_users_role` (`role`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ════════════════════════════════════════════════════════════════════════════
-- PARAMÈTRES DE L'APPLICATION
-- ════════════════════════════════════════════════════════════════════════════

-- ── parametres ──
CREATE TABLE IF NOT EXISTS `parametres` (
  `cle` varchar(50) NOT NULL,
  `valeur` varchar(255) NOT NULL,
  `modifie_par` int DEFAULT NULL,
  `updated_at` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`cle`),
  KEY `modifie_par` (`modifie_par`),
  CONSTRAINT `parametres_ibfk_1` FOREIGN KEY (`modifie_par`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ── deux_facteurs ──
CREATE TABLE IF NOT EXISTS `deux_facteurs` (
  `user_id` int NOT NULL,
  `code_empreinte` char(64) DEFAULT NULL,
  `expire_le` datetime DEFAULT NULL,
  `envoye_le` datetime DEFAULT NULL,
  `tentatives` int NOT NULL DEFAULT '0',
  `bloque_jusqu` datetime DEFAULT NULL,
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`),
  CONSTRAINT `deux_facteurs_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ── appareils_confiance ──
CREATE TABLE IF NOT EXISTS `appareils_confiance` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` int NOT NULL,
  `cle_empreinte` char(64) NOT NULL,
  `expire_le` datetime NOT NULL,
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_cle` (`cle_empreinte`),
  KEY `idx_appareils_user` (`user_id`),
  CONSTRAINT `appareils_confiance_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ════════════════════════════════════════════════════════════════════════════
-- ENFANTS ET INSCRIPTIONS
-- ════════════════════════════════════════════════════════════════════════════

-- ── enfants ──
CREATE TABLE IF NOT EXISTS `enfants` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` int NOT NULL,
  `prenom` varchar(100) NOT NULL,
  `nom` varchar(100) NOT NULL,
  `date_naissance` date NOT NULL,
  `sexe` enum('M','F') NOT NULL,
  `groupe` varchar(50) DEFAULT NULL,
  `allergies` text,
  `medicaments` text,
  `medecin_nom` varchar(200) DEFAULT NULL,
  `medecin_tel` varchar(20) DEFAULT NULL,
  `photo` varchar(255) DEFAULT NULL,
  `actif` tinyint(1) DEFAULT '1',
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `jours_presence` json DEFAULT NULL COMMENT 'Jours habituels de garde, NULL = tous les jours ouvrés',
  PRIMARY KEY (`id`),
  KEY `idx_enfants_user` (`user_id`),
  CONSTRAINT `enfants_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ── inscriptions ──
CREATE TABLE IF NOT EXISTS `inscriptions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `enfant_id` int NOT NULL,
  `user_id` int NOT NULL,
  `statut` enum('en_attente','en_cours','incomplet','accepte','refuse','liste_attente') DEFAULT 'en_attente',
  `date_debut_souhaitee` date DEFAULT NULL,
  `jours_souhaites` varchar(100) DEFAULT NULL,
  `temps_accueil` enum('temps_plein','temps_partiel','occasionnel') DEFAULT NULL,
  `commentaire_parent` text,
  `preinscription` json DEFAULT NULL,
  `commentaire_admin` text,
  `traite_par` int DEFAULT NULL,
  `date_traitement` datetime DEFAULT NULL,
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `enfant_id` (`enfant_id`),
  KEY `traite_par` (`traite_par`),
  KEY `idx_inscriptions_statut` (`statut`),
  KEY `idx_inscriptions_user` (`user_id`),
  CONSTRAINT `inscriptions_ibfk_1` FOREIGN KEY (`enfant_id`) REFERENCES `enfants` (`id`) ON DELETE CASCADE,
  CONSTRAINT `inscriptions_ibfk_2` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `inscriptions_ibfk_3` FOREIGN KEY (`traite_par`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ── inscription_documents ──
CREATE TABLE IF NOT EXISTS `inscription_documents` (
  `id` int NOT NULL AUTO_INCREMENT,
  `inscription_id` int NOT NULL,
  `label` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `fichier_path` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `fichier_nom` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `fk_insc_doc_inscription` (`inscription_id`),
  CONSTRAINT `fk_insc_doc_inscription` FOREIGN KEY (`inscription_id`) REFERENCES `inscriptions` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ════════════════════════════════════════════════════════════════════════════
-- DOCUMENTS ET JUSTIFICATIFS
-- ════════════════════════════════════════════════════════════════════════════

-- ── documents ──
CREATE TABLE IF NOT EXISTS `documents` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` int NOT NULL,
  `enfant_id` int DEFAULT NULL,
  `inscription_id` int DEFAULT NULL,
  `nom_fichier` varchar(255) NOT NULL,
  `chemin_fichier` varchar(500) NOT NULL,
  `type_mime` varchar(100) NOT NULL,
  `taille` int NOT NULL,
  `categorie` enum('identite','medical','caf','autre') DEFAULT 'autre',
  `description` varchar(255) DEFAULT NULL,
  `visible_parent` tinyint(1) DEFAULT '1',
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `inscription_id` (`inscription_id`),
  KEY `idx_documents_user` (`user_id`),
  KEY `idx_documents_enfant` (`enfant_id`),
  CONSTRAINT `documents_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `documents_ibfk_2` FOREIGN KEY (`enfant_id`) REFERENCES `enfants` (`id`) ON DELETE SET NULL,
  CONSTRAINT `documents_ibfk_3` FOREIGN KEY (`inscription_id`) REFERENCES `inscriptions` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ════════════════════════════════════════════════════════════════════════════
-- SUIVI QUOTIDIEN, ABSENCES ET PRÉSENCES
-- ════════════════════════════════════════════════════════════════════════════

-- ── absences ──
CREATE TABLE IF NOT EXISTS `absences` (
  `id` int NOT NULL AUTO_INCREMENT,
  `enfant_id` int NOT NULL,
  `user_id` int NOT NULL,
  `date_debut` date NOT NULL,
  `date_fin` date NOT NULL,
  `motif` enum('maladie','vacances','rendez_vous','autre') NOT NULL,
  `description` text,
  `justificatif` varchar(255) DEFAULT NULL,
  `statut` enum('en_attente','validee','refusee') DEFAULT 'en_attente',
  `valide_par` int DEFAULT NULL,
  `date_validation` datetime DEFAULT NULL,
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `user_id` (`user_id`),
  KEY `valide_par` (`valide_par`),
  KEY `idx_absences_enfant` (`enfant_id`),
  KEY `idx_absences_statut` (`statut`),
  CONSTRAINT `absences_ibfk_1` FOREIGN KEY (`enfant_id`) REFERENCES `enfants` (`id`) ON DELETE CASCADE,
  CONSTRAINT `absences_ibfk_2` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `absences_ibfk_3` FOREIGN KEY (`valide_par`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ── suivi_quotidien ──
CREATE TABLE IF NOT EXISTS `suivi_quotidien` (
  `id` int NOT NULL AUTO_INCREMENT,
  `enfant_id` int NOT NULL,
  `date_suivi` date NOT NULL,
  `repas_matin` enum('tout','peu','rien','absent') DEFAULT 'absent',
  `repas_midi` enum('tout','peu','rien','absent') DEFAULT 'absent',
  `repas_gouter` enum('tout','peu','rien','absent') DEFAULT 'absent',
  `repas_note` text,
  `sieste_debut` time DEFAULT NULL,
  `sieste_fin` time DEFAULT NULL,
  `sieste_note` text,
  `siestes` json DEFAULT NULL,
  `activites` text,
  `humeur` enum('joyeux','calme','fatigue','pleureur','autre') DEFAULT NULL,
  `biberon_nb` tinyint unsigned DEFAULT '0',
  `biberon_ml` smallint unsigned DEFAULT NULL,
  `biberons` json DEFAULT NULL,
  `selles` tinyint(1) DEFAULT '0',
  `selles_nb` tinyint unsigned DEFAULT '0',
  `selles_details` json DEFAULT NULL,
  `temperature` decimal(4,1) DEFAULT NULL,
  `note_generale` text,
  `redige_par` int NOT NULL,
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_suivi` (`enfant_id`,`date_suivi`),
  KEY `redige_par` (`redige_par`),
  KEY `idx_suivi_date` (`date_suivi`),
  CONSTRAINT `suivi_quotidien_ibfk_1` FOREIGN KEY (`enfant_id`) REFERENCES `enfants` (`id`) ON DELETE CASCADE,
  CONSTRAINT `suivi_quotidien_ibfk_2` FOREIGN KEY (`redige_par`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ── emargements ──
CREATE TABLE IF NOT EXISTS `emargements` (
  `id` int NOT NULL AUTO_INCREMENT,
  `enfant_id` int NOT NULL,
  `date_presence` date NOT NULL,
  `heure_arrivee` time DEFAULT NULL,
  `heure_depart` time DEFAULT NULL,
  `signe_par` int NOT NULL,
  `note` text,
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_emargement` (`enfant_id`,`date_presence`),
  KEY `signe_par` (`signe_par`),
  KEY `idx_emargements_date` (`date_presence`),
  CONSTRAINT `emargements_ibfk_1` FOREIGN KEY (`enfant_id`) REFERENCES `enfants` (`id`) ON DELETE CASCADE,
  CONSTRAINT `emargements_ibfk_2` FOREIGN KEY (`signe_par`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ════════════════════════════════════════════════════════════════════════════
-- CONSENTEMENT PARENTAL
-- ════════════════════════════════════════════════════════════════════════════

-- ── consentements_photo ──
CREATE TABLE IF NOT EXISTS `consentements_photo` (
  `id` int NOT NULL AUTO_INCREMENT,
  `enfant_id` int NOT NULL,
  `user_id` int NOT NULL,
  `consenti` tinyint(1) DEFAULT '0',
  `date_consentement` datetime DEFAULT NULL,
  `ip_adresse` varchar(45) DEFAULT NULL,
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `enfant_id` (`enfant_id`),
  KEY `user_id` (`user_id`),
  CONSTRAINT `consentements_photo_ibfk_1` FOREIGN KEY (`enfant_id`) REFERENCES `enfants` (`id`) ON DELETE CASCADE,
  CONSTRAINT `consentements_photo_ibfk_2` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ════════════════════════════════════════════════════════════════════════════
-- MESSAGERIE ET NOTIFICATIONS
-- ════════════════════════════════════════════════════════════════════════════

-- ── messages ──
CREATE TABLE IF NOT EXISTS `messages` (
  `id` int NOT NULL AUTO_INCREMENT,
  `expediteur_id` int NOT NULL,
  `destinataire_id` int NOT NULL,
  `sujet` varchar(255) NOT NULL,
  `contenu` text NOT NULL,
  `lu` tinyint(1) DEFAULT '0',
  `date_lecture` datetime DEFAULT NULL,
  `parent_id` int DEFAULT NULL,
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `piece_jointe` varchar(500) DEFAULT NULL,
  `piece_jointe_nom` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `parent_id` (`parent_id`),
  KEY `idx_messages_destinataire` (`destinataire_id`),
  KEY `idx_messages_expediteur` (`expediteur_id`),
  CONSTRAINT `messages_ibfk_1` FOREIGN KEY (`expediteur_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `messages_ibfk_2` FOREIGN KEY (`destinataire_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `messages_ibfk_3` FOREIGN KEY (`parent_id`) REFERENCES `messages` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ── notifications ──
CREATE TABLE IF NOT EXISTS `notifications` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` int NOT NULL,
  `titre` varchar(255) NOT NULL,
  `message` text NOT NULL,
  `type` enum('info','inscription','message','absence','document','alerte') DEFAULT 'info',
  `code` varchar(60) DEFAULT NULL,
  `params` json DEFAULT NULL,
  `lue` tinyint(1) DEFAULT '0',
  `lien` varchar(255) DEFAULT NULL,
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_notifications_user` (`user_id`),
  KEY `idx_notifications_lue` (`lue`),
  CONSTRAINT `notifications_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ════════════════════════════════════════════════════════════════════════════
-- CONTENUS DU SITE PUBLIC
-- ════════════════════════════════════════════════════════════════════════════

-- ── actualites ──
CREATE TABLE IF NOT EXISTS `actualites` (
  `id` int NOT NULL AUTO_INCREMENT,
  `titre` varchar(255) NOT NULL,
  `contenu` text NOT NULL,
  `extrait` text,
  `image` varchar(255) DEFAULT NULL,
  `publie` tinyint(1) DEFAULT '0',
  `date_publication` datetime DEFAULT NULL,
  `auteur_id` int NOT NULL,
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `auteur_id` (`auteur_id`),
  KEY `idx_actualites_publie` (`publie`),
  CONSTRAINT `actualites_ibfk_1` FOREIGN KEY (`auteur_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ── menus ──
CREATE TABLE IF NOT EXISTS `menus` (
  `id` int NOT NULL AUTO_INCREMENT,
  `semaine_debut` date NOT NULL,
  `lundi_midi` text,
  `lundi_gouter` text,
  `mardi_midi` text,
  `mardi_gouter` text,
  `mercredi_midi` text,
  `mercredi_gouter` text,
  `jeudi_midi` text,
  `jeudi_gouter` text,
  `vendredi_midi` text,
  `vendredi_gouter` text,
  `lundi_allergenes` varchar(255) DEFAULT NULL,
  `mardi_allergenes` varchar(255) DEFAULT NULL,
  `mercredi_allergenes` varchar(255) DEFAULT NULL,
  `jeudi_allergenes` varchar(255) DEFAULT NULL,
  `vendredi_allergenes` varchar(255) DEFAULT NULL,
  `publie` tinyint(1) DEFAULT '0',
  `redige_par` int NOT NULL,
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_semaine` (`semaine_debut`),
  KEY `redige_par` (`redige_par`),
  KEY `idx_menus_publie` (`publie`),
  CONSTRAINT `menus_ibfk_1` FOREIGN KEY (`redige_par`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ── cms_pages ──
CREATE TABLE IF NOT EXISTS `cms_pages` (
  `id` int NOT NULL AUTO_INCREMENT,
  `slug` varchar(100) NOT NULL,
  `titre` varchar(255) NOT NULL,
  `contenu` longtext,
  `meta_description` varchar(255) DEFAULT NULL,
  `publie` tinyint(1) DEFAULT '1',
  `modifie_par` int DEFAULT NULL,
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `slug` (`slug`),
  KEY `modifie_par` (`modifie_par`),
  CONSTRAINT `cms_pages_ibfk_1` FOREIGN KEY (`modifie_par`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ════════════════════════════════════════════════════════════════════════════
-- GALERIE
-- ════════════════════════════════════════════════════════════════════════════

-- ── galerie_albums ──
CREATE TABLE IF NOT EXISTS `galerie_albums` (
  `id` int NOT NULL AUTO_INCREMENT,
  `titre` varchar(255) NOT NULL,
  `description` text,
  `couverture` varchar(255) DEFAULT NULL,
  `visible_parents` tinyint(1) DEFAULT '1',
  `visible_public` tinyint(1) DEFAULT '0',
  `cree_par` int NOT NULL,
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `cree_par` (`cree_par`),
  CONSTRAINT `galerie_albums_ibfk_1` FOREIGN KEY (`cree_par`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ── galerie_photos ──
CREATE TABLE IF NOT EXISTS `galerie_photos` (
  `id` int NOT NULL AUTO_INCREMENT,
  `album_id` int NOT NULL,
  `chemin_original` varchar(500) NOT NULL,
  `chemin_web` varchar(500) NOT NULL,
  `chemin_miniature` varchar(500) NOT NULL,
  `legende` text,
  `cree_par` int NOT NULL,
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `cree_par` (`cree_par`),
  KEY `idx_photos_album` (`album_id`),
  CONSTRAINT `galerie_photos_ibfk_1` FOREIGN KEY (`album_id`) REFERENCES `galerie_albums` (`id`) ON DELETE CASCADE,
  CONSTRAINT `galerie_photos_ibfk_2` FOREIGN KEY (`cree_par`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ── photo_enfants ──
CREATE TABLE IF NOT EXISTS `photo_enfants` (
  `photo_id` int NOT NULL,
  `enfant_id` int NOT NULL,
  PRIMARY KEY (`photo_id`,`enfant_id`),
  KEY `enfant_id` (`enfant_id`),
  CONSTRAINT `photo_enfants_ibfk_1` FOREIGN KEY (`photo_id`) REFERENCES `galerie_photos` (`id`) ON DELETE CASCADE,
  CONSTRAINT `photo_enfants_ibfk_2` FOREIGN KEY (`enfant_id`) REFERENCES `enfants` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ── equipe_membres ──
CREATE TABLE IF NOT EXISTS `equipe_membres` (
  `id` int NOT NULL AUTO_INCREMENT,
  `prenom` varchar(100) NOT NULL,
  `nom` varchar(100) NOT NULL,
  `titre` varchar(200) NOT NULL,
  `photo` varchar(500) DEFAULT NULL,
  `ordre` int DEFAULT '0',
  `actif` tinyint(1) DEFAULT '1',
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_equipe_actif` (`actif`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ── documents_publics ──
CREATE TABLE IF NOT EXISTS `documents_publics` (
  `id` int NOT NULL AUTO_INCREMENT,
  `titre` varchar(150) NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `fichier` varchar(500) NOT NULL,
  `nom_original` varchar(255) DEFAULT NULL,
  `taille` int DEFAULT NULL,
  `ordre` int NOT NULL DEFAULT '0',
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ── fermetures ──
CREATE TABLE IF NOT EXISTS `fermetures` (
  `id` int NOT NULL AUTO_INCREMENT,
  `date_debut` date NOT NULL,
  `date_fin` date NOT NULL,
  `motif` varchar(150) NOT NULL,
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_fermetures_fin` (`date_fin`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ── partenaires ──
CREATE TABLE IF NOT EXISTS `partenaires` (
  `id` int NOT NULL AUTO_INCREMENT,
  `nom` varchar(150) NOT NULL,
  `categorie` varchar(100) DEFAULT NULL,
  `logo` varchar(500) DEFAULT NULL,
  `lien` varchar(500) DEFAULT NULL,
  `ordre` int NOT NULL DEFAULT '0',
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

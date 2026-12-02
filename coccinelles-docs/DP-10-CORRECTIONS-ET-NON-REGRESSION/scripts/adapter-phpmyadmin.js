// Version « phpMyAdmin » des migrations 011 et 012 pour la base de production :
// nom de base écrit en toutes lettres (phpMyAdmin peut basculer sur information_schema
// en cours d'exécution, DATABASE() ne serait alors plus la bonne base).
// Les fichiers d'origine (database/migrations/) ne sont PAS modifiés.
const fs = require('fs');
const BASE = 'alazzawi_coccinelles';
const SRC = 'D:/projets/lescoccinelles/code/database/migrations/';
const OUT = 'D:/projets/lescoccinelles/code/coccinelles-docs/DP-10-CORRECTIONS-ET-NON-REGRESSION/production/';
fs.mkdirSync(OUT, { recursive: true });

const adapter = (fichier) => {
  let s = fs.readFileSync(SRC + fichier, 'utf8').replace(/\r\n/g, '\n');
  s = s
    .replace(/DATABASE\(\)/g, `'${BASE}'`)                                         // Schéma explicite
    .replace(/ALTER TABLE (\w+)/g, `ALTER TABLE ${BASE}.$1`)                        // Tables qualifiées (aussi dans les requêtes préparées)
    .replace(/REFERENCES users\(id\)/g, `REFERENCES ${BASE}.users(id)`)
    .replace(/CREATE TABLE IF NOT EXISTS schema_migrations/g, `CREATE TABLE IF NOT EXISTS ${BASE}.schema_migrations`)
    .replace(/INSERT INTO schema_migrations/g, `INSERT INTO ${BASE}.schema_migrations`)
    .replace(/UPDATE schema_migrations/g, `UPDATE ${BASE}.schema_migrations`)
    .replace(/ALTER DATABASE CHARACTER SET/g, `ALTER DATABASE ${BASE} CHARACTER SET`);
  const entete = `-- ============================================================\n-- VERSION PHPMYADMIN pour la base de production « ${BASE} »\n-- Générée depuis database/migrations/${fichier} (contenu identique, seul le nom\n-- de la base est écrit en toutes lettres devant chaque table).\n-- Exécution : phpMyAdmin → base ${BASE} sélectionnée → onglet SQL → coller → Go.\n-- ============================================================\n`;
  fs.writeFileSync(OUT + fichier.replace('.sql', '.phpmyadmin.sql'), entete + s);
  return s;
};
const a = adapter('011_integrite_donnees_equipe.sql');
const b = adapter('012_collation_unicode.sql');
// Contrôle : plus aucune table non qualifiée dans les instructions
const restes = [...(a + b).matchAll(/(ALTER TABLE|REFERENCES|INTO|UPDATE) (?!alazzawi_coccinelles\.)(\w+)/g)].map(m => m[0]);
console.log('instructions non qualifiées :', restes.length ? restes : 'aucune');

// Enregistrement des migrations 001 à 010 (étape 6)
fs.writeFileSync(OUT + 'enregistrer-001-010.phpmyadmin.sql', `-- Enregistre les migrations 001 à 010 comme déjà appliquées (base ${BASE})
-- À exécuter APRÈS la migration 011 (qui crée la table schema_migrations).
INSERT IGNORE INTO ${BASE}.schema_migrations (version, statut, fin_le) VALUES
('001_connexion_google.sql','terminee',NOW()), ('002_biberons_detail.sql','terminee',NOW()),
('003_selles_detail.sql','terminee',NOW()),    ('004_notifications_code.sql','terminee',NOW()),
('005_parametres.sql','terminee',NOW()),       ('006_deux_facteurs.sql','terminee',NOW()),
('007_menus_allergenes.sql','terminee',NOW()), ('008_presentation_contenus.sql','terminee',NOW()),
('009_appareils_confiance.sql','terminee',NOW()), ('010_suppression_compte.sql','terminee',NOW());
SELECT version, statut FROM ${BASE}.schema_migrations ORDER BY version;
`);

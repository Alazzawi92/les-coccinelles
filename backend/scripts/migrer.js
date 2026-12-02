// Outil de suivi et d'application des migrations SQL — Les Coccinelles
//
// Pourquoi : jusqu'à la migration 010, rien n'enregistrait quelles migrations
// avaient été appliquées sur chaque base (constat A4 de DP-06). Cet outil
// s'appuie sur la table technique schema_migrations.
//
//   Installation initiale (base vide) : database/schema.sql (ou
//     schema.alwaysdata.sql). Il crée schema_migrations et y enregistre
//     toutes les migrations déjà incluses → rien n'est rejoué ensuite.
//   Mise à niveau d'une base existante : cet outil.
//
// Commandes (variables DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD) :
//   node scripts/migrer.js etat
//       Liste les fichiers de migration et leur état sur la base.
//   node scripts/migrer.js reference 010 --base=<DB_NAME>
//       Base créée AVANT le suivi : enregistre 001 à 010 comme déjà
//       appliquées, SANS les exécuter (à faire une seule fois, après avoir
//       vérifié que la base contient bien leurs changements).
//   node scripts/migrer.js appliquer --base=<DB_NAME> [--jusqu-a=012] [--simulation]
//       Exécute dans l'ordre les migrations non terminées.
//
// Sécurités :
//   --base=<nom> doit être égal à DB_NAME : on ne modifie jamais une base
//     « par erreur » (mauvais .env, production ouverte dans un autre terminal).
//   Une migration « terminee » n'est jamais rejouée. Si son fichier a changé
//     depuis (empreinte SHA-256 différente), l'outil s'arrête.
//   Une migration restée « en_cours » (interrompue) n'est relancée que si son
//     fichier porte la mention « IDEMPOTENTE : oui » ; sinon l'outil s'arrête
//     et demande une vérification manuelle (le SQL DDL n'est pas transactionnel).
//   Arrêt à la première erreur : les suivantes ne sont pas exécutées.

require('dotenv').config({ path: require('path').join(__dirname, '../.env') }); // Variables de connexion
const fs     = require('fs');
const path   = require('path');
const crypto = require('crypto');
const mysql  = require('mysql2/promise');

// Dossier des migrations (surchargeable pour un conteneur de test)
const DOSSIER = process.env.MIGRATIONS_DIR || path.join(__dirname, '../../database/migrations');

// Options de la ligne de commande : --cle=valeur ou --drapeau
const args    = process.argv.slice(2);
const option  = (nom) => { const a = args.find(x => x.startsWith(`--${nom}=`)); return a ? a.split('=')[1] : undefined; };
const drapeau = (nom) => args.includes(`--${nom}`);
const commande = args[0];

// Fichiers NNN_nom.sql triés par numéro
const listerFichiers = () => fs.readdirSync(DOSSIER)
  .filter(f => /^\d{3}_[\w-]+\.sql$/.test(f))
  .sort();

const empreinte  = (contenu) => crypto.createHash('sha256').update(contenu).digest('hex'); // SHA-256 du fichier
const idempotente = (contenu) => /IDEMPOTENTE\s*:\s*oui/i.test(contenu);                  // Relance autorisée ?

// Table de suivi (identique à celle de schema.sql et des migrations 011+)
const CREER_SUIVI = `CREATE TABLE IF NOT EXISTS schema_migrations (
  version   VARCHAR(100) PRIMARY KEY,
  statut    ENUM('en_cours','terminee') NOT NULL DEFAULT 'en_cours',
  debut_le  DATETIME DEFAULT CURRENT_TIMESTAMP,
  fin_le    DATETIME NULL,
  empreinte CHAR(64) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

// Vérifie que l'opérateur a bien désigné la base visée
const verifierBase = () => {
  if (option('base') !== process.env.DB_NAME) {
    console.error(`Refusé : ajoutez --base=${process.env.DB_NAME || '<DB_NAME>'} pour confirmer la base visée (${process.env.DB_HOST || 'localhost'}).`);
    process.exit(2);
  }
};

const main = async () => {
  if (!['etat', 'reference', 'appliquer'].includes(commande)) {
    console.log('Usage : node scripts/migrer.js etat | reference <NNN> --base=<nom> | appliquer --base=<nom> [--jusqu-a=NNN] [--simulation]');
    process.exit(1);
  }
  if (commande !== 'etat') verifierBase();

  const cnx = await mysql.createConnection({
    host:     process.env.DB_HOST || 'localhost',
    port:     Number(process.env.DB_PORT) || 3306,
    user:     process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'coccinelles_db',
    multipleStatements: true // Un fichier de migration = plusieurs instructions
  });

  try {
    await cnx.query(CREER_SUIVI);
    const [lignes] = await cnx.query('SELECT version, statut, empreinte FROM schema_migrations');
    const suivi = Object.fromEntries(lignes.map(l => [l.version, l]));
    const fichiers = listerFichiers();

    // ── etat : tableau des migrations ──
    if (commande === 'etat') {
      fichiers.forEach(f => {
        const s = suivi[f];
        const contenu = fs.readFileSync(path.join(DOSSIER, f));
        const modifie = s?.empreinte && s.empreinte !== empreinte(contenu) ? ' ⚠️ fichier modifié depuis son exécution' : '';
        console.log(`${f.padEnd(40)} ${s ? s.statut : 'à appliquer'}${modifie}`);
      });
      return;
    }

    // ── reference NNN : base antérieure au suivi ──
    if (commande === 'reference') {
      const limite = args[1];
      if (!/^\d{3}$/.test(limite || '')) throw new Error('Indiquez le numéro de la dernière migration déjà appliquée (ex : 010)');
      for (const f of fichiers.filter(x => x.slice(0, 3) <= limite)) {
        if (suivi[f]) { console.log(`${f} : déjà enregistrée (${suivi[f].statut})`); continue; }
        await cnx.query("INSERT INTO schema_migrations (version, statut, fin_le) VALUES (?, 'terminee', NOW())", [f]);
        console.log(`${f} : enregistrée comme appliquée (non exécutée)`);
      }
      return;
    }

    // ── appliquer : migrations non terminées, dans l'ordre ──
    const jusqua = option('jusqu-a');
    for (const f of fichiers) {
      if (jusqua && f.slice(0, 3) > jusqua) break;
      const contenu = fs.readFileSync(path.join(DOSSIER, f), 'utf8');
      const s = suivi[f];

      if (s?.statut === 'terminee') {
        // Migration historique modifiée après exécution : on ne devine pas, on s'arrête
        if (s.empreinte && s.empreinte !== empreinte(contenu)) throw new Error(`${f} a été modifiée depuis son exécution : vérification manuelle requise`);
        continue;
      }
      if (s?.statut === 'en_cours' && !idempotente(contenu)) {
        throw new Error(`${f} a été interrompue et n'est pas relançable : vérifier la base à la main, puis la marquer terminée`);
      }

      console.log(`${s ? 'Reprise' : 'Exécution'} de ${f}${drapeau('simulation') ? ' (simulation : rien n\'est exécuté)' : ''}`);
      if (drapeau('simulation')) continue;

      await cnx.query(
        "INSERT INTO schema_migrations (version, statut, debut_le, fin_le) VALUES (?, 'en_cours', NOW(), NULL) ON DUPLICATE KEY UPDATE statut = 'en_cours', debut_le = NOW(), fin_le = NULL",
        [f]
      );
      await cnx.query(contenu); // Arrêt à la 1re erreur (exception) : la ligne reste « en_cours »
      await cnx.query("UPDATE schema_migrations SET statut = 'terminee', fin_le = NOW(), empreinte = ? WHERE version = ?", [empreinte(contenu), f]);
      console.log(`  ✔ ${f} terminée`);
    }
    console.log('Base à jour.');
  } finally {
    await cnx.end();
  }
};

main().catch(err => {
  console.error('Migration arrêtée :', err.message);
  process.exit(1);
});

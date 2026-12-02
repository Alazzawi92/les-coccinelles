// Phase 8 (DP-10) — Build, audit des dépendances, installation SQL (MySQL + MariaDB) et migrations
// Chaque commande est EXÉCUTÉE ici ; les sorties complètes sont dans journaux/.
import fs from 'fs';
import { execFileSync, execSync } from 'child_process';
import { verif, DIR } from './lib.mjs';
const DEPOT = 'D:/projets/lescoccinelles/code/';
const J = DIR + 'journaux/';
const bash = (script) => execFileSync('bash', [DIR + script], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 900000 });

// ── T-FE-01 Compilation de production (build réalisé dans journaux/build-production.log) ──
{
  const log = fs.readFileSync(J + 'build-production.log', 'utf8');
  const cartes = execSync(`find "${DIR}build" -name "*.map" | wc -l`, { encoding: 'utf8', shell: 'bash' }).trim();
  verif('T-FE-01', null, {
    commande: 'BUILD_PATH=<scratchpad>/build REACT_APP_API_URL=http://localhost:3101/api npm run build (frontend-web)',
    attendu: 'Code 0, « Compiled successfully » ; (DP-10) aucune source map publiée',
    ok: /code retour : 0/.test(log) && /Compiled successfully/.test(log) && cartes === '0',
    obtenu: `${(log.match(/code retour : \d+/) || ['?'])[0]} ; ${/Compiled successfully/.test(log) ? 'Compiled successfully' : 'pas de « Compiled successfully »'} ; fichiers .map=${cartes}`
  });
}

// ── T-SEC-12 / T-NR-18 Audit des dépendances de production (lecture seule) ──
{
  const audit = (dossier) => {
    let sortie; try { sortie = execSync('npm audit --omit=dev --json', { cwd: DEPOT + dossier, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { sortie = e.stdout; }
    fs.writeFileSync(J + `npm-audit-${dossier}-apres.json`, sortie);
    return JSON.parse(sortie).metadata.vulnerabilities;
  };
  const b = audit('backend'), f = audit('frontend-web');
  const txt = (v) => `${v.total} (critical ${v.critical}, high ${v.high}, moderate ${v.moderate}, low ${v.low})`;
  verif('T-SEC-12', null, {
    commande: 'npm audit --omit=dev --json (backend, frontend-web)', attendu: 'Aucune vulnérabilité high / critical',
    ok: b.critical + b.high + f.critical + f.high === 0, obtenu: `backend : ${txt(b)} ; frontend : ${txt(f)}`
  });
}

// ── T-BD-05 / T-NR-01 Installation sur bases neuves : MySQL 8.0, MariaDB 11.4, MariaDB 10.11 ──
{
  bash('test-sql.sh');
  const res = {};
  for (const m of ['mysql-8-0', 'mariadb-11-4', 'mariadb-10-11']) {
    const log = fs.readFileSync(J + `sql-installation-${m}.log`, 'utf8');
    const blocs = log.split('## ');
    const val = (bloc, cle) => (bloc.match(new RegExp(`${cle}\\t(\\S+)`)) || [])[1];
    const b1 = blocs.find(x => x.startsWith('1.')), b2 = blocs.find(x => x.startsWith('2.')), b3 = blocs.find(x => x.startsWith('3.'));
    res[m] = {
      version: (log.match(/^### \S+ — (.+)$/m) || [])[1],
      schema: { code: (b1.match(/code retour mysql : (\d+)/) || [])[1], metier: val(b1, 'METIER'), colonnes: val(b1, 'COLONNES'), fk: val(b1, 'FK'), check: val(b1, 'CHECK'), index: val(b1, 'INDEX'), coll: val(b1, 'COLLATIONS'), erreurs: (b1.match(/ERROR/g) || []).length },
      ad: { code: (b2.match(/code retour mysql : (\d+)/) || [])[1], metier: val(b2, 'METIER'), colonnes: val(b2, 'COLONNES'), fk: val(b2, 'FK'), erreurs: (b2.match(/ERROR/g) || []).length },
      relance: (b3.match(/code retour mysql : (\d+)/) || [])[1]
    };
  }
  const okInstall = (r) => r.code === '0' && r.metier === '24' && r.erreurs === 0;
  const resume = (m) => `${res[m].version} : schema.sql code ${res[m].schema.code}, ${res[m].schema.metier} tables métier, ${res[m].schema.colonnes} colonnes, ${res[m].schema.fk} FK, ${res[m].schema.check} CHECK, ${res[m].schema.index} index, ${res[m].schema.coll} ; alwaysdata code ${res[m].ad.code}, ${res[m].ad.metier} tables ; relance code ${res[m].relance}`;
  verif('T-BD-05', null, {
    commande: 'mariadb < schema.alwaysdata.sql (base créée à vide, comme phpMyAdmin) — conteneurs MariaDB 11.4 et 10.11 jetables',
    attendu: '24 tables, aucune erreur', ok: ['mariadb-11-4', 'mariadb-10-11'].every(m => okInstall(res[m].ad)),
    obtenu: ['mariadb-11-4', 'mariadb-10-11'].map(m => `${res[m].version} : code ${res[m].ad.code}, ${res[m].ad.metier} tables métier, ${res[m].ad.colonnes} colonnes, ${res[m].ad.fk} FK, erreurs ${res[m].ad.erreurs}`).join(' ; ')
  });
  for (const m of ['mysql-8-0', 'mariadb-11-4', 'mariadb-10-11']) {
    const r = res[m];
    verif('T-NR-01', m, {
      commande: `schema.sql puis schema.alwaysdata.sql puis 2e exécution de schema.sql — ${m} jetable (test-sql.sh)`,
      attendu: 'Code 0 ; 24 tables métier + schema_migrations ; 249 colonnes ; 32 FK ; 2 CHECK ; 70 index ; collation unique utf8mb4_unicode_ci ; 2e exécution sans erreur',
      ok: okInstall(r.schema) && okInstall(r.ad) && r.schema.colonnes === '249' && r.schema.fk === '32' && r.schema.check === '2' && r.schema.index === '70' && r.schema.coll === 'utf8mb4_unicode_ci' && r.relance === '0',
      obtenu: resume(m)
    });
  }
}

// ── T-NR-02 Mise à niveau d'une base EXISTANTE : migrations 011 + 012 avec migrer.js ──
{
  execSync(`IMAGE=dp10-backend bash "${DIR}test-migrations.sh"`, { encoding: 'utf8', shell: 'bash', stdio: ['ignore', 'pipe', 'pipe'], timeout: 900000 });
  for (const m of ['mysql-8-0', 'mariadb-11-4']) {
    const log = fs.readFileSync(J + `sql-migration-${m}.log`, 'utf8');
    const section = (n) => (log.split(`## ${n}.`)[1] || '').split('\n## ')[0];
    const controles = {
      refusSansBase: /Refusé : ajoutez --base=/.test(section(3)) && /code retour : 2/.test(section(3)),
      application: /✔ 011_integrite_donnees_equipe\.sql terminée/.test(section(7)) && /✔ 012_collation_unicode\.sql terminée/.test(section(7)) && /code retour : 0/.test(section(7)),
      // Section 9 = ligne de titre + sortie : rien d'exécuté ni repris, et « Base à jour. »
      // (1re version : /^\s*Base à jour\.\s*$/ ne tenait pas compte de la ligne de titre → faux KO, corrigé)
      relanceSansEffet: /Base à jour\./.test(section(9)) && !/Exécution de|Reprise de/.test(section(9)),
      reprise: /Reprise de 011_integrite_donnees_equipe\.sql/.test(section(10)) && /✔ 011/.test(section(10)),
      arretNonIdempotente: /004_notifications_code\.sql a été interrompue/.test(section(11)),
      arretFichierModifie: /012_collation_unicode\.sql a été modifiée/.test(section(12)),
      collation: /Collations après : utf8mb4_unicode_ci ; base : utf8mb4_unicode_ci/.test(log),
      donneesConservees: ['suivi', 'emargement', 'actualite', 'menu', 'album', 'photo'].every(t => new RegExp(`${t}\\t1\\t1`).test(section(13))),
      check: /3819|4025/.test(section(14)),
      structureIdentique: /STRUCTURES IDENTIQUES/.test(log)
    };
    verif('T-NR-02', m, {
      commande: `Base « après 010 » (${m === 'mysql-8-0' ? 'MPD.sql, collation 0900' : 'schéma AlwaysData e67fb63, réparé AN-01 seulement'}) + données fictives ; migrer.js etat / reference 010 / appliquer ; relance ; interruption simulée ; suppression SQL de l'auteur ; comparaison avec une installation neuve (test-migrations.sh)`,
      attendu: 'Refus sans --base ; 011 et 012 appliquées ; relance sans effet ; reprise de 011 ; arrêt sur 004 interrompue et sur fichier modifié ; collation unicode ; 6 contenus conservés (auteur NULL) ; CHECK actif ; structure identique à schema.sql',
      ok: Object.values(controles).every(Boolean),
      obtenu: Object.entries(controles).map(([k, v]) => `${k}=${v ? 'oui' : 'NON'}`).join(' ; ')
    });
  }
}
console.log('Phase 8 terminée');

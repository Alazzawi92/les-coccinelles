// Phase 2 bis — Suppressions, cascades, contraintes et transactions (base JETABLE dp10_test)
import fs from 'fs';
import { execFileSync } from 'child_process';
import { req, verif, etat, sql, MDP, DIR } from './lib.mjs';
const S = etat.S; const { idA1, idB, idIns } = etat.ids;
const T = (k) => ({ token: S[k] });

// ── T-MET-10 Suppression d'un compte parent ──
const fichiersB = fs.readdirSync(DIR + 'uploads/avatars').length;
const sansMot = await req('DELETE', '/api/users/me', { ...T('parentB'), body: { password: MDP } });
const mauvais = await req('DELETE', '/api/users/me', { ...T('parentB'), body: { password: 'Mauvais-Mot-2026', confirmation: 'SUPPRIMER' } });
const okB = await req('DELETE', '/api/users/me', { ...T('parentB'), body: { password: MDP, confirmation: 'SUPPRIMER' } });
const resteB = sql(`SELECT (SELECT COUNT(*) FROM users WHERE id=4),(SELECT COUNT(*) FROM enfants WHERE user_id=4),(SELECT COUNT(*) FROM messages WHERE destinataire_id=4 OR expediteur_id=4),(SELECT COUNT(*) FROM notifications WHERE user_id=4),(SELECT COUNT(*) FROM deux_facteurs WHERE user_id=4)`).sortie;
verif('T-MET-10', 'sans-enfant-accepte', {
  commande: 'DELETE /api/users/me (parent B) : sans « SUPPRIMER » ; mauvais mot de passe ; puis complet',
  attendu: '400 ; 401 ; 200 statut « supprime » ; compte, enfants, messages, notifications, 2FA effacés (cascades)',
  ok: sansMot.status === 400 && mauvais.status === 401 && okB.status === 200 && okB.json?.data?.statut === 'supprime' && resteB === '0\t0\t0\t0\t0',
  obtenu: `${sansMot.status} ; ${mauvais.status} ; ${okB.status} (${okB.json?.data?.statut}) ; lignes restantes [users, enfants, messages, notifications, 2FA]=${resteB.split('\t').join(',')}`,
  http: `${sansMot.status},${mauvais.status},${okB.status}`, extrait: okB.json
});
const okA = await req('DELETE', '/api/users/me', { ...T('parentA'), body: { password: MDP, confirmation: 'SUPPRIMER' } });
verif('T-MET-10', 'enfant-accepte', {
  commande: 'DELETE /api/users/me (parent A, enfant A1 accepté)', attendu: '200 statut « demande » ; compte conservé ; date de demande enregistrée ; super admin notifié',
  ok: okA.status === 200 && okA.json?.data?.statut === 'demande' && sql('SELECT COUNT(*), MAX(suppression_demandee_le IS NOT NULL) FROM users WHERE id=3').sortie === '1\t1' && sql("SELECT COUNT(*) FROM notifications WHERE user_id=1 AND code='suppressionDemandee'").sortie === '1',
  obtenu: `${okA.status} (${okA.json?.data?.statut}) ; base [compte, demande datée]=${sql('SELECT COUNT(*), MAX(suppression_demandee_le IS NOT NULL) FROM users WHERE id=3').sortie.replace('\t', ', ')} ; notif super admin=${sql("SELECT COUNT(*) FROM notifications WHERE user_id=1 AND code='suppressionDemandee'").sortie}`,
  http: okA.status, extrait: okA.json
});
const eq = await req('DELETE', '/api/users/me', { ...T('admin'), body: { password: MDP, confirmation: 'SUPPRIMER' } });
verif('T-MET-10', 'compte-equipe', {
  commande: 'DELETE /api/users/me avec un jeton admin', attendu: '403 (réservé aux parents)',
  ok: eq.status === 403, obtenu: `${eq.status} — ${eq.json?.message}`, http: eq.status, extrait: eq.json
});

// ── T-BD-07 Suppression d'un compte de l'ÉQUIPE : cascade sur les contenus rédigés ──
const avant = sql(`SELECT (SELECT COUNT(*) FROM suivi_quotidien WHERE enfant_id=${idA1}),(SELECT COUNT(*) FROM emargements WHERE enfant_id=${idA1})`).sortie;
const del = await req('DELETE', '/api/users/5', T('super'));
const apres = sql(`SELECT (SELECT COUNT(*) FROM suivi_quotidien WHERE enfant_id=${idA1}),(SELECT COUNT(*) FROM emargements WHERE enfant_id=${idA1})`).sortie;
verif('T-BD-07', null, {
  commande: 'DELETE /api/users/5 (super admin supprime le compte admin2, auteur du suivi et de l\'émargement de l\'enfant A1)',
  attendu: 'Compte supprimé ; le suivi quotidien et l\'émargement de l\'enfant (données de la famille) CONSERVÉS',
  ok: del.status === 200 && avant === apres,
  obtenu: `${del.status} — ${del.json?.message} ; [suivis, émargements] de l'enfant A1 : avant=${avant.replace('\t', ', ')}, après=${apres.replace('\t', ', ')}`,
  http: del.status, extrait: del.json
});

// ── T-BD-01 Contraintes UNIQUE ──
const u1 = sql("INSERT INTO users (email, role, prenom, nom) VALUES ('super@test.invalid','parent','Dup','Lique')");
const u2 = sql(`INSERT INTO consentements_photo (enfant_id, user_id, consenti) VALUES (${idA1}, 3, 1)`);
const u3 = sql(`INSERT INTO suivi_quotidien (enfant_id, date_suivi, redige_par) VALUES (${idA1}, '2027-01-04', 1), (${idA1}, '2027-01-04', 1)`);
verif('T-BD-01', null, {
  commande: 'SQL : INSERT users email existant ; INSERT 2e consentement même enfant ; INSERT 2 suivis même enfant même jour',
  attendu: 'ERROR 1062 (Duplicate entry) pour les trois',
  ok: [u1, u2, u3].every(r => !r.ok && /1062/.test(r.sortie)), obtenu: [u1, u2, u3].map(r => r.sortie.split('\n').pop().slice(0, 90)).join(' | '), extrait: u1.sortie
});

// ── T-BD-02 Intégrité référentielle ──
const f1 = sql("INSERT INTO enfants (user_id, prenom, nom, date_naissance, sexe) VALUES (9999,'Orphelin','Test','2026-01-01','M')");
const f2 = sql('DELETE FROM galerie_albums WHERE id=' + etat.ids.album);
const restePhotos = sql(`SELECT (SELECT COUNT(*) FROM galerie_photos WHERE album_id=${etat.ids.album}), (SELECT COUNT(*) FROM photo_enfants WHERE photo_id=${etat.ids.idPhoto})`).sortie;
verif('T-BD-02', null, {
  commande: 'SQL : INSERT enfant avec user_id inexistant ; DELETE album (photos + tags rattachés)',
  attendu: 'ERROR 1452 (clé étrangère) ; suppression de l\'album → photos et liens photo_enfants supprimés en cascade (0, 0)',
  ok: !f1.ok && /1452/.test(f1.sortie) && f2.ok && restePhotos === '0\t0',
  obtenu: `${f1.sortie.split('\n').pop().slice(0, 110)} | DELETE album ok=${f2.ok} ; restants [photos, liens]=${restePhotos.replace('\t', ', ')}`, extrait: f1.sortie
});

// ── T-BD-03 Transaction (ROLLBACK) ──
const tx = sql(`START TRANSACTION; DELETE FROM enfants WHERE id=${idA1}; SELECT COUNT(*) FROM inscriptions WHERE enfant_id=${idA1}; ROLLBACK; SELECT COUNT(*) FROM enfants WHERE id=${idA1}; SELECT COUNT(*) FROM inscriptions WHERE enfant_id=${idA1};`);
verif('T-BD-03', null, {
  commande: 'SQL : START TRANSACTION ; DELETE enfant A1 ; (inscriptions en cascade = 0) ; ROLLBACK ; relecture',
  attendu: 'Dans la transaction : 0 inscription ; après ROLLBACK : enfant (1) et inscription (1) restaurés',
  ok: tx.ok && tx.sortie.split('\n').join(',') === '0,1,1', obtenu: `sorties successives : ${tx.sortie.split('\n').join(', ')}`, extrait: tx.sortie
});

// ── T-BD-06 Cohérence modèles Sequelize ↔ tables (base de test) ──
const script = fs.readFileSync(DIR + 'compare-modeles.js', 'utf8');
execFileSync('docker', ['exec', '-i', 'dp10-api', 'sh', '-c', 'cat > /tmp/compare.js'], { input: script });
const cmp = execFileSync('docker', ['exec', 'dp10-api', 'node', '/tmp/compare.js'], { encoding: 'utf8' }).trim().split('\n').filter(l => !l.startsWith('Executing')).join('\n');
verif('T-BD-06', null, {
  commande: 'docker exec dp10-api node /tmp/compare.js (charge /app/src/models et compare à information_schema de dp10_test)',
  attendu: '24 modèles, 249 attributs, aucun écart', ok: /modeles 24 \| attributs 249/.test(cmp) && /AUCUN ECART/.test(cmp), obtenu: cmp.replace(/\n/g, ' ; '), extrait: cmp
});

// ── T-BD-04 Installation sur une base MySQL neuve (schema.sql) ──
const schema = fs.readFileSync('D:/projets/lescoccinelles/code/database/schema.sql');
let sortie; try { sortie = execFileSync('docker', ['exec', '-i', '-e', 'MYSQL_PWD=dp10root', 'dp10-mysql', 'mysql', '-uroot'], { input: schema, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }); } catch (e) { sortie = String(e.stderr); }
// DP-10 : schema.sql crée aussi la table TECHNIQUE schema_migrations (suivi des migrations, documentée à part).
// Le critère « 24 tables » porte sur les tables MÉTIER ; la table technique est vérifiée séparément.
const n = execFileSync('docker', ['exec', '-e', 'MYSQL_PWD=dp10root', 'dp10-mysql', 'mysql', '-uroot', '-N', '-e', "SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA='coccinelles_db' AND TABLE_NAME<>'schema_migrations'"], { encoding: 'utf8' }).trim();
const nTech = execFileSync('docker', ['exec', '-e', 'MYSQL_PWD=dp10root', 'dp10-mysql', 'mysql', '-uroot', '-N', '-e', "SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA='coccinelles_db' AND TABLE_NAME='schema_migrations'"], { encoding: 'utf8' }).trim();
execFileSync('docker', ['exec', '-e', 'MYSQL_PWD=dp10root', 'dp10-mysql', 'mysql', '-uroot', '-e', 'DROP DATABASE coccinelles_db']); // Base créée dans le conteneur jetable uniquement
const erreurSql = sortie.replace(/mysql: \[Warning\].*\n?/g, '').trim();
verif('T-BD-04', null, {
  commande: 'docker exec -i dp10-mysql mysql -uroot < database/schema.sql (base neuve, MySQL 8.0, conteneur jetable)',
  attendu: '24 tables métier créées, aucune erreur (+ table technique schema_migrations)', ok: n === '24' && nTech === '1' && !/ERROR/.test(sortie),
  obtenu: `${erreurSql.split('\n')[0].slice(0, 150) || 'aucune erreur'} ; tables métier créées=${n}/24 ; table technique schema_migrations=${nTech}`, extrait: erreurSql || 'aucune sortie (succès)'
});
console.log('Phase 2b terminée');

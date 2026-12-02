// Phase 7 (DP-10) — Tests spécifiques des correctifs AN-02 à AN-11 et de la phase 8
// Environnement isolé dp10 RÉINITIALISÉ (base neuve issue de database/schema.sql, comptes 1 à 8).
// Chaque critère est fixé AVANT l'exécution ; un résultat KO reste KO.
import fs from 'fs';
import { execFileSync } from 'child_process';
import { req, verif, connecter, sql, pdf, nodeApi, MDP, DIR, API } from './lib.mjs';

const nbFichiers = (d) => fs.readdirSync(DIR + d).length;
const S = {};

// ── Comptes supplémentaires (SQL, base jetable) : même mot de passe fictif que le compte 1 ──
sql(`INSERT INTO users (id,email,password,role,prenom,nom,actif,email_verifie)
  SELECT 9,'super2@test.invalid',password,'super_admin','SuperDeux','Fictif',1,1 FROM users WHERE id=1 UNION ALL
  SELECT 10,'admin.inactif@test.invalid',password,'admin','Inactif','Fictif',0,1 FROM users WHERE id=1 UNION ALL
  SELECT 11,'admin.messages@test.invalid',password,'admin','Messagerie','Fictif',1,1 FROM users WHERE id=1`);
for (const [k, e] of [['super', 'super@test.invalid'], ['admin', 'admin@test.invalid'], ['parentA', 'parent.a@test.invalid'], ['parentB', 'parent.b@test.invalid'], ['super2', 'super2@test.invalid'], ['adminMsg', 'admin.messages@test.invalid']]) {
  S[k] = (await connecter(e)).session;
}
const T = (k) => ({ token: S[k].accessToken });

// ── Données fictives : enfants A1, A2 (parent A), B (parent B), inscription A1 acceptée ──
const enfant = (prenom) => ({ prenom, nom: 'Fictif', date_naissance: '2026-01-15', sexe: 'F', allergies: 'Aucune', medicaments: 'Aucun', medecin_nom: 'Dr Fictif', medecin_tel: '05 00 00 00 00' });
const idA1 = (await req('POST', '/api/enfants', { ...T('parentA'), body: enfant('EnfantA1') })).json.data.id;
const idA2 = (await req('POST', '/api/enfants', { ...T('parentA'), body: enfant('EnfantA2') })).json.data.id;
const idB  = (await req('POST', '/api/enfants', { ...T('parentB'), body: enfant('EnfantB') })).json.data.id;
const PI = { seul_responsable: true, place_fratrie: '1er enfant', parent1: { nom: 'Fictif', prenom: 'ParentA', telephone: '06 00 00 00 01', email: 'parent.a@test.invalid', adresse: '1 rue Fictive, 00000 Testville', situation_familiale: 'celibataire' }, employeur1: { profession: 'Testeur', sans_emploi: true } };
const LABELS = ['Livret de famille', 'Carnet de santé', 'Justificatif de domicile', 'Attestation CAF', 'Pièce d\'identité', 'Attestation employeur'];
const formIns = (idEnfant, { labels = LABELS, noms } = {}) => {
  const f = new FormData();
  f.append('enfant_id', String(idEnfant)); f.append('date_debut_souhaitee', '2027-03-01');
  f.append('temps_accueil', 'temps_plein'); f.append('jours_souhaites', 'Lundi,Mardi,Mercredi,Jeudi,Vendredi');
  f.append('preinscription', JSON.stringify(PI));
  labels.forEach((l, i) => { f.append('fichiers', pdf(`${idEnfant}-${i}-${Math.random()}`), noms?.[i] || `piece-${i + 1}.pdf`); f.append('labels', l); });
  return f;
};
const insA1 = await req('POST', '/api/inscriptions', { ...T('parentA'), form: formIns(idA1) });
await req('PATCH', `/api/inscriptions/${insA1.json.data.id}/statut`, { ...T('super'), body: { statut: 'accepte' } });

// ════════════ AN-03 — Inscription tout ou rien ════════════
// T-NR-06 : échec INJECTÉ au milieu de l'enregistrement des pièces (déclencheur SQL de test,
// base jetable uniquement) : la 4e pièce lève une erreur SQL après la création de la demande et de 3 pièces
execFileSync('docker', ['exec', '-i', '-e', 'MYSQL_PWD=dp10root', 'dp10-mysql', 'mysql', '-uroot', 'dp10_test'], { input: `DELIMITER //
CREATE TRIGGER dp10_echec_injecte BEFORE INSERT ON inscription_documents FOR EACH ROW
BEGIN IF NEW.label = 'ECHEC_INJECTE' THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Echec injecte (test DP-10)'; END IF; END//
DELIMITER ;
` });
{
  const avantIns = sql(`SELECT COUNT(*) FROM inscriptions WHERE enfant_id=${idA2}`).sortie;
  const avantPieces = sql('SELECT COUNT(*) FROM inscription_documents').sortie;
  const avantDisque = nbFichiers('stockage/justificatifs');
  const lab = [...LABELS]; lab[3] = 'ECHEC_INJECTE';
  const r = await req('POST', '/api/inscriptions', { ...T('parentA'), form: formIns(idA2, { labels: lab }) });
  await new Promise(ok => setTimeout(ok, 500)); // Suppression asynchrone des fichiers (fs.unlink)
  const apresIns = sql(`SELECT COUNT(*) FROM inscriptions WHERE enfant_id=${idA2}`).sortie;
  const apresPieces = sql('SELECT COUNT(*) FROM inscription_documents').sortie;
  const apresDisque = nbFichiers('stockage/justificatifs');
  verif('T-NR-06', 'echec-injecte', {
    commande: 'POST /api/inscriptions (enfant A2, 6 PDF) avec un déclencheur SQL de test qui fait échouer la 4e pièce',
    attendu: 'Erreur 500 générique ; AUCUNE demande, AUCUNE pièce en base (ROLLBACK) ; aucun fichier ajouté au stockage privé ; aucun détail SQL dans la réponse',
    ok: r.status === 500 && avantIns === apresIns && avantPieces === apresPieces && avantDisque === apresDisque && !/Echec injecte|SQL/i.test(r.texte),
    obtenu: `${r.status} — ${r.json?.message} ; demandes A2 ${avantIns}→${apresIns} ; pièces ${avantPieces}→${apresPieces} ; fichiers du stockage ${avantDisque}→${apresDisque}`,
    http: r.status, extrait: r.json
  });
  // Après le retrait du déclencheur, la même demande passe (le refus n'était pas « bloquant » pour l'enfant)
  sql('DROP TRIGGER dp10_echec_injecte');
  const r2 = await req('POST', '/api/inscriptions', { ...T('parentA'), form: formIns(idA2) });
  const id2 = r2.json?.data?.id;
  verif('T-NR-06', 'nouvel-essai', {
    commande: 'Même demande après retrait du déclencheur', attendu: '201 ; 1 demande ; 6 pièces ; 6 fichiers ajoutés, tous référencés',
    ok: r2.status === 201 && sql(`SELECT COUNT(*) FROM inscription_documents WHERE inscription_id=${id2}`).sortie === '6' && nbFichiers('stockage/justificatifs') - apresDisque === 6,
    obtenu: `${r2.status} — ${r2.json?.message} ; pièces=${sql(`SELECT COUNT(*) FROM inscription_documents WHERE inscription_id=${id2}`).sortie} ; fichiers ajoutés=${nbFichiers('stockage/justificatifs') - apresDisque}`,
    http: r2.status, extrait: r2.json
  });
  // Cohérence globale : chaque ligne pointe vers un fichier existant, chaque fichier est référencé
  const chemins = sql('SELECT fichier_path FROM inscription_documents').sortie.split('\n').filter(Boolean).map(p => p.split('/').pop());
  const disque = fs.readdirSync(DIR + 'stockage/justificatifs');
  const orphelinsBase = chemins.filter(c => !disque.includes(c)).length, orphelinsDisque = disque.filter(f => !chemins.includes(f)).length;
  verif('T-NR-06', 'coherence-disque', {
    commande: 'Comparaison des chemins en base (inscription_documents) et du stockage privé', attendu: '0 référence vers un fichier absent ; 0 fichier non référencé',
    ok: orphelinsBase === 0 && orphelinsDisque === 0, obtenu: `références sans fichier=${orphelinsBase} ; fichiers sans référence=${orphelinsDisque} (${chemins.length} pièces, ${disque.length} fichiers)`
  });
}

// T-NR-07 : nom de fichier de plus de 255 caractères
{
  const avantDisque = nbFichiers('stockage/justificatifs');
  const noms = LABELS.map((_, i) => `piece-${i}.pdf`); noms[2] = 'N'.repeat(260) + '.pdf';
  const idX = (await req('POST', '/api/enfants', { ...T('parentA'), body: enfant('EnfantA3') })).json.data.id;
  const r = await req('POST', '/api/inscriptions', { ...T('parentA'), form: formIns(idX, { noms }) });
  await new Promise(ok => setTimeout(ok, 300));
  verif('T-NR-07', 'nom-fichier-long', {
    commande: 'POST /api/inscriptions — un fichier nommé avec 264 caractères', attendu: '400 avant toute écriture ; aucune demande ; aucun fichier conservé',
    ok: r.status === 400 && sql(`SELECT COUNT(*) FROM inscriptions WHERE enfant_id=${idX}`).sortie === '0' && nbFichiers('stockage/justificatifs') === avantDisque,
    obtenu: `${r.status} — ${r.json?.message} ; demandes=${sql(`SELECT COUNT(*) FROM inscriptions WHERE enfant_id=${idX}`).sortie} ; fichiers ajoutés=${nbFichiers('stockage/justificatifs') - avantDisque}`,
    http: r.status, extrait: r.json
  });

  // T-NR-08 : deux envois SIMULTANÉS pour le même enfant
  const avant2 = nbFichiers('stockage/justificatifs');
  const [p1, p2] = await Promise.all([req('POST', '/api/inscriptions', { ...T('parentA'), form: formIns(idX) }), req('POST', '/api/inscriptions', { ...T('parentA'), form: formIns(idX) })]);
  await new Promise(ok => setTimeout(ok, 500));
  const codes = [p1.status, p2.status].sort().join(',');
  const nb = sql(`SELECT COUNT(*) FROM inscriptions WHERE enfant_id=${idX}`).sortie;
  verif('T-NR-08', 'envois-simultanes', {
    commande: '2 × POST /api/inscriptions en parallèle (Promise.all), même enfant A3', attendu: 'Un 201 et un 409 ; 1 seule demande ; 6 fichiers conservés (ceux de la demande acceptée)',
    ok: codes === '201,409' && nb === '1' && nbFichiers('stockage/justificatifs') - avant2 === 6,
    obtenu: `codes=${codes} ; demandes=${nb} ; fichiers ajoutés=${nbFichiers('stockage/justificatifs') - avant2}`, http: codes
  });

  // T-NR-09 : ajout de pièces à un dossier (libellé trop long, puis valide)
  const idIns = p1.json?.data?.id || p2.json?.data?.id;
  const fLong = new FormData(); fLong.append('fichiers', pdf('ajout-1'), 'ajout.pdf'); fLong.append('labels', 'L'.repeat(300));
  const rLong = await req('POST', `/api/inscriptions/${idIns}/documents`, { ...T('parentA'), form: fLong });
  const fOk = new FormData(); fOk.append('fichiers', pdf('ajout-2'), 'ajout.pdf'); fOk.append('labels', 'Pièce complémentaire');
  const rOk = await req('POST', `/api/inscriptions/${idIns}/documents`, { ...T('parentA'), form: fOk });
  verif('T-NR-09', 'ajout-pieces', {
    commande: 'POST /api/inscriptions/:id/documents — libellé de 300 caractères, puis libellé valide', attendu: '400 (aucune pièce ajoutée) puis 201 (7 pièces)',
    ok: rLong.status === 400 && rOk.status === 201 && sql(`SELECT COUNT(*) FROM inscription_documents WHERE inscription_id=${idIns}`).sortie === '7',
    obtenu: `${rLong.status} — ${rLong.json?.message} ; ${rOk.status} ; pièces du dossier=${sql(`SELECT COUNT(*) FROM inscription_documents WHERE inscription_id=${idIns}`).sortie}`,
    http: `${rLong.status},${rOk.status}`, extrait: rLong.json
  });
}

// ════════════ AN-04 — Messagerie ════════════
{
  const envoyer = (k, body) => req('POST', '/api/messages', { ...T(k), body });
  const notifB = () => sql("SELECT COUNT(*) FROM notifications WHERE user_id=4 AND code IN ('nouveauMessage','nouvellePieceJointe')").sortie;
  const nB0 = notifB();
  const pp = await envoyer('parentA', { destinataire_id: 4, sujet: 'Fictif', contenu: 'Parent vers parent' });
  const inactif = await envoyer('parentA', { destinataire_id: 10, sujet: 'Fictif', contenu: 'Vers admin inactif' });
  const inexistant = await envoyer('parentA', { destinataire_id: 99999, sujet: 'Fictif', contenu: 'Vers compte inexistant' });
  const soi = await envoyer('parentA', { destinataire_id: 3, sujet: 'Fictif', contenu: 'À moi-même' });
  verif('T-NR-10', 'destinataires-interdits', {
    commande: 'Parent A → parent B ; → admin désactivé ; → id 99999 ; → lui-même', attendu: '403 ; 403 ; 403 (même réponse, pas d\'énumération) ; 400 ; aucune ligne, aucune notification chez B',
    ok: pp.status === 403 && inactif.status === 403 && inexistant.status === 403 && soi.status === 400 && sql('SELECT COUNT(*) FROM messages WHERE expediteur_id=3').sortie === '0' && notifB() === nB0,
    obtenu: `${pp.status} ; ${inactif.status} ; ${inexistant.status} ; ${soi.status} ; messages de A en base=${sql('SELECT COUNT(*) FROM messages WHERE expediteur_id=3').sortie} ; notifications de B ${nB0}→${notifB()}`,
    http: `${pp.status},${inactif.status},${inexistant.status},${soi.status}`, extrait: pp.json
  });
  const v1 = await envoyer('parentA', { destinataire_id: 2, sujet: '', contenu: 'x' });
  const v2 = await envoyer('parentA', { destinataire_id: 'abc', sujet: 'x', contenu: 'x' });
  const v3 = await envoyer('parentA', { destinataire_id: 2, sujet: 'S'.repeat(256), contenu: 'x' });
  const v4 = await envoyer('parentA', { destinataire_id: 2, sujet: 'x', contenu: '   ' });
  const v5 = await req('GET', '/api/messages/abc', T('parentA'));
  verif('T-NR-10', 'validation', {
    commande: 'Sujet vide ; destinataire_id « abc » ; sujet de 256 caractères ; contenu vide ; GET /api/messages/abc', attendu: '400 dans les 5 cas (jamais 500)',
    ok: [v1, v2, v3, v4, v5].every(r => r.status === 400), obtenu: [v1, v2, v3, v4, v5].map(r => `${r.status} ${r.json?.message}`).join(' ; '), http: [v1, v2, v3, v4, v5].map(r => r.status).join(',')
  });
  const legit = await envoyer('parentA', { destinataire_id: 2, sujet: 'Question fictive', contenu: 'Bonjour (fictif)' });
  const rep = await envoyer('admin', { destinataire_id: 3, sujet: 'Re: Question fictive', contenu: 'Réponse fictive', parent_id: legit.json?.data?.id });
  const versParent = await envoyer('admin', { destinataire_id: 4, sujet: 'Information', contenu: 'Message de l\'équipe (fictif)' });
  verif('T-NR-10', 'communications-legitimes', {
    commande: 'Parent A → admin ; admin répond dans le fil ; admin → parent B', attendu: '201 ; 201 ; 201',
    ok: legit.status === 201 && rep.status === 201 && versParent.status === 201, obtenu: `${legit.status} ; ${rep.status} ; ${versParent.status}`, http: `${legit.status},${rep.status},${versParent.status}`
  });
  const intrus = await envoyer('parentB', { destinataire_id: 2, sujet: 'Re', contenu: 'Intrusion fictive', parent_id: legit.json.data.id });
  const mauvaisDest = await envoyer('parentA', { destinataire_id: 11, sujet: 'Re', contenu: 'Autre destinataire', parent_id: legit.json.data.id });
  const reponseDeReponse = await envoyer('parentA', { destinataire_id: 2, sujet: 'Re', contenu: 'Sur une réponse', parent_id: rep.json.data.id });
  const conv = await req('GET', `/api/messages/${legit.json.data.id}`, T('parentA'));
  const lectureB = await req('GET', `/api/messages/${legit.json.data.id}`, T('parentB'));
  verif('T-NR-10', 'fil-de-discussion', {
    commande: 'Parent B répond dans le fil de A ; A répond en visant un autre admin ; A répond à une réponse (non racine) ; lecture du fil par A puis par B',
    attendu: '404 ; 403 ; 404 ; fil de A = 1 réponse (celle de l\'admin) ; lecture par B : 404',
    ok: intrus.status === 404 && mauvaisDest.status === 403 && reponseDeReponse.status === 404 && conv.json?.data?.reponses?.length === 1 && lectureB.status === 404,
    obtenu: `${intrus.status} ; ${mauvaisDest.status} ; ${reponseDeReponse.status} ; réponses visibles par A=${conv.json?.data?.reponses?.length} ; lecture par B=${lectureB.status}`,
    http: `${intrus.status},${mauvaisDest.status},${reponseDeReponse.status},${lectureB.status}`, extrait: intrus.json
  });
  // Pièce jointe refusée → fichier supprimé du disque
  const avantPj = nbFichiers('uploads/messages');
  const fpj = new FormData(); fpj.append('destinataire_id', '4'); fpj.append('sujet', 'PJ'); fpj.append('contenu', 'Pièce jointe vers un parent'); fpj.append('fichier', pdf('pj'), 'pj.pdf');
  const pj = await req('POST', '/api/messages', { ...T('parentA'), form: fpj });
  await new Promise(ok => setTimeout(ok, 300));
  verif('T-NR-10', 'piece-jointe-refusee', {
    commande: 'Parent A → parent B avec un PDF joint (multipart)', attendu: '403 ; aucun fichier conservé dans uploads/messages',
    ok: pj.status === 403 && nbFichiers('uploads/messages') === avantPj, obtenu: `${pj.status} ; fichiers ${avantPj}→${nbFichiers('uploads/messages')}`, http: pj.status
  });
  // Historique pour AN-02 : le compte admin.messages échange un message avec le parent A
  await envoyer('adminMsg', { destinataire_id: 3, sujet: 'Fictif', contenu: 'Message à conserver' });
}

// ════════════ AN-05 / AN-08 — Absences ════════════
{
  const abs = await req('POST', '/api/absences', { ...T('parentA'), body: { enfant_id: idA1, date_debut: '2027-03-10', date_fin: '2027-03-11', motif: 'maladie' } });
  const id = abs.json.data.id;
  const lire = () => sql(`SELECT CONCAT(date_debut,'→',date_fin,' ',motif,' ',statut) FROM absences WHERE id=${id}`).sortie;
  const avant = lire();
  const p1 = await req('PUT', `/api/absences/${id}`, { ...T('parentA'), body: { date_fin: '2027-03-01' } });
  const p2 = await req('PUT', `/api/absences/${id}`, { ...T('parentA'), body: { date_debut: '2027-03-20' } });
  const p3 = await req('PUT', `/api/absences/${id}`, { ...T('parentA'), body: { motif: 'inconnu' } });
  const p4 = await req('PUT', `/api/absences/${id}`, { ...T('parentA'), body: { date_debut: '2027-02-30' } });
  const p5 = await req('PUT', `/api/absences/${id}`, { ...T('parentA'), body: { date_debut: '2027-03-11', date_fin: '2027-03-10' } });
  const inchange = lire();
  verif('T-NR-11', 'modifications-invalides', {
    commande: 'PUT /api/absences/:id : fin seule avant le début enregistré ; début seul après la fin enregistrée ; motif inconnu ; 30 février ; dates inversées',
    attendu: '400 dans les 5 cas ; absence inchangée en base', ok: [p1, p2, p3, p4, p5].every(r => r.status === 400) && avant === inchange,
    obtenu: `${[p1, p2, p3, p4, p5].map(r => r.status).join(', ')} ; en base : ${avant} → ${inchange}`, http: [p1, p2, p3, p4, p5].map(r => r.status).join(','), extrait: p1.json
  });
  // Date inexistante (30 février) : trouvée par la 1re exécution de cette phase (500), corrigée puis retestée
  const c1 = await req('POST', '/api/absences', { ...T('parentA'), body: { enfant_id: idA1, date_debut: '2027-02-30', date_fin: '2027-03-02', motif: 'maladie' } });
  const fIns = formIns(idA2); fIns.set('date_debut_souhaitee', '2027-02-30');
  const c2 = await req('POST', '/api/inscriptions', { ...T('parentA'), form: fIns });
  const c3 = await req('GET', '/api/menus/jour/2027-02-30');
  verif('T-NR-11', 'date-inexistante', {
    commande: '30 février : POST /api/absences ; POST /api/inscriptions (date_debut_souhaitee) ; GET /api/menus/jour/2027-02-30',
    attendu: '400 ; 400 ; 400 (jamais 500)', ok: c1.status === 400 && c2.status === 400 && c3.status === 400,
    obtenu: `${c1.status} — ${c1.json?.message} ; ${c2.status} — ${c2.json?.message} ; ${c3.status} — ${c3.json?.message}`, http: `${c1.status},${c2.status},${c3.status}`
  });
  const ok1 = await req('PUT', `/api/absences/${id}`, { ...T('parentA'), body: { date_fin: '2027-03-12' } });
  verif('T-NR-11', 'modification-partielle-valide', {
    commande: 'PUT /api/absences/:id {date_fin: 2027-03-12} (début enregistré : 10/03)', attendu: '200 ; fin = 2027-03-12',
    ok: ok1.status === 200 && lire().startsWith('2027-03-10→2027-03-12'), obtenu: `${ok1.status} ; en base : ${lire()}`, http: ok1.status
  });
  const ck = sql(`UPDATE absences SET date_fin='2027-01-01' WHERE id=${id}`);
  verif('T-NR-11', 'contrainte-check', {
    commande: 'SQL direct : UPDATE absences SET date_fin avant date_debut', attendu: 'Refus par la base (ERROR 3819, contrainte chk_absences_dates)',
    ok: !ck.ok && /3819|chk_absences_dates/.test(ck.sortie), obtenu: ck.sortie.split('\n').pop().slice(0, 120)
  });
  const s1 = await req('PATCH', `/api/absences/${id}/valider`, { ...T('admin'), body: { statut: 'nimporte_quoi' } });
  const s2 = await req('PATCH', `/api/absences/${id}/valider`, { ...T('admin'), body: {} });
  const notifAvant = sql("SELECT COUNT(*) FROM notifications WHERE user_id=3 AND type='absence'").sortie;
  verif('T-NR-13', 'statuts-invalides', {
    commande: 'PATCH /api/absences/:id/valider {statut: "nimporte_quoi"} puis {} (reproduits AVANT correction : 500 et 200 « Absence undefined »)',
    attendu: '400 et 400 ; statut toujours en_attente ; valide_par toujours NULL ; aucune notification', ok: s1.status === 400 && s2.status === 400 && sql(`SELECT CONCAT(statut,'/',IFNULL(valide_par,'NULL')) FROM absences WHERE id=${id}`).sortie === 'en_attente/NULL' && notifAvant === '0',
    obtenu: `${s1.status} — ${s1.json?.message} ; ${s2.status} ; en base : ${sql(`SELECT CONCAT(statut,'/',IFNULL(valide_par,'NULL')) FROM absences WHERE id=${id}`).sortie} ; notifications absence=${notifAvant}`,
    http: `${s1.status},${s2.status}`, extrait: s1.json
  });
  const s3 = await req('PATCH', `/api/absences/${id}/valider`, { ...T('admin'), body: { statut: 'validee' } });
  const s4 = await req('PATCH', `/api/absences/${id}/valider`, { ...T('admin'), body: { statut: 'refusee' } });
  const s5 = await req('PATCH', `/api/absences/${id}/valider`, { ...T('parentA'), body: { statut: 'validee' } });
  const p6 = await req('PUT', `/api/absences/${id}`, { ...T('parentA'), body: { motif: 'autre' } });
  verif('T-NR-13', 'transitions-et-droits', {
    commande: 'Valider (admin) ; puis refuser la même absence ; parent qui valide ; parent qui modifie une absence validée', attendu: '200 ; 409 (déjà traitée) ; 403 ; 400 ; statut final validee',
    ok: s3.status === 200 && s4.status === 409 && s5.status === 403 && p6.status === 400 && sql(`SELECT statut FROM absences WHERE id=${id}`).sortie === 'validee',
    obtenu: `${s3.status} ; ${s4.status} ; ${s5.status} ; ${p6.status} ; statut=${sql(`SELECT statut FROM absences WHERE id=${id}`).sortie}`, http: `${s3.status},${s4.status},${s5.status},${p6.status}`
  });
}

// ════════════ AN-06 — Statuts d'inscription ════════════
{
  const idIns = insA1.json.data.id;
  const r1 = await req('PATCH', `/api/inscriptions/${idIns}/statut`, { ...T('super'), body: { statut: 'nimporte_quoi' } });
  const r2 = await req('PATCH', `/api/inscriptions/${idIns}/statut`, { ...T('super'), body: {} });
  const r3 = await req('PATCH', `/api/inscriptions/${idIns}/statut`, { ...T('super'), body: { statut: 'refuse', commentaire_admin: 'C'.repeat(2001) } });
  const r4 = await req('PATCH', `/api/inscriptions/${idIns}/statut`, { ...T('admin'), body: { statut: 'refuse' } });
  verif('T-NR-12', 'refus', {
    commande: 'PATCH statut inconnu ; sans statut ; commentaire de 2001 caractères ; admin simple', attendu: '400 ; 400 ; 400 ; 403 ; statut toujours accepte',
    ok: r1.status === 400 && r2.status === 400 && r3.status === 400 && r4.status === 403 && sql(`SELECT statut FROM inscriptions WHERE id=${idIns}`).sortie === 'accepte',
    obtenu: `${r1.status} — ${r1.json?.message} ; ${r2.status} ; ${r3.status} ; ${r4.status} ; statut=${sql(`SELECT statut FROM inscriptions WHERE id=${idIns}`).sortie}`, http: `${r1.status},${r2.status},${r3.status},${r4.status}`, extrait: r1.json
  });
  // Transition : refuser A1, créer une nouvelle demande, puis tenter de réactiver l'ancienne
  const enfantC = (await req('POST', '/api/enfants', { ...T('parentA'), body: enfant('EnfantA4') })).json.data.id;
  const d1 = (await req('POST', '/api/inscriptions', { ...T('parentA'), form: formIns(enfantC) })).json.data.id;
  const ref = await req('PATCH', `/api/inscriptions/${d1}/statut`, { ...T('super'), body: { statut: 'refuse' } });
  const d2 = (await req('POST', '/api/inscriptions', { ...T('parentA'), form: formIns(enfantC) })).json?.data?.id;
  const reac = await req('PATCH', `/api/inscriptions/${d1}/statut`, { ...T('super'), body: { statut: 'accepte' } });
  const okStatut = await req('PATCH', `/api/inscriptions/${d2}/statut`, { ...T('super'), body: { statut: 'liste_attente' } });
  verif('T-NR-12', 'transitions', {
    commande: 'Demande 1 refusée ; demande 2 créée ; réactivation de la demande 1 ; demande 2 → liste_attente', attendu: '200 ; 201 ; 409 (deux demandes actives interdites) ; 200',
    ok: ref.status === 200 && !!d2 && reac.status === 409 && okStatut.status === 200 && sql(`SELECT COUNT(*) FROM inscriptions WHERE enfant_id=${enfantC} AND statut<>'refuse'`).sortie === '1',
    obtenu: `${ref.status} ; demande 2=${d2 ? 'créée' : 'refusée'} ; ${reac.status} — ${reac.json?.message} ; ${okStatut.status} ; demandes actives=${sql(`SELECT COUNT(*) FROM inscriptions WHERE enfant_id=${enfantC} AND statut<>'refuse'`).sortie}`,
    http: `${ref.status},${reac.status},${okStatut.status}`
  });
}

// ════════════ AN-10 — Affectation de masse ════════════
{
  const actu = await req('POST', '/api/actualites', { ...T('super'), body: { titre: 'Actu fictive', contenu: '<p>Fictif</p>', auteur_id: 4, id: 9999, created_at: '2000-01-01' } });
  const ida = actu.json?.data?.id;
  await req('PUT', `/api/actualites/${ida}`, { ...T('super'), body: { auteur_id: 4, titre: 'Actu modifiée' } });
  const lActu = sql(`SELECT CONCAT(id,'/',auteur_id,'/',YEAR(created_at),'/',titre) FROM actualites WHERE id=${ida}`).sortie;
  const alb = await req('POST', '/api/galerie/albums', { ...T('super'), body: { titre: 'Album fictif', cree_par: 4 } });
  await req('PUT', `/api/galerie/albums/${alb.json?.data?.id}`, { ...T('super'), body: { cree_par: 4, titre: 'Album modifié' } });
  const lAlb = sql(`SELECT CONCAT(cree_par,'/',titre) FROM galerie_albums WHERE id=${alb.json?.data?.id}`).sortie;
  await req('PUT', '/api/cms/pages/accueil', { ...T('super'), body: { slug: 'pirate', titre: 'Accueil' } });
  const lCms = sql("SELECT COUNT(*) FROM cms_pages WHERE slug='accueil'").sortie;
  const su = await req('POST', '/api/suivi', { ...T('admin'), body: { enfant_id: idA1, date_suivi: '2027-01-05', repas_midi: 'tout', redige_par: 4, biberon_nb: 9 } });
  await req('PUT', `/api/suivi/${su.json?.data?.id}`, { ...T('admin'), body: { enfant_id: idB, repas_midi: 'peu' } });
  const lSuivi = sql(`SELECT CONCAT(enfant_id,'/',redige_par,'/',biberon_nb,'/',repas_midi) FROM suivi_quotidien WHERE id=${su.json?.data?.id}`).sortie;
  const fd = new FormData(); fd.append('fichier', pdf('doc'), 'doc.pdf'); fd.append('enfant_id', String(idB));
  const doc = await req('POST', '/api/documents', { ...T('parentA'), form: fd });
  verif('T-NR-14', 'listes-blanches', {
    commande: 'Actualité créée/modifiée avec auteur_id, id, created_at imposés ; album avec cree_par ; page CMS avec slug ; suivi avec redige_par, biberon_nb, puis enfant_id d\'une autre famille ; document parent A rattaché à l\'enfant de B',
    attendu: 'Champs imposés ignorés (auteur = 1, id ≠ 9999, année ≠ 2000 ; cree_par = 1 ; slug inchangé ; enfant A1, auteur 2, biberon_nb recalculé 0) ; document : 404',
    ok: ida !== 9999 && lActu.split('/')[1] === '1' && lActu.split('/')[2] !== '2000' && lAlb.startsWith('1/') && lCms === '1' && lSuivi === `${idA1}/2/0/peu` && doc.status === 404,
    obtenu: `actualité [id/auteur/année/titre]=${lActu} ; album [cree_par/titre]=${lAlb} ; page accueil présente=${lCms} ; suivi [enfant/auteur/biberon_nb/repas]=${lSuivi} ; document=${doc.status}`,
    http: doc.status
  });
}

// ════════════ AN-02 — Suppression d'un compte de l'équipe ════════════
{
  // Le compte super2 (id 9) rédige : suivi, émargement, actualité, menu, album, photo (JPEG généré par sharp 0.35)
  const su = await req('POST', '/api/suivi', { ...T('super2'), body: { enfant_id: idA1, date_suivi: '2027-01-06', repas_midi: 'tout' } });
  const em = await req('POST', '/api/emargements', { ...T('super2'), body: { enfant_id: idA1, date_presence: '2027-01-06', heure_arrivee: '08:30' } });
  const ac = await req('POST', '/api/actualites', { ...T('super2'), body: { titre: 'Actu de super2', contenu: '<p>Fictif</p>', publie: true } });
  const me = await req('PUT', '/api/menus/cycle/1', { ...T('super2'), body: { lundi_midi: 'Purée fictive' } });
  const al = await req('POST', '/api/galerie/albums', { ...T('super2'), body: { titre: 'Album de super2' } });
  const jpeg = Buffer.from(nodeApi("require('sharp')({create:{width:64,height:64,channels:3,background:'#ff7a45'}}).jpeg().toBuffer().then(b=>console.log(b.toString('base64')))"), 'base64');
  const fp = new FormData(); fp.append('photos', new Blob([jpeg], { type: 'image/jpeg' }), 'photo.jpg');
  const ph = await req('POST', `/api/galerie/albums/${al.json?.data?.id}/photos`, { ...T('super2'), form: fp });
  const compter = () => sql(`SELECT CONCAT_WS(',',
    (SELECT COUNT(*) FROM suivi_quotidien WHERE id=${su.json?.data?.id}), (SELECT COUNT(*) FROM emargements WHERE id=${em.json?.data?.id}),
    (SELECT COUNT(*) FROM actualites WHERE id=${ac.json?.data?.id}), (SELECT COUNT(*) FROM menus WHERE redige_par IS NULL OR redige_par=9),
    (SELECT COUNT(*) FROM galerie_albums WHERE id=${al.json?.data?.id}), (SELECT COUNT(*) FROM galerie_photos WHERE album_id=${al.json?.data?.id}))`).sortie;
  const avant = compter();
  const creations = [su, em, ac, me, al, ph].map(r => r.status).join(',');
  const del = await req('DELETE', '/api/users/9', T('super'));
  const apres = compter();
  const auteurs = sql(`SELECT CONCAT_WS(',', (SELECT redige_par FROM suivi_quotidien WHERE id=${su.json?.data?.id}), (SELECT signe_par FROM emargements WHERE id=${em.json?.data?.id}), (SELECT auteur_id FROM actualites WHERE id=${ac.json?.data?.id}))`).sortie;
  verif('T-NR-03', 'auteur-supprime', {
    commande: 'super2 rédige suivi, émargement, actualité, menu, album + photo ; DELETE /api/users/9 (super admin)',
    attendu: 'Créations 201/200 ; suppression 200 ; les 6 contenus CONSERVÉS ; auteur remis à NULL',
    ok: del.status === 200 && avant === apres && avant === '1,1,1,1,1,1' && sql('SELECT COUNT(*) FROM users WHERE id=9').sortie === '0' && auteurs === '',
    obtenu: `créations=${creations} ; DELETE=${del.status} — ${del.json?.message} ; [suivi, émargement, actualité, menu, album, photo] avant=${avant} après=${apres} ; auteurs (vide = NULL)='${auteurs}'`,
    http: del.status, extrait: del.json
  });
  const lectureActu = await req('GET', `/api/actualites/${ac.json?.data?.id}`);
  const lectureSuivi = await req('GET', `/api/suivi/${idA1}`, T('parentA'));
  const lectureMenu = await req('GET', '/api/menus/cycle', T('super'));
  verif('T-NR-03', 'lecture-sans-auteur', {
    commande: 'GET actualité (public) ; GET suivi de A1 (parent A) ; GET cycle des menus (super admin) après suppression de l\'auteur', attendu: '200 ; 200 ; 200 (aucune erreur 500 liée à un auteur absent)',
    ok: lectureActu.status === 200 && lectureActu.json?.data?.auteur === null && lectureSuivi.status === 200 && lectureMenu.status === 200,
    obtenu: `${lectureActu.status} (auteur=${JSON.stringify(lectureActu.json?.data?.auteur)}) ; ${lectureSuivi.status} ; ${lectureMenu.status}`, http: `${lectureActu.status},${lectureSuivi.status},${lectureMenu.status}`
  });
  // Compte de l'équipe avec un historique de messages : suppression refusée, désactivation proposée
  const nbMsg = sql('SELECT COUNT(*) FROM messages WHERE expediteur_id=11 OR destinataire_id=11').sortie;
  const del11 = await req('DELETE', '/api/users/11', T('super'));
  const desac = await req('PUT', '/api/users/11/activer', T('super'));
  const apresDesac = await req('GET', '/api/users/me', T('adminMsg'));
  const login11 = await req('POST', '/api/auth/login', { body: { email: 'admin.messages@test.invalid', password: MDP } });
  verif('T-NR-04', 'historique-conserve', {
    commande: 'DELETE /api/users/11 (admin ayant échangé un message avec le parent A) ; PUT /api/users/11/activer ; jeton du compte ; nouvelle connexion',
    attendu: '409 HISTORIQUE_A_CONSERVER, compte et messages conservés ; désactivation 200 ; jeton refusé 401 ; connexion refusée',
    ok: del11.status === 409 && del11.json?.code === 'HISTORIQUE_A_CONSERVER' && sql('SELECT COUNT(*) FROM users WHERE id=11').sortie === '1' && sql('SELECT COUNT(*) FROM messages WHERE expediteur_id=11 OR destinataire_id=11').sortie === nbMsg && desac.status === 200 && apresDesac.status === 401 && login11.status !== 200,
    obtenu: `${del11.status} (${del11.json?.code}) — ${del11.json?.message} ; messages ${nbMsg}→${sql('SELECT COUNT(*) FROM messages WHERE expediteur_id=11 OR destinataire_id=11').sortie} ; désactivation ${desac.status} ; jeton ${apresDesac.status} ; connexion ${login11.status} — ${login11.json?.message}`,
    http: `${del11.status},${desac.status},${apresDesac.status},${login11.status}`, extrait: del11.json
  });
  const soi = await req('PUT', '/api/users/1/activer', T('super'));
  verif('T-NR-04', 'auto-desactivation', {
    commande: 'PUT /api/users/1/activer par le super admin 1 lui-même', attendu: '400 ; compte toujours actif',
    ok: soi.status === 400 && sql('SELECT actif FROM users WHERE id=1').sortie === '1', obtenu: `${soi.status} — ${soi.json?.message} ; actif=${sql('SELECT actif FROM users WHERE id=1').sortie}`, http: soi.status
  });
  // Compatibilité : suppression d'un compte PARENT par le super admin (RGPD) toujours complète
  const delB = await req('DELETE', '/api/users/4', T('super'));
  const resteB = sql('SELECT CONCAT_WS(\',\',(SELECT COUNT(*) FROM users WHERE id=4),(SELECT COUNT(*) FROM enfants WHERE user_id=4),(SELECT COUNT(*) FROM messages WHERE destinataire_id=4 OR expediteur_id=4),(SELECT COUNT(*) FROM notifications WHERE user_id=4))').sortie;
  verif('T-NR-05', 'suppression-parent', {
    commande: 'DELETE /api/users/4 (parent B, sans enfant accepté, destinataire d\'un message de l\'équipe)', attendu: '200 ; compte, enfants, messages, notifications effacés (0,0,0,0)',
    ok: delB.status === 200 && resteB === '0,0,0,0', obtenu: `${delB.status} — ${delB.json?.message} ; restants=${resteB}`, http: delB.status
  });
}

// ════════════ AN-11 — 401 / 403 et renouvellement ════════════
{
  const expire = nodeApi("console.log(require('jsonwebtoken').sign({id:3,role:'parent'},process.env.JWT_SECRET,{expiresIn:-60}))");
  const r1 = await req('GET', '/api/users/me', { token: expire });
  const r2 = await req('GET', '/api/users/me', { token: 'abc.def.ghi' });
  const r3 = await req('GET', '/api/users', T('parentA'));
  const r4 = await req('POST', '/api/auth/login', { body: { email: 'parent.a@test.invalid', password: 'Mauvais-Mot-2026' } });
  const r5 = await req('POST', '/api/auth/refresh-token', { body: { refreshToken: S.parentA.refreshToken } });
  const r6 = await req('GET', '/api/users/me', { token: r5.json?.data?.accessToken });
  verif('T-NR-15', 'codes-http', {
    commande: 'Jeton expiré ; jeton mal formé ; jeton parent sur une route admin ; mauvais mot de passe ; renouvellement ; appel avec le nouveau jeton',
    attendu: '401 + code JETON_INVALIDE (×2) ; 403 sans code ; 401 sans code (pas de renouvellement côté navigateur) ; 200 ; 200',
    ok: r1.status === 401 && r1.json?.code === 'JETON_INVALIDE' && r2.status === 401 && r2.json?.code === 'JETON_INVALIDE' && r3.status === 403 && !r3.json?.code && r4.status === 401 && !r4.json?.code && r5.status === 200 && r6.status === 200,
    obtenu: `${r1.status}/${r1.json?.code} ; ${r2.status}/${r2.json?.code} ; ${r3.status}/${r3.json?.code ?? '—'} ; ${r4.status}/${r4.json?.code ?? '—'} ; ${r5.status} ; ${r6.status}`,
    http: [r1, r2, r3, r4, r5, r6].map(r => r.status).join(',')
  });
}

// ════════════ AN-09 — Expiration du code 2FA (complète T-AUTH-05 à 09) ════════════
{
  const t0 = Date.now() - 1000;
  const l = await req('POST', '/api/auth/login', { body: { email: 'parent.e@test.invalid', password: MDP } });
  const { codeRecu } = await import('./lib.mjs');
  const code = await codeRecu('parent.e@test.invalid', t0);
  sql('UPDATE deux_facteurs SET expire_le = NOW() - INTERVAL 1 MINUTE WHERE user_id=8');
  const v = await req('POST', '/api/auth/2fa/verifier', { body: { jeton: l.json.data.jeton_2fa, code } });
  verif('T-NR-16', 'code-expire', {
    commande: 'Code 2FA correct mais expire_le dépassé (forcé en base de test)', attendu: '400 « Ce code a expiré », aucune session',
    ok: v.status === 400 && !v.json?.data?.accessToken, obtenu: `${v.status} — ${v.json?.message}`, http: v.status, extrait: v.json
  });
}

// ════════════ Phase 8 — Erreurs non gérées ════════════
{
  const r = await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"email": "x", ' });
  const texte = await r.text();
  verif('T-NR-17', 'json-mal-forme', {
    commande: 'POST /api/auth/login avec un corps JSON tronqué', attendu: '400, réponse JSON, aucune pile d\'appels ni chemin du serveur',
    ok: r.status === 400 && /application\/json/.test(r.headers.get('content-type') || '') && !/at |node_modules|\/app\//.test(texte),
    obtenu: `${r.status} ; ${r.headers.get('content-type')} ; ${texte.slice(0, 120)}`, http: r.status, extrait: texte
  });
}
{
  const r = await fetch(API + '/api/route-inexistante');
  const texte = await r.text();
  verif('T-NR-17', 'route-inconnue', {
    commande: 'GET /api/route-inexistante (suite du scan ZAP local : page 404 HTML d\'Express)', attendu: '404 JSON ; CSP de Helmet ; Permissions-Policy présent',
    ok: r.status === 404 && /application\/json/.test(r.headers.get('content-type') || '') && /frame-ancestors 'none'/.test(r.headers.get('content-security-policy') || '') && /camera=\(\)/.test(r.headers.get('permissions-policy') || ''),
    obtenu: `${r.status} ; ${r.headers.get('content-type')} ; CSP=${(r.headers.get('content-security-policy') || '').slice(0, 40)}… ; Permissions-Policy=${r.headers.get('permissions-policy')} ; ${texte.slice(0, 80)}`, http: r.status
  });
}
console.log('Phase 7 terminée');

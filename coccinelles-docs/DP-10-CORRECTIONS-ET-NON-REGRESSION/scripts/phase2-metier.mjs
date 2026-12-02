// Phase 2 — Données fictives, autorisations, métier, base de données
import fs from 'fs';
import { req, verif, noter, connecter, etat, sauverEtat, sql, nodeApi, pdf, MDP, DIR, API } from './lib.mjs';

// ── Sessions (5 connexions) ──
const S = {};
for (const [k, e] of [['super', 'super@test.invalid'], ['parentA', 'parent.a@test.invalid'], ['parentB', 'parent.b@test.invalid'], ['admin2', 'admin2@test.invalid']]) S[k] = (await connecter(e)).session.accessToken;
S.admin = (await req('POST', '/api/auth/login', { body: { email: 'admin@test.invalid', password: MDP, appareil: etat.cleAdmin } })).json.data.accessToken;
const T = (k) => ({ token: S[k] });

// ── Jeu de données fictif ──
const enfant = (prenom) => ({ prenom, nom: 'Fictif', date_naissance: '2026-01-15', sexe: 'F', allergies: 'Aucune', medicaments: 'Aucun', medecin_nom: 'Dr Fictif', medecin_tel: '05 00 00 00 00' });
const eA1 = await req('POST', '/api/enfants', { ...T('parentA'), body: enfant('EnfantA1') });
const eA2 = await req('POST', '/api/enfants', { ...T('parentA'), body: enfant('EnfantA2') });
const eB  = await req('POST', '/api/enfants', { ...T('parentB'), body: enfant('EnfantB') });
const idA1 = eA1.json.data.id, idA2 = eA2.json.data.id, idB = eB.json.data.id;
const manque = await req('POST', '/api/enfants', { ...T('parentA'), body: { prenom: 'X' } });
verif('T-SEC-06', 'enfant-incomplet', {
  commande: 'POST /api/enfants {prenom: "X"} (champs obligatoires absents)', attendu: '400 + message de validation, aucune ligne créée',
  ok: manque.status === 400, obtenu: `${manque.status} — ${manque.json?.message} ; ${manque.json?.erreurs?.length ?? '?'} erreur(s)`, http: manque.status, extrait: manque.json
});

const preinscription = {
  seul_responsable: true, place_fratrie: '1er enfant',
  parent1: { nom: 'Fictif', prenom: 'ParentA', telephone: '06 00 00 00 01', email: 'parent.a@test.invalid', adresse: '1 rue Fictive, 00000 Testville', situation_familiale: 'celibataire' },
  employeur1: { profession: 'Testeur', sans_emploi: true }
};
const LABELS = ['Livret de famille', 'Carnet de santé', 'Justificatif de domicile', 'Attestation CAF', 'Pièce d\'identité', 'Attestation employeur'];
const formInscription = (idEnfant, { labels = LABELS, pi = preinscription, fichiers } = {}) => {
  const f = new FormData();
  f.append('enfant_id', String(idEnfant)); f.append('date_debut_souhaitee', '2027-03-01');
  f.append('temps_accueil', 'temps_plein'); f.append('jours_souhaites', 'Lundi,Mardi,Mercredi,Jeudi,Vendredi');
  f.append('preinscription', JSON.stringify(pi));
  (fichiers || labels.map((_, i) => pdf(i))).forEach((b, i) => { f.append('fichiers', b, `piece-${i + 1}.pdf`); f.append('labels', labels[i]); });
  return f;
};
const nbStockage = () => fs.readdirSync(DIR + 'stockage/justificatifs').length;

// ── T-MET-02 Inscription d'un enfant ──
const avantSto = nbStockage();
const ins = await req('POST', '/api/inscriptions', { ...T('parentA'), form: formInscription(idA1) });
const idIns = ins.json?.data?.id;
verif('T-MET-02', null, {
  commande: 'POST /api/inscriptions (multipart : enfant A1, 6 PDF fictifs, fiche de pré-inscription fictive)',
  attendu: '201, statut en_attente, 6 pièces en base, fichiers dans le stockage PRIVÉ (hors /uploads), notification à l\'équipe',
  ok: ins.status === 201 && ins.json.data.statut === 'en_attente' && sql(`SELECT COUNT(*) FROM inscription_documents WHERE inscription_id=${idIns}`).sortie === '6' && nbStockage() - avantSto === 6 && sql(`SELECT COUNT(*) FROM inscription_documents WHERE inscription_id=${idIns} AND fichier_path LIKE '/uploads/%'`).sortie === '0',
  obtenu: `${ins.status} — ${ins.json?.message} ; statut=${ins.json?.data?.statut} ; pièces en base=${sql(`SELECT COUNT(*) FROM inscription_documents WHERE inscription_id=${idIns}`).sortie} ; fichiers ajoutés au stockage privé=${nbStockage() - avantSto} ; notifications équipe=${sql(`SELECT COUNT(*) FROM notifications WHERE code='nouvelleDemande'`).sortie}`,
  http: ins.status, extrait: { success: ins.json?.success, message: ins.json?.message, statut: ins.json?.data?.statut }
});

// ── T-MET-03 Inscription en double ──
const dbl = await req('POST', '/api/inscriptions', { ...T('parentA'), form: formInscription(idA1) });
verif('T-MET-03', null, {
  commande: 'POST /api/inscriptions — 2e demande pour le même enfant', attendu: '409, aucune 2e demande, fichiers reçus supprimés',
  ok: dbl.status === 409 && sql(`SELECT COUNT(*) FROM inscriptions WHERE enfant_id=${idA1}`).sortie === '1' && nbStockage() - avantSto === 6,
  obtenu: `${dbl.status} — ${dbl.json?.message} ; demandes pour l'enfant=${sql(`SELECT COUNT(*) FROM inscriptions WHERE enfant_id=${idA1}`).sortie} ; fichiers restés sur disque=${nbStockage() - avantSto - 6}`,
  http: dbl.status, extrait: dbl.json
});

// ── T-SEC-06 Validation : NIR invalide ──
const nir = await req('POST', '/api/inscriptions', { ...T('parentA'), form: formInscription(idA2, { pi: { ...preinscription, numero_securite_sociale: '123456789012345' } }) });
verif('T-SEC-06', 'nir-invalide', {
  commande: 'POST /api/inscriptions — numéro de sécurité sociale fictif à clé fausse', attendu: '400 « Numéro de sécurité sociale invalide », fichiers supprimés',
  ok: nir.status === 400 && nbStockage() - avantSto === 6, obtenu: `${nir.status} — ${nir.json?.message} ; fichiers restés=${nbStockage() - avantSto - 6}`, http: nir.status, extrait: nir.json
});

// ── T-SEC-08 Types et tailles de fichiers ──
const faux = new Blob(['MZ' + 'exécutable déguisé'], { type: 'application/pdf' });
const fx = await req('POST', '/api/inscriptions', { ...T('parentA'), form: formInscription(idA2, { fichiers: [faux, ...[1, 2, 3, 4, 5].map(i => pdf(i))] }) });
verif('T-SEC-08', 'contenu-falsifie', {
  commande: 'POST /api/inscriptions — 1 fichier annoncé application/pdf dont le contenu commence par « MZ »', attendu: '400 (contenu réel vérifié), aucun fichier conservé',
  ok: fx.status === 400 && nbStockage() - avantSto === 6, obtenu: `${fx.status} — ${fx.json?.message} ; fichiers restés=${nbStockage() - avantSto - 6}`, http: fx.status, extrait: fx.json
});
const ftxt = new FormData(); ftxt.append('fichier', new Blob(['texte'], { type: 'text/plain' }), 'note.txt');
const tx = await req('POST', '/api/documents', { ...T('parentA'), form: ftxt });
verif('T-SEC-08', 'type-refuse', {
  commande: 'POST /api/documents — fichier text/plain', attendu: '400 « Type de fichier non autorisé »',
  ok: tx.status === 400, obtenu: `${tx.status} — ${tx.json?.message}`, http: tx.status, extrait: tx.json
});
const fgros = new FormData(); fgros.append('fichier', pdf(99, 6 * 1024 * 1024), 'gros.pdf');
const gr = await req('POST', '/api/documents', { ...T('parentA'), form: fgros });
verif('T-SEC-08', 'taille', {
  commande: 'POST /api/documents — PDF fictif de 6 Mo (limite 5 Mo)', attendu: '400 « Fichier trop lourd : 5 Mo maximum »',
  ok: gr.status === 400 && /5 Mo/.test(gr.json?.message || ''), obtenu: `${gr.status} — ${gr.json?.message}`, http: gr.status, extrait: gr.json
});

// ── T-BD-08 Inscription partiellement enregistrée (libellé > 255 caractères) ──
const insAvant = sql(`SELECT COUNT(*) FROM inscriptions WHERE enfant_id=${idA2}`).sortie;
const lab = [...LABELS]; lab[5] = 'L'.repeat(300);
const part = await req('POST', '/api/inscriptions', { ...T('parentA'), form: formInscription(idA2, { labels: lab }) });
const insApres = sql(`SELECT id, statut FROM inscriptions WHERE enfant_id=${idA2}`).sortie;
const idPart = insApres.split('\t')[0];
const piecesPart = idPart ? sql(`SELECT COUNT(*) FROM inscription_documents WHERE inscription_id=${idPart}`).sortie : '0';
verif('T-BD-08', null, {
  commande: 'POST /api/inscriptions — 6 pièces dont un libellé de 300 caractères (colonne label VARCHAR(255))',
  attendu: 'Tout ou rien : refus (400) et AUCUNE demande enregistrée',
  // DP-10 : la version DP-07 comparait COUNT(*) (« 0 ») au résultat de SELECT id, statut (vide si aucune
  // demande) : le critère ne pouvait jamais être satisfait. On compare désormais deux COUNT(*).
  ok: part.status === 400 && insAvant === sql(`SELECT COUNT(*) FROM inscriptions WHERE enfant_id=${idA2}`).sortie,
  obtenu: `${part.status} — ${part.json?.message} ; demandes pour l'enfant A2 avant=${insAvant}, après=${insApres ? 1 : 0} (statut ${insApres.split('\t')[1] || '—'}) ; pièces rattachées=${piecesPart} sur 6`,
  http: part.status, extrait: part.json
});
etat.idPart = idPart;

// ── T-MET-04 Changement de statut (super admin) + notification + email ──
const t0 = Date.now() - 1000;
const st = await req('PATCH', `/api/inscriptions/${idIns}/statut`, { ...T('super'), body: { statut: 'accepte' } });
const notif = sql(`SELECT COUNT(*) FROM notifications WHERE user_id=3 AND type='inscription'`).sortie;
const mails = await (await fetch('http://localhost:18025/api/v1/messages?limit=200')).json();
const mailA = mails.messages.filter(m => m.To.some(t => t.Address === 'parent.a@test.invalid') && new Date(m.Created) >= t0).length;
verif('T-MET-04', null, {
  commande: `PATCH /api/inscriptions/${idIns}/statut {statut: "accepte"} (super admin)`,
  attendu: '200, statut accepte, traite_par = super admin, notification + email (capté par Mailpit) au parent',
  ok: st.status === 200 && sql(`SELECT statut, traite_par FROM inscriptions WHERE id=${idIns}`).sortie === 'accepte\t1' && Number(notif) >= 1 && mailA >= 1,
  obtenu: `${st.status} — ${st.json?.message} ; base [statut, traite_par]=${sql(`SELECT statut, traite_par FROM inscriptions WHERE id=${idIns}`).sortie.replace('\t', ', ')} ; notifications parent=${notif} ; emails captés=${mailA}`,
  http: st.status, extrait: st.json
});
const bad = await req('PATCH', `/api/inscriptions/${idIns}/statut`, { ...T('super'), body: { statut: 'nimporte_quoi' } });
verif('T-SEC-06', 'statut-invalide', {
  commande: `PATCH /api/inscriptions/${idIns}/statut {statut: "nimporte_quoi"}`, attendu: '400 message de validation ; statut inchangé',
  ok: bad.status === 400 && sql(`SELECT statut FROM inscriptions WHERE id=${idIns}`).sortie === 'accepte',
  obtenu: `${bad.status} — ${bad.json?.message} ; statut en base=${sql(`SELECT statut FROM inscriptions WHERE id=${idIns}`).sortie}`, http: bad.status, extrait: bad.json
});

// ── T-MET-05 Absence ──
const ab = await req('POST', '/api/absences', { ...T('parentA'), body: { enfant_id: idA1, date_debut: '2027-03-10', date_fin: '2027-03-11', motif: 'maladie' } });
const idAbs = ab.json?.data?.id;
verif('T-MET-05', 'declaration', {
  commande: 'POST /api/absences {enfant A1, 10→11/03/2027, maladie}', attendu: '201, statut en_attente',
  ok: ab.status === 201 && ab.json?.data?.statut === 'en_attente', obtenu: `${ab.status} — ${ab.json?.message} ; statut=${ab.json?.data?.statut}`, http: ab.status, extrait: { message: ab.json?.message, statut: ab.json?.data?.statut }
});
const abInv = await req('POST', '/api/absences', { ...T('parentA'), body: { enfant_id: idA1, date_debut: '2027-03-11', date_fin: '2027-03-10', motif: 'maladie' } });
verif('T-MET-05', 'dates-inversees-creation', {
  commande: 'POST /api/absences {date_debut 11/03, date_fin 10/03}', attendu: '400 « La date de fin doit être après la date de début »',
  ok: abInv.status === 400, obtenu: `${abInv.status} — ${abInv.json?.message}`, http: abInv.status, extrait: abInv.json
});
const abPut = await req('PUT', `/api/absences/${idAbs}`, { ...T('parentA'), body: { date_debut: '2027-03-11', date_fin: '2027-03-10' } });
verif('T-MET-05', 'dates-inversees-modification', {
  commande: `PUT /api/absences/${idAbs} {date_debut 11/03, date_fin 10/03}`, attendu: '400 (même règle qu\'à la création)',
  ok: abPut.status === 400, obtenu: `${abPut.status} — ${abPut.json?.message} ; base [début, fin]=${sql(`SELECT date_debut, date_fin FROM absences WHERE id=${idAbs}`).sortie.replace('\t', ' → ')}`, http: abPut.status, extrait: abPut.json
});
sql(`UPDATE absences SET date_debut='2027-03-10', date_fin='2027-03-11' WHERE id=${idAbs}`); // Remise en état (base jetable)
const val = await req('PATCH', `/api/absences/${idAbs}/valider`, { ...T('admin'), body: { statut: 'validee' } });
verif('T-MET-05', 'validation', {
  commande: `PATCH /api/absences/${idAbs}/valider {statut: "validee"} (admin)`, attendu: '200, statut validee, valide_par = admin, notification au parent',
  ok: val.status === 200 && sql(`SELECT statut, valide_par FROM absences WHERE id=${idAbs}`).sortie === 'validee\t2',
  obtenu: `${val.status} — ${val.json?.message} ; base=${sql(`SELECT statut, valide_par FROM absences WHERE id=${idAbs}`).sortie.replace('\t', ', ')} ; notif=${sql(`SELECT COUNT(*) FROM notifications WHERE user_id=3 AND code='absenceValidee'`).sortie}`, http: val.status, extrait: val.json
});

// ── T-MET-06 Suivi quotidien (rédigé par admin2) ──
const jour = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
const su = await req('POST', '/api/suivi', { ...T('admin2'), body: { enfant_id: idA1, date_suivi: jour, repas_midi: 'tout', humeur: 'joyeux', biberons: [{ heure: '10:00', ml: 120 }] } });
verif('T-MET-06', 'creation', {
  commande: `POST /api/suivi {enfant A1, ${jour}, repas_midi tout, 1 biberon 120 ml} (admin2)`, attendu: '201, biberon_nb recalculé = 1, redige_par = admin2',
  ok: su.status === 201 && sql(`SELECT biberon_nb, redige_par FROM suivi_quotidien WHERE enfant_id=${idA1}`).sortie === '1\t5',
  obtenu: `${su.status} — ${su.json?.message} ; base [biberon_nb, redige_par]=${sql(`SELECT biberon_nb, redige_par FROM suivi_quotidien WHERE enfant_id=${idA1}`).sortie.replace('\t', ', ')}`, http: su.status, extrait: { message: su.json?.message }
});
const su2 = await req('POST', '/api/suivi', { ...T('admin2'), body: { enfant_id: idA1, date_suivi: jour, repas_midi: 'peu' } });
verif('T-MET-06', 'doublon-jour', {
  commande: 'POST /api/suivi — 2e suivi même enfant, même jour', attendu: '409 (contrainte UNIQUE enfant_id + date_suivi)',
  ok: su2.status === 409, obtenu: `${su2.status} — ${su2.json?.message}`, http: su2.status, extrait: su2.json
});
const suP = await req('GET', `/api/suivi/${idA1}`, T('parentA'));
const suB = await req('GET', `/api/suivi/${idA1}`, T('parentB'));
verif('T-MET-06', 'lecture', {
  commande: `GET /api/suivi/${idA1} par parent A (propriétaire) puis par parent B`, attendu: 'Parent A : 200 avec le suivi ; parent B : refus (403/404)',
  ok: suP.status === 200 && (suP.json?.data?.length ?? 0) >= 1 && [403, 404].includes(suB.status),
  obtenu: `parent A → ${suP.status} (${suP.json?.data?.length} suivi) ; parent B → ${suB.status} (${suB.json?.message})`, http: `${suP.status},${suB.status}`, extrait: suB.json
});

// ── T-MET-07 Émargement (admin2) ──
const em = await req('POST', '/api/emargements', { ...T('admin2'), body: { enfant_id: idA1, date_presence: jour, heure_arrivee: '08:30' } });
const em2 = await req('POST', '/api/emargements', { ...T('admin2'), body: { enfant_id: idA1, date_presence: jour, heure_arrivee: '09:00' } });
const emD = await req('PATCH', `/api/emargements/${em.json?.data?.id}`, { ...T('admin2'), body: { heure_depart: '17:45' } });
verif('T-MET-07', null, {
  commande: 'POST /api/emargements (arrivée 08:30) → 2e POST même jour → PATCH départ 17:45', attendu: '201 → 409 → 200, une seule ligne avec arrivée et départ',
  ok: em.status === 201 && em2.status === 409 && emD.status === 200 && sql(`SELECT COUNT(*), MAX(heure_depart) FROM emargements WHERE enfant_id=${idA1}`).sortie === '1\t17:45:00',
  obtenu: `${em.status} → ${em2.status} (${em2.json?.message}) → ${emD.status} ; base [lignes, départ]=${sql(`SELECT COUNT(*), MAX(heure_depart) FROM emargements WHERE enfant_id=${idA1}`).sortie.replace('\t', ', ')}`, http: `${em.status},${em2.status},${emD.status}`, extrait: em2.json
});

// ── T-MET-08 Messagerie (avec pièce jointe) ──
const fm = new FormData(); fm.append('destinataire_id', '2'); fm.append('sujet', 'Question fictive'); fm.append('contenu', 'Message de test fictif'); fm.append('fichier', pdf(7), 'piece-jointe.pdf');
const ms = await req('POST', '/api/messages', { ...T('parentA'), form: fm });
const idMsg = ms.json?.data?.id;
const lu = await req('GET', `/api/messages/${idMsg}`, T('admin'));
const luB = await req('GET', `/api/messages/${idMsg}`, T('parentB'));
const pj = JSON.stringify(lu.json).match(/\/uploads\/messages\/[^"?]+\?exp=\d+&sig=[a-f0-9]+/)?.[0];
verif('T-MET-08', null, {
  commande: `POST /api/messages (parent A → admin, PDF joint) ; GET /api/messages/${idMsg} par l'admin puis par parent B`,
  attendu: '201 ; admin : 200 avec lien de pièce jointe SIGNÉ ; parent B (tiers) : refus',
  ok: ms.status === 201 && lu.status === 200 && !!pj && [403, 404].includes(luB.status),
  obtenu: `envoi=${ms.status} ; lecture admin=${lu.status}, lien signé présent=${!!pj} ; lecture parent B=${luB.status} (${luB.json?.message}) ; notif admin=${sql(`SELECT COUNT(*) FROM notifications WHERE user_id=2 AND type='message'`).sortie}`,
  http: `${ms.status},${lu.status},${luB.status}`, extrait: luB.json
});
const fm2 = new FormData(); fm2.append('destinataire_id', '4'); fm2.append('sujet', 'Test'); fm2.append('contenu', 'Parent vers parent');
const pp = await req('POST', '/api/messages', { ...T('parentA'), form: fm2 });
verif('T-SEC-01', 'message-parent-vers-parent', {
  commande: 'POST /api/messages {destinataire_id: parent B} par parent A', attendu: 'Refus : un parent n\'écrit qu\'à l\'équipe de la crèche',
  ok: pp.status >= 400, obtenu: `${pp.status} — ${pp.json?.message} ; messages parent A → parent B en base=${sql('SELECT COUNT(*) FROM messages WHERE expediteur_id=3 AND destinataire_id=4').sortie}`, http: pp.status, extrait: pp.json
});

// ── T-SEC-04 Fichier privé : sans signature, signature fausse, expirée ──
const sansSig = pj.split('?')[0];
const okSig = await fetch(API + pj);
const r0 = await fetch(API + sansSig); const rF = await fetch(API + pj.replace(/sig=([a-f0-9])/, (m, c) => 'sig=' + (c === 'a' ? 'b' : 'a')));
const expAvance = pj.replace(/exp=(\d+)/, (m, e) => 'exp=' + (Number(e) + 3600));
const rE2 = await fetch(API + expAvance);
const lienExpire = nodeApi(`const c=require('crypto');const p='${sansSig}';const e=Math.floor(Date.now()/1000)-60;console.log(p+'?exp='+e+'&sig='+c.createHmac('sha256',process.env.JWT_SECRET).update(p+':'+e).digest('hex'))`);
const rX = await fetch(API + lienExpire);
const rT = await fetch(API + '/uploads/messages/..%2F..%2F.env');
verif('T-SEC-04', null, {
  commande: 'GET <lien signé> ; GET sans ?exp&sig ; GET signature modifiée ; GET exp prolongé ; GET lien correctement signé mais expiré ; GET /uploads/messages/..%2F..%2F.env',
  attendu: 'Signé : 200 + Cache-Control private ; tous les autres : 403 ; traversée de chemin : 400 ou 403',
  ok: okSig.status === 200 && /private/.test(okSig.headers.get('cache-control') || '') && r0.status === 403 && rF.status === 403 && rE2.status === 403 && rX.status === 403 && [400, 403, 404].includes(rT.status),
  obtenu: `signé=${okSig.status} (Cache-Control: ${okSig.headers.get('cache-control')}) ; sans signature=${r0.status} ; signature modifiée=${rF.status} ; exp prolongé=${rE2.status} ; expiré=${rX.status} ; traversée=${rT.status}`,
  http: [okSig.status, r0.status, rF.status, rE2.status, rX.status, rT.status].join(','), extrait: await r0.text()
});

// ── T-SEC-01 Accès aux données d'une autre famille ──
const x1 = await req('GET', `/api/enfants/${idB}`, T('parentA'));
const x2 = await req('PUT', `/api/enfants/${idB}`, { ...T('parentA'), body: enfant('Pirate') });
const x3 = await req('GET', `/api/inscriptions/${idIns}`, T('parentB'));
const x4 = await req('GET', '/api/enfants', T('parentB'));
verif('T-SEC-01', 'idor', {
  commande: `Parent A : GET et PUT /api/enfants/${idB} (enfant de B) ; parent B : GET /api/inscriptions/${idIns} (dossier de A), GET /api/enfants`,
  attendu: '404 (comme une ressource inexistante), aucune modification ; la liste de B ne contient que ses enfants',
  ok: x1.status === 404 && x2.status === 404 && x3.status === 404 && sql(`SELECT prenom FROM enfants WHERE id=${idB}`).sortie === 'EnfantB' && x4.json?.data?.every(e => e.user_id === 4),
  obtenu: `GET=${x1.status} ; PUT=${x2.status} (prénom en base : ${sql(`SELECT prenom FROM enfants WHERE id=${idB}`).sortie}) ; dossier A lu par B=${x3.status} ; liste de B=${x4.json?.data?.length} enfant(s), tous à B=${x4.json?.data?.every(e => e.user_id === 4)}`,
  http: `${x1.status},${x2.status},${x3.status}`, extrait: x1.json
});

// ── T-SEC-02 Parent → routes de l'équipe ──
const routesEquipe = [['GET', '/api/users'], ['GET', '/api/inscriptions/stats'], ['GET', '/api/parametres'], ['POST', '/api/suivi'], [`GET`, `/api/emargements/${jour}`], ['PATCH', `/api/absences/${idAbs}/valider`]];
const rp = []; for (const [m, p] of routesEquipe) rp.push((await req(m, p, { ...T('parentA'), body: m === 'GET' ? undefined : {} })).status);
verif('T-SEC-02', null, {
  commande: routesEquipe.map(([m, p]) => `${m} ${p}`).join(' ; ') + ' — jeton parent', attendu: '403 sur chaque route',
  ok: rp.every(s => s === 403), obtenu: rp.join(','), http: rp.join(','), extrait: { statuts: rp }
});

// ── T-SEC-03 Admin simple → routes super admin ──
const routesSuper = [['PATCH', `/api/inscriptions/${idIns}/statut`], ['PUT', '/api/parametres'], ['DELETE', '/api/users/4'], ['POST', '/api/galerie/albums'], ['GET', '/api/users/equipe'], ['PATCH', `/api/enfants/${idA1}/jours-presence`]];
const rs = []; for (const [m, p] of routesSuper) rs.push((await req(m, p, { ...T('admin'), body: m === 'GET' ? undefined : { statut: 'refuse' } })).status);
verif('T-SEC-03', null, {
  commande: routesSuper.map(([m, p]) => `${m} ${p}`).join(' ; ') + ' — jeton admin', attendu: '403 sur chaque route, aucune modification',
  ok: rs.every(s => s === 403) && sql(`SELECT statut FROM inscriptions WHERE id=${idIns}`).sortie === 'accepte' && sql('SELECT COUNT(*) FROM users WHERE id=4').sortie === '1',
  obtenu: `${rs.join(',')} ; statut inscription=${sql(`SELECT statut FROM inscriptions WHERE id=${idIns}`).sortie} ; compte parent B présent=${sql('SELECT COUNT(*) FROM users WHERE id=4').sortie}`, http: rs.join(','), extrait: { statuts: rs }
});

// ── T-SEC-05 Consentement photo ──
nodeApi("require('sharp')({create:{width:64,height:64,channels:3,background:'#ff8800'}}).jpeg().toFile('/app/uploads/dp10-test.jpg').then(()=>console.log('ok'))");
const alb = await req('POST', '/api/galerie/albums', { ...T('super'), body: { titre: 'Album fictif', visible_parents: true } });
const fp = new FormData(); fp.append('photos', new Blob([fs.readFileSync(DIR + 'uploads/dp10-test.jpg')], { type: 'image/jpeg' }), 'photo.jpg');
const ph = await req('POST', `/api/galerie/albums/${alb.json.data.id}/photos`, { ...T('super'), form: fp });
const idPhoto = sql(`SELECT id FROM galerie_photos WHERE album_id=${alb.json.data.id}`).sortie;
const tag = await req('PUT', `/api/galerie/photos/${idPhoto}/enfants`, { ...T('super'), body: { enfant_ids: [idA1] } });
const g1 = await req('GET', `/api/galerie/albums/${alb.json.data.id}`, T('parentA'));
const p1 = g1.json?.data?.photos?.[0] || {};
const d1 = await req('GET', `/api/galerie/photos/${idPhoto}/download`, T('parentA'));
const cs = await req('POST', '/api/galerie/consentement', { ...T('parentA'), body: { enfant_id: idA1, consenti: true } });
const g2 = await req('GET', `/api/galerie/albums/${alb.json.data.id}`, T('parentA'));
const p2 = g2.json?.data?.photos?.[0] || {};
const d2 = await req('GET', `/api/galerie/photos/${idPhoto}/download`, T('parentA'));
verif('T-SEC-05', null, {
  commande: 'Super admin : album + photo JPEG fictive taguée enfant A1 ; parent A : GET album, téléchargement ; POST consentement ; GET album, téléchargement',
  attendu: 'Sans consentement : photo floue, image générique, pas de chemin_original ni de liste d\'enfants, téléchargement 403 ; après consentement : photo nette, téléchargement 200',
  ok: ph.status === 201 && tag.status === 200 && p1.floue === true && /photo-floue/.test(p1.chemin_web || '') && !('chemin_original' in p1) && !('enfants' in p1) && d1.status === 403 && cs.status === 200 && p2.floue === false && d2.status === 200,
  obtenu: `upload=${ph.status} tag=${tag.status} ; avant : floue=${p1.floue}, chemin_web générique=${/photo-floue/.test(p1.chemin_web || '')}, chemin_original exposé=${'chemin_original' in p1}, enfants exposés=${'enfants' in p1}, téléchargement=${d1.status} ; consentement=${cs.status} ; après : floue=${p2.floue}, téléchargement=${d2.status} ; IP de preuve enregistrée=${sql(`SELECT ip_adresse IS NOT NULL FROM consentements_photo WHERE enfant_id=${idA1}`).sortie}`,
  http: `${d1.status},${cs.status},${d2.status}`, extrait: { avant: { floue: p1.floue, chemin_web: p1.chemin_web }, telechargement_avant: d1.json }
});

// ── T-MET-09 Notifications ──
const nl = await req('GET', '/api/notifications', T('parentA'));
const idN = nl.json?.data?.notifications?.[0]?.id ?? nl.json?.data?.[0]?.id;
const nB = await req('PATCH', `/api/notifications/${idN}/lue`, T('parentB'));
const nA = await req('PATCH', `/api/notifications/${idN}/lue`, T('parentA'));
const listeN = nl.json?.data?.notifications || nl.json?.data || [];
verif('T-MET-09', null, {
  commande: 'GET /api/notifications (parent A) ; PATCH /api/notifications/<id>/lue par parent B puis par parent A',
  attendu: 'Liste de A : uniquement ses notifications (dont le changement de statut) ; B : 404 ; A : 200, lue = 1',
  ok: nl.status === 200 && listeN.length >= 1 && listeN.every(n => n.user_id === undefined || n.user_id === 3) && nB.status === 404 && nA.status === 200 && sql(`SELECT lue FROM notifications WHERE id=${idN}`).sortie === '1',
  obtenu: `liste=${nl.status}, ${listeN.length} notification(s), codes=${[...new Set(listeN.map(n => n.code))].join('/')} ; par B=${nB.status} ; par A=${nA.status} ; lue en base=${sql(`SELECT lue FROM notifications WHERE id=${idN}`).sortie}`,
  http: `${nl.status},${nB.status},${nA.status}`, extrait: nB.json
});

etat.ids = { idA1, idA2, idB, idIns, idAbs, idMsg, idPhoto, album: alb.json.data.id, jour };
etat.S = S; sauverEtat();
console.log('Phase 2a terminée');

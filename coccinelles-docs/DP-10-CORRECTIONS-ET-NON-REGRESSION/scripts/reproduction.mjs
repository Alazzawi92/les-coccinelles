// Reproduction AVANT correction (code e67fb63) : AN-08 et points AN-04 non testés en DP-07
// Résultats écrits dans reproduction.json (pas dans resultats.json de la campagne)
import fs from 'fs';
import { req, connecter, sql, pdf, DIR } from './lib.mjs';

const R = [];
const noter = (id, attendu, obtenu, ok) => { R.push({ id, attendu, obtenu, statut: ok ? 'OK' : 'KO', date: new Date().toISOString() }); console.log(ok ? 'OK ' : 'KO ', id, '—', obtenu); };

const S = {};
for (const [k, e] of [['super', 'super@test.invalid'], ['parentA', 'parent.a@test.invalid'], ['parentB', 'parent.b@test.invalid'], ['admin', 'admin@test.invalid']]) S[k] = (await connecter(e)).session.accessToken;
const T = (k) => ({ token: S[k] });

// Données : enfant A1, inscription acceptée, absence en attente
const e = await req('POST', '/api/enfants', { ...T('parentA'), body: { prenom: 'EnfantA1', nom: 'Fictif', date_naissance: '2026-01-15', sexe: 'F', allergies: 'Aucune', medicaments: 'Aucun', medecin_nom: 'Dr Fictif', medecin_tel: '05 00 00 00 00' } });
const f = new FormData();
f.append('enfant_id', String(e.json.data.id)); f.append('date_debut_souhaitee', '2027-03-01');
f.append('temps_accueil', 'temps_plein'); f.append('jours_souhaites', 'Lundi,Mardi,Mercredi,Jeudi,Vendredi');
f.append('preinscription', JSON.stringify({ seul_responsable: true, place_fratrie: '1er enfant', parent1: { nom: 'Fictif', prenom: 'ParentA', telephone: '06 00 00 00 01', email: 'parent.a@test.invalid', adresse: '1 rue Fictive, 00000 Testville', situation_familiale: 'celibataire' }, employeur1: { profession: 'Testeur', sans_emploi: true } }));
for (let i = 0; i < 6; i++) { f.append('fichiers', pdf(i), `piece-${i + 1}.pdf`); f.append('labels', `Pièce ${i + 1}`); }
const ins = await req('POST', '/api/inscriptions', { ...T('parentA'), form: f });
await req('PATCH', `/api/inscriptions/${ins.json.data.id}/statut`, { ...T('super'), body: { statut: 'accepte' } });
const abs = await req('POST', '/api/absences', { ...T('parentA'), body: { enfant_id: e.json.data.id, date_debut: '2027-03-10', date_fin: '2027-03-11', motif: 'maladie' } });
const idAbs = abs.json?.data?.id;

// AN-08 : statut de validation inconnu
const v = await req('PATCH', `/api/absences/${idAbs}/valider`, { ...T('admin'), body: { statut: 'nimporte_quoi' } });
noter('AN-08/statut-inconnu', '400, statut inchangé', `${v.status} — ${v.json?.message} ; statut en base=${sql(`SELECT statut FROM absences WHERE id=${idAbs}`).sortie}`, v.status === 400);
const v2 = await req('PATCH', `/api/absences/${idAbs}/valider`, { ...T('admin'), body: {} });
noter('AN-08/statut-absent', '400, statut inchangé', `${v2.status} — ${v2.json?.message} ; statut en base=${sql(`SELECT statut FROM absences WHERE id=${idAbs}`).sortie}`, v2.status === 400);

// AN-05 : modification partielle (date de fin seule, antérieure à la date de début existante)
const p = await req('PUT', `/api/absences/${idAbs}`, { ...T('parentA'), body: { date_fin: '2027-03-01' } });
noter('AN-05/partielle', '400, dates inchangées', `${p.status} — ${p.json?.message} ; en base=${sql(`SELECT CONCAT(date_debut,' → ',date_fin) FROM absences WHERE id=${idAbs}`).sortie}`, p.status === 400);

// AN-04 : parent B s'insère dans une conversation parent A ↔ équipe par parent_id
const m = await req('POST', '/api/messages', { ...T('parentA'), body: { destinataire_id: 2, sujet: 'Question fictive', contenu: 'Bonjour (fictif)' } });
const intrus = await req('POST', '/api/messages', { ...T('parentB'), body: { destinataire_id: 2, sujet: 'Re', contenu: 'Intrusion fictive', parent_id: m.json.data.id } });
const conv = await req('GET', `/api/messages/${m.json.data.id}`, T('parentA'));
const visible = (conv.json?.data?.reponses || []).some(r => r.expediteur_id === 4);
noter('AN-04/parent_id-autre-conversation', '403 ; la réponse n\'apparaît pas dans la conversation de A', `${intrus.status} — ${intrus.json?.message} ; message de B visible dans le fil de A=${visible}`, intrus.status === 403 && !visible);
// AN-04 : destinataire inexistant / sujet vide
const inex = await req('POST', '/api/messages', { ...T('parentA'), body: { destinataire_id: 99999, sujet: 'X', contenu: 'Y' } });
noter('AN-04/destinataire-inexistant', '400 ou 403/404', `${inex.status} — ${inex.json?.message}`, [400, 403, 404].includes(inex.status));
const vide = await req('POST', '/api/messages', { ...T('parentA'), body: { destinataire_id: 2, sujet: '', contenu: '' } });
noter('AN-04/sujet-vide', '400', `${vide.status} — ${vide.json?.message}`, vide.status === 400);

fs.writeFileSync(DIR + 'reproduction.json', JSON.stringify(R, null, 2));

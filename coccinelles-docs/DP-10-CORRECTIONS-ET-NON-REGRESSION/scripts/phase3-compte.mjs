// Phase 3 — Création de compte, espace parents, validation de l'inscription
import { req, verif, connecter, dernierMail, etat, sauverEtat, sql, MDP } from './lib.mjs';

// ── T-SEC-06 Validation du formulaire d'inscription (serveur) ──
const e1 = await req('POST', '/api/auth/register', { body: { email: 'pas-un-email', password: MDP, prenom: 'Nouveau', nom: 'Fictif' } });
const e2 = await req('POST', '/api/auth/register', { body: { email: 'parent.f@test.invalid', password: 'court', prenom: 'Nouveau', nom: 'Fictif' } });
verif('T-SEC-06', 'register', {
  commande: 'POST /api/auth/register — email invalide ; puis mot de passe « court »', attendu: '400 + message explicite, aucun compte créé',
  ok: e1.status === 400 && e2.status === 400 && sql("SELECT COUNT(*) FROM users WHERE email IN ('pas-un-email','parent.f@test.invalid')").sortie === '0',
  obtenu: `${e1.status} (${e1.json?.message}) ; ${e2.status} (${e2.json?.message}) ; comptes créés=${sql("SELECT COUNT(*) FROM users WHERE email IN ('pas-un-email','parent.f@test.invalid')").sortie}`,
  http: `${e1.status},${e2.status}`, extrait: e2.json
});

// ── T-MET-01 Création d'un compte parent (inscription → email → validation équipe) ──
const t0 = Date.now() - 1000;
const rg = await req('POST', '/api/auth/register', { body: { email: 'parent.f@test.invalid', password: MDP, prenom: 'Nouveau', nom: 'Fictif' } });
const mail = await dernierMail('parent.f@test.invalid', t0);
const lien = (mail?.Text || '').match(/https?:\/\/\S+/g)?.find(u => /verif/i.test(u)) || '';
const jeton = lien.split('/').pop().replace(/[^\w-]/g, '');
const ver = await req('GET', `/api/auth/verify-email/${jeton}`);
const lp = await req('POST', '/api/auth/login', { body: { email: 'parent.f@test.invalid', password: MDP } });
const idF = sql("SELECT id FROM users WHERE email='parent.f@test.invalid'").sortie;
const sup = (await connecter('super@test.invalid')).session.accessToken;
const act = await req('PUT', `/api/users/${idF}/activer`, { token: sup });
const sF = await connecter('parent.f@test.invalid');
verif('T-MET-01', null, {
  commande: 'POST /api/auth/register → lien reçu (Mailpit) → GET /api/auth/verify-email/<jeton> → POST /api/auth/login → PUT /api/users/<id>/activer (super admin) → connexion complète',
  attendu: '201, compte inactif ; email de vérification capté ; 200 ; connexion refusée 403 (attente de validation) ; activation 200 ; connexion 2FA 200',
  ok: rg.status === 201 && !!jeton && ver.status === 200 && lp.status === 403 && act.status === 200 && sF.verif?.status === 200,
  obtenu: `register=${rg.status} (${rg.json?.message}) ; email capté=${!!mail} ; vérification=${ver.status} ; connexion avant validation=${lp.status} (${lp.json?.message}) ; activation=${act.status} ; connexion après=${sF.verif?.status} ; mot de passe stocké haché bcrypt=${sql(`SELECT password LIKE '$2%' FROM users WHERE id=${idF}`).sortie === '1'}`,
  http: `${rg.status},${ver.status},${lp.status},${act.status},${sF.verif?.status}`, extrait: rg.json
});

// ── T-MET-11 Fermeture puis réouverture de l'espace parents ──
const ferme = await req('PUT', '/api/parametres', { token: sup, body: { espace_parents_ouvert: false } });
const meF = await req('GET', '/api/users/me', { token: sF.session.accessToken });
const refF = await req('POST', '/api/auth/refresh-token', { body: { refreshToken: sF.session.refreshToken } });
const logF = await req('POST', '/api/auth/login', { body: { email: 'parent.f@test.invalid', password: MDP } });
const logAdm = await req('POST', '/api/auth/login', { body: { email: 'admin@test.invalid', password: MDP, appareil: etat.cleAdmin } });
const pub = await req('GET', '/api/parametres/public');
const ouvre = await req('PUT', '/api/parametres', { token: sup, body: { espace_parents_ouvert: true } });
const meF2 = await req('GET', '/api/users/me', { token: sF.session.accessToken });
const invalide = await req('PUT', '/api/parametres', { token: sup, body: { espace_parents_ouvert: 'oui' } });
verif('T-MET-11', null, {
  commande: 'PUT /api/parametres {espace_parents_ouvert:false} → parent : GET /me, refresh, login ; admin : login ; GET /api/parametres/public → réouverture → GET /me ; valeur « oui »',
  attendu: 'Fermé : parent refusé partout (403), équipe acceptée (200), réglage public = fermé ; rouvert : parent accepté (200) ; valeur non booléenne : 400',
  ok: ferme.status === 200 && meF.status === 403 && refF.status === 403 && logF.status === 403 && logAdm.status === 200 && ouvre.status === 200 && meF2.status === 200 && invalide.status === 400,
  obtenu: `fermeture=${ferme.status} ; parent /me=${meF.status}, refresh=${refF.status}, login=${logF.status} (${logF.json?.message}) ; admin login=${logAdm.status} ; public=${JSON.stringify(pub.json?.data)} ; réouverture=${ouvre.status} ; parent /me=${meF2.status} ; « oui »=${invalide.status} (${invalide.json?.message})`,
  http: [ferme.status, meF.status, refF.status, logF.status, logAdm.status, ouvre.status, meF2.status, invalide.status].join(','), extrait: logF.json
});
sauverEtat();
console.log('Phase 3 terminée');

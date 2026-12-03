// Phase 1 — Authentification (API isolée dp07-api, base jetable dp07_test, emails captés par Mailpit)
import { req, verif, noter, connecter, codeRecu, MDP, etat, sauverEtat, nodeApi, sql, pause } from './lib.mjs';

// ── T-AUTH-01 Connexion valide (étape mot de passe) + T-AUTH-05 code 2FA valide ──
const t0 = Date.now() - 1000;
const l = await req('POST', '/api/auth/login', { body: { email: 'parent.a@test.invalid', password: MDP } });
verif('T-AUTH-01', null, {
  commande: 'POST /api/auth/login {email: parent.a@test.invalid, password: <fictif>}',
  attendu: '200, étape 2FA demandée (jeton_2fa), code envoyé par email (Mailpit)',
  ok: l.status === 200 && !!l.json?.data?.jeton_2fa && l.json.data.email_envoye === true && !l.json.data.accessToken,
  obtenu: `${l.status} — ${l.json?.message} ; jeton_2fa présent=${!!l.json?.data?.jeton_2fa} ; accessToken présent=${!!l.json?.data?.accessToken} ; email_envoye=${l.json?.data?.email_envoye}`,
  http: l.status, extrait: l.json
});
const code = await codeRecu('parent.a@test.invalid', t0);
const v = await req('POST', '/api/auth/2fa/verifier', { body: { jeton: l.json.data.jeton_2fa, code } });
verif('T-AUTH-05', null, {
  commande: 'POST /api/auth/2fa/verifier {jeton: <jeton_2fa>, code: <code lu dans Mailpit>}',
  attendu: '200, accessToken + refreshToken, aucun mot de passe dans la réponse',
  ok: v.status === 200 && !!v.json?.data?.accessToken && !!v.json?.data?.refreshToken && !JSON.stringify(v.json).includes('password'),
  obtenu: `${v.status} — ${v.json?.message} ; code reçu dans Mailpit=${!!code} ; champs user=${Object.keys(v.json?.data?.user || {}).join(',')}`,
  http: v.status, extrait: v.json
});
etat.parentA = v.json.data;
// Code déjà utilisé : refusé
const v2 = await req('POST', '/api/auth/2fa/verifier', { body: { jeton: l.json.data.jeton_2fa, code } });
verif('T-AUTH-05', 'rejeu', {
  commande: 'POST /api/auth/2fa/verifier — même code une 2e fois',
  attendu: '400 « Ce code a expiré » (code à usage unique)', ok: v2.status === 400,
  obtenu: `${v2.status} — ${v2.json?.message}`, http: v2.status, extrait: v2.json
});

// ── T-AUTH-02 Mot de passe incorrect ──
const m = await req('POST', '/api/auth/login', { body: { email: 'parent.a@test.invalid', password: 'Mauvais-Mot-2026' } });
verif('T-AUTH-02', null, {
  commande: 'POST /api/auth/login {email: parent.a@test.invalid, password: <faux>}',
  attendu: '401 « Email ou mot de passe incorrect » (message identique à un email inconnu)',
  ok: m.status === 401 && m.json?.message === 'Email ou mot de passe incorrect',
  obtenu: `${m.status} — ${m.json?.message}`, http: m.status, extrait: m.json
});

// ── T-AUTH-03 Vérification JWT (jeton valide) ──
const me = await req('GET', '/api/users/me', { token: etat.parentA.accessToken });
verif('T-AUTH-03', null, {
  commande: 'GET /api/users/me  (Authorization: Bearer <accessToken valide>)',
  attendu: '200, profil du parent connecté, sans password ni refresh_token',
  ok: me.status === 200 && me.json?.data?.email === 'parent.a@test.invalid' && !('password' in (me.json?.data || {})) && !('refresh_token' in (me.json?.data || {})),
  obtenu: `${me.status} — email=${me.json?.data?.email} ; password exposé=${'password' in (me.json?.data || {})} ; refresh_token exposé=${'refresh_token' in (me.json?.data || {})}`,
  http: me.status, extrait: me.json
});

// ── T-AUTH-04 Jeton absent, falsifié, expiré, signé avec une autre clé, alg=none ──
const expire = nodeApi("console.log(require('jsonwebtoken').sign({id:3,role:'parent'},process.env.JWT_SECRET,{expiresIn:-60}))");
const autreCle = nodeApi("console.log(require('jsonwebtoken').sign({id:1,role:'super_admin'},'cle-de-l-attaquant',{expiresIn:'15m'}))");
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const algNone = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ id: 1, role: 'super_admin', exp: Math.floor(Date.now() / 1000) + 600 })}.`;
const falsifie = etat.parentA.accessToken.slice(0, -4) + 'AAAA';
for (const [sous, token, libelle] of [['absent', null, 'sans en-tête Authorization'], ['falsifie', falsifie, 'signature modifiée'], ['expire', expire, 'exp dans le passé'], ['autre-cle', autreCle, 'signé avec une autre clé, rôle super_admin'], ['alg-none', algNone, 'alg=none, rôle super_admin']]) {
  const r = await req('GET', '/api/users/me', { token });
  verif('T-AUTH-04', sous, {
    commande: `GET /api/users/me — jeton ${libelle}`, attendu: '401, aucun accès',
    ok: r.status === 401, obtenu: `${r.status} — ${r.json?.message}`, http: r.status, extrait: r.json
  });
}

// ── T-AUTH-06 Code 2FA incorrect ──
const t1 = Date.now() - 1000;
const lc = await req('POST', '/api/auth/login', { body: { email: 'parent.c@test.invalid', password: MDP } });
const bonC = await codeRecu('parent.c@test.invalid', t1);
const faux = (c) => String((Number(c) + 1) % 1000000).padStart(6, '0'); // Toujours différent du bon code
const r1 = await req('POST', '/api/auth/2fa/verifier', { body: { jeton: lc.json.data.jeton_2fa, code: faux(bonC) } });
verif('T-AUTH-06', null, {
  commande: 'POST /api/auth/2fa/verifier {code: <code faux>} — compte parent.c',
  attendu: '401 « Code incorrect », compteur tentatives = 1',
  ok: r1.status === 401 && sql('SELECT tentatives FROM deux_facteurs WHERE user_id=6').sortie === '1',
  obtenu: `${r1.status} — ${r1.json?.message} ; tentatives en base=${sql('SELECT tentatives FROM deux_facteurs WHERE user_id=6').sortie}`,
  http: r1.status, extrait: r1.json
});

// ── T-AUTH-07 Blocage après 5 erreurs ──
const codes = [r1.status];
for (let i = 2; i <= 5; i++) codes.push((await req('POST', '/api/auth/2fa/verifier', { body: { jeton: lc.json.data.jeton_2fa, code: faux(bonC) } })).status);
const apresBon = await req('POST', '/api/auth/2fa/verifier', { body: { jeton: lc.json.data.jeton_2fa, code: bonC } });
const relog = await req('POST', '/api/auth/login', { body: { email: 'parent.c@test.invalid', password: MDP } });
const bloq = sql("SELECT tentatives, bloque_jusqu > UTC_TIMESTAMP() + INTERVAL 14 MINUTE, code_empreinte IS NULL FROM deux_facteurs WHERE user_id=6").sortie;
verif('T-AUTH-07', null, {
  commande: '5 × POST /api/auth/2fa/verifier (code faux), puis le BON code, puis POST /api/auth/login',
  attendu: 'Erreurs 1-4 : 401 ; 5e : 429 ; bon code ensuite : 429 ; nouvelle connexion : 429 ; blocage ≈ 15 min',
  ok: codes.join(',') === '401,401,401,401,429' && apresBon.status === 429 && relog.status === 429,
  obtenu: `codes faux → ${codes.join(',')} ; bon code → ${apresBon.status} (${apresBon.json?.message}) ; reconnexion → ${relog.status} ; base [tentatives, bloqué >14 min, code annulé] = ${bloq.replace(/\t/g, ',')}`,
  http: codes.join(','), extrait: apresBon.json
});

// ── T-BD-TX-02 Verrou de ligne : 10 codes faux envoyés EN PARALLÈLE (compte parent.e) ──
const t2 = Date.now() - 1000;
const le = await req('POST', '/api/auth/login', { body: { email: 'parent.e@test.invalid', password: MDP } });
const bonE = await codeRecu('parent.e@test.invalid', t2);
const par = await Promise.all(Array.from({ length: 10 }, () => req('POST', '/api/auth/2fa/verifier', { body: { jeton: le.json.data.jeton_2fa, code: faux(bonE) } })));
const st = par.map(x => x.status); const n401 = st.filter(s => s === 401).length; const n429 = st.filter(s => s === 429).length;
verif('T-BD-TX-02', null, {
  commande: '10 × POST /api/auth/2fa/verifier en parallèle (Promise.all), code faux — compte parent.e',
  attendu: 'Exactement 4 × 401 puis 6 × 429 : le verrou SELECT … FOR UPDATE empêche de dépasser 5 essais',
  ok: n401 === 4 && n429 === 6,
  obtenu: `401 × ${n401}, 429 × ${n429} ; base : ${sql("SELECT tentatives, bloque_jusqu IS NOT NULL FROM deux_facteurs WHERE user_id=8").sortie.replace(/\t/g, ' / bloqué=')}`,
  http: st.join(','), extrait: { statuts: st }
});

// ── T-AUTH-09 Appareil de confiance (compte admin : 24 h) ──
const ta = Date.now() - 1000;
const la = await req('POST', '/api/auth/login', { body: { email: 'admin@test.invalid', password: MDP } });
const ca = await codeRecu('admin@test.invalid', ta);
const va = await req('POST', '/api/auth/2fa/verifier', { body: { jeton: la.json.data.jeton_2fa, code: ca, faire_confiance: true } });
const cle = va.json?.data?.appareil_confiance;
const heures = (new Date(va.json?.data?.appareil_expire_le) - Date.now()) / 3600000;
verif('T-AUTH-09', 'creation', {
  commande: 'POST /api/auth/2fa/verifier {code, faire_confiance: true} — compte admin',
  attendu: '200 + clé d\'appareil (64 hex) ; durée ≈ 24 h pour l\'équipe ; seule l\'empreinte en base',
  ok: va.status === 200 && /^[a-f0-9]{64}$/.test(cle || '') && heures > 23.9 && heures <= 24.01 && sql(`SELECT COUNT(*) FROM appareils_confiance WHERE user_id=2 AND cle_empreinte='${cle}'`).sortie === '0',
  obtenu: `${va.status} ; clé 64 hex=${/^[a-f0-9]{64}$/.test(cle || '')} ; durée=${heures.toFixed(2)} h ; clé en clair stockée en base=${sql(`SELECT COUNT(*) FROM appareils_confiance WHERE user_id=2 AND cle_empreinte='${cle}'`).sortie !== '0'} ; lignes appareils du compte=${sql('SELECT COUNT(*) FROM appareils_confiance WHERE user_id=2').sortie}`,
  http: va.status, extrait: va.json
});
etat.admin = va.json.data; etat.cleAdmin = cle;
const ra = await req('POST', '/api/auth/login', { body: { email: 'admin@test.invalid', password: MDP, appareil: cle } });
verif('T-AUTH-09', 'reconnexion', {
  commande: 'POST /api/auth/login {email, password, appareil: <clé>}',
  attendu: '200, session ouverte directement (accessToken, pas de jeton_2fa)',
  ok: ra.status === 200 && !!ra.json?.data?.accessToken && !ra.json?.data?.jeton_2fa,
  obtenu: `${ra.status} — ${ra.json?.message} ; accessToken=${!!ra.json?.data?.accessToken} ; jeton_2fa=${!!ra.json?.data?.jeton_2fa}`, http: ra.status, extrait: ra.json
});
etat.admin = ra.json.data;
const rb = await req('POST', '/api/auth/login', { body: { email: 'admin@test.invalid', password: 'Mauvais-Mot-2026', appareil: cle } });
verif('T-AUTH-09', 'mauvais-mdp', {
  commande: 'POST /api/auth/login {password: <faux>, appareil: <clé valide>}', attendu: '401 : la clé ne remplace jamais le mot de passe',
  ok: rb.status === 401, obtenu: `${rb.status} — ${rb.json?.message}`, http: rb.status, extrait: rb.json
});
const rc = await req('POST', '/api/auth/login', { body: { email: 'admin@test.invalid', password: MDP, appareil: 'zz' } });
verif('T-AUTH-09', 'cle-mal-formee', {
  commande: 'POST /api/auth/login {appareil: "zz"}', attendu: '400 « Appareil de confiance invalide »',
  ok: rc.status === 400, obtenu: `${rc.status} — ${rc.json?.message}`, http: rc.status, extrait: rc.json
});

// ── T-AUTH-10 Révocation des sessions (déconnexion) ──
const ref1 = await req('POST', '/api/auth/refresh-token', { body: { refreshToken: etat.parentA.refreshToken } });
const out = await req('POST', '/api/auth/logout', { token: etat.parentA.accessToken });
const ref2 = await req('POST', '/api/auth/refresh-token', { body: { refreshToken: etat.parentA.refreshToken } });
verif('T-AUTH-10', null, {
  commande: 'POST /api/auth/refresh-token (avant) → POST /api/auth/logout → POST /api/auth/refresh-token (même jeton)',
  attendu: 'Avant : 200 ; déconnexion : 200 ; après : 403 (refresh_token effacé en base)',
  ok: ref1.status === 200 && out.status === 200 && ref2.status === 403 && sql('SELECT refresh_token IS NULL FROM users WHERE id=3').sortie === '1',
  obtenu: `avant=${ref1.status} ; logout=${out.status} ; après=${ref2.status} (${ref2.json?.message}) ; refresh_token NULL en base=${sql('SELECT refresh_token IS NULL FROM users WHERE id=3').sortie}`,
  http: `${ref1.status},${out.status},${ref2.status}`, extrait: ref2.json
});
// Nouvelle session parent A pour la suite (connexion n°… sur la limite de 10)
const s = await connecter('parent.a@test.invalid');
etat.parentA = s.session;
sauverEtat();
console.log('Phase 1 terminée');

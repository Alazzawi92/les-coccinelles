// Phase 4 — Limitation des tentatives de connexion (API redémarrée juste avant : compteur à zéro)
import { req, verif } from './lib.mjs';
const st = [];
for (let i = 1; i <= 12; i++) st.push((await req('POST', '/api/auth/login', { body: { email: 'inconnu@test.invalid', password: 'Mauvais-Mot-2026' } })));
const codes = st.map(r => r.status);
verif('T-SEC-07', null, {
  commande: '12 × POST /api/auth/login (email fictif inconnu, mot de passe faux) depuis la même adresse IP',
  attendu: 'Requêtes 1 à 10 : 401 ; à partir de la 11e : 429 « Trop de tentatives » + en-têtes RateLimit',
  ok: codes.slice(0, 10).every(c => c === 401) && codes.slice(10).every(c => c === 429) && !!st[10].headers['ratelimit-limit'],
  obtenu: `${codes.join(',')} ; message 11e=${st[10].json?.message} ; RateLimit-Limit=${st[10].headers['ratelimit-limit']} ; RateLimit-Reset=${st[10].headers['ratelimit-reset']} s`,
  http: codes.join(','), extrait: st[10].json
});

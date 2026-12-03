// Phase 1 bis — Non-régression du correctif c4cd879 : compteur conservé après un nouveau code
import { req, verif, codeRecu, MDP, sql, pause } from './lib.mjs';
const faux = (c) => String((Number(c) + 1) % 1000000).padStart(6, '0');
const t0 = Date.now() - 1000;
const l = await req('POST', '/api/auth/login', { body: { email: 'parent.d@test.invalid', password: MDP } });
const c1 = await codeRecu('parent.d@test.invalid', t0);
const a = [];
for (let i = 0; i < 2; i++) a.push((await req('POST', '/api/auth/2fa/verifier', { body: { jeton: l.json.data.jeton_2fa, code: faux(c1) } })).status);
const avant = sql('SELECT tentatives FROM deux_facteurs WHERE user_id=7').sortie;
const trop = await req('POST', '/api/auth/2fa/renvoyer', { body: { jeton: l.json.data.jeton_2fa } });
await pause(61000);
const t1 = Date.now() - 1000;
const rv = await req('POST', '/api/auth/2fa/renvoyer', { body: { jeton: l.json.data.jeton_2fa } });
const c2 = await codeRecu('parent.d@test.invalid', t1);
const apres = sql('SELECT tentatives FROM deux_facteurs WHERE user_id=7').sortie;
const b = [];
for (let i = 0; i < 3; i++) b.push((await req('POST', '/api/auth/2fa/verifier', { body: { jeton: l.json.data.jeton_2fa, code: faux(c2) } })).status);
verif('T-AUTH-08', null, {
  commande: 'login parent.d → 2 codes faux → /2fa/renvoyer immédiat → attente 61 s → /2fa/renvoyer → 3 codes faux sur le NOUVEAU code',
  attendu: 'Renvoi immédiat : 429 « Attendez une minute » ; renvoi après 61 s : 200 ; compteur conservé (2) ; 3e erreur sur le nouveau code = 5e du compte → 429',
  ok: a.join(',') === '401,401' && trop.status === 429 && rv.status === 200 && avant === '2' && apres === '2' && b.join(',') === '401,401,429' && !!c2 && c2 !== c1,
  obtenu: `1er code : ${a.join(',')} ; tentatives=${avant} ; renvoi immédiat=${trop.status} (${trop.json?.message}) ; renvoi à +61 s=${rv.status}, nouveau code différent=${!!c2 && c2 !== c1} ; tentatives après renvoi=${apres} ; nouveau code : ${b.join(',')}`,
  http: [...a, trop.status, rv.status, ...b].join(','), extrait: rv.json
});

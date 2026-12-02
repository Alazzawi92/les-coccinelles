// Phase 5 — En-têtes de sécurité, CORS, injection (API locale isolée)
import { req, verif, API } from './lib.mjs';
const h = await req('GET', '/api/parametres/public');
const H = h.headers;
verif('T-SEC-09', null, {
  commande: 'GET /api/parametres/public — lecture des en-têtes de réponse',
  attendu: 'Content-Security-Policy stricte, Strict-Transport-Security 1 an, X-Content-Type-Options nosniff, X-Frame-Options, pas de X-Powered-By, Cache-Control no-store',
  ok: /default-src 'self'/.test(H['content-security-policy'] || '') && /frame-ancestors 'none'/.test(H['content-security-policy'] || '') && /max-age=31536000/.test(H['strict-transport-security'] || '') && H['x-content-type-options'] === 'nosniff' && !H['x-powered-by'] && /no-store/.test(H['cache-control'] || ''),
  obtenu: `CSP=${H['content-security-policy']} | HSTS=${H['strict-transport-security']} | nosniff=${H['x-content-type-options']} | X-Frame-Options=${H['x-frame-options']} | X-Powered-By=${H['x-powered-by'] ?? 'absent'} | Cache-Control=${H['cache-control']} | Referrer-Policy=${H['referrer-policy']}`,
  http: h.status, extrait: { 'content-security-policy': H['content-security-policy'], 'strict-transport-security': H['strict-transport-security'] }
});
const mal = await req('GET', '/api/parametres/public', { headers: { Origin: 'https://site-malveillant.invalid' } });
const bon = await req('GET', '/api/parametres/public', { headers: { Origin: 'http://localhost:3105' } });
verif('T-SEC-10', null, {
  commande: 'GET /api/parametres/public avec Origin: https://site-malveillant.invalid puis Origin: http://localhost:3105 (FRONTEND_URL de test)',
  attendu: 'Origine inconnue : 403 JSON, sans Access-Control-Allow-Origin ; origine autorisée : 200 + Access-Control-Allow-Origin identique',
  ok: mal.status === 403 && !mal.headers['access-control-allow-origin'] && bon.status === 200 && bon.headers['access-control-allow-origin'] === 'http://localhost:3105',
  obtenu: `malveillant=${mal.status} ${mal.texte} (ACAO=${mal.headers['access-control-allow-origin'] ?? 'absent'}) ; autorisé=${bon.status} (ACAO=${bon.headers['access-control-allow-origin']}, credentials=${bon.headers['access-control-allow-credentials']})`,
  http: `${mal.status},${bon.status}`, extrait: mal.json
});
const inj = await req('POST', '/api/auth/login', { body: { email: "' OR 1=1 -- ", password: "' OR '1'='1" } });
const inj2 = await req('POST', '/api/auth/login', { body: { email: 'x@test.invalid', password: { $ne: null } } });
verif('T-SEC-11', null, {
  commande: "POST /api/auth/login {email: \"' OR 1=1 -- \"} ; puis {password: {\"$ne\": null}} (objet au lieu d'une chaîne)",
  attendu: 'Refus (400 validation ou 401), jamais de connexion ni d\'erreur 500',
  ok: [400, 401].includes(inj.status) && [400, 401].includes(inj2.status),
  obtenu: `${inj.status} (${inj.json?.message}) ; ${inj2.status} (${inj2.json?.message})`, http: `${inj.status},${inj2.status}`, extrait: inj.json
});

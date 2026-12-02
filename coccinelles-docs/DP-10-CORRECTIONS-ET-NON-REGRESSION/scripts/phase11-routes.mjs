// Phase 11 (DP-10) — T-NR-19 : non-régression du ROUTAGE après le passage à React Router 7
// Build de production servi sur http://localhost:3105, API de test dp10-api, Chrome sans interface.
import fs from 'fs';
import { spawn } from 'child_process';
import { createRequire } from 'module';
import { verif, connecter, DIR } from './lib.mjs';
const require = createRequire('D:/projets/lescoccinelles/code/frontend-web/package.json');
const WebSocket = require('ws');
const SITE = 'http://localhost:3105';
const pause = (ms) => new Promise(r => setTimeout(r, ms));

// ── Chrome (profil jetable) ──
const profil = DIR + 'chrome-profil-routes';
fs.rmSync(profil, { recursive: true, force: true });
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--remote-debugging-port=9334', `--user-data-dir=${profil}`, '--no-first-run', '--no-default-browser-check', '--lang=fr-FR', '--window-size=1440,900', 'about:blank'], { stdio: 'ignore' });
let cible;
for (let i = 0; i < 40 && !cible; i++) { await pause(250); try { cible = await (await fetch('http://127.0.0.1:9334/json/new?about:blank', { method: 'PUT' })).json(); } catch { } }
const ws = new WebSocket(cible.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise(r => ws.on('open', r));
let n = 0; const attente = new Map(); const evenements = [];
ws.on('message', (m) => { const d = JSON.parse(m); if (d.id && attente.has(d.id)) { attente.get(d.id)(d); attente.delete(d.id); } else if (d.method) evenements.push(d); });
const cdp = (method, params = {}) => new Promise((ok, ko) => { const id = ++n; attente.set(id, (d) => d.error ? ko(new Error(method + ' : ' + d.error.message)) : ok(d.result)); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expr) => { const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'erreur JS'); return r.result.value; };
await cdp('Page.enable'); await cdp('Runtime.enable');

// Erreurs JavaScript non interceptées et avertissements de React Router depuis l'index i
const erreursDepuis = (i) => evenements.slice(i).filter(e => e.method === 'Runtime.exceptionThrown'
  || (e.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(e.params.type)
      && e.params.args.some(a => /React Router|react-router|No routes matched|Uncaught/i.test(String(a.value ?? a.description ?? '')))));
// Visite d'une adresse : URL finale, texte affiché, erreurs
const visiter = async (chemin, ms = 1800) => {
  const i = evenements.length;
  await cdp('Page.navigate', { url: SITE + chemin }); await pause(ms);
  const etat = await ev('({ chemin: location.pathname, texte: document.body.innerText.trim().length, racine: document.getElementById("root")?.children.length || 0 })');
  return { ...etat, erreurs: erreursDepuis(i).length };
};
const session = async (email) => { const s = (await connecter(email)).session; await ev(`localStorage.setItem('accessToken', ${JSON.stringify(s.accessToken)}); localStorage.setItem('refreshToken', ${JSON.stringify(s.refreshToken)}); true`); };

const PUBLIQUES = ['/', '/presentation', '/equipe', '/projet-pedagogique', '/horaires', '/tarifs', '/conditions-inscription', '/actualites', '/menus', '/contact', '/mentions-legales', '/connexion', '/creer-un-compte', '/mot-de-passe-oublie', '/reset-password?token=fictif'];
const PARENT = ['/parent/tableau-de-bord', '/parent/mon-profil', '/parent/mes-enfants', '/parent/inscription', '/parent/suivi', '/parent/absences', '/parent/documents', '/parent/messages', '/parent/galerie', '/parent/consentement'];
const EQUIPE = ['/admin/suivi', '/admin/absences', '/admin/calendrier', '/admin/emargement', '/admin/messagerie'];
const SUPER = ['/admin/tableau-de-bord', '/admin/familles', '/admin/inscriptions', '/admin/enfants', '/admin/actualites', '/admin/menus', '/admin/documents', '/admin/galerie', '/admin/cms', '/admin/documentation', '/admin/fermetures', '/admin/partenaires', '/admin/statistiques', '/admin/rapports', '/admin/parametres', '/admin/comptes'];

// ── 1. Visiteur non connecté : pages publiques, redirections ──
await visiter('/'); await ev('localStorage.clear(); true');
const pub = [];
for (const c of PUBLIQUES) pub.push({ c, ...(await visiter(c)) });
const pubKo = pub.filter(p => p.chemin !== c2p(p.c) || p.texte < 50 || p.erreurs > 0);
function c2p(c) { return c.split('?')[0]; }
verif('T-NR-19', 'pages-publiques', {
  commande: `Chrome : visite des ${PUBLIQUES.length} routes publiques (build de production, React Router 7.18.7)`,
  attendu: 'Chaque page reste sur son adresse, affiche du contenu, aucune erreur JavaScript ni avertissement React Router',
  ok: pubKo.length === 0, obtenu: `${pub.length - pubKo.length}/${pub.length} pages conformes` + (pubKo.length ? ' ; écarts : ' + pubKo.map(p => `${p.c}→${p.chemin} (${p.texte} car., ${p.erreurs} err.)`).join(', ') : '')
});
const r1 = await visiter('/parent/tableau-de-bord'), r2 = await visiter('/admin/familles'), r3 = await visiter('/page-qui-n-existe-pas'), r4 = await visiter('/actualites/999999');
verif('T-NR-19', 'redirections-visiteur', {
  commande: 'Non connecté : /parent/tableau-de-bord ; /admin/familles ; /page-qui-n-existe-pas ; /actualites/999999',
  // 1re version du critère : « page actualité affichée » — erreur d'écriture du test : Actualites.jsx (l. 135)
  // renvoie volontairement vers la liste quand l'actualité n'existe pas (comportement inchangé depuis ed481f4)
  attendu: '/connexion ; /connexion ; / (route « * ») ; /actualites (retour à la liste prévu par Actualites.jsx), sans erreur',
  ok: r1.chemin === '/connexion' && r2.chemin === '/connexion' && r3.chemin === '/' && r4.chemin === '/actualites' && r4.texte > 50 && [r1, r2, r3, r4].every(r => r.erreurs === 0),
  obtenu: `${r1.chemin} ; ${r2.chemin} ; ${r3.chemin} ; ${r4.chemin} (${r4.texte} car.) ; erreurs=${[r1, r2, r3, r4].map(r => r.erreurs).join(',')}`
});

// ── 2. Navigation par lien (Link / NavLink) sans rechargement complet ──
await visiter('/');
await ev('window.__marqueur = "meme-document"; true');
const lien = await ev(`(() => { const a = [...document.querySelectorAll('a[href="/presentation"]')][0]; if (!a) return false; a.click(); return true; })()`);
await pause(1200);
const apresClic = await ev('({ chemin: location.pathname, marqueur: window.__marqueur || null, actif: !!document.querySelector(\'a[href="/presentation"].active, a[href="/presentation"][aria-current="page"]\') })');
await cdp('Runtime.evaluate', { expression: 'history.back()' }); await pause(1000);
const retour = await ev('location.pathname');
verif('T-NR-19', 'navigation-par-lien', {
  commande: 'Clic sur le lien « /presentation » du menu, puis retour arrière du navigateur',
  attendu: 'Adresse /presentation sans rechargement (marqueur conservé), lien actif signalé (NavLink), retour à /',
  ok: lien && apresClic.chemin === '/presentation' && apresClic.marqueur === 'meme-document' && apresClic.actif && retour === '/',
  obtenu: `lien trouvé=${lien} ; adresse=${apresClic.chemin} ; même document=${apresClic.marqueur === 'meme-document'} ; lien actif=${apresClic.actif} ; après retour=${retour}`
});

// ── 3. Rôles : parent, admin simple, super admin ──
const parcours = async (email, routes) => { await visiter('/'); await ev('localStorage.clear(); true'); await session(email); const res = []; for (const c of routes) res.push({ c, ...(await visiter(c, 2200)) }); return res; };
const resume = (res, attendu) => { const ko = res.filter(r => r.chemin !== (attendu[r.c] || r.c) || r.texte < 50 || r.erreurs > 0); return { ko, txt: `${res.length - ko.length}/${res.length} conformes` + (ko.length ? ' ; écarts : ' + ko.map(r => `${r.c}→${r.chemin} (${r.texte} car., ${r.erreurs} err.)`).join(', ') : '') }; };

const parent = await parcours('parent.a@test.invalid', [...PARENT, '/admin/suivi', '/admin/familles']);
const rp = resume(parent, { '/admin/suivi': '/parent/tableau-de-bord', '/admin/familles': '/parent/tableau-de-bord' });
verif('T-NR-19', 'role-parent', {
  commande: `Session parent A : ${PARENT.length} pages de l'espace parents, puis /admin/suivi et /admin/familles`,
  attendu: 'Pages parents affichées ; routes de l\'équipe → /parent/tableau-de-bord ; aucune erreur', ok: rp.ko.length === 0, obtenu: rp.txt
});
const admin = await parcours('admin@test.invalid', [...EQUIPE, '/admin/familles', '/admin/parametres']);
const ra = resume(admin, { '/admin/familles': '/admin/emargement', '/admin/parametres': '/admin/emargement' });
verif('T-NR-19', 'role-admin', {
  commande: `Session admin simple : ${EQUIPE.length} pages « Quotidien », puis /admin/familles et /admin/parametres (super admin)`,
  attendu: 'Pages « Quotidien » affichées ; pages super admin → /admin/emargement ; aucune erreur', ok: ra.ko.length === 0, obtenu: ra.txt
});
const sup = await parcours('super@test.invalid', [...SUPER, ...EQUIPE, '/parent/suivi/1']);
const rs = resume(sup, {});
verif('T-NR-19', 'role-super-admin', {
  commande: `Session super admin : ${SUPER.length + EQUIPE.length} pages d'administration et une route à paramètre (/parent/suivi/1)`,
  attendu: 'Toutes affichées sur leur adresse, aucune erreur JavaScript ni avertissement React Router', ok: rs.ko.length === 0, obtenu: rs.txt
});

ws.close(); chrome.kill();
console.log('Phase 11 terminée');

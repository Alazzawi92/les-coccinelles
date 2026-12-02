// Phase 6 — Tests navigateur réels (Chrome sans interface piloté par le protocole DevTools)
// Site : build de production servi sur http://localhost:3105 ; API : dp10-api (http://localhost:3101)
import fs from 'fs';
import { spawn } from 'child_process';
import { createRequire } from 'module';
import { verif, connecter, DIR, etat } from './lib.mjs';
const require = createRequire('D:/projets/lescoccinelles/code/frontend-web/package.json');
const WebSocket = require('ws');

const SITE = 'http://localhost:3105';
const CAPTURES = 'D:/projets/lescoccinelles/code/coccinelles-docs/DP-10-CORRECTIONS-ET-NON-REGRESSION/captures/';
fs.mkdirSync(CAPTURES, { recursive: true });
const pause = (ms) => new Promise(r => setTimeout(r, ms));

// ── Lancement de Chrome (profil jetable dans le scratchpad) ──
const profil = DIR + 'chrome-profil';
fs.rmSync(profil, { recursive: true, force: true });
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--remote-debugging-port=9333', `--user-data-dir=${profil}`, '--no-first-run', '--no-default-browser-check', '--lang=fr-FR', '--window-size=1440,900', 'about:blank'], { stdio: 'ignore' });
let cible;
for (let i = 0; i < 40 && !cible; i++) { await pause(250); try { cible = await (await fetch('http://127.0.0.1:9333/json/new?about:blank', { method: 'PUT' })).json(); } catch { } }
const ws = new WebSocket(cible.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise(r => ws.on('open', r));
let n = 0; const attente = new Map(); const evenements = [];
ws.on('message', (m) => { const d = JSON.parse(m); if (d.id && attente.has(d.id)) { attente.get(d.id)(d); attente.delete(d.id); } else if (d.method) evenements.push(d); });
const cdp = (method, params = {}) => new Promise((ok, ko) => { const id = ++n; attente.set(id, (d) => d.error ? ko(new Error(method + ' : ' + d.error.message)) : ok(d.result)); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expr) => { const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'erreur JS'); return r.result.value; };
const aller = async (url, ms = 2500) => { await cdp('Page.navigate', { url }); await pause(ms); };
const taille = (w, h, mobile = false) => cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile });
const capture = async (nom) => { const r = await cdp('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(CAPTURES + nom, Buffer.from(r.data, 'base64')); return nom; };
const debordement = () => ev('document.documentElement.scrollWidth - window.innerWidth');
await cdp('Page.enable'); await cdp('Runtime.enable'); await cdp('Network.enable');

// ── T-FE-03 Affichage responsive ──
const tailles = [['mobile', 375, 812, true], ['tablette', 768, 1024, true], ['ordinateur', 1440, 900, false]];
const resp = [];
for (const page of ['/', '/presentation', '/connexion']) for (const [nom, w, h, m] of tailles) {
  await taille(w, h, m); await aller(SITE + page);
  const d = await debordement(); const nomFichier = `responsive-${page === '/' ? 'accueil' : page.slice(1)}-${nom}-${w}px.png`;
  await capture(nomFichier); resp.push({ page, nom, w, d, nomFichier });
}
verif('T-FE-03', null, {
  commande: 'Chrome sans interface : /, /presentation, /connexion en 375×812 (mobile), 768×1024, 1440×900 ; mesure scrollWidth − innerWidth ; capture d\'écran',
  attendu: 'Aucun débordement horizontal (écart = 0 px) sur les 9 affichages ; captures générées',
  ok: resp.every(r => r.d <= 0), obtenu: resp.map(r => `${r.page} ${r.w}px : écart ${r.d} px`).join(' ; '),
  extrait: resp.map(r => r.nomFichier)
});

// ── T-FE-04 Changement de langue ──
await taille(1440, 900); await aller(SITE + '/');
const avantL = await ev('({lang: document.documentElement.lang, h1: document.querySelector("h1")?.innerText})');
const boutonsL = await ev('[...document.querySelectorAll(".langue-switch__btn")].map(b => b.innerText.trim())');
await ev('[...document.querySelectorAll(".langue-switch__btn")].find(b => /en/i.test(b.innerText))?.click(); true'); await pause(800);
const apresL = await ev('({lang: document.documentElement.lang, h1: document.querySelector("h1")?.innerText, stocke: Object.entries(localStorage).filter(([k]) => /lang/i.test(k))})');
await capture('langue-anglais-accueil.png');
await aller(SITE + '/'); const persiste = await ev('document.documentElement.lang');
await ev('[...document.querySelectorAll(".langue-switch__btn")].find(b => /fr/i.test(b.innerText))?.click(); true'); await pause(500);
verif('T-FE-04', null, {
  commande: 'Accueil : clic sur le bouton « EN » du sélecteur de langue, lecture de <html lang> et du titre, rechargement, retour « FR »',
  attendu: 'Langue passe à en, titre traduit, choix mémorisé après rechargement',
  ok: avantL.lang?.startsWith('fr') && apresL.lang?.startsWith('en') && apresL.h1 !== avantL.h1 && persiste?.startsWith('en'),
  obtenu: `boutons=${boutonsL.join('/')} ; avant lang=${avantL.lang}, titre « ${avantL.h1} » ; après lang=${apresL.lang}, titre « ${apresL.h1} » ; mémorisé=${JSON.stringify(apresL.stocke)} ; après rechargement lang=${persiste}`,
  extrait: ['langue-anglais-accueil.png']
});

// ── T-FE-05 Changement de thème ──
await aller(SITE + '/');
const t1 = await ev('document.documentElement.dataset.theme');
const lib = await ev('document.querySelector(".theme-toggle")?.getAttribute("aria-label")');
await ev('document.querySelector(".theme-toggle")?.click(); true'); await pause(500);
const t2 = await ev('({theme: document.documentElement.dataset.theme, fond: getComputedStyle(document.body).backgroundColor, stocke: localStorage.getItem("coccinelles_theme")})');
await capture('theme-sombre-accueil.png');
await aller(SITE + '/presentation'); const t3 = await ev('document.documentElement.dataset.theme');
await ev('document.querySelector(".theme-toggle")?.click(); true');
verif('T-FE-05', null, {
  commande: 'Accueil : clic sur le bouton de thème (.theme-toggle), lecture de data-theme et de la couleur de fond, navigation vers /presentation',
  attendu: 'light → dark, fond sombre, choix mémorisé (coccinelles_theme) et conservé sur une autre page',
  ok: t1 === 'light' && t2.theme === 'dark' && t2.stocke === 'dark' && t3 === 'dark',
  obtenu: `avant=${t1} ; bouton « ${lib} » ; après=${t2.theme}, fond=${t2.fond}, mémorisé=${t2.stocke} ; autre page=${t3}`, extrait: ['theme-sombre-accueil.png']
});

// ── T-FE-02 Validation des formulaires (créer un compte) ──
await aller(SITE + '/creer-un-compte', 3000);
await ev('document.querySelector("form.auth-form button[type=submit]")?.click(); true'); await pause(600);
const vide = await ev('[...document.querySelectorAll(".auth-form [class*=erreur], .auth-form [role=alert], .auth-form .champ-erreur")].map(e => e.innerText.trim()).filter(Boolean)');
await capture('formulaire-creer-compte-erreurs.png');
const requetes = evenements.filter(e => e.method === 'Network.requestWillBeSent' && /\/api\/auth\/register/.test(e.params.request.url)).length;
verif('T-FE-02', null, {
  commande: '/creer-un-compte : clic sur « Créer mon compte » avec tous les champs vides ; lecture des messages affichés ; comptage des requêtes /api/auth/register',
  attendu: 'Messages d\'erreur par champ affichés, AUCUNE requête envoyée à l\'API',
  ok: vide.length >= 2 && requetes === 0, obtenu: `${vide.length} message(s) : ${vide.slice(0, 6).join(' | ')} ; requêtes register envoyées=${requetes}`,
  extrait: ['formulaire-creer-compte-erreurs.png']
});

// ── T-PWA-01 Manifest ──
await aller(SITE + '/', 3000);
const mani = await ev(`(async () => { const l = document.querySelector('link[rel=manifest]')?.href; const m = await (await fetch(l)).json();
  const icones = await Promise.all(m.icons.map(i => new Promise(ok => { const im = new Image(); im.onload = () => ok({ src: i.src, attendu: i.sizes, reel: im.naturalWidth + 'x' + im.naturalHeight, purpose: i.purpose }); im.onerror = () => ok({ src: i.src, erreur: true }); im.src = i.src; })));
  return { lien: l, name: m.name, short_name: m.short_name, start_url: m.start_url, display: m.display, theme_color: m.theme_color, icones }; })()`);
verif('T-PWA-01', null, {
  commande: 'Page d\'accueil : lecture de <link rel="manifest">, téléchargement du manifest, chargement de chaque icône déclarée',
  attendu: 'Manifest lié ; name, short_name, start_url, display standalone ; icônes 192 et 512 (dont maskable) chargées à la taille annoncée',
  ok: !!mani.lien && mani.display === 'standalone' && mani.icones.length >= 3 && mani.icones.every(i => !i.erreur && i.attendu === i.reel) && mani.icones.some(i => i.purpose === 'maskable'),
  obtenu: `${mani.name} / ${mani.short_name} ; start_url=${mani.start_url} ; display=${mani.display} ; icônes=${mani.icones.map(i => `${i.src} ${i.reel}${i.erreur ? ' ERREUR' : ''} (${i.purpose})`).join(', ')}`, extrait: mani
});

// ── T-PWA-02 Service Worker ──
const sw = await ev(`(async () => { const r = await Promise.race([navigator.serviceWorker.ready, new Promise(ok => setTimeout(() => ok(null), 15000))]);
  if (!r) return { actif: false }; await new Promise(ok => setTimeout(ok, 1500));
  const noms = await caches.keys(); const contenu = {}; for (const c of noms) contenu[c] = (await (await caches.open(c)).keys()).length;
  return { actif: !!r.active, script: r.active?.scriptURL, scope: r.scope, controle: !!navigator.serviceWorker.controller, caches: contenu }; })()`);
verif('T-PWA-02', null, {
  commande: 'navigator.serviceWorker.ready, puis caches.keys() et nombre d\'entrées par cache',
  attendu: 'Service Worker /service-worker.js actif sur la portée / ; cache de pré-chargement Workbox rempli',
  ok: sw.actif && /service-worker\.js$/.test(sw.script || '') && Object.keys(sw.caches).some(c => /precache/.test(c) && sw.caches[c] > 0),
  obtenu: `actif=${sw.actif} ; script=${sw.script} ; scope=${sw.scope} ; caches=${JSON.stringify(sw.caches)}`, extrait: sw
});

// ── T-PWA-03 Fonctionnement hors ligne ──
await aller(SITE + '/presentation', 2500); // page contrôlée par le Service Worker
await cdp('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
const hl = [];
for (const p of ['/', '/presentation', '/horaires']) {
  let erreurNav = null; try { await cdp('Page.navigate', { url: SITE + p }); } catch (e) { erreurNav = e.message; }
  await pause(2500);
  hl.push({ p, erreurNav, texte: (await ev('document.body.innerText.length')), titre: await ev('document.title'), dino: await ev('!!document.querySelector("#main-frame-error, .neterror")') });
}
await capture('hors-ligne-horaires.png');
const apiHL = await ev(`fetch('http://localhost:3101/api/parametres/public').then(r => 'HTTP ' + r.status).catch(e => 'échec réseau : ' + e.message)`);
await cdp('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
verif('T-PWA-03', null, {
  commande: 'Network.emulateNetworkConditions {offline: true} puis navigation vers /, /presentation, /horaires ; appel à l\'API hors ligne',
  attendu: 'Les 3 pages s\'affichent depuis le cache (pas de page d\'erreur Chrome) ; l\'API échoue (aucune donnée servie depuis un cache)',
  ok: hl.every(x => !x.dino && x.texte > 50) && /échec réseau/.test(apiHL),
  obtenu: hl.map(x => `${x.p} : ${x.texte} caractères, page d'erreur=${x.dino}${x.erreurNav ? ', ' + x.erreurNav : ''}`).join(' ; ') + ` ; API hors ligne → ${apiHL}`, extrait: ['hors-ligne-horaires.png']
});

// ── T-PWA-04 Aucune donnée privée dans les caches (session parent fictive) ──
const s = (await connecter('parent.a@test.invalid')).session;
await aller(SITE + '/', 1500);
await ev(`localStorage.setItem('accessToken', ${JSON.stringify(s.accessToken)}); localStorage.setItem('refreshToken', ${JSON.stringify(s.refreshToken)}); true`);
const visites = ['/parent/tableau-de-bord', '/parent/mes-enfants', `/parent/suivi/${etat.ids.idA1}`, '/parent/messagerie', '/parent/galerie', '/parent/mon-profil'];
for (const p of visites) await aller(SITE + p, 3000);
await capture('espace-parent-fictif-profil.png');
const appelsApi = evenements.filter(e => e.method === 'Network.requestWillBeSent' && e.params.request.url.startsWith('http://localhost:3101/api')).length;
const contenu = await ev(`(async () => { const t = []; for (const c of await caches.keys()) for (const r of await (await caches.open(c)).keys()) t.push(c + ' ' + r.url); return t; })()`);
const prives = contenu.filter(u => /\/api\/|\/uploads\/|:3101|accessToken|stockage/.test(u));
await ev('localStorage.clear(); true');
verif('T-PWA-04', null, {
  commande: `Session parent fictive injectée ; visite de ${visites.join(', ')} ; inventaire de toutes les entrées de CacheStorage`,
  attendu: 'Appels API effectués pendant la visite, mais AUCUNE entrée de cache contenant /api, /uploads, l\'adresse de l\'API ou un jeton',
  ok: appelsApi > 0 && prives.length === 0 && contenu.length > 0,
  obtenu: `appels API pendant la visite=${appelsApi} ; entrées en cache=${contenu.length} ; entrées privées=${prives.length} ; exemples : ${contenu.slice(0, 3).map(u => u.split(' ')[1].replace(SITE, '')).join(', ')}`,
  extrait: { entrees_privees: prives, total: contenu.length }
});

ws.close(); chrome.kill();
await pause(1000); fs.rmSync(profil, { recursive: true, force: true });
console.log('Phase 6 terminée');

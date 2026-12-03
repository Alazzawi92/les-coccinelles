// Test local de la mise à jour de la PWA : build A servi, puis build B (même code, autre empreinte)
// Aucun service de production, aucun fichier du projet modifié.
import http from 'http';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
const require = createRequire('D:/projets/lescoccinelles/code/frontend-web/package.json');
const WebSocket = require('ws');
const ICI = path.dirname(fileURLToPath(import.meta.url));
const BUILD_A = path.resolve(ICI, '../dp07/build') + path.sep, BUILD_B = path.resolve(ICI, 'build-b') + path.sep;
const CAPTURES = 'D:/projets/lescoccinelles/code/coccinelles-docs/DP-09-DEVOPS/captures/';
fs.mkdirSync(CAPTURES, { recursive: true });
let racine = BUILD_A;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.webp': 'image/webp', '.pdf': 'application/pdf' };
const serveur = http.createServer((req, res) => {
  let f = path.join(racine, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!f.startsWith(racine) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(racine, 'index.html');
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  fs.createReadStream(f).pipe(res);
}).listen(3106, '127.0.0.1');
const pause = (ms) => new Promise(r => setTimeout(r, ms));
const profil = path.join(ICI, 'chrome-profil'); fs.rmSync(profil, { recursive: true, force: true });
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--remote-debugging-port=9334', `--user-data-dir=${profil}`, '--no-first-run', '--window-size=1280,800', 'about:blank'], { stdio: 'ignore' });
let cible; for (let i = 0; i < 40 && !cible; i++) { await pause(250); try { cible = await (await fetch('http://127.0.0.1:9334/json/new?about:blank', { method: 'PUT' })).json(); } catch { } }
const ws = new WebSocket(cible.webSocketDebuggerUrl, { perMessageDeflate: false }); await new Promise(r => ws.on('open', r));
let n = 0; const att = new Map(); ws.on('message', m => { const d = JSON.parse(m); if (d.id && att.has(d.id)) { att.get(d.id)(d); att.delete(d.id); } });
const cdp = (method, params = {}) => new Promise((ok, ko) => { const id = ++n; att.set(id, d => d.error ? ko(new Error(d.error.message)) : ok(d.result)); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (e) => { const r = await cdp('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
const capture = async (nom) => fs.writeFileSync(CAPTURES + nom, Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
const etatCache = `(async () => { const c = {}; for (const k of await caches.keys()) c[k] = (await (await caches.open(k)).keys()).map(r => r.url.replace(location.origin, '')).filter(u => /main\\.|index\\.html/.test(u)); return c; })()`;
await cdp('Page.enable'); await cdp('Runtime.enable');
const R = { date: new Date().toISOString() };

// 1. Première visite sur la version A : installation du Service Worker
await cdp('Page.navigate', { url: 'http://localhost:3106/' }); await pause(4000);
R.a_sw = await ev(`navigator.serviceWorker.ready.then(r => ({ actif: !!r.active, controle: !!navigator.serviceWorker.controller }))`);
await cdp('Page.reload'); await pause(3000); // page désormais contrôlée par le SW
R.a_controle = await ev('!!navigator.serviceWorker.controller');
R.a_script = await ev(`[...document.scripts].map(s => s.src).find(s => /main\\./.test(s)).replace(location.origin, '')`);
R.a_cache = await ev(etatCache);
R.a_version = await ev(`(document.body.innerText.match(/v\\d+\\.\\d+\\.\\d+/) || [])[0]`);
R.a_bandeau = await ev('!!document.querySelector(".bandeau-maj")');

// 2. Publication de la version B, puis vérification des mises à jour (même déclencheur que le retour sur l'onglet)
racine = BUILD_B;
await ev(`navigator.serviceWorker.getRegistration().then(r => r.update()).then(() => true)`);
let bandeau = false; for (let i = 0; i < 30 && !bandeau; i++) { await pause(500); bandeau = await ev('!!document.querySelector(".bandeau-maj")'); }
R.b_bandeau = bandeau;
R.b_texte = await ev(`document.querySelector(".bandeau-maj")?.innerText.replace(/\\s+/g, ' ').trim()`);
R.b_attente = await ev(`navigator.serviceWorker.getRegistration().then(r => ({ waiting: !!r.waiting, active: !!r.active }))`);
R.b_script_avant_clic = await ev(`[...document.scripts].map(s => s.src).find(s => /main\\./.test(s)).replace(location.origin, '')`);
await capture('pwa-bandeau-nouvelle-version.png');

// 3. Clic sur « Mettre à jour » : activation (SKIP_WAITING) puis rechargement
await ev(`[...document.querySelectorAll(".bandeau-maj button")].pop().click(); true`);
await pause(5000);
R.c_script = await ev(`[...document.scripts].map(s => s.src).find(s => /main\\./.test(s)).replace(location.origin, '')`);
R.c_bandeau = await ev('!!document.querySelector(".bandeau-maj")');
R.c_cache = await ev(etatCache);
R.c_sw = await ev(`navigator.serviceWorker.getRegistration().then(r => ({ waiting: !!r.waiting, active: !!r.active }))`);
await capture('pwa-apres-mise-a-jour.png');

fs.writeFileSync(path.join(ICI, 'resultat-maj-pwa.json'), JSON.stringify(R, null, 2));
console.log(JSON.stringify(R, null, 2));
ws.close(); chrome.kill(); serveur.close(); await pause(800); fs.rmSync(profil, { recursive: true, force: true });

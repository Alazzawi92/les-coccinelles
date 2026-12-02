// Serveur statique de TEST pour le scan passif ZAP : sert le build de production (dans un conteneur
// du réseau dp10-net) en appliquant les en-têtes déclarés dans frontend-web/vercel.json,
// pour reproduire la configuration de Vercel sans toucher à la production.
import http from 'http';
import fs from 'fs';
import path from 'path';
const RACINE = '/build/';
const VERCEL = JSON.parse(fs.readFileSync('/vercel.json', 'utf8'));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.pdf': 'application/pdf', '.ico': 'image/x-icon', '.webp': 'image/webp' };
// Motif Vercel « /(.*) » ou chemin exact
const correspond = (source, p) => source === '/(.*)' || source === p;
http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let f = path.join(RACINE, p);
  if (!f.startsWith(RACINE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(RACINE, 'index.html'); // Réécriture SPA (vercel.json)
  const entetes = { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' };
  for (const regle of VERCEL.headers) if (correspond(regle.source, p)) for (const h of regle.headers) entetes[h.key] = h.value;
  res.writeHead(200, entetes);
  fs.createReadStream(f).pipe(res);
}).listen(3105, '0.0.0.0', () => console.log('site de test (en-têtes vercel.json) sur :3105'));

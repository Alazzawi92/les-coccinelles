// Serveur statique de TEST (port 3105) pour le build de production — repli SPA sur index.html
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const RACINE = path.resolve(fileURLToPath(new URL('./build/', import.meta.url))) + path.sep;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.pdf': 'application/pdf', '.ico': 'image/x-icon', '.webp': 'image/webp' };
http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let f = path.join(RACINE, p);
  if (!f.startsWith(RACINE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(RACINE, 'index.html');
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': f.endsWith('service-worker.js') ? 'no-cache' : 'public, max-age=0' });
  fs.createReadStream(f).pipe(res);
}).listen(3105, '127.0.0.1', () => console.log('serveur de test sur http://localhost:3105'));

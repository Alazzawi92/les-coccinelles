// Phase 9 (DP-10) — T-SEC-14 : scan OWASP ZAP PASSIF (baseline) sur les conteneurs de test LOCAUX.
// Aucune requête vers la production. Cibles : site de test (en-têtes de vercel.json) et API dp10-api.
import fs from 'fs';
import { execFileSync } from 'child_process';
import { verif, DIR } from './lib.mjs';
const Z = DIR + 'zap/';
fs.mkdirSync(Z, { recursive: true });
const env = { ...process.env, MSYS_NO_PATHCONV: '1' };
const docker = (args) => { try { return execFileSync('docker', args, { encoding: 'utf8', env, stdio: ['ignore', 'pipe', 'pipe'], timeout: 900000 }); } catch (e) { return String(e.stdout || '') + String(e.stderr || ''); } };

// Site de test : build de production + en-têtes de frontend-web/vercel.json
docker(['rm', '-f', 'dp10-site']);
docker(['run', '-d', '--rm', '--name', 'dp10-site', '--network', 'dp10-net', '-v', `${DIR}build:/build:ro`, '-v', `${DIR}serveur-zap.mjs:/s.mjs:ro`,
  '-v', 'D:/projets/lescoccinelles/code/frontend-web/vercel.json:/vercel.json:ro', 'node:20-alpine', 'node', '/s.mjs']);
await new Promise(ok => setTimeout(ok, 3000));

for (const [nom, cible] of [['site', 'http://dp10-site:3105'], ['api', 'http://dp10-api:3001/api/parametres/public']]) {
  const sortie = docker(['run', '--rm', '--network', 'dp10-net', '-v', `${Z}:/zap/wrk:rw`, 'ghcr.io/zaproxy/zaproxy:stable',
    'zap-baseline.py', '-t', cible, '-m', '2', '-I', '-J', `zap-${nom}.json`, '-r', `zap-${nom}.html`]);
  fs.writeFileSync(Z + `zap-${nom}.log`, sortie);
  const j = JSON.parse(fs.readFileSync(Z + `zap-${nom}.json`, 'utf8'));
  const alertes = j.site.flatMap(s => s.alerts);
  const parRisque = (r) => alertes.filter(a => a.riskdesc.startsWith(r));
  verif('T-SEC-14', nom, {
    commande: `zap-baseline.py -t ${cible} -m 2 -I (scan PASSIF, conteneur ZAP sur le réseau isolé dp10-net)`,
    attendu: 'Aucune alerte de risque élevé (High) ; chaque alerte analysée dans AUDIT-SECURITE-AVANT-APRES.md',
    ok: parRisque('High').length === 0,
    obtenu: `High=${parRisque('High').length} ; Medium=${parRisque('Medium').length} ; Low=${parRisque('Low').length} ; Info=${parRisque('Informational').length} ; ` +
      alertes.map(a => `${a.pluginid} ${a.alert} (${a.riskdesc.split(' ')[0]})`).join(' | ')
  });
}
docker(['stop', 'dp10-site']);
console.log('Phase 9 terminée');

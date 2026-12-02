// Phase 10 (DP-10) — T-NR-18 : l'image Docker du backend, construite depuis le VRAI contexte
// backend/ (qui contient un .env), ne doit contenir ni .env, ni uploads/, ni stockage/.
import fs from 'fs';
import { execFileSync } from 'child_process';
import { verif, DIR } from './lib.mjs';
const run = (args) => execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 900000 }).trim();
const envLocal = fs.existsSync('D:/projets/lescoccinelles/code/backend/.env');
const id = run(['build', '-q', '-t', 'dp10-verif-dockerignore', 'D:/projets/lescoccinelles/code/backend']);
const contenu = run(['run', '--rm', 'dp10-verif-dockerignore', 'sh', '-c', 'ls -a /app']).split('\n');
const versions = run(['run', '--rm', 'dp10-verif-dockerignore', 'node', '-e', "console.log(require('nodemailer/package.json').version, require('sharp').versions.sharp, process.version)"]);
const interdits = contenu.filter(f => /^\.env/.test(f) || ['uploads', 'stockage'].includes(f));
fs.writeFileSync(DIR + 'journaux/image-backend.log', `image ${id}\n.env présent dans backend/ : ${envLocal}\ncontenu de /app :\n${contenu.join('\n')}\nversions : ${versions}\n`);
verif('T-NR-18', 'dockerignore', {
  commande: 'docker build -t dp10-verif-dockerignore backend/ ; docker run --rm dp10-verif-dockerignore ls -a /app',
  attendu: '.env présent dans backend/ mais ABSENT de l\'image ; ni uploads/ ni stockage/ ; nodemailer 10 et sharp 0.35 chargés',
  ok: envLocal && interdits.length === 0 && /^10\.\d+\.\d+ 0\.35\.\d+/.test(versions),
  obtenu: `.env dans backend/=${envLocal} ; éléments interdits dans /app=${interdits.join(',') || 'aucun'} ; versions [nodemailer sharp node]=${versions}`
});
console.log('Phase 10 terminée');

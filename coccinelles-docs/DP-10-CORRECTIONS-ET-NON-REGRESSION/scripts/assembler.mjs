// Assemble TESTS-NON-REGRESSION.md et PREUVES-TECHNIQUES.md à partir des sorties réelles,
// puis copie journaux et scripts dans le dossier DP-10 (secrets exclus et masqués).
import fs from 'fs';
import { execFileSync } from 'child_process';
import { DIR, MDP, masquer } from './lib.mjs';
const DEPOT = 'D:/projets/lescoccinelles/code/';
const OUT = DEPOT + 'coccinelles-docs/DP-10-CORRECTIONS-ET-NON-REGRESSION/';
const J = DIR + 'journaux/';
const git = (...a) => execFileSync('git', ['-C', DEPOT, ...a], { encoding: 'utf8' }).trim();
const nettoyer = (s) => String(s).replace(/\/c\/Users\/[^/ ]+\/AppData\/Local\/Temp\/claude\/[^/ ]+\/[^/ ]+\/scratchpad\/dp10/g, '<dossier-de-test>').split(MDP).join('<mot de passe fictif>')
  .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, '<JWT masqué>').replace(/sig=[a-f0-9]+/g, 'sig=<masquée>')
  .replace(/\$2[aby]\$\d+\$[./\w]{53}/g, '<hash masqué>')
  .replace(/C:\/Users\/[^/\s]+\/AppData\/Local\/Temp\/[^\s'"]*?\/dp10\//g, '<dossier de test>/')
  .replace(/C:\\Users\\[^\\\s]+\\AppData\\Local\\Temp\\[^\s'"]*?\\dp10\\/g, '<dossier de test>\\');
const stats = JSON.parse(fs.readFileSync(DIR + 'stats-dp10.json', 'utf8'));
const lire = (f) => fs.readFileSync(f, 'utf8');
const extrait = (f, debut, fin) => { const l = lire(f).split('\n'); return l.slice(debut, fin).join('\n'); };

// ── TESTS-NON-REGRESSION.md ──
let t = lire(DIR + 'modele-tests.md')
  .replaceAll('{{PREMIERE}}', stats.premiere.split(' ')[1]).replaceAll('{{DERNIERE}}', stats.derniere.split(' ')[1])
  .replace('{{TABLEAU55}}', `**Bilan : ${stats.prevus} cas prévus, ${stats.executes} exécutés, ${stats.ok} OK, ${stats.ko} KO, ${stats.nonExecutes} non exécutés ; taux de réussite ${stats.taux} % des cas exécutés (${stats.verifsOk} vérifications élémentaires OK sur ${stats.verifs}).**\n\n` + lire(DIR + 'tableau-55-cas.md'))
  .replace('{{TABLEAUNOUVEAUX}}', `**Bilan : ${stats.nouveaux} nouveaux tests, ${stats.nouveauxOk} OK ; ${stats.sousNouveauxOk} sous-tests OK sur ${stats.sousNouveaux}.**\n\n` + lire(DIR + 'tableau-nouveaux.md'))
  .replace('{{DETAIL}}', lire(DIR + 'detail-resultats.md'));
fs.writeFileSync(OUT + 'TESTS-NON-REGRESSION.md', nettoyer(t));

// ── PREUVES-TECHNIQUES.md ──
const lignesCode = [
  ['AN-01', 'database/schema.sql', /type        ENUM\(/, 10], ['AN-02', 'database/migrations/011_integrite_donnees_equipe.sql', /── 1\. suivi_quotidien/, 9],
  ['AN-02', 'backend/src/controllers/userController.js', /const historiqueEquipe/, 0], ['AN-03', 'backend/src/controllers/inscriptionController.js', /sequelize\.transaction\(async \(t\) => \{\n?/, 0],
  ['AN-03', 'backend/src/validators/inscription.validator.js', /const reglesPieces/, 0], ['AN-04', 'backend/src/controllers/messageController.js', /const envoyer = async/, 0],
  ['AN-04', 'backend/src/routes/message.routes.js', /const reglesEnvoi/, 0], ['AN-05', 'backend/src/routes/absence.routes.js', /const reglesModification/, 0],
  ['AN-05', 'backend/src/controllers/absenceController.js', /if \(fin < debut\)/, 0], ['AN-06', 'backend/src/validators/inscription.validator.js', /const reglesStatut/, 0],
  ['AN-08', 'backend/src/routes/absence.routes.js', /const reglesValidation/, 0], ['AN-10', 'backend/src/utils/champsAutorises.js', /const choisirChamps/, 0],
  ['AN-11', 'backend/src/middlewares/auth.middleware.js', /code:    'JETON_INVALIDE'/, 0], ['AN-11', 'frontend-web/src/services/api.js', /const jetonExpire/, 0],
  ['AN-13', 'backend/src/utils/fichiersRecus.js', /const supprimerFichiersRecus/, 0], ['AN-14', 'backend/server.js', /ROUTE INCONNUE/, 0],
  ['A4', 'backend/scripts/migrer.js', /const main = async/, 0]
].map(([an, f, re]) => { const l = lire(DEPOT + f).split(/\r?\n/); const i = l.findIndex(x => re.test(x)); return `| ${an} | \`${f}\` : ${i + 1} |`; }).join('\n');
const repro = JSON.parse(lire(DIR + 'reproduction.json')).map(r => `${r.statut}  ${r.id} — attendu : ${r.attendu} ; obtenu : ${r.obtenu}`).join('\n');
const campagne = lire(J + 'campagne.log').split('\n').filter(l => /^(OK|KO|=====)/.test(l)).map(l => l.length > 260 ? l.slice(0, 260) + '…' : l).join('\n');
const build = lire(J + 'build-production.log').split('\n').filter(l => /Compiled|File sizes|kB|code retour/.test(l)).slice(0, 12).join('\n');
const aud = ['backend', 'frontend-web'].map(d => { const v = JSON.parse(lire(J + `npm-audit-${d}-apres.json`)).metadata.vulnerabilities; const a = JSON.parse(lire(J + `npm-audit-${d}-avant.json`)).metadata.vulnerabilities; return `${d.padEnd(13)} avant : ${JSON.stringify(a)}\n${''.padEnd(13)} après : ${JSON.stringify(v)}`; }).join('\n');
const zap = ['site', 'api'].map(n => lire(DIR + `zap/zap-${n}.log`).split('\n').filter(l => /^(WARN-NEW|FAIL-NEW|FAIL-INPROG)/.test(l)).map(l => `[${n}] ${l}`).join('\n')).join('\n');
const caps = fs.readdirSync(OUT + 'captures').filter(f => f.endsWith('.png')).map(f => `- \`captures/${f}\``).join('\n');
let p = lire(DIR + 'modele-preuves.md')
  .replace('{{GIT}}', `$ git branch --show-current\n${git('branch', '--show-current')}\n$ git log --oneline -1\n${git('log', '--oneline', '-1')}\n$ git status --short (fichiers suivis)\n${git('status', '--short', '--untracked-files=no')}`)
  .replace('{{DIFFSTAT}}', git('diff', '--stat') + '\n\nNouveaux fichiers :\n' + git('status', '--short').split('\n').filter(l => l.startsWith('??') && !/DP-0[3-9]|\.claude/.test(l)).join('\n'))
  .replace('{{LIGNES}}', lignesCode).replace('{{REPRO}}', repro)
  .replace('{{SQLMYSQL}}', extrait(J + 'sql-installation-mysql-8-0.log', 0, 26))
  .replace('{{SQLMARIA}}', extrait(J + 'sql-installation-mariadb-11-4.log', 0, 14))
  .replace('{{MIGR}}', lire(J + 'sql-migration-mariadb-11-4.log').split('\n').filter(l => !/^\d{3}_.*(à appliquer|terminee|enregistrée)/.test(l)).slice(0, 70).join('\n'))
  .replace('{{CAMPAGNE}}', campagne).replace('{{BUILD}}', build).replace('{{AUDIT}}', aud).replace('{{ZAP}}', zap)
  .replace('{{DOCKER}}', lire(J + 'image-backend.log').replace(/sha256:[a-f0-9]{64}/, m => m.slice(0, 19) + '…'))
  .replace('{{CAPTURES}}', caps);
fs.writeFileSync(OUT + 'PREUVES-TECHNIQUES.md', nettoyer(p));

// ── Copie des journaux et des scripts (secrets exclus) ──
fs.mkdirSync(OUT + 'journaux/zap', { recursive: true }); fs.mkdirSync(OUT + 'scripts', { recursive: true });
for (const f of fs.readdirSync(J)) if (/\.(log|json|txt)$/.test(f)) fs.writeFileSync(OUT + 'journaux/' + f, nettoyer(lire(J + f)));
for (const f of ['resultats.json', 'reproduction.json', 'stats-dp10.json']) fs.writeFileSync(OUT + 'journaux/' + f, nettoyer(lire(DIR + f)));
for (const f of fs.readdirSync(DIR + 'zap')) if (/\.(json|html|log)$/.test(f)) fs.writeFileSync(OUT + 'journaux/zap/' + f, nettoyer(lire(DIR + 'zap/' + f)));
for (const f of fs.readdirSync(DIR)) if (/\.(mjs|sh|js)$/.test(f) && f !== 'generer.mjs') fs.writeFileSync(OUT + 'scripts/' + f, nettoyer(lire(DIR + f)));
console.log('assemblé');

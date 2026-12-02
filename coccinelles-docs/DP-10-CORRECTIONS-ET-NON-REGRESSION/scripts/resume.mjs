// Synthèse DP-10 : tableaux Markdown générés à partir de resultats.json (aucune saisie manuelle)
import fs from 'fs';
import { CAS } from './cas.mjs';
import { DIR, MDP } from './lib.mjs';
const R = JSON.parse(fs.readFileSync(DIR + 'resultats.json', 'utf8'));
const HIST = JSON.parse(fs.readFileSync('D:/projets/lescoccinelles/code/coccinelles-docs/DP-07-TESTS/journaux/resultats.json', 'utf8'));
const ALIAS = { 'T-BD-TX-02': 'T-BD-09' };                         // Identifiant du script phase1 → identifiant du plan
R.forEach(x => { if (ALIAS[x.id]) x.id = ALIAS[x.id]; });
const esc = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ').split(MDP).join('<mot de passe fictif>');
const local = (iso) => new Date(iso).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
const statutDe = (liste) => liste.length === 0 ? null : (liste.some(x => x.statut === 'KO') ? 'KO' : 'OK');

// Statut historique (DP-07) d'un cas
const NON_EXEC_DP07 = ['T-AUTH-11', 'T-SEC-13', 'T-SEC-14', 'T-PWA-05'];
const histo = (id) => {
  if (NON_EXEC_DP07.includes(id)) return 'NON EXÉCUTÉ';
  if (id === 'T-BD-05') return 'KO (repris de DP-06)';
  return statutDe(HIST.filter(x => x.id === id)) || '—';
};

const lignes = CAS.map(([id, fonc, obj]) => {
  const sous = R.filter(x => x.id === id);
  let statut = statutDe(sous);
  if (!statut) statut = id === 'T-SEC-14' && fs.existsSync(DIR + 'zap/zap-api.json') ? 'EXÉCUTÉ (hors script, § ZAP)' : 'NON EXÉCUTÉ';
  return { id, fonc, obj, avant: histo(id), statut, sous };
});
const nouveaux = [...new Set(R.filter(x => x.id.startsWith('T-NR-')).map(x => x.id))].sort((a, b) => Number(a.slice(5)) - Number(b.slice(5)))
  .map(id => ({ id, sous: R.filter(x => x.id === id), statut: statutDe(R.filter(x => x.id === id)) }));

// Statistiques (cas « exécutés » = au moins une vérification enregistrée par un script)
const exec = lignes.filter(l => l.statut === 'OK' || l.statut === 'KO');
const ok = exec.filter(l => l.statut === 'OK').length, ko = exec.filter(l => l.statut === 'KO').length;
const stats = {
  prevus: lignes.length, executes: exec.length, ok, ko, nonExecutes: lignes.length - exec.length,
  taux: (100 * ok / exec.length).toFixed(1).replace('.', ','),
  verifs: R.filter(x => !x.id.startsWith('T-NR-')).length, verifsOk: R.filter(x => !x.id.startsWith('T-NR-') && x.statut === 'OK').length,
  nouveaux: nouveaux.length, nouveauxOk: nouveaux.filter(n => n.statut === 'OK').length,
  sousNouveaux: R.filter(x => x.id.startsWith('T-NR-')).length, sousNouveauxOk: R.filter(x => x.id.startsWith('T-NR-') && x.statut === 'OK').length,
  premiere: local(R.map(x => x.date).sort()[0]), derniere: local(R.map(x => x.date).sort().pop())
};
fs.writeFileSync(DIR + 'stats-dp10.json', JSON.stringify(stats, null, 2));

let md = `| ID | Fonctionnalité | Objectif | 26/11 (DP-07) | 27/11 (DP-10) | Vérifications |\n|---|---|---|---|---|---|\n`;
for (const l of lignes) md += `| ${l.id} | ${esc(l.fonc)} | ${esc(l.obj)} | ${l.avant} | **${l.statut}** | ${l.sous.length} |\n`;
let det = '';
for (const l of [...lignes, ...nouveaux]) {
  if (!l.sous.length) continue;
  det += `\n#### ${l.id}${l.obj ? ' — ' + esc(l.obj) : ''}\n\n| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |\n|---|---|---|---|---|---|---|\n`;
  for (const s of l.sous) det += `| ${s.sous || '—'} | ${esc(s.commande)} | ${esc(s.attendu)} | ${esc(s.obtenu)} | ${esc(s.http ?? '—')} | **${s.statut}** | ${local(s.date)} |\n`;
}
let mdNouveaux = `| ID | Sous-tests | OK | Statut |\n|---|---|---|---|\n`;
for (const n of nouveaux) mdNouveaux += `| ${n.id} | ${n.sous.length} | ${n.sous.filter(x => x.statut === 'OK').length} | **${n.statut}** |\n`;
fs.writeFileSync(DIR + 'tableau-55-cas.md', md);
fs.writeFileSync(DIR + 'tableau-nouveaux.md', mdNouveaux);
fs.writeFileSync(DIR + 'detail-resultats.md', det);
console.log(JSON.stringify(stats, null, 2));

// Génère PLAN-DE-TESTS.md, RESULTATS-TESTS.md et le dossier journaux/ à partir des résultats enregistrés
import fs from 'fs';
import { CAS } from './cas.mjs';
import { masquer, DIR, MDP } from './lib.mjs';
const OUT = 'D:/projets/lescoccinelles/code/coccinelles-docs/DP-07-TESTS/';
fs.mkdirSync(OUT + 'journaux', { recursive: true });
const R = JSON.parse(fs.readFileSync(DIR + 'resultats.json', 'utf8'));
// Dates réelles : build = horodatage du service-worker généré
const t = (id) => R.find(x => x.id === id);
t('T-FE-01').date = fs.statSync(DIR + 'build/service-worker.js').mtime.toISOString();
const local = (iso) => new Date(iso).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
const esc = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
const ENV = 'Local isolé dp07 (Windows 11, Docker) — API Node 20 (image code-backend, code monté en lecture seule) + MySQL 8.0.46 sur tmpfs (base dp07_test) + Mailpit ; navigateur Chrome sans interface ; commit e67fb63';

// ── Agrégation par cas ──
const lignes = CAS.map(c => {
  const [id, fonc, obj, type, prio, pre, data, etapes, attendu, mode, statutFixe, note] = c;
  const sous = R.filter(x => x.id === id);
  let statut, obtenu, http, date, preuve;
  if (mode === 'non') { statut = statutFixe; obtenu = note; http = '—'; date = '—'; preuve = '—'; }
  else if (mode === 'repris') { statut = statutFixe; obtenu = note; http = '—'; date = '26/11/2026 (campagne DP-06)'; preuve = 'DP-06-BASE-DE-DONNEES/VERIFICATION.md, V4'; }
  else {
    statut = sous.length === 0 ? 'NON EXÉCUTÉ' : (sous.some(x => x.statut === 'KO') ? 'KO' : 'OK');
    obtenu = sous.map(x => (x.sous ? `[${x.sous}] ` : '') + x.obtenu).join(' ⏵ ');
    http = [...new Set(sous.map(x => x.http).filter(Boolean))].join(' / ') || '—';
    date = sous.length ? local(sous[0].date) : '—';
    const caps = sous.flatMap(x => { try { const e = JSON.parse(x.extrait); return Array.isArray(e) ? e.filter(v => /\.png$/.test(v)) : []; } catch { return []; } });
    preuve = `RESULTATS-TESTS.md § ${id}` + (caps.length ? ' ; captures/' + caps.join(', captures/') : '');
  }
  return { id, fonc, obj, type, prio, pre, data, etapes, attendu, statut, obtenu, http, date, preuve, mode, sous };
});

// ── Statistiques ──
const prevus = lignes.length;
const execNow = lignes.filter(l => l.mode !== 'non' && l.mode !== 'repris');
const ok = execNow.filter(l => l.statut === 'OK').length, ko = execNow.filter(l => l.statut === 'KO').length;
const repris = lignes.filter(l => l.mode === 'repris');
const nonExec = lignes.filter(l => l.mode === 'non');
const sousOk = R.filter(x => x.statut === 'OK').length, sousKo = R.filter(x => x.statut === 'KO').length;
const stats = { prevus, exec: execNow.length, ok, ko, repris: repris.length, nonExec: nonExec.length, taux: (100 * ok / execNow.length).toFixed(1).replace('.', ','), sous: R.length, sousOk, sousKo, tauxSous: (100 * sousOk / R.length).toFixed(1).replace('.', ',') };
fs.writeFileSync(DIR + 'stats.json', JSON.stringify(stats, null, 2));

// ── PLAN-DE-TESTS.md ──
let p = `# Plan de tests — Les Coccinelles

**Commit testé :** \`e67fb63\` · **Date d'exécution :** 26/11/2026 · **Environnement :** ${ENV}

> Ce plan contient **${prevus} cas de test**. Chaque cas indique son résultat **réellement obtenu**,
> copié depuis le journal de la campagne (\`journaux/resultats.json\`). Le détail de chaque
> vérification, avec la commande, le code HTTP et un extrait anonymisé, figure dans
> \`RESULTATS-TESTS.md\`.
>
> Statuts : **OK** = conforme à l'attendu ; **KO** = écart constaté (voir \`RAPPORT-ANOMALIES.md\`) ;
> **NON EXÉCUTÉ** = non réalisable dans l'environnement isolé ; **BLOQUÉ** = empêché par un
> prérequis. Un cas regroupant plusieurs vérifications est KO dès qu'une seule l'est.

## Vue d'ensemble

| ID | Fonctionnalité | Objectif | Type | Priorité | Statut |
|---|---|---|---|---|---|
${lignes.map(l => `| [${l.id}](#${l.id.toLowerCase()}) | ${esc(l.fonc)} | ${esc(l.obj)} | ${l.type} | ${l.prio} | **${l.statut}** |`).join('\n')}

**Bilan :** ${prevus} cas prévus · ${stats.exec} exécutés dans cette campagne (${ok} OK, ${ko} KO) · ${stats.repris} résultat repris d'une campagne documentée · ${stats.nonExec} non exécutés.

---

## Fiches détaillées
`;
for (const l of lignes) p += `
### ${l.id}

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | ${esc(l.fonc)} |
| **Objectif** | ${esc(l.obj)} |
| **Type de test** | ${l.type} |
| **Priorité** | ${l.prio} |
| **Préconditions** | ${esc(l.pre)} |
| **Jeu de données fictif** | ${esc(l.data)} |
| **Étapes d'exécution** | ${esc(l.etapes)} |
| **Résultat attendu** | ${esc(l.attendu)} |
| **Résultat réellement obtenu** | ${esc(l.obtenu)} |
| **Code HTTP** | ${esc(l.http)} |
| **Date d'exécution** | ${l.date} |
| **Statut** | **${l.statut}** |
| **Référence de la preuve** | ${esc(l.preuve)} |
`;
fs.writeFileSync(OUT + 'PLAN-DE-TESTS.md', p);

// ── RESULTATS-TESTS.md (détail) ──
let r = `# Résultats des tests — Les Coccinelles

**Commit testé :** \`e67fb63\` · **Date :** 26/11/2026, de ${local(R.map(x => x.date).sort()[0]).slice(11)} à ${local(R.map(x => x.date).sort().pop()).slice(11)} (heure de Paris)
**Environnement :** ${ENV}

## 1. Synthèse

| Indicateur | Cas de test | Vérifications élémentaires |
|---|---|---|
| Prévus | **${prevus}** | — |
| Exécutés dans cette campagne | **${stats.exec}** | **${stats.sous}** |
| Réussis (OK) | **${ok}** | ${sousOk} |
| Échoués (KO) | **${ko}** | ${sousKo} |
| Résultat repris d'une campagne documentée | ${stats.repris} (KO) | — |
| Non exécutés ou bloqués | **${stats.nonExec}** | — |
| **Taux de réussite (sur les seuls tests exécutés)** | **${stats.taux} %** (${ok} / ${stats.exec}) | ${stats.tauxSous} % (${sousOk} / ${stats.sous}) |

Un **cas de test** (ex. T-SEC-04) peut regrouper plusieurs **vérifications élémentaires**
(ex. sans signature, signature modifiée, lien expiré). Le taux est calculé **uniquement** sur
les tests exécutés : les cas non exécutés et le résultat repris en sont exclus.

**Cas KO de cette campagne :** ${execNow.filter(l => l.statut === 'KO').map(l => l.id).join(', ')}. Chacun correspond à une anomalie du \`RAPPORT-ANOMALIES.md\`.

## 2. Conditions d'exécution

- **Isolation :** réseau Docker dédié \`dp07-net\` ; base MySQL dans un conteneur jetable dont les
  données sont en mémoire (\`--tmpfs\`, aucun volume créé) ; structure chargée depuis
  \`DP-06-BASE-DE-DONNEES/MPD.sql\`, car \`schema.sql\` ne s'exécute pas (T-BD-04). Les bases
  existantes (Docker local \`code_mysql_data\`, AlwaysData) n'ont **jamais** été contactées.
- **API :** le code du commit \`e67fb63\` est monté **en lecture seule**. Le fichier
  \`backend/.env\` est **masqué par un fichier vide** : aucun secret réel n'est chargé. Les
  secrets JWT de test ont été générés aléatoirement pour la campagne et n'ont jamais été
  affichés. \`NODE_ENV=development\` (Turnstile désactivé), \`FRONTEND_URL=http://localhost:3105\`.
- **Emails :** serveur SMTP de test **Mailpit**, qui capte les messages sans jamais les
  envoyer. 18 emails captés, tous adressés à des adresses \`@test.invalid\`, domaine réservé
  qui ne peut recevoir aucun email réel.
- **Comptes fictifs :** \`super@\`, \`admin@\`, \`admin2@\`, \`parent.a@\` … \`parent.f@test.invalid\`,
  enfants « EnfantA1 / A2 / B Fictif ». Le mot de passe fictif commun n'est reproduit nulle part.
- **Limitation de débit :** l'API de test a été redémarrée entre les phases (\`docker restart
  dp07-api\`) pour remettre à zéro le compteur en mémoire (10 connexions / 15 min).
- **Fin de campagne :** conteneurs, réseau et image Mailpit supprimés ; les conteneurs et le
  volume du projet n'ont pas été modifiés.
- **Scripts :** \`scripts/\` (phase1 à phase6). Commandes de reproduction dans \`PREUVES-TECHNIQUES.md\`.

## 3. Détail par cas de test
`;
for (const l of lignes) {
  r += `\n### ${l.id} — ${l.obj}\n\n**Statut : ${l.statut}**`;
  if (l.mode === 'non') { r += ` — ${l.obtenu}\n`; continue; }
  if (l.mode === 'repris') { r += ` — *résultat repris, non réexécuté.* ${l.obtenu}\n`; continue; }
  r += '\n';
  for (const x of l.sous) {
    r += `
${x.sous ? `#### Vérification « ${x.sous} »\n` : ''}
| | |
|---|---|
| Commande | \`${esc(x.commande)}\` |
| Attendu | ${esc(x.attendu)} |
| Obtenu | ${esc(x.obtenu)} |
| HTTP | ${esc(x.http || '—')} |
| Date | ${local(x.date)} |
| Verdict | **${x.statut}** |
${x.note ? `| Note | ${esc(x.note)} |\n` : ''}
Extrait anonymisé de la sortie :
\`\`\`
${(x.extrait || '').replace(/```/g, "'''")}
\`\`\`
`;
  }
}
r += `
## 4. Résultats repris de campagnes déjà documentées (non réexécutés)

Ces résultats ont été obtenus **avant** cette campagne, le même jour et sur le même commit.
Ils ne sont **pas** comptés dans les statistiques ci-dessus.

| Source | Date | Test | Résultat documenté |
|---|---|---|---|
| DP-06-BASE-DE-DONNEES/VERIFICATION.md, V4 | 26/11/2026 | Installation de \`schema.alwaysdata.sql\` sur MariaDB 10.11 neuve | **KO** : ERROR 1064 sur \`notifications\`, 11 tables sur 24 (= T-BD-05) |
| DP-06-BASE-DE-DONNEES/VERIFICATION.md, V6 | 26/11/2026 | Exécution de \`MPD.sql\` sur une base neuve | OK : structure identique à la base Docker |
| DP-03-COMPOSANTS-METIER.md, § 2.3 | 26/11/2026 | Création / modification d'un enfant avec \`photo\`, \`user_id\`, \`actif\` imposés | OK : champs ignorés (liste blanche, commit e67fb63) |
| DP-03-COMPOSANTS-METIER.md, § 2.7 | 26/11/2026 | Appareil de confiance : compte parent (30 j), compte passé admin (limite 24 h), clé d'un autre compte, après changement de mot de passe | OK : 30 jours ; non reconnue ; non reconnue ; non reconnue |
| DP-03-COMPOSANTS-METIER.md, § 6.2 | 26/11/2026 | Suppression de compte : chemin malveillant vers le fichier d'une autre famille ; 6e essai en 15 min | OK : fichier d'autrui conservé ; 429 |
| DP-03-COMPOSANTS-METIER.md, § 1.5 | 26/11/2026 | \`Inscription.build({statut:'nimporte_quoi'}).validate()\` | Valeur **acceptée** par le modèle (confirmé ici par T-SEC-06 « statut-invalide » : HTTP 500) |

## 5. Ce qui n'est PAS un résultat de test

La simple lecture du code n'a jamais été comptée comme un test réussi. Les constats faits
par lecture (configuration Helmet, règles du Service Worker, etc.) figurent dans
\`AUDIT-SECURITE.md\` et \`PREUVES-TECHNIQUES.md\` et y sont présentés comme des **analyses**.
Tout constat a été confirmé par une exécution réelle avant d'être noté OK ou KO.
`;
fs.writeFileSync(OUT + 'RESULTATS-TESTS.md', r);

// ── Journaux (masqués) ──
fs.writeFileSync(OUT + 'journaux/resultats.json', JSON.stringify(R, (k, v) => typeof v === 'string' ? v.replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, '<JWT masqué>').replace(/sig=[a-f0-9]+/g, 'sig=<masquée>').replace(/[a-f0-9]{64}/g, '<empreinte/clé masquée>').split(MDP).join('<mot de passe fictif>') : v, 2));
const logApi = fs.readFileSync(DIR + 'logs/api-dernier-demarrage.log', 'utf8').replace(/sig=[a-f0-9]+/g, 'sig=<masquée>').replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, '<JWT masqué>').replace(/\x1b\[[0-9;]*m/g, '');
fs.writeFileSync(OUT + 'journaux/api-test-extrait.log', logApi);
fs.copyFileSync(DIR + 'logs/build.log', OUT + 'journaux/build-production.log');
fs.copyFileSync(DIR + 'logs/mailpit-synthese.txt', OUT + 'journaux/mailpit-synthese.txt');
for (const d of ['backend', 'frontend-web']) fs.copyFileSync(DIR + `logs/audit-${d}.json`, OUT + `journaux/npm-audit-${d}.json`);
fs.mkdirSync(OUT + 'scripts', { recursive: true });
for (const f of ['lib.mjs', 'phase1-auth.mjs', 'phase1b-compteur.mjs', 'phase2-metier.mjs', 'phase2b-bd.mjs', 'phase3-compte.mjs', 'phase4-limite.mjs', 'phase5-entetes.mjs', 'phase6-navigateur.mjs', 'serveur-statique.mjs', 'compare-modeles.js', 'cas.mjs', 'generer.mjs']) fs.copyFileSync(DIR + f, OUT + 'scripts/' + f);
console.log(stats);

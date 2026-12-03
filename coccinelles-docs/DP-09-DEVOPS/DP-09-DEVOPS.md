# DP-09 — Contribuer à la mise en production dans une démarche DevOps

| | |
|---|---|
| **Titre visé** | Concepteur Développeur d'Applications (CDA — RNCP37873) |
| **Candidate** | Sabah AL-AZZAWI |
| **Projet** | Les Coccinelles |
| **Activité-type 3** | Préparer le déploiement d'une application sécurisée |
| **Exemple professionnel n°9** | Contribuer à la mise en production dans une démarche DevOps |
| **Commit analysé** | `e67fb63` (`main` = `origin/main`, 26/11/2026 12:32) |
| **Date de l'analyse** | 26 novembre 2026 |
| **Soutenance** | 15 décembre 2026 |

## Légende des sources

| Étiquette | Signification |
|---|---|
| **[Vérifié]** | Constaté par une commande ou une exécution pendant cette analyse (Git, fichiers, test local) |
| **[DP-07]** | Vérifié par la campagne de tests du 26/11/2026, sur l'environnement **local isolé** (pas la production) |
| **[Capture candidate]** | Déclaré d'après les captures d'écran de la candidate (Vercel, AlwaysData, phpMyAdmin). **Non vu directement** par cette analyse |
| **[Historique]** | Opération réalisée par la candidate le 26/11/2026 et observée pendant la session de travail, sans capture conservée |
| **[Documenté]** | Écrit dans le dépôt (code, configuration, documentation) |
| **[Proposé]** | Recommandation, **non mise en œuvre** |

Contraintes respectées : aucun commit, aucun push, aucune branche, aucun tag, aucun
déploiement, aucune migration, aucune connexion à la production. Seuls des fichiers de ce
dossier ont été créés.

## Fichiers du dossier

| Fichier | Contenu |
|---|---|
| `DP-09-DEVOPS.md` | Ce document : le cycle DevOps réel, étape par étape |
| `HISTORIQUE-GIT.md` | Statistiques Git vérifiées et 20 commits représentatifs |
| `ETUDE-CAS-MISE-EN-PRODUCTION.md` | Livraison du 26/11/2026 (`98b8226`, `94ec0e5`, `e67fb63`) |
| `GESTION-VERSIONS-PWA.md` | Version, Service Worker, mises à jour (avec un **test réel** du bandeau) |
| `EXPLOITATION-MONITORING.md` | Santé, logs, contrôles ; monitoring proposé |
| `PROPOSITION-CI-CD.md` | Chaîne CI/CD cible (proposition, workflow **non installé**) |
| `DIAGRAMMES-DEVOPS.md` | 8 diagrammes (existant / proposé) |
| `PREUVES-TECHNIQUES.md` | Preuves sourcées et captures restant à faire |
| `captures/` | 2 captures réelles du test de mise à jour de la PWA (local) |
| `journaux/` | Résultat brut du test de mise à jour de la PWA et son script |

---

## 1. Synthèse : ce qui existe réellement

| Aspect | Situation au 26/11/2026 | Source |
|---|---|---|
| Intégration continue (CI) | **Absente** : pas de `.github/workflows`, pas de tests automatisés, pas de script `npm test` | [Vérifié] |
| Déploiement continu du **frontend** | **Oui** : Vercel compile et publie chaque push sur `main` | [Documenté] `06-OUTILS-DEVOPS.md`, l. 56-57 ; [Capture candidate] déploiement `e67fb63` « Ready » en 34 s |
| Contrôles avant publication | **Aucun** : « Deployment Checks » non configurés, « Rolling Releases » désactivé | [Capture candidate] |
| Déploiement du **backend** | **Manuel** : SSH, `git pull` dans `les-coccinelles/backend`, redémarrage du site | [Historique] ; [Capture candidate] site Node.js, `npm start` |
| Base de données | **Manuel** : migrations SQL exécutées dans phpMyAdmin | [Historique] 009 et 010 le 26/11 ; [Capture candidate] 24 tables, MariaDB 11.4.13 |
| Conteneurisation | Docker Compose pour le **développement** uniquement | [Vérifié] |
| Mise à jour des clients (PWA) | **Automatique côté navigateur** : nouveau Service Worker détecté, bandeau proposé | [Vérifié] test local du 26/11 (`GESTION-VERSIONS-PWA.md`, § 6) |

**À distinguer clairement** :
- le projet dispose d'un **déploiement continu du frontend** ;
- il ne dispose **pas** d'une **chaîne CI/CD**, car rien n'est compilé, testé ou contrôlé
  automatiquement **avant** la mise en ligne. Vercel compile et publie : si le build
  échoue, il ne publie pas, mais aucun test n'est exécuté ;
- l'API et la base sont livrées **à la main**, et rien ne garantit l'ordre avec la
  publication du frontend.
- **GitHub Actions n'est pas configuré.** La chaîne cible est dans `PROPOSITION-CI-CD.md`.

## 2. Le cycle, étape par étape

### 2.1 Planification
- **Feuille de route par phases** (fondations → site public → espace parents → admin →
  galerie/absences → PWA → finalisation), avec cases à cocher : `08-ROADMAP-PHASES.md`
  [Documenté]. L'état réel a été mis à jour le 12/11/2026 (commit `dc650a6`).
- **Lancement en deux temps** : site vitrine d'abord, ouverture aux familles en mars 2027,
  pilotée par des interrupteurs en base, **sans redéploiement** [Documenté] ; [DP-07] T-MET-11.
- **Outil de suivi des tâches** (GitHub Projects, Trello…) : `06-OUTILS-DEVOPS.md`
  (lignes 133-134) indique « **À compléter** ». Aucune information n'est confirmée par la
  candidate ; une capture est nécessaire.

### 2.2 Développement
- Environnement **reproductible** : 3 conteneurs (`docker-compose.yml`) — MySQL 8.0.46,
  API Node 20 avec nodemon, React avec rechargement à chaud [Vérifié].
- Conventions : commentaires en français, CSS par layout, variables CSS, réponses d'API
  `{ success, data, message }` (`coccinelles-docs/CLAUDE.md`) [Documenté].
- Outillage : assistant de code IA. **45 des 58 commits** portent une mention
  « Co-Authored-By » d'un assistant IA [Vérifié]. L'outil est cité dans
  `09-SYNTHESE-SOUTENANCE.md`, ligne 105 [Documenté].

### 2.3 Versionnement
- Dépôt GitHub `Alazzawi92/les-coccinelles`, **une seule branche** `main`, **aucun tag**,
  **aucun commit de fusion**, **58 commits** du 21/06/2026 au 26/11/2026, local et distant
  synchronisés [Vérifié]. Détail : `HISTORIQUE-GIT.md`.
- Convention de message `type(portée): description` en français (`06-OUTILS-DEVOPS.md`,
  lignes 106-108), appliquée par **44 commits sur 58**, et par **tous** les 41 commits
  depuis le 13/10/2026. Les 14 commits sans préfixe sont tous antérieurs [Vérifié].
- Fichiers d'environnement et données des utilisateurs exclus du dépôt (`.gitignore`) [Vérifié].

### 2.4 Compilation
- Frontend : `npm run build` (`react-scripts`, sans script en ligne pour la CSP).
  **Vérifié** localement avec Node 24.14 (DP-07, T-FE-01 : code 0, 23 s), et de nouveau pour
  le test de mise à jour (build B, code 0) [Vérifié]. Sur Vercel : Node **24.x**, durée
  affichée **34 s** pour `e67fb63` [Capture candidate].
- Backend : pas de compilation (JavaScript exécuté par Node).
- **Une compilation réussie ne valide que la syntaxe et l'assemblage**, pas le comportement :
  le build de `e67fb63` réussit alors que 7 anomalies fonctionnelles sont ouvertes (DP-07).

### 2.5 Tests
- **Aucune suite automatisée.** Avant chaque livraison : tests manuels de parcours
  [Documenté] `09-SYNTHESE-SOUTENANCE.md`, § 7.
- Campagne **DP-07** du 26/11/2026 (scripts ponctuels, environnement isolé) : 55 cas prévus,
  50 exécutés, **43 OK, 7 KO**, soit 86,0 % [DP-07]. Elle a révélé les anomalies AN-01 à AN-08.
- Audit OWASP ZAP du 09/10/2026 : corrections versionnées (`dfe9245`). Le rapport conservé
  ne liste aucune alerte (filtres) [DP-07, AUDIT-SECURITE].

### 2.6 Livraison et mise en production
Procédure **documentée** (`06-OUTILS-DEVOPS.md`, lignes 75-87) et **pratiquée** le 26/11/2026 :

| # | Opération | Mode | Source |
|---|---|---|---|
| 1 | Commit, puis `git push origin main` | Manuel | [Vérifié] `origin/main` = `e67fb63` |
| 2 | Build et publication du frontend | **Automatique** (Vercel) | [Capture candidate] « Ready », 34 s |
| 3 | Migration SQL dans phpMyAdmin (sélectionner la base d'abord) | Manuel | [Historique] 009, 010 ; erreur `#1046` rencontrée puis corrigée |
| 4 | SSH → `cd ~/les-coccinelles/backend` → `git pull` | Manuel | [Historique] |
| 5 | Redémarrage du site Node.js (AlwaysData → Web → Sites) | Manuel | [Historique] |
| 6 | Contrôles (`/health`, connexion, pages) | Manuel | [Historique] |

L'étape 2 se produit **dès l'étape 1**, donc avant les étapes 3 à 5 (voir l'étude de cas, § 9).

### 2.7 Vérifications après déploiement
Manuelles : route `/health`, connexion avec code 2FA, pages publiques, version en pied de
page. Le 26/11 : API en bonne santé, 11 partenaires et 9 fermetures affichés [Historique].
**Aucune supervision automatique** (voir `EXPLOITATION-MONITORING.md`).

### 2.8 Maintenance
- Corrections versionnées et justifiées dans les messages de commit (ex. `c4cd879` : faille
  du compteur 2FA ; `e67fb63` : affectation de masse et effacement de fichiers d'autrui) [Vérifié].
- Scripts d'exploitation : `code-secours-connexion.js` (SMTP en panne),
  `verifier-photos.js` (fichiers orphelins), `importer-partenaires.js` [Documenté].
- Incidents traités le 26/11 [Historique] : formulaires bloqués (clé Turnstile absente
  en production), codes 2FA non envoyés (variables SMTP absentes), variables non chargées
  en SSH.

### 2.9 Amélioration continue
- Retour d'expérience intégré : en-têtes après l'audit ZAP, compteur 2FA après une relecture
  de sécurité, liste blanche après une revue automatisée (`e67fb63`).
- Prochaines étapes **proposées** : `PROPOSITION-CI-CD.md` et `EXPLOITATION-MONITORING.md`.

## 3. Rôle de chaque outil

| Outil | Rôle réel dans le projet | Statut |
|---|---|---|
| **GitHub** | Dépôt de référence ; déclencheur des déploiements Vercel ; source du `git pull` sur AlwaysData | [Vérifié] dépôt ; [Capture candidate] liaison Vercel |
| **Docker / Compose** | Environnement de développement (MySQL 8.0.46, Node 20) ; environnements jetables de test (DP-07) | [Vérifié] ; **non utilisé en production** |
| **Vercel** | Build (Node 24.x, CRA, racine `frontend-web`, sortie `build`) et hébergement du frontend ; HTTPS, CDN, en-têtes de `vercel.json` ; conservation des déploiements 30 jours | [Capture candidate] + [Documenté] |
| **AlwaysData** | Hébergement de l'API (site Node.js, `npm start`, répertoire `les-coccinelles/backend`, `NODE_ENV=production`), SSH, phpMyAdmin, MariaDB | [Capture candidate] + [Historique] |
| **MySQL 8.0** | Base de développement (Docker) et de test (DP-07) | [Vérifié] 8.0.46 |
| **MariaDB** | Base de production, 24 tables | [Capture candidate] **11.4.13** |
| **Workbox 6.6** | Service Worker de la PWA : pré-cache versionné des fichiers du build, cache des fichiers publics, détection des nouvelles versions | [Vérifié] DP-07 et test de mise à jour |

### Écarts de versions de Node.js (risque à connaître)

| Lieu | Version | Source |
|---|---|---|
| Docker (API et frontend de développement) | 20.20.2 | [Vérifié] |
| Poste de développement (builds DP-07 / DP-09) | 24.14.0 | [Vérifié] |
| Build Vercel | 24.x | [Capture candidate] |
| API en production (AlwaysData) | « Version par défaut », **exacte non confirmée** | [Capture candidate] |

L'API n'a été testée que sous Node 20 (DP-07). La version réellement utilisée en production
reste inconnue. Il est recommandé de **fixer** la version (champ `engines` et réglage
AlwaysData), et de la tester [Proposé].

## 4. Anomalies ouvertes prises en compte (DP-07)

| ID | Impact DevOps |
|---|---|
| AN-01 | Impossible de reconstruire la base depuis le dépôt (installation neuve à 11 tables sur 24) → pas de reprise d'activité reproductible |
| AN-02 | Supprimer un compte de l'équipe efface des données de familles → opération d'administration dangereuse en production |
| AN-03, AN-04, AN-05, AN-06, AN-08 | Défauts fonctionnels et d'autorisation livrés sans être détectés (pas de tests avant publication) |
| AN-07 | Dépendances vulnérables (1 critical, 6 high) ; pas d'audit automatique |

## 5. Limites principales

1. Pas de CI : Vercel publie **sans test**.
2. Ordre frontend / API / base **non garanti**.
3. Pas de préproduction : les migrations sont jouées pour la première fois en production.
4. Pas de sauvegarde **prouvée** : sauvegardes AlwaysData **non confirmées** [Capture
   candidate], aucun script dans le dépôt.
5. Version figée à `1.3.0` depuis le 12/11/2026, alors que 12 commits ont suivi, dont
   4 migrations (007 à 010).
6. Aucune supervision automatique ni alerte.
7. Pas de tag : le retour arrière se fait par hash de commit, et les déploiements Vercel ne
   sont conservés que 30 jours.

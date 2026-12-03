# DP-08 — Préparer et documenter le déploiement d'une application

| | |
|---|---|
| **Titre visé** | Concepteur Développeur d'Applications (CDA — RNCP37873) |
| **Candidate** | Sabah AL-AZZAWI |
| **Projet** | Les Coccinelles |
| **Activité-type 3** | Préparer le déploiement d'une application sécurisée |
| **Exemple professionnel n°8** | Préparer et documenter le déploiement d'une application |
| **Commit analysé** | `e67fb63` (branche `main`, 26/11/2026 12:32) |
| **Date de l'analyse** | 26 novembre 2026 |
| **Soutenance** | 15 décembre 2026 |

> **Conventions de statut**, utilisées dans tout le dossier :
> - **Vérifié** : constaté par une exécution pendant l'analyse, ou dans la campagne DP-07 (datée) ;
> - **Documenté** : présent dans le dépôt (code, configuration, documentation) ;
> - **Constaté (historique)** : observé lors d'opérations réelles menées par la candidate,
>   sans preuve conservée dans le dépôt ;
> - **À confirmer depuis l'interface d'administration** : non vérifiable depuis le dépôt ;
> - **Proposé** : recommandation, non mise en œuvre.
>
> Contraintes respectées : aucun déploiement, aucun `git push`, aucune connexion à Vercel ni à
> AlwaysData, aucune migration, aucune requête vers la production, aucun secret reproduit.

## Fichiers du dossier

| Fichier | Contenu |
|---|---|
| `DP-08-DEPLOIEMENT.md` | Ce document : stratégie, hébergement, environnements, versions, sécurité, limites |
| `GUIDE-INSTALLATION-LOCALE.md` | Installation sur un poste de développement (avec l'AN-01) |
| `GUIDE-DEPLOIEMENT-PRODUCTION.md` | Vercel, AlwaysData (Node.js), MariaDB |
| `VARIABLES-ENVIRONNEMENT.md` | Inventaire des variables, avec fichiers et lignes |
| `SAUVEGARDE-RESTAURATION-ROLLBACK.md` | État réel et procédures proposées |
| `CHECKLIST-DEPLOIEMENT.md` | Avant, pendant et après le déploiement |
| `DIAGRAMMES-DEPLOIEMENT.md` | 8 diagrammes Mermaid |
| `PREUVES-TECHNIQUES.md` | Extraits sourcés et captures à réaliser |

---

## 1. Stratégie de déploiement

**Existant** (documenté dans `06-OUTILS-DEVOPS.md`, lignes 53-93, et constaté) :

| Composant | Hébergeur | Mode de déploiement | Déclencheur |
|---|---|---|---|
| Frontend React (site public, espaces, PWA) | **Vercel** | **Automatique** | Chaque `push` sur `main` lance `npm run build` sur Vercel |
| API Node.js / Express | **AlwaysData** (site de type Node.js) | **Manuel** | Connexion SSH, `git pull` dans le dossier du backend, puis redémarrage du site dans l'interface (constaté le 26/11/2026) |
| Base de données | **AlwaysData** (MariaDB) | **Manuel** | Exécution des fichiers `database/migrations/0XX_*.sql` dans **phpMyAdmin** |

**Ordre documenté** (`06-OUTILS-DEVOPS.md`, lignes 75-87) : migration SQL → code du backend →
redémarrage → vérifications. Or le frontend part **dès le `push`**, donc potentiellement
**avant** la migration et le backend. Ce décalage est le principal risque de l'organisation
actuelle (§ 9, et `CHECKLIST-DEPLOIEMENT.md`, § 4).

**Lancement en deux temps** (règle métier) : le site vitrine est en ligne ; l'espace parents
et la création de comptes sont **fermés** par les paramètres `espace_parents_ouvert` et
`creation_comptes_ouverte` (migration 005), en attendant l'ouverture des inscriptions aux
familles en mars 2027. Cette fermeture et cette réouverture se font **sans redéploiement**
(testé : DP-07, T-MET-11).

## 2. Prérequis techniques

| Élément | Version utilisée | Source | Statut |
|---|---|---|---|
| Node.js (Docker local) | **20.20.2** (`node:20-alpine`) | `backend/Dockerfile` ligne 2 ; `node -v` dans `coccinelles-backend` | Vérifié |
| Node.js (AlwaysData) | Inconnue | — | **À confirmer depuis l'interface d'administration** |
| Node.js (build Vercel) | Inconnue | Aucun champ `engines` dans les `package.json` | **À confirmer depuis l'interface d'administration** |
| npm / lockfiles | `package-lock.json` en **lockfileVersion 3** (npm ≥ 7) | Lockfiles | Vérifié |
| MySQL (développement) | **8.0.46** | `mysql --version` dans `coccinelles-mysql` | Vérifié |
| MariaDB (production) | Inconnue | — | **À confirmer** (requête `SELECT VERSION();` dans phpMyAdmin) |
| Docker Desktop + Compose | Format de fichier `version: '3.8'` | `docker-compose.yml` | Documenté |
| Git / GitHub | Dépôt `github.com/Alazzawi92/les-coccinelles`, branche unique `main` | `git remote -v`, `git branch -a` | Vérifié |

## 3. Choix d'hébergement (justification)

| Besoin | Choix | Raison |
|---|---|---|
| Site React statique + PWA | Vercel | Build automatique depuis GitHub, HTTPS et CDN inclus, réécriture SPA et en-têtes déclarés dans `vercel.json` |
| API Node.js + base relationnelle | AlwaysData | Hébergeur **français** (données de mineurs, RGPD), Node.js et MariaDB sur le même compte, SSH, phpMyAdmin |
| Séparation frontend / API | Deux domaines distincts | Le frontend ne contient aucun secret ; l'API applique CORS (liste blanche), HSTS et une CSP propre |

## 4. Environnements

| Environnement | Frontend | API | Base | Statut |
|---|---|---|---|---|
| **Développement** | Conteneur `coccinelles-frontend`, serveur de dev React, port 3000 | Conteneur `coccinelles-backend`, nodemon, port 3001 | Conteneur `coccinelles-mysql` (MySQL 8.0.46), port 3306, volume `code_mysql_data` | Vérifié (conteneurs actifs, versions relevées) |
| **Test (DP-07)** | Build de production servi sur `localhost:3105` | Conteneur jetable `dp07-api` (code du commit en lecture seule) | MySQL 8.0.46 jetable en mémoire + Mailpit | Vérifié le 26/11/2026, puis détruit (voir `DP-07-TESTS/`) |
| **Production** | Vercel — `https://les-coccinelles.vercel.app` | AlwaysData — `https://alazzawi.alwaysdata.net/api-coccinelles/api` | MariaDB AlwaysData | Documenté (`06-OUTILS-DEVOPS.md`, ligne 14 ; `vercel.json`, ligne 11) ; non sondé pendant cette analyse |

Il n'existe **pas** d'environnement de **préproduction** permanent (voir le § 9).

## 5. Séparation frontend / backend / base

- **Frontend** : fichiers statiques (`frontend-web/build`) ; il ne connaît que l'URL publique
  de l'API (`REACT_APP_API_URL`). CSP : `connect-src` limité à l'API (`vercel.json`, ligne 11).
- **Backend** : seule porte d'entrée vers les données. Il applique CORS (`FRONTEND_URL`),
  JWT et 2FA, contrôle les rôles et la propriété des données, et signe les liens de fichiers.
- **Base** : jamais exposée au navigateur. Accessible par l'API (Sequelize / `mysql2`) et par
  phpMyAdmin pour l'administration.
- **Fichiers** : publics (`uploads/actualites`, `avatars`, `documentation`, `partenaires`),
  privés et signés (`uploads/photos`, `documents`, `messages`, `equipe`, `justificatifs`),
  ou en **stockage privé** jamais servi (`backend/stockage/justificatifs`, `stockage/guide`).

## 6. Dépendances et versions réellement installées (lockfiles)

**Backend** (`backend/package-lock.json`) — `express` 4.22.2 · `sequelize` 6.37.8 ·
`mysql2` 3.22.5 · `helmet` 7.2.0 · `cors` 2.8.6 · `express-rate-limit` 6.11.2 ·
`express-validator` 7.3.2 · `jsonwebtoken` 9.0.3 · `bcryptjs` 2.4.3 · `multer` 1.4.5-lts.1 ·
`sharp` 0.32.6 · `nodemailer` 6.10.1 · `google-auth-library` 9.15.1 · `morgan` 1.11.0 ·
`dotenv` 16.6.1 ; en développement : `nodemon` 3.1.14, `cross-env` 10.1.0.

**Frontend** (`frontend-web/package-lock.json`) — `react` / `react-dom` 18.3.1 ·
`react-router-dom` 6.30.3 · `react-scripts` 5.0.1 · `axios` 1.16.1 · `i18next` 23.16.8 ·
`react-i18next` 14.1.3 · `react-hook-form` 7.76.1 · `react-quill` 2.0.0 · `jspdf` 4.2.1 ·
`date-fns` 2.30.0 · `react-hot-toast` 2.6.0 · `workbox-*` 6.6.0.

**Vulnérabilités connues** (DP-07, T-SEC-12, `npm audit --omit=dev`, 26/11/2026) : backend
1 critical, 3 high, 7 moderate ; frontend 3 high, 6 moderate (anomalie **AN-07**). Ne **jamais**
lancer `npm audit fix --force` : il proposerait `sequelize@3.30.0`, une régression déjà
rencontrée sur ce projet.

## 7. Variables d'environnement

L'inventaire complet est dans `VARIABLES-ENVIRONNEMENT.md`. Principes **existants** :
- les secrets sont hors du dépôt (`.env` dans `.gitignore`) ; en production, ils sont saisis
  dans les interfaces AlwaysData et Vercel ;
- le frontend ne reçoit que des valeurs publiques (`REACT_APP_*`) : vérifié sur un build réel ;
- en production, `NODE_ENV=production` **active** des protections (Turnstile obligatoire,
  CORS strict).

Écarts relevés : `UPLOAD_MAX_SIZE`, `UPLOAD_PATH` et `REACT_APP_NAME` sont documentées mais
inutilisées ; `MOUNT_PREFIX`, `IP` et `FILES_SECRET` sont utilisées mais absentes des fichiers
d'exemple.

## 8. Mécanismes de sécurité liés au déploiement

| Mécanisme | Où | Statut |
|---|---|---|
| HTTPS | Vercel et AlwaysData (certificats gérés par les hébergeurs) | **À confirmer** (captures) |
| HSTS 1 an, CSP, `nosniff`, `X-Powered-By` retiré, `Cache-Control: no-store` sur `/api` | `backend/server.js`, lignes 46-71 | **Vérifié** sur l'API locale (DP-07, T-SEC-09) |
| CSP, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` du frontend | `frontend-web/vercel.json`, lignes 5-19 | Documenté ; non mesuré en production |
| CORS en liste blanche, 403 JSON pour une origine inconnue | `server.js`, lignes 76-96 et 150-155 | **Vérifié** (T-SEC-10) |
| Écoute sur l'IP imposée, retrait du préfixe | `server.js`, lignes 22-30 et 176-183 | Documenté (commits `f218d83`, `2e29038`) |
| Pas de script en ligne (CSP) | `INLINE_RUNTIME_CHUNK=false`, `package.json` ligne 30 | Vérifié (build DP-07) |
| Service Worker sans `/api` ni `/uploads` en cache | `src/service-worker.js`, lignes 42-77 | **Vérifié** (T-PWA-04) |
| `service-worker.js` jamais en cache HTTP | `vercel.json`, lignes 20-24 | Documenté |
| Limitation de débit | `auth.routes.js`, `user.routes.js`, `contact.routes.js` | Vérifiée en local (T-SEC-07) ; `trust proxy` non réglé derrière le proxy AlwaysData (risque) |

## 9. Procédures de vérification

Détaillées dans `CHECKLIST-DEPLOIEMENT.md`. Points d'entrée existants :
- `GET /health` (`server.js`, lignes 142-144), soit en production
  `…/api-coccinelles/health` (documenté) ;
- le **numéro de version** en pied de page (`PublicLayout.jsx`, ligne 205,
  `VERSION_APPLICATION = '1.3.0'`) ;
- la campagne DP-07 (`DP-07-TESTS/scripts/`), rejouable sur un environnement isolé.

## 10. Limites actuelles et améliorations nécessaires

| # | Limite (constatée) | Conséquence | Amélioration **proposée** |
|---|---|---|---|
| L1 | **AN-01** : `schema.sql` / `schema.alwaysdata.sql` échouent sur une base neuve. Avec Docker, le conteneur MySQL redémarre ensuite **sans erreur visible**, avec **11 tables sur 24** (vérifié le 26/11/2026, § GUIDE-INSTALLATION-LOCALE) | Impossible de réinstaller ou de reconstruire la production depuis le dépôt | Corriger le script, puis tester son chargement en CI |
| L2 | Frontend publié automatiquement **avant** la migration et le backend | Fenêtre d'incompatibilité (routes ou colonnes absentes) | Publication du frontend en dernier (voir la checklist, § 4) |
| L3 | Pas de préproduction | Les migrations sont exécutées pour la première fois en production | Environnement « staging » (2e site AlwaysData et 2e base) ou campagne DP-07 avant chaque migration |
| L4 | Aucune sauvegarde ni procédure de restauration documentée ou prouvée dans le dépôt | Risque de perte de données | Procédure du fichier `SAUVEGARDE-RESTAURATION-ROLLBACK.md` |
| L5 | Migrations SQL manuelles, sans table de suivi et sans script de retour arrière | Ordre et application non tracés | Outil de migration versionné et journal des migrations appliquées |
| L6 | **AN-02** (cascades sur les comptes de l'équipe), **AN-03** (inscription non transactionnelle), **AN-04** (messagerie parent → parent) | Perte ou incohérence de données ; contournement d'accès | À corriger **avant l'ouverture aux familles** |
| L7 | **AN-07** : dépendances vulnérables | Exposition à des failles connues | Mise à jour ciblée, puis campagne DP-07 |
| L8 | Version `1.3.0` inchangée depuis le 12/11/2026 malgré plusieurs mises en ligne (menus, présentation, appareils de confiance, suppression de compte) | Le pied de page ne permet plus d'identifier la version déployée | Incrémenter à chaque mise en ligne, voire afficher le hash du commit |
| L9 | Aucune CI (GitHub Actions **non configuré**) ; aucun test automatisé | Vercel publie sans contrôle préalable | Workflow proposé dans `DP-07-TESTS/AUTOMATISATION-FUTURE.md`, § 8 |
| L10 | Dockerfiles orientés développement (`npm install`, `nodemon`, `npm start`) | Non utilisables tels quels pour une image de production | Images multi-étapes (proposé, non nécessaire chez AlwaysData) |
| L11 | Fichiers envoyés par les utilisateurs stockés dans le dossier du dépôt cloné sur AlwaysData (`backend/uploads`, `backend/stockage`) | Une commande `git clean -fdx` les supprimerait | Dossier de données hors du dépôt, ou interdiction documentée de `git clean` |
| L12 | `trust proxy` non configuré | Limitation de débit faussée derrière le proxy (hypothèse) | Vérifier dans les logs de production, puis `app.set('trust proxy', 1)` |

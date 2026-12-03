# Guide de déploiement en production

**Commit analysé :** `e67fb63` · **Date :** 26/11/2026

> **Sources et statuts :**
> - **[Dépôt]** : lu dans le code ou la documentation versionnée ;
> - **[Historique]** : constaté lors d'opérations réelles menées par la candidate le
>   26/11/2026 (mises à jour par SSH, migrations dans phpMyAdmin, variables ajoutées), sans
>   capture conservée ;
> - **[À confirmer depuis l'interface d'administration]** : non vérifiable depuis le dépôt ;
> - **[Proposé]** : recommandation.
>
> Aucune connexion à Vercel ni à AlwaysData n'a été faite pour produire ce document. Les
> identifiants de compte et les noms internes (utilisateur SSH, nom exact de la base) sont
> volontairement remplacés par `<compte>` et `<base>`.

---

## A. Frontend — Vercel (déploiement **automatique**)

| Paramètre | Valeur | Statut |
|---|---|---|
| Liaison GitHub | Projet Vercel relié au dépôt `Alazzawi92/les-coccinelles` | [Dépôt] `06-OUTILS-DEVOPS.md`, lignes 56-57 ; [Historique] des push du 26/11 suivis d'un déploiement |
| Branche de production | `main` (seule branche du dépôt) | [Dépôt] ; branche choisie dans Vercel : **[À confirmer depuis l'interface d'administration]** |
| Répertoire racine (Root Directory) | Probablement `frontend-web`, puisque `vercel.json` et `package.json` du frontend s'y trouvent | **[À confirmer depuis l'interface d'administration]** |
| Framework | Create React App (`react-scripts` 5.0.1) | [Dépôt] ; préréglage choisi dans Vercel : **[À confirmer]** |
| Commande d'installation | Non fixée dans le dépôt (pas de `installCommand` dans `vercel.json`) | **[À confirmer]** ([Proposé] : `npm ci`) |
| Commande de compilation | `npm run build` → `cross-env NODE_OPTIONS=--no-deprecation INLINE_RUNTIME_CHUNK=false react-scripts build` | [Dépôt] `package.json`, ligne 30 ; `06-OUTILS-DEVOPS.md`, ligne 57 ; surcharge éventuelle dans Vercel : **[À confirmer]** |
| Répertoire de sortie | `build` (valeur de `react-scripts`) | [Dépôt] ; réglage Vercel **[À confirmer]** |
| Version de Node.js | Aucun champ `engines` | **[À confirmer depuis l'interface d'administration]** |
| Variables | `REACT_APP_API_URL`, `REACT_APP_TURNSTILE_SITE_KEY`, `REACT_APP_GOOGLE_CLIENT_ID` (toutes publiques) | [Dépôt] `06-OUTILS-DEVOPS.md`, lignes 58-59 ; [Historique] clé Turnstile de production ajoutée le 26/11, suivie d'un **Redeploy** |

**Rappel important** : les variables `REACT_APP_*` sont figées **au moment du build**. Après
une modification dans Vercel, il faut un **nouveau déploiement** : un simple rechargement de
la page ne suffit pas.

### A.1 `vercel.json` [Dépôt — `frontend-web/vercel.json`]

| Rôle | Lignes | Contenu |
|---|---|---|
| Réécriture SPA | 2-4 | `/(.*)` → `/index.html` : React Router gère les adresses (`/presentation`, `/parent/…`). Les fichiers statiques existants sont servis en priorité |
| En-têtes de sécurité | 5-19 | CSP (`script-src` : site, Google, Cloudflare ; `connect-src` : API AlwaysData ; `frame-ancestors 'none'`), `Access-Control-Allow-Origin` limité au domaine Vercel, `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` |
| Cache du Service Worker | 20-25 | `service-worker.js` : `no-cache, no-store, must-revalidate`, pour que les mises à jour soient détectées |
| Manifest | 26-32 | `manifest.json` : `no-cache` + `Content-Type: application/manifest+json` |

**Cache PWA** [Dépôt — `src/service-worker.js`] : pré-cache Workbox des fichiers du build
(empreinte par version) et cache `coccinelles-fichiers-publics` (60 fichiers, 30 jours). **Jamais**
`/api` ni `/uploads` (vérifié : DP-07, T-PWA-04). Un nouveau build produit un nouveau
Service Worker ; le bandeau « Nouvelle version disponible » propose alors la mise à jour
(`serviceWorkerRegistration.js`, lignes 8-22).

**HTTPS** : fourni par Vercel sur `*.vercel.app` [Dépôt — `06-OUTILS-DEVOPS.md`, ligne 63].
L'en-tête HSTS n'est pas déclaré dans `vercel.json` : sa présence est **[À confirmer]**, par
exemple avec `curl -I`, effectué par la candidate.

**Si la CSP change d'API** : modifier ensemble `REACT_APP_API_URL` (Vercel) et
`connect-src` / `img-src` dans `vercel.json`, ligne 11. Sinon, le navigateur bloque les
appels à l'API.

---

## B. Backend — AlwaysData (déploiement **manuel**)

| Paramètre | Valeur | Statut |
|---|---|---|
| Type de site | Node.js | [Dépôt] `06-OUTILS-DEVOPS.md`, ligne 66 ; **[À confirmer]** (capture) |
| Version de Node.js | — | **[À confirmer depuis l'interface d'administration]**. Les images locales utilisent Node 20 : choisir Node 20 en production assure la parité |
| URL publique | `https://alazzawi.alwaysdata.net/api-coccinelles` (API sous `/api`) | [Dépôt] `06-OUTILS-DEVOPS.md`, ligne 14 ; `vercel.json`, ligne 11 |
| Répertoire | Dépôt cloné dans le dossier personnel ; le backend est mis à jour depuis `~/les-coccinelles/backend` | [Historique] `cd ~/les-coccinelles/backend && git pull` exécuté avec succès le 26/11/2026 ; « répertoire de travail » configuré dans le site : **[À confirmer]** |
| Commande de démarrage | `backend/package.json` prévoit `npm start` → `node server.js` (ligne 7) | Commande saisie dans AlwaysData : **[À confirmer depuis l'interface d'administration]** |
| Dépendances | — | Méthode utilisée jusqu'ici : **[À confirmer]**. [Proposé] : `npm ci --omit=dev` dans `backend/` **à chaque changement de `package-lock.json`** (`sharp` contient du code natif à compiler pour Linux) |
| Adresse d'écoute | `app.listen(PORT, IP)` ; `IP` est fournie par l'hébergeur | [Dépôt] `server.js`, lignes 172-183 (commit `f218d83`) ; valeurs **[À confirmer]** |
| Préfixe | `MOUNT_PREFIX=/api-coccinelles`, retiré de chaque URL avant le routage | [Dépôt] `server.js`, lignes 17-30 (commit `2e29038`) ; `06-OUTILS-DEVOPS.md`, ligne 67 |
| Variables | Saisies dans la configuration du site, et non dans un fichier `.env` | [Historique] (un script lancé en SSH n'avait pas accès aux variables) ; liste : `VARIABLES-ENVIRONNEMENT.md` |
| `NODE_ENV` | Doit valoir `production` | [Dépôt] `06-OUTILS-DEVOPS.md`, ligne 72 ; valeur réelle **[À confirmer]** |

### B.1 CORS
`FRONTEND_URL` doit valoir exactement l'origine du site, `https://les-coccinelles.vercel.app`,
sans barre finale : la comparaison est stricte (`server.js`, lignes 76-92). En production
(`NODE_ENV=production`), les origines du réseau local sont refusées (ligne 87).
Valeur réelle : **[À confirmer]**.

### B.2 SMTP
`MAIL_HOST`, `MAIL_PORT`, `MAIL_USER`, `MAIL_PASS`, `MAIL_FROM` (`src/config/mail.js`). Au
démarrage, le journal affiche « ✅ Serveur email connecté » ou « ⚠️ Email non configuré »
(lignes 15-22).
- [Historique] : les variables SMTP manquaient en production, ce qui empêchait l'envoi des
  codes 2FA ; elles ont été ajoutées le 26/11/2026.
- Le fournisseur figurant dans l'exemple est Gmail (`smtp.gmail.com:587`, mot de passe
  d'application) ; fournisseur réel **[À confirmer]**.
- Secours : `node scripts/code-secours-connexion.js <email>` en SSH, avec les variables de la
  base exportées.

### B.3 Fichiers privés et publics

| Dossier (relatif à `backend/`) | Accès | Créé par |
|---|---|---|
| `uploads/actualites`, `avatars`, `documentation`, `partenaires` | Public | `server.js`, ligne 129 |
| `uploads/photos`, `documents`, `messages`, `equipe`, `justificatifs` | **Lien signé** obligatoire (2 à 3 h) | idem + `src/utils/fichiersSignes.js` |
| `stockage/justificatifs`, `stockage/guide` | Jamais servi (lu par l'API après contrôle) | `server.js`, lignes 133-134 |

Ces dossiers se trouvent **dans le dossier du dépôt cloné**. Ils sont ignorés par Git, donc
conservés par `git pull`, mais une commande `git clean -fdx` les **effacerait**. Ne jamais
l'utiliser sur le serveur.

### B.4 Mise à jour du code [Historique, procédure documentée dans `06-OUTILS-DEVOPS.md`, lignes 75-85]
```bash
ssh <compte>@ssh-<compte>.alwaysdata.net
cd ~/les-coccinelles/backend
git status                     # [Proposé] s'assurer qu'aucun fichier suivi n'a été modifié sur le serveur
git log -1 --format='%h'       # [Proposé] noter le commit AVANT (pour un retour arrière)
git pull
npm ci --omit=dev              # [Proposé] seulement si package-lock.json a changé
```

### B.5 Redémarrage
Interface AlwaysData → **Web → Sites** → bouton de redémarrage du site Node.js [Historique].
Contrôle : `https://alazzawi.alwaysdata.net/api-coccinelles/health` doit renvoyer
`{"status":"ok",…}`.

**Lancer des scripts en SSH** (ex. `scripts/importer-partenaires.js`) : les variables du site
ne sont pas chargées dans la session SSH. Il faut exporter `DB_HOST`, `DB_PORT`, `DB_NAME`,
`DB_USER`, puis saisir le mot de passe sans l'afficher (`read -s DB_PASSWORD; export
DB_PASSWORD`) [Historique].

---

## C. Base de données — MariaDB AlwaysData

| Étape | Procédure | Statut |
|---|---|---|
| Création de la base | Depuis l'interface AlwaysData (Bases de données → MySQL/MariaDB). `schema.alwaysdata.sql` ne contient **ni** `CREATE DATABASE` **ni** `USE` | [Dépôt] commit `f218d83` (« schéma sans CREATE DATABASE/USE pour l'import phpMyAdmin ») ; création elle-même : **[À confirmer]** |
| Jeu de caractères | Le schéma suppose `utf8mb4` ; seule `inscription_documents` impose `utf8mb4_unicode_ci` | Interclassement réel de la base : **[À confirmer]** (`SELECT @@character_set_database, @@collation_database;`) |
| Identifiants | Utilisateur et mot de passe gérés dans l'interface AlwaysData ; recopiés **uniquement** dans les variables `DB_*` du site Node.js | [Historique] ; jamais dans le dépôt |
| Version MariaDB | — | **[À confirmer]** (`SELECT VERSION();`) |
| Schéma initial | Import de `database/schema.alwaysdata.sql` dans phpMyAdmin | [Dépôt]. ⚠️ Depuis le commit `eed83f8` (29/10/2026), ce fichier **échoue** sur une base neuve (AN-01 : 11 tables sur 24, vérifié sur MariaDB 10.11, DP-06 V4). La base de production, créée avant, n'est pas touchée, mais elle **ne pourrait pas être reconstruite** depuis ce fichier |

### C.1 Migrations — SQL, et non Sequelize

- Le projet utilise **uniquement des migrations SQL manuelles** (`database/migrations/001` à
  `010`), exécutées **une seule fois** et **dans l'ordre** dans phpMyAdmin.
- Il n'y a **pas** de migrations Sequelize (`sequelize-cli` / Umzug), **pas** de table
  `SequelizeMeta`, et donc aucun suivi automatique des migrations appliquées.
- `sequelize.sync()` n'est appelé que par `database/seeds/index.js`, à **ne jamais** lancer
  sur la production.

**Migrations appliquées en production** : 009 et 010 l'ont été le 26/11/2026
[Historique]. Les autres l'ont été au fil des livraisons, sans trace conservée.
**[À confirmer]** par un contrôle de structure (ci-dessous).

### C.2 Procédure d'application d'une migration [Proposé, à partir de la procédure documentée]

1. **Sauvegarde préalable** (voir `SAUVEGARDE-RESTAURATION-ROLLBACK.md`, § 3.1) : export
   phpMyAdmin complet, ou `mysqldump` en SSH, conservé **hors** du serveur.
2. Relire le fichier : les `ALTER TABLE … ADD COLUMN` (001-004, 007, 010) **échouent si on les
   rejoue** ; les `CREATE TABLE IF NOT EXISTS` (005, 006, 008, 009) sont rejouables ; 006
   **ferme toutes les sessions** (`UPDATE users SET refresh_token = NULL`) ; 002 et 003
   **transforment des données**.
3. phpMyAdmin : **sélectionner la base dans la colonne de gauche** avant l'onglet SQL. Sinon,
   l'erreur `#1046 - No database selected` apparaît [Historique].
4. Exécuter le fichier, et un seul fichier à la fois.
5. **Vérifier** :
   ```sql
   SHOW COLUMNS FROM users LIKE 'suppression_demandee_le';             -- exemple : migration 010
   SHOW CREATE TABLE appareils_confiance;                               -- exemple : 009 (FK, UNIQUE)
   SELECT TABLE_NAME, DELETE_RULE FROM information_schema.REFERENTIAL_CONSTRAINTS
    WHERE CONSTRAINT_SCHEMA = DATABASE();                               -- 32 clés attendues (DP-06)
   SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE();  -- 24 attendues
   ```
6. **Seulement ensuite**, mettre à jour le backend (B.4), redémarrer (B.5), puis publier le
   frontend (voir `CHECKLIST-DEPLOIEMENT.md`, § 4).

---

## D. Ordre de mise en production [Dépôt `06-OUTILS-DEVOPS.md` + Proposé]

```
1. Sauvegarde de la base et des fichiers
2. Migration SQL (phpMyAdmin)              ← la base accepte l'ancien ET le nouveau code (migrations additives)
3. Backend : git pull (+ npm ci) + redémarrage
4. Contrôle de /health et d'un parcours de connexion
5. Frontend : publication Vercel (push sur main, ou promotion du déploiement)
6. Vérifications après déploiement (CHECKLIST)
```

Avec la configuration actuelle, l'étape 5 se produit **dès le push**, donc avant les étapes
2 à 4. Les solutions sont décrites dans `CHECKLIST-DEPLOIEMENT.md`, § 4.

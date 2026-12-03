# Preuves techniques — Démarche DevOps

**Commit analysé :** `e67fb63` · **Date de l'analyse :** 26/11/2026

> Les extraits sont copiés depuis `git show e67fb63:<fichier>`. Les valeurs de développement
> de `docker-compose.yml` sont masquées.
>
> **Statuts :**
> - **Vérifié** : par commande ou exécution dans cette analyse ou en DP-07 (local) ;
> - **Capture candidate** : déclaré d'après les captures de la candidate ;
> - **Historique** : opération observée le 26/11/2026, sans preuve conservée ;
> - **Documenté** ;
> - **À capturer**.
>
> **Compétences visées** (activité-type 3) :
> - **C-Tests** : préparer et exécuter les plans de tests ;
> - **C-Déploiement** : préparer et documenter le déploiement ;
> - **C-DevOps** : contribuer à la mise en production dans une démarche DevOps.

## P1. Historique Git

- **Commandes** : `git rev-list --count --all` → 58 ; `git log --reverse` → `f8fcc5f`
  (21/06/2026) ; `git log -1` → `e67fb63` (26/11/2026) ; `git branch -a` → `main`,
  `origin/main` ; `git tag` → aucun ; `git rev-list --count origin/main..HEAD` → 0.
- **Commit** : de `f8fcc5f` à `e67fb63`.
- **Explication** : travail versionné en continu (25 commits en novembre), convention
  `type(portée): description` respectée par les 41 commits depuis le 13/10/2026, corrections
  de sécurité tracées. **Limites** : une seule branche, aucun tag, aucune PR.
- **Compétence** : C-DevOps (gestion de versions).
- **Statut** : **Vérifié**. Détail : `HISTORIQUE-GIT.md`.

## P2. Configuration Docker (développement)

- **Fichiers** : `docker-compose.yml` (commit d'origine `f8fcc5f`, modifié jusqu'à `ebcac11`), `backend/Dockerfile`

````yaml
 8 │   # ── BASE DE DONNÉES MySQL ─────────────────────────────────
 9 │   mysql:
10 │     image: mysql:8.0
11 │     container_name: coccinelles-mysql
12 │     restart: unless-stopped
13 │     environment:
14 │       MYSQL_ROOT_PASSWORD: <masqué>        # Mot de passe root (à changer en prod)
15 │       MYSQL_DATABASE:      coccinelles_db      # Créer la BDD automatiquement
16 │       MYSQL_USER:          coccinelles_user    # Utilisateur dédié
17 │       MYSQL_PASSWORD:      <masqué>    # Mot de passe utilisateur
18 │     ports:
19 │       - "3306:3306"                            # Exposer le port MySQL
20 │     volumes:
21 │       - mysql_data:/var/lib/mysql              # Persister les données
22 │       - ./database/schema.sql:/docker-entrypoint-initdb.d/01-schema.sql # Initialiser le schéma
23 │     networks:
24 │       - coccinelles-network
25 │     healthcheck:
26 │       test:     ["CMD", "mysqladmin", "ping", "-h", "localhost", "-u", "root", "-p<masqué>"]
27 │       interval: 10s
28 │       timeout:  5s
29 │       retries:  10
30 │
31 │   # ── BACKEND Node.js ───────────────────────────────────────
32 │   backend:
33 │     build:
34 │       context:    ./backend
35 │       dockerfile: Dockerfile
36 │     container_name: coccinelles-backend
37 │     restart: unless-stopped
38 │     depends_on:
39 │       mysql:
40 │         condition: service_healthy              # Attendre que MySQL soit prêt
41 │     environment:
42 │       PORT:              3001
43 │       NODE_ENV:          development
44 │       FRONTEND_URL:      http://localhost:3000
````
*Source : `docker-compose.yml`, lignes 8 à 44 (commit e67fb63).*

````dockerfile
 1 │ # Dockerfile backend — Node.js + Express
 2 │ FROM node:20-alpine
 3 │
 4 │ # Dossier de travail dans le container
 5 │ WORKDIR /app
 6 │
 7 │ # Copier les fichiers de dépendances
 8 │ COPY package*.json ./
 9 │
10 │ # Installer les dépendances
11 │ RUN npm install
12 │
13 │ # Copier le reste du code source
14 │ COPY . .
15 │
16 │ # Exposer le port backend
17 │ EXPOSE 3001
18 │
19 │ # Démarrer le serveur avec nodemon en développement
20 │ CMD ["npm", "run", "dev"]
````
*Source : `backend/Dockerfile`, lignes 1 à 20 (commit e67fb63).*

- **Explication** : environnement identique pour tout développeur. MySQL attend un bilan de
  santé avant le démarrage de l'API, et les dépendances sont isolées dans l'image.
  Production non conteneurisée. Le montage de `schema.sql` (ligne 22) expose l'AN-01 sur
  un volume vide (vérifié : 11 tables, DP-08).
- **Compétence** : C-Déploiement, C-DevOps.
- **Statut** : **Vérifié** (conteneurs actifs ; MySQL 8.0.46, Node 20.20.2).

## P3. Configuration Vercel

- **Fichier** : `frontend-web/vercel.json` (commits `f218d83`, `dfe9245`, `73daf57`…)

````json
 1 │ {
 2 │   "rewrites": [
 3 │     { "source": "/(.*)", "destination": "/index.html" }
 4 │   ],
 5 │   "headers": [
 6 │     {
 7 │       "source": "/(.*)",
 8 │       "headers": [
 9 │         {
10 │           "key": "Content-Security-Policy",
11 │           "value": "default-src 'self'; script-src 'self' https://accounts.google.com/gsi/client https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com/gsi/style; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https://alazzawi.alwaysdata.net; connect-src 'self' https://alazzawi.alwaysdata.net https://accounts.google.com/gsi/; frame-src https://accounts.google.com/gsi/ https://challenges.cloudflare.com; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
12 │         },
13 │         { "key": "Access-Control-Allow-Origin", "value": "https://les-coccinelles.vercel.app" },
14 │         { "key": "X-Content-Type-Options", "value": "nosniff" },
15 │         { "key": "X-Frame-Options", "value": "DENY" },
16 │         { "key": "Referrer-Policy", "value": "strict-origin-when-cross-origin" },
17 │         { "key": "Permissions-Policy", "value": "camera=(), microphone=(), geolocation=()" }
18 │       ]
19 │     },
20 │     {
21 │       "source": "/service-worker.js",
22 │       "headers": [
23 │         { "key": "Cache-Control", "value": "no-cache, no-store, must-revalidate" }
24 │       ]
25 │     },
26 │     {
27 │       "source": "/manifest.json",
28 │       "headers": [
29 │         { "key": "Cache-Control", "value": "no-cache" },
30 │         { "key": "Content-Type", "value": "application/manifest+json" }
31 │       ]
32 │     }
33 │   ]
34 │ }
````
*Source : `frontend-web/vercel.json`, lignes 1 à 34 (commit e67fb63).*

- **Explication** : routage SPA, sécurité (CSP, anti-iframe, CORS) et cache adapté à la PWA,
  **versionnés avec le code**.
- **Réglages de l'interface** [Capture candidate] : Create React App, Root Directory
  `frontend-web`, Output `build`, Build Command par défaut, Node 24.x, branche `main`,
  `e67fb63` « Ready » (34 s), aucun Deployment Check, Rolling Releases désactivé, rétention
  30 jours.
- **Compétence** : C-Déploiement.
- **Statut** : **Vérifié** (fichier) ; réglages : **Capture candidate** ; en-têtes servis :
  **À capturer**.

## P4. Scripts npm

````json
 6 │   "scripts": {
 7 │     "start": "node server.js",
 8 │     "dev": "nodemon server.js",
 9 │     "seed": "cross-env NODE_PATH=./node_modules node ../database/seeds/index.js"
10 │   },
````
*Source : `backend/package.json`, lignes 6 à 10 (commit e67fb63).*

````json
28 │   "scripts": {
29 │     "start": "cross-env NODE_OPTIONS=--no-deprecation react-scripts start",
30 │     "build": "cross-env NODE_OPTIONS=--no-deprecation INLINE_RUNTIME_CHUNK=false react-scripts build"
31 │   },
````
*Source : `frontend-web/package.json`, lignes 28 à 31 (commit e67fb63).*

- **Explication** : `npm start` est la commande de production (AlwaysData :
  [Capture candidate]) ; `dev` sert à Docker ; `build` produit une compilation compatible CSP.
  **Aucun script `test`.**
- **Compétence** : C-Déploiement.
- **Statut** : **Vérifié** (build) ; commande AlwaysData : **Capture candidate**.

## P5. Procédure AlwaysData documentée

- **Fichier** : `coccinelles-docs/06-OUTILS-DEVOPS.md` (créé par `f8fcc5f`, dernière modification `a3e22a1` le 12/11/2026)

````markdown
65 │ ### API et base de données — Alwaysdata
66 │ - Site de type **Node.js** ; l'API est servie sous le chemin `/api-coccinelles`
67 │   (variable `MOUNT_PREFIX`, retirée par `server.js`) et écoute sur l'IP imposée
68 │   par l'hébergeur (variable `IP`).
69 │ - Base **MariaDB** administrée par phpMyAdmin ; schéma initial :
70 │   `database/schema.alwaysdata.sql`.
71 │ - Variables d'environnement : celles de `backend/.env.example` (+ `MOUNT_PREFIX`,
72 │   `IP`, `NODE_ENV=production`, secrets JWT, SMTP, Google, Turnstile).
73 │ - Le déploiement du backend est **manuel** (voir procédure).
74 │
75 │ ### Procédure de mise en production d'une évolution
76 │ ```
77 │ 1. Développer et tester en local (Docker)
78 │ 2. Commit + push sur main            → Vercel redéploie le frontend automatiquement
79 │ 3. Si la base change : exécuter la nouvelle migration (database/migrations/00X_*.sql)
80 │    dans phpMyAdmin d'Alwaysdata AVANT de mettre à jour l'API
81 │ 4. Mettre à jour le code backend sur Alwaysdata (SFTP ou git pull), sans toucher .env
82 │ 5. Redémarrer le site Node.js dans l'interface Alwaysdata
83 │ 6. Vérifier : /api-coccinelles/health, connexion complète (code 2FA reçu),
84 │    numéro de version en pied de page du site
85 │ ```
86 │ > Ordre important : un frontend qui attend une nouvelle route ne fonctionne
87 │ > qu'une fois l'API et la base à jour (ex. double authentification → migration 006).
````
*Source : `coccinelles-docs/06-OUTILS-DEVOPS.md`, lignes 65 à 87 (commit e67fb63).*

- **Explication** : déploiement manuel ordonné (migration avant API). Pratiqué le 26/11/2026
  (Historique). La ligne 81 mentionne un `.env`, alors que les variables sont saisies dans la
  configuration du site : **incohérence de documentation** relevée en DP-08.
- **Compétence** : C-DevOps.
- **Statut** : **Documenté** ; exécution : **Historique** ; configuration : **Capture
  candidate** (Node.js, `npm start`, `les-coccinelles/backend`, `NODE_ENV=production`).

## P6. Résultats de compilation

- **Sources** : `DP-07-TESTS/journaux/build-production.log` (build A, 26/11/2026) ;
  `DP-09-DEVOPS/journaux/build-b.log` (build B, même jour).

```
Build A — Compiled successfully. 287.03 kB build\static\js\main.1c5ed416.js · real 0m23.202s
Build B — Compiled successfully. 287.03 kB build-b\static\js\main.41134449.js
Vercel (e67fb63) — « Ready », 34 s                       [Capture candidate]
```
- **Explication** : la compilation est reproductible. **Une compilation réussie ne valide
  pas les tests** : au même commit, DP-07 relève 7 cas KO.
- **Compétence** : C-Tests, C-DevOps.
- **Statut** : **Vérifié** (local, Node 24.14) ; Vercel : **Capture candidate**.

## P7. Service Worker (Workbox)

- **Fichier** : `frontend-web/src/service-worker.js` (commit `73daf57`)

````javascript
30 │ // Le nouveau service worker prend le contrôle des onglets dès son activation
31 │ clientsClaim();
32 │
33 │ // Supprime les caches laissés par les anciennes versions de Workbox
34 │ cleanupOutdatedCaches();
35 │
36 │ // Pré-cache des fichiers générés par le build (JS, CSS, index.html...).
37 │ // self.__WB_MANIFEST est remplacé au build par la liste des fichiers
38 │ // avec leur empreinte : une nouvelle version = un nouveau cache.
39 │ precacheAndRoute(self.__WB_MANIFEST);
40 │
41 │ // Vrai si l'adresse appartient au site lui-même ET n'est pas une donnée privée
42 │ const estFichierDuSite = (url) =>
43 │   url.origin === self.location.origin &&   // Même domaine que le site
44 │   !url.pathname.startsWith('/api') &&      // Jamais l'API
45 │   !url.pathname.startsWith('/uploads');    // Jamais les fichiers envoyés
46 │
47 │ // Vrai si le chemin ressemble à un fichier (ex : /images/logo.png)
48 │ const regexFichier = /\/[^/?]+\.[^/]+$/;
49 │
50 │ // ------------------------------------------------------------
51 │ // Navigation (React Router) : on sert toujours index.html, même
52 │ // hors ligne. React affiche ensuite la bonne page.
53 │ // ------------------------------------------------------------
54 │ registerRoute(
55 │   ({ request, url }) =>
56 │     request.mode === 'navigate' &&         // Ouverture d'une page
57 │     estFichierDuSite(url) &&
58 │     !regexFichier.test(url.pathname),      // Pas un vrai fichier (PDF...)
59 │   createHandlerBoundToURL(process.env.PUBLIC_URL + '/index.html')
60 │ );
61 │
62 │ // ------------------------------------------------------------
63 │ // Fichiers publics du dossier /public (logo, icônes, theme-init.js...) :
64 │ // servis depuis le cache puis mis à jour en arrière-plan.
65 │ // ------------------------------------------------------------
66 │ registerRoute(
67 │   ({ request, url }) =>
68 │     estFichierDuSite(url) &&
69 │     ['image', 'script', 'style', 'font'].includes(request.destination),
70 │   new StaleWhileRevalidate({
71 │     cacheName: 'coccinelles-fichiers-publics',
72 │     plugins: [
73 │       // Limite la taille du cache : 60 fichiers, 30 jours maximum
74 │       new ExpirationPlugin({ maxEntries: 60, maxAgeSeconds: 30 * 24 * 60 * 60 })
75 │     ]
76 │   })
77 │ );
````
*Source : `frontend-web/src/service-worker.js`, lignes 30 à 77 (commit e67fb63).*

- **Explication** : pré-cache versionné ; jamais `/api` ni `/uploads` ; mise à jour à la
  demande.
- **Compétence** : C-DevOps (livraison aux clients), sécurité.
- **Statut** : **Vérifié** (DP-07 : T-PWA-02 à 04 ; test de mise à jour DP-09).

## P8. Gestion de la version

````javascript
10 │ export const VERSION_APPLICATION = '1.3.0';
````
*Source : `frontend-web/src/config/version.js`, ligne 10 (commit e67fb63).*

````jsx
205 │             <p>© {new Date().getFullYear()} Les Coccinelles · v{VERSION_APPLICATION}</p>
````
*Source : `frontend-web/src/layouts/PublicLayout/PublicLayout.jsx`, ligne 205 (commit e67fb63).*

- **Commit** : `37e9602` (12/11/2026, dernière augmentation).
- **Explication** : numéro affiché dans le pied de page ; **inchangé depuis 12 commits**.
- **Compétence** : C-DevOps (identification des versions).
- **Statut** : **Vérifié** (`v1.3.0` dans le build) ; limite constatée.

## P9. Détection des mises à jour de la PWA

````javascript
60 │ // Surveille l'installation d'une nouvelle version
61 │ const surveillerMisesAJour = (registration) => {
62 │   // Cas 1 : une version attendait déjà à l'ouverture du site
63 │   if (registration.waiting && navigator.serviceWorker.controller) {
64 │     signalerMiseAJour(registration.waiting);
65 │   }
66 │
67 │   // Cas 2 : une nouvelle version est trouvée pendant l'utilisation
68 │   registration.addEventListener('updatefound', () => {
69 │     const nouveau = registration.installing;
70 │     if (!nouveau) return;
71 │
72 │     nouveau.addEventListener('statechange', () => {
73 │       // "installed" + un ancien service worker actif = vraie mise à jour
74 │       // (sans ancien service worker, c'est la toute première visite :
75 │       // rien à signaler, le site est déjà à jour)
76 │       if (nouveau.state === 'installed' && navigator.serviceWorker.controller) {
77 │         signalerMiseAJour(nouveau);
78 │       }
79 │     });
80 │   });
81 │
82 │   // Vérification régulière + à chaque retour sur l'application
83 │   setInterval(() => registration.update().catch(() => {}), INTERVALLE_VERIFICATION);
84 │   document.addEventListener('visibilitychange', () => {
85 │     if (document.visibilityState === 'visible') {
86 │       registration.update().catch(() => {}); // Hors ligne : on réessaiera plus tard
87 │     }
88 │   });
89 │ };
````
*Source : `frontend-web/src/serviceWorkerRegistration.js`, lignes 60 à 89 (commit e67fb63).*

````javascript
40 │ // Active la nouvelle version puis recharge la page une seule fois
41 │ export const appliquerMiseAJour = () => {
42 │   // Aucune version en attente : simple rechargement
43 │   if (!serviceWorkerEnAttente) {
44 │     window.location.reload();
45 │     return;
46 │   }
47 │
48 │   // Rechargement dès que la nouvelle version a pris le contrôle
49 │   let dejaRecharge = false;
50 │   navigator.serviceWorker.addEventListener('controllerchange', () => {
51 │     if (dejaRecharge) return; // Évite une boucle de rechargements
52 │     dejaRecharge = true;
53 │     window.location.reload();
54 │   });
55 │
56 │   // Demande au service worker en attente de s'activer tout de suite
57 │   serviceWorkerEnAttente.postMessage({ type: 'SKIP_WAITING' });
58 │ };
````
*Source : `frontend-web/src/serviceWorkerRegistration.js`, lignes 40 à 58 (commit e67fb63).*

- **Commit** : `73daf57`.
- **Test réel** (26/11/2026 22:57, local) : bandeau affiché à la publication du build B ;
  après « Mettre à jour », la page passe de `main.1c5ed416.js` à `main.41134449.js` et
  l'ancien fichier est retiré du pré-cache (`journaux/resultat-maj-pwa.json`,
  `captures/pwa-*.png`).
- **Compétence** : C-DevOps, C-Tests.
- **Statut** : **Vérifié** (local, navigateur de bureau).

## P10. Route de santé et démarrage

````javascript
141 │ // ── ROUTE DE SANTÉ (vérifier que le serveur fonctionne) ─────────────
142 │ app.get('/health', (req, res) => {
143 │   res.json({ status: 'ok', message: 'Serveur Les Coccinelles opérationnel' });
144 │ });
````
*Source : `backend/server.js`, lignes 141 à 144 (commit e67fb63).*

````javascript
178 │ sequelize.authenticate() // Vérifier la connexion à la BDD
179 │   .then(() => {
180 │     console.log('✅ Base de données connectée');
181 │     app.listen(PORT, IP, () => {
182 │       console.log(`🚀 Serveur démarré sur http://localhost:${PORT}`);
183 │     });
184 │     // Suppression des comptes non confirmés sous 24 h (au démarrage puis chaque heure)
185 │     demarrerNettoyageAutomatique();
186 │   })
187 │   .catch(err => {
188 │     console.error('❌ Erreur connexion BDD :', err.message);
189 │     console.log('⚠️  Démarrage sans BDD (mode dégradé)');
190 │     app.listen(PORT, IP, () => {
191 │       console.log(`🚀 Serveur démarré sur http://localhost:${PORT}`);
192 │     });
193 │   });
````
*Source : `backend/server.js`, lignes 178 à 193 (commit e67fb63).*

- **Explication** : point de contrôle de disponibilité ; vérification de la base **au
  démarrage**. Limite : `/health` ne teste pas la base (mode dégradé).
- **Compétence** : C-DevOps (exploitation).
- **Statut** : **Vérifié** en local ; production : **Historique**, **À capturer**.

## P11. Migrations SQL de la livraison du 26/11

````sql
15 │ CREATE TABLE IF NOT EXISTS appareils_confiance (
16 │   id               INT AUTO_INCREMENT PRIMARY KEY,
17 │   user_id          INT NOT NULL,                        -- Compte concerné
18 │   cle_empreinte    CHAR(64) NOT NULL,                   -- Empreinte HMAC de la clé gardée par le navigateur
19 │   expire_le        DATETIME NOT NULL,                   -- Fin de la confiance (30 jours ou 24 heures)
20 │   created_at       DATETIME DEFAULT CURRENT_TIMESTAMP,  -- Date de la confiance (sert à recalculer la durée selon le rôle)
21 │   FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
22 │   UNIQUE KEY unique_cle (cle_empreinte),
23 │   INDEX idx_appareils_user (user_id)
24 │ );
````
*Source : `database/migrations/009_appareils_confiance.sql`, lignes 15 à 24 (commit e67fb63).*

````sql
13 │ ALTER TABLE users
14 │   ADD COLUMN suppression_demandee_le DATETIME NULL AFTER actif; -- Date de la demande de suppression (NULL = aucune)
````
*Source : `database/migrations/010_suppression_compte.sql`, lignes 13 à 14 (commit e67fb63).*

- **Commits** : `98b8226` (009), `94ec0e5` (010).
- **Explication** : migrations **SQL manuelles**, et non Sequelize ; 009 est rejouable, 010
  ne l'est pas.
- **Production** : 24 tables, MariaDB 11.4.13 [Capture candidate] ; exécution [Historique] ;
  colonne de la migration 010 : **À capturer**.
- **Compétence** : C-Déploiement, C-DevOps.
- **Statut** : **Vérifié** (fichiers) ; application : **Historique**.

## P12. Résultats des tests DP-07

- **Source** : `DP-07-TESTS/RESULTATS-TESTS.md`, `journaux/resultats.json` (26/11/2026,
  environnement local isolé, commit `e67fb63`).
- **Synthèse** : 55 cas prévus, 50 exécutés, **43 OK, 7 KO**, 4 non exécutés, 1 repris ;
  86,0 %. Les KO correspondent aux anomalies AN-01 à AN-07 ; l'AN-08 est à confirmer.
- **Compétence** : C-Tests.
- **Statut** : **Vérifié** (local, et non la production).

## P13. Corrections de sécurité versionnées

**c4cd879** (12/11/2026) — compteur 2FA, `backend/src/services/deuxFacteurs.service.js` :
le nouveau code ne remet plus `tentatives` à zéro. Non-régression : DP-07 T-AUTH-08 **OK**.

**e67fb63** (26/11/2026) — liste blanche et protection des fichiers :

````javascript
 5 │ // Champs qu'un formulaire peut modifier (liste blanche). Tout le reste est
 6 │ // ignoré : user_id (déplacer l'enfant sur un autre compte), photo (chemin de
 7 │ // fichier : la suppression de compte effacerait le fichier d'une autre
 8 │ // famille), actif, jours_presence (route dédiée)...
 9 │ const CHAMPS_MODIFIABLES = ['prenom', 'nom', 'date_naissance', 'sexe', 'allergies', 'medicaments', 'medecin_nom', 'medecin_tel'];
10 │ const champsAutorises = (corps) =>
11 │   Object.fromEntries(CHAMPS_MODIFIABLES.filter(c => corps[c] !== undefined).map(c => [c, corps[c]]));
````
*Source : `backend/src/controllers/enfantController.js`, lignes 5 à 11 (commit e67fb63).*

````javascript
48 │ // Vrai si un fichier est encore utilisé par une AUTRE ligne de la base.
49 │ // Appelé après la suppression du compte : ses propres lignes n'existent
50 │ // plus, donc toute référence restante appartient à quelqu'un d'autre et
51 │ // le fichier est conservé (défense contre un chemin enregistré à tort).
52 │ const fichierEncoreUtilise = async (cheminFichier) => {
53 │   const nom = path.basename(cheminFichier).replace(/[\\%_]/g, c => `\\${c}`); // Échappe les jokers de LIKE
54 │   for (const [table, colonne] of COLONNES_FICHIERS) {
55 │     const [lignes] = await sequelize.query(
56 │       `SELECT 1 FROM ${table} WHERE ${colonne} LIKE :motif LIMIT 1`, // Tables et colonnes : liste fixe ci-dessus
57 │       { replacements: { motif: `%${nom}%` } }
58 │     );
59 │     if (lignes.length) return true;
60 │   }
61 │   return false;
62 │ };
````
*Source : `backend/src/services/suppressionCompte.service.js`, lignes 48 à 62 (commit e67fb63).*

**dfe9245** (13/10/2026) — à la suite de l'audit ZAP :

````javascript
150 │ app.use((err, req, res, next) => {
151 │   if (err.message === 'Origine non autorisée par CORS') {
152 │     return res.status(403).json({ success: false, message: 'Origine non autorisée' });
153 │   }
154 │   next(err);
155 │ });
````
*Source : `backend/server.js`, lignes 150 à 155 (commit e67fb63).*

- **Explication** : chaque faille est corrigée dans un commit dédié, avec un message
  explicatif, et testée.
- **Compétence** : C-DevOps (amélioration continue), C-Tests.
- **Statut** : **Vérifié** (commits ; tests DP-07 et DP-03).

## P14. Documentation des opérations de mise en production

| Document | Contenu | Statut |
|---|---|---|
| `06-OUTILS-DEVOPS.md`, lignes 53-93 | Hébergements, procédure, versions | Documenté |
| `DP-08-DEPLOIEMENT/` | Guides local et production, variables, sauvegarde, checklists | Documenté (26/11/2026) |
| `DP-09-DEVOPS/ETUDE-CAS-MISE-EN-PRODUCTION.md` | Livraison du 26/11 | Documenté |
| Journal de mise en production horodaté | — | **Absent** (proposé) |

## Captures complémentaires nécessaires

Les captures déjà fournies par la candidate couvrent la configuration Vercel, le site
AlwaysData, `NODE_ENV`, MariaDB 11.4.13 et les 24 tables. **Restent à prendre**, en masquant
les secrets et les identifiants :

| # | Capture | Prouve |
|---|---|---|
| K1 | Vercel → Deployments : liste montrant **plusieurs** déploiements successifs (dont `98b8226`, `94ec0e5`, `e67fb63`) et leurs heures | Publication automatique à chaque push ; horodatage de la livraison |
| K2 | Vercel → déploiement `e67fb63` → **Build Logs** (« Compiled successfully ») | Build réel de production |
| K3 | AlwaysData → **version exacte de Node.js** (ou `node -v` en SSH) | Écart 20 / 24 levé |
| K4 | SSH : `git -C ~/les-coccinelles log -1 --format='%h %ad %s'` | Commit réellement en service côté API |
| K5 | phpMyAdmin : `SHOW COLUMNS FROM users LIKE 'suppression_demandee_le'` et `SHOW CREATE TABLE appareils_confiance` | Migrations 010 et 009 appliquées |
| K6 | Navigateur : `…/api-coccinelles/health` + DevTools → en-têtes (HSTS, CSP) | Santé et sécurité en production |
| K7 | AlwaysData → **journaux** du site après redémarrage (« Base de données connectée », « Serveur email connecté ») | Démarrage correct |
| K8 | AlwaysData → **sauvegardes** (existence, fréquence, rétention) | Point non confirmé : le plus important |
| K9 | Pied de page du site en production (`v1.3.0`) | Version affichée (et sa limite) |
| K10 | Téléphone : PWA installée + bandeau « Nouvelle version disponible » après une publication | Mise à jour réelle hors du test local |
| K11 | GitHub → onglet **Projects** (ou outil de suivi utilisé) | Planification (non confirmée) |
| K12 | GitHub → Insights → Commits / réseau | Rythme et linéarité de l'historique |

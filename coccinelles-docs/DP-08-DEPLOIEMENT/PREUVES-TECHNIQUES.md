# Preuves techniques — Déploiement

**Commit analysé :** `e67fb63` · **Date de l'analyse :** 26/11/2026

> Les extraits sont **copiés tels quels** depuis le commit `e67fb63` par un script
> (`git show e67fb63:<fichier>`), avec leurs numéros de ligne.
> **Masquage** : les valeurs de développement écrites en clair dans `docker-compose.yml`
> (mots de passe MySQL, secrets JWT de développement) sont remplacées par `<masqué>`.
>
> **Statuts :**
> - **vérifié** : exécuté ou mesuré ;
> - **documenté** : présent dans le dépôt ;
> - **proposé** : recommandation ;
> - **à confirmer** : depuis les interfaces Vercel ou AlwaysData.

## 1. Configuration Docker Compose

- **Fichier** : `docker-compose.yml` — **Lignes** : 8-29 (MySQL) et 31-64 (backend)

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
````
*Source : `docker-compose.yml`, lignes 8 à 29 (commit e67fb63).*

````yaml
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
45 │       DB_HOST:           mysql                  # Nom du service Docker
46 │       DB_PORT:           3306
47 │       DB_NAME:           coccinelles_db
48 │       DB_USER:           coccinelles_user
49 │       DB_PASSWORD:       <masqué>        # Doit correspondre à MYSQL_PASSWORD
50 │       JWT_SECRET:        <masqué>
51 │       JWT_EXPIRES_IN:    15m
52 │       JWT_REFRESH_SECRET: <masqué>
53 │       JWT_REFRESH_EXPIRES_IN: 7d
54 │       GOOGLE_CLIENT_ID:  ${GOOGLE_CLIENT_ID:-}  # Lu depuis le fichier .env à la racine (vide = Google désactivé)
55 │       # Anti-robot Cloudflare : lu depuis le .env à la racine, clé de TEST par défaut (toujours valide)
56 │       TURNSTILE_SECRET_KEY: ${TURNSTILE_SECRET_KEY:-1x0000000000000000000000000000000AA}
57 │     ports:
58 │       - "3001:3001"
59 │     volumes:
60 │       - ./backend:/app                          # Hot reload en développement
61 │       - /app/node_modules                       # Exclure node_modules
62 │       - ./backend/uploads:/app/uploads          # Persister les fichiers uploadés
63 │     networks:
64 │       - coccinelles-network
````
*Source : `docker-compose.yml`, lignes 31 à 64 (commit e67fb63).*

- **Rôle** : environnement de développement en 3 conteneurs.
- **Explication** : MySQL 8.0 avec bilan de santé ; le backend attend que MySQL soit
  « healthy » (`depends_on` + `service_healthy`). Le code est monté en volume pour le
  rechargement à chaud, `node_modules` est isolé, `uploads` est persisté. Les clés
  Google / Turnstile viennent d'un `.env` à la racine (`${…:-défaut}`).
- **Point critique** : la ligne 22 monte `schema.sql` comme script d'initialisation. En raison
  de l'AN-01, l'installation sur un volume vide échoue **silencieusement** : 11 tables sur 24
  après le redémarrage automatique.
- **Statut** : **vérifié** (conteneurs actifs ; initialisation reproduite le 26/11/2026 dans
  un conteneur jetable : code de sortie 1, puis 11 tables).

## 2. Dockerfile du backend

- **Fichier** : `backend/Dockerfile` — **Lignes** : 1-20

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

- **Rôle** : image de l'API pour le développement.
- **Explication** : base `node:20-alpine` ; `package*.json` est copié **avant** le code, pour
  profiter du cache Docker des dépendances ; démarrage avec `npm run dev` (nodemon).
  L'image n'est **pas** destinée à la production : `npm install` au lieu de
  `npm ci --omit=dev`, nodemon, utilisateur root. AlwaysData exécute le code directement,
  sans cette image.
- **Statut** : **vérifié** (image `code-backend` utilisée par `coccinelles-backend` et par
  la campagne DP-07 ; `node -v` = v20.20.2).

## 3. Dockerfile du frontend

- **Fichier** : `frontend-web/Dockerfile` — **Lignes** : 1-14

````dockerfile
 1 │ # Dockerfile frontend — React
 2 │ FROM node:20-alpine
 3 │
 4 │ WORKDIR /app
 5 │
 6 │ COPY package*.json ./
 7 │ RUN npm install
 8 │
 9 │ COPY . .
10 │
11 │ EXPOSE 3000
12 │
13 │ # Démarrer le serveur de développement React
14 │ CMD ["npm", "start"]
````
*Source : `frontend-web/Dockerfile`, lignes 1 à 14 (commit e67fb63).*

- **Rôle** : serveur de **développement** React (port 3000).
- **Explication** : `npm start` lance le serveur de développement (rechargement à chaud, pas
  de Service Worker). La production n'utilise pas cette image : Vercel compile avec
  `npm run build`.
- **Statut** : **documenté** (conteneur `coccinelles-frontend` actif).

## 4. Configuration Vercel

- **Fichier** : `frontend-web/vercel.json` — **Lignes** : 1-34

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

- **Rôle** : routage SPA, en-têtes de sécurité, cache de la PWA.
- **Explication** : la réécriture des lignes 2-4 renvoie toute URL inconnue vers
  `index.html` (React Router). La CSP de la ligne 11 limite les scripts au site, à Google et
  à Cloudflare, et les appels réseau à l'API AlwaysData. `service-worker.js` n'est jamais mis
  en cache HTTP (lignes 20-25), sinon les mises à jour de la PWA seraient bloquées.
- **Statut** : **documenté** ; en-têtes réellement servis par Vercel : **à confirmer**
  (capture ou `curl -I`). Introduit par `f218d83` (réécriture) et `dfe9245` (en-têtes, à la
  suite de l'audit ZAP).

## 5. Serveur Express pour AlwaysData : `MOUNT_PREFIX`

- **Fichier** : `backend/server.js` — **Lignes** : 17-30

````javascript
17 │ // ── PRÉFIXE D'HÉBERGEMENT (AlwaysData) ──────────────────────────────
18 │ // Sur AlwaysData, le site est joignable via un chemin (ex: /api-coccinelles)
19 │ // plutôt qu'un sous-domaine dédié. AlwaysData transmet l'URL complète telle
20 │ // quelle (sans retirer ce préfixe), donc on le retire nous-mêmes avant que
21 │ // les routes ne voient la requête. MOUNT_PREFIX est vide en local/Docker.
22 │ const MOUNT_PREFIX = process.env.MOUNT_PREFIX || '';
23 │ if (MOUNT_PREFIX) {
24 │   app.use((req, res, next) => {
25 │     if (req.url.startsWith(MOUNT_PREFIX)) {
26 │       req.url = req.url.slice(MOUNT_PREFIX.length) || '/';
27 │     }
28 │     next();
29 │   });
30 │ }
````
*Source : `backend/server.js`, lignes 17 à 30 (commit e67fb63).*

- **Rôle** : servir l'API sous un chemin (`/api-coccinelles`) au lieu d'un sous-domaine.
- **Explication** : AlwaysData transmet l'URL complète. Ce middleware retire le préfixe
  **avant** toutes les routes : `/api-coccinelles/api/auth/login` devient
  `/api/auth/login`. Si la variable est vide (local, Docker), il n'est pas installé.
- **Statut** : **documenté** (commit `2e29038`, 18/09/2026) ; valeur en production **à
  confirmer** (documentée : `/api-coccinelles`).

## 6. Serveur Express pour AlwaysData : adresse d'écoute

- **Fichier** : `backend/server.js` — **Lignes** : 171-193

````javascript
171 │ // ── DÉMARRAGE DU SERVEUR ─────────────────────────────────────────────
172 │ const PORT = process.env.PORT || 3001;
173 │ // Hébergeurs mutualisés type AlwaysData imposent d'écouter sur une IP
174 │ // précise (fournie via la variable IP, en IPv6) plutôt que sur toutes
175 │ // les interfaces. En local, IP n'existe pas : on écoute alors partout.
176 │ const IP = process.env.IP;
177 │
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
*Source : `backend/server.js`, lignes 171 à 193 (commit e67fb63).*

- **Rôle** : écouter sur l'IP et le port imposés par l'hébergeur.
- **Explication** : en local, `IP` est vide et Node écoute sur toutes les interfaces. Si la
  base est injoignable, le serveur démarre quand même (« mode dégradé »), ce qui rend la
  panne visible par `/health` (le serveur répond) et par les erreurs des routes. Le
  nettoyage automatique des comptes non confirmés démarre avec le serveur.
- **Statut** : **documenté** (commit `f218d83`) ; démarrage local **vérifié** (journaux DP-07 :
  « ✅ Base de données connectée », « 🚀 Serveur démarré »).

## 7. CORS et en-têtes de l'API

- **Fichier** : `backend/server.js` — **Lignes** : 46-71 et 76-96

````javascript
46 │ app.use(helmet({
47 │   hsts: {
48 │     maxAge:            31536000, // 1 an, en secondes
49 │     includeSubDomains: true,
50 │     preload:           true
51 │   },
52 │   contentSecurityPolicy: {
53 │     directives: {
54 │       defaultSrc: ["'self'"],
55 │       scriptSrc:  ["'self'"],
56 │       styleSrc:   ["'self'"],
57 │       imgSrc:     ["'self'", 'data:'], // data: pour les miniatures/base64 éventuelles
58 │       objectSrc:  ["'none'"],          // Bloque <object>/<embed> (vecteur XSS classique)
59 │       frameAncestors: ["'none'"]       // Interdit d'intégrer l'API dans une <iframe> (clickjacking)
60 │     }
61 │   }
62 │ }));
63 │
64 │ // Cache-Control restrictif sur toute l'API : les réponses contiennent
65 │ // des données personnelles (parents, enfants, messages...), donc on
66 │ // interdit leur mise en cache par le navigateur ou un proxy intermédiaire.
67 │ app.use('/api', (req, res, next) => {
68 │   res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
69 │   res.setHeader('Pragma', 'no-cache');
70 │   next();
71 │ });
````
*Source : `backend/server.js`, lignes 46 à 71 (commit e67fb63).*

````javascript
76 │ const ORIGINES_AUTORISEES = [
77 │   process.env.FRONTEND_URL || 'http://localhost:3000',
78 │   'http://localhost:3003',
79 │   'http://192.168.1.234:3003'
80 │ ];
81 │
82 │ // En développement uniquement : accepte aussi tout poste du réseau local
83 │ // (192.168.x.x, 10.x.x.x, 172.16-31.x.x) sur les ports 3000 à 3009, pour
84 │ // tester l'app depuis un autre ordinateur ou téléphone du même réseau.
85 │ const RESEAU_LOCAL = /^http:\/\/(192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+):300\d$/;
86 │ const estOrigineLocale = (origin) =>
87 │   process.env.NODE_ENV !== 'production' && RESEAU_LOCAL.test(origin);
88 │
89 │ app.use(cors({
90 │   origin: (origin, callback) => {
91 │     // origin est undefined pour les requêtes sans navigateur (ex: Postman, curl)
92 │     if (!origin || ORIGINES_AUTORISEES.includes(origin) || estOrigineLocale(origin)) return callback(null, true);
93 │     callback(new Error('Origine non autorisée par CORS'));
94 │   },
95 │   credentials: true                   // Autoriser les cookies et headers d'auth
96 │ }));
````
*Source : `backend/server.js`, lignes 76 à 96 (commit e67fb63).*

- **Rôle** : en-têtes de sécurité (Helmet) et liste blanche des origines.
- **Statut** : **vérifié** sur l'API locale (DP-07, 26/11/2026 : T-SEC-09 en-têtes,
  T-SEC-10 CORS 403 / 200).

## 8. Scripts npm

- **Fichiers** : `backend/package.json` — **Lignes** : 6-10 ; `frontend-web/package.json` — **Lignes** : 28-31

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

- **Rôle** : démarrage (`start` en production, `dev` sous Docker), données de démonstration
  (`seed`), compilation (`build`).
- **Explication** : `INLINE_RUNTIME_CHUNK=false` évite tout script en ligne dans
  `index.html`, ce qui est indispensable avec une CSP `script-src 'self'`. Il n'existe **aucun**
  script `test` (voir DP-07).
- **Statut** : **vérifié** (build du 26/11/2026, DP-07 T-FE-01) ; commande de démarrage
  configurée sur AlwaysData : **à confirmer**.

## 9. Exemples anonymisés de variables d'environnement

- **Fichiers** : `backend/.env.example` (lignes 1-37), `frontend-web/.env.example` (lignes 1-7)

````bash
 1 │ # Serveur
 2 │ PORT=3001
 3 │ NODE_ENV=development
 4 │ FRONTEND_URL=http://localhost:3000
 5 │
 6 │ # Base de données
 7 │ DB_HOST=localhost
 8 │ DB_PORT=3306
 9 │ DB_NAME=coccinelles_db
10 │ DB_USER=root
11 │ DB_PASSWORD=
12 │
13 │ # JWT
14 │ JWT_SECRET=change_this_secret_key_min_64_chars_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
15 │ JWT_EXPIRES_IN=15m
16 │ JWT_REFRESH_SECRET=change_this_refresh_secret_min_64_chars_xxxxxxxxxxxxxxxxxxxxxxx
17 │ JWT_REFRESH_EXPIRES_IN=7d
18 │
19 │ # Connexion avec Google (Client ID OAuth créé dans la Google Cloud Console)
20 │ # Laisser vide pour désactiver la connexion Google
21 │ GOOGLE_CLIENT_ID=
22 │
23 │ # Anti-robot Cloudflare Turnstile (clé secrète du widget créé sur dash.cloudflare.com)
24 │ # Vide = vérification désactivée en développement, formulaires bloqués en production.
25 │ # Clé de test (toujours valide) : 1x0000000000000000000000000000000AA
26 │ TURNSTILE_SECRET_KEY=
27 │
28 │ # Email
29 │ MAIL_HOST=smtp.gmail.com
30 │ MAIL_PORT=587
31 │ MAIL_USER=
32 │ MAIL_PASS=
33 │ MAIL_FROM=noreply@lescoccinelles.fr
34 │
35 │ # Upload
36 │ UPLOAD_MAX_SIZE=5242880
37 │ UPLOAD_PATH=./uploads
````
*Source : `backend/.env.example`, lignes 1 à 37 (commit e67fb63).*

````bash
1 │ REACT_APP_API_URL=http://localhost:3001/api
2 │ # Client ID Google (le même que GOOGLE_CLIENT_ID du backend). Vide = bouton Google masqué
3 │ REACT_APP_GOOGLE_CLIENT_ID=
4 │ # Clé publique Cloudflare Turnstile (anti-robot). Vide = case masquée.
5 │ # Clé de test (toujours valide) : 1x00000000000000000000AA
6 │ REACT_APP_TURNSTILE_SITE_KEY=
7 │ REACT_APP_NAME=Les Coccinelles
````
*Source : `frontend-web/.env.example`, lignes 1 à 7 (commit e67fb63).*

- **Rôle** : modèles versionnés ; les vrais `.env` sont ignorés par Git.
- **Explication** : ces fichiers ne contiennent que des valeurs fictives ou vides, et les
  clés de **test** publiques de Cloudflare. Écarts (variables inutilisées ou absentes) :
  `VARIABLES-ENVIRONNEMENT.md`, § 4.
- **Statut** : **documenté**.

## 10. Service Worker (cache de la PWA)

- **Fichier** : `frontend-web/src/service-worker.js` — **Lignes** : 39-77

````javascript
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
*Source : `frontend-web/src/service-worker.js`, lignes 39 à 77 (commit e67fb63).*

- **Rôle** : fonctionnement hors ligne de l'interface, sans aucune donnée personnelle en cache.
- **Statut** : **vérifié** (DP-07 : T-PWA-02 Service Worker actif, T-PWA-03 hors ligne,
  T-PWA-04 0 entrée privée sur 12).

## 11. Enregistrement du Service Worker

- **Fichier** : `frontend-web/src/serviceWorkerRegistration.js` — **Lignes** : 92-108

````javascript
 92 │ export const enregistrer = () => {
 93 │   // Pas de service worker en développement ni sur un vieux navigateur
 94 │   if (process.env.NODE_ENV !== 'production' || !estCompatible()) return;
 95 │
 96 │   // Attendre la fin du chargement pour ne pas ralentir l'affichage
 97 │   window.addEventListener('load', () => {
 98 │     const adresse = `${process.env.PUBLIC_URL}/service-worker.js`;
 99 │
100 │     navigator.serviceWorker
101 │       .register(adresse)
102 │       .then(surveillerMisesAJour)
103 │       .catch((erreur) => {
104 │         // Le site fonctionne normalement même sans service worker
105 │         console.error('Service worker non enregistré :', erreur);
106 │       });
107 │   });
108 │ };
````
*Source : `frontend-web/src/serviceWorkerRegistration.js`, lignes 92 à 108 (commit e67fb63).*

- **Explication** : le Service Worker n'est actif qu'en **production** (build). En
  développement, il garderait d'anciennes versions en cache.
- **Statut** : **vérifié** (actif sur le build de test, inactif en développement).

## 12. Gestion de la version

- **Fichiers** : `frontend-web/src/config/version.js` — **Lignes** : 1-10 ;
  `frontend-web/src/layouts/PublicLayout/PublicLayout.jsx` — **Ligne** : 205

````javascript
 1 │ // ============================================================
 2 │ // FICHIER  : version.js
 3 │ // RÔLE     : Numéro de version de l'application, affiché en bas
 4 │ //            du site. Permet de vérifier sur un téléphone (PWA
 5 │ //            installée) quelle version tourne réellement.
 6 │ //            À augmenter à chaque mise en ligne importante,
 7 │ //            en même temps que "version" dans package.json.
 8 │ // ============================================================
 9 │
10 │ export const VERSION_APPLICATION = '1.3.0';
````
*Source : `frontend-web/src/config/version.js`, lignes 1 à 10 (commit e67fb63).*

````jsx
205 │             <p>© {new Date().getFullYear()} Les Coccinelles · v{VERSION_APPLICATION}</p>
````
*Source : `frontend-web/src/layouts/PublicLayout/PublicLayout.jsx`, ligne 205 (commit e67fb63).*

- **Rôle** : identifier la version qui tourne, y compris dans une PWA installée.
- **Constat** : `1.3.0` depuis le commit `37e9602` (12/11/2026). Plusieurs livraisons ont eu
  lieu depuis (`e5ed4b8`, `aa6ced8`, `98b8226`, `94ec0e5`, `e67fb63`) sans changement de
  numéro.
- **Statut** : **documenté** ; règle d'incrémentation **non appliquée** (voir L8).

## 13. Organisation des scripts SQL

| Fichier | Rôle | Statut |
|---|---|---|
| `database/schema.sql` | Schéma complet ; monté au premier démarrage de MySQL sous Docker | ❌ AN-01 : 11 tables sur 24 (vérifié 26/11, MySQL 8.0) |
| `database/schema.alwaysdata.sql` | Même schéma sans `CREATE DATABASE` / `USE`, pour phpMyAdmin (commit `f218d83`) | ❌ AN-01 (vérifié 26/11, MariaDB 10.11 — DP-06, V4) |
| `database/migrations/001` → `010` | Évolutions **SQL** pour une base existante, à exécuter dans l'ordre ; pas de migrations Sequelize | Documenté ; 009 et 010 appliquées en production le 26/11 ([Historique]) |
| `database/donnees/fermetures_2026_2027.sql` | Données de contenu | Appliqué en production le 26/11 ([Historique]) |
| `database/seeds/index.js` | Démonstration (`npm run seed`) ; appelle `sequelize.sync()` | ⚠️ jamais en production |
| `coccinelles-docs/DP-06-BASE-DE-DONNEES/MPD.sql` | Structure réelle des 24 tables, **sans données** | Vérifié (DP-06, V6 ; base de test DP-07) |

## 14. Résultat de compilation (repris de DP-07)

Source : `coccinelles-docs/DP-07-TESTS/journaux/build-production.log`, compilation du
**26/11/2026** (campagne DP-07, test T-FE-01), commit `e67fb63`.
```
Creating an optimized production build...
Compiled successfully.
  287.03 kB  build\static\js\main.1c5ed416.js
  35.67 kB   build\static\css\main.f7332c61.css
real	0m23.202s
```
**Statut** : **vérifié** (code de sortie 0). Le build de Vercel lui-même n'a pas été observé :
journal de build Vercel **à confirmer** (capture).

## 15. Commandes de déploiement documentées

- **Fichier** : `coccinelles-docs/06-OUTILS-DEVOPS.md` — **Lignes** : 75-87

````markdown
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
*Source : `coccinelles-docs/06-OUTILS-DEVOPS.md`, lignes 75 à 87 (commit e67fb63).*

- **Statut** : **documenté**. Les étapes 3 à 5 ont été réalisées le 26/11/2026 ([Historique]).
  L'ordre réel entre l'étape 2 (publication automatique) et les étapes 3 à 5 n'est pas
  garanti (voir `CHECKLIST-DEPLOIEMENT.md`, § 4).

## 16. Historique Git de la configuration d'hébergement

| Commit | Date | Message (extrait) | Fichiers |
|---|---|---|---|
| `f218d83` | 18/09/2026 | Prépare le déploiement AlwaysData/Vercel : écoute sur l'IP fournie, schéma sans `CREATE DATABASE`, `vercel.json` pour le routage SPA | `server.js`, `schema.alwaysdata.sql`, `vercel.json` |
| `2e29038` | 18/09/2026 | Préfixe de montage configurable (`MOUNT_PREFIX`) : AlwaysData sert l'API sous `/api-coccinelles` sans retirer le préfixe | `server.js` |
| `dfe9245` | 13/10/2026 | En-têtes de sécurité (CSP, CORS) suite à l'audit ZAP ; build sans script en ligne | `server.js`, `package.json`, `vercel.json` |
| `ebcac11` | 05/11/2026 | Anti-robot Cloudflare Turnstile sur les formulaires publics | backend + frontend |
| `73daf57` | 11/11/2026 | Application installable, bandeau hors ligne et mises à jour (PWA) | frontend |
| `3e949da` | 11/11/2026 | Numéro de version affiché en bas du site (v1.1.0) | frontend |
| `37e9602` | 12/11/2026 | Fenêtre « Installez l'application » (v1.3.0) | frontend |

Commande : `git log --format='%h %ad %s' --date=short -i --grep="alwaysdata\|vercel\|deploy\|pwa\|version"`.

## 17. Captures d'écran à réaliser manuellement par la candidate

Ces captures sont **nécessaires** pour transformer les éléments « à confirmer » en preuves.
Avant chaque capture, **masquer** les valeurs des variables, les identifiants de compte et
toute donnée personnelle.

| # | Interface | Écran | Ce qu'il doit montrer | Confirme |
|---|---|---|---|---|
| C1 | Vercel | Project → Settings → General | Framework, Root Directory, Build / Install / Output | Guide A |
| C2 | Vercel | Settings → Git | Dépôt relié, **branche de production** | Guide A |
| C3 | Vercel | Settings → Environment Variables | **Noms** des 3 variables `REACT_APP_*` et leurs environnements (valeurs masquées) | Variables |
| C4 | Vercel | Deployments | Liste des déploiements, avec le commit `e67fb63` « Ready » | Déploiement automatique |
| C5 | Vercel | Un déploiement → Build Logs | « Compiled successfully » | Build de production |
| C6 | Vercel | Settings → Node.js Version (ou Build & Development) | Version de Node | Prérequis |
| C7 | Navigateur | DevTools → Network → en-têtes de `les-coccinelles.vercel.app` | CSP, `X-Frame-Options`, `Strict-Transport-Security` | Sécurité |
| C8 | AlwaysData | Web → Sites → site Node.js (détail) | Type Node.js, **version**, commande, répertoire de travail, adresse `/api-coccinelles` | Guide B |
| C9 | AlwaysData | Même écran → Variables d'environnement | **Noms** des variables (valeurs masquées), `NODE_ENV=production`, `MOUNT_PREFIX` | Variables |
| C10 | AlwaysData | Bases de données → MySQL/MariaDB | Base existante, version, interclassement (nom masqué) | Guide C |
| C11 | AlwaysData | Rubrique sauvegardes / restauration | Existence et fréquence des sauvegardes | **Sauvegarde (élément le plus important)** |
| C12 | AlwaysData | SSL / TLS (ou adresses) | Certificat actif | HTTPS |
| C13 | Terminal SSH | `git -C ~/les-coccinelles log -1 --format='%h %s'` | Commit déployé côté API | Cohérence frontend / API |
| C14 | Navigateur | `…/api-coccinelles/health` | `{"status":"ok"}` | Disponibilité |
| C15 | phpMyAdmin | Structure : nombre de tables + `SHOW COLUMNS FROM users` | 24 tables ; `suppression_demandee_le` présente | Migrations appliquées |
| C16 | AlwaysData | Logs du site Node.js | « Base de données connectée », « Serveur email connecté » | Démarrage correct |
| C17 | Site | Pied de page | `v1.3.0` | Version (et limite L8) |
| C18 | Téléphone | PWA installée + bandeau de mise à jour | Installation réelle | Non testée par DP-07 (T-PWA-05) |

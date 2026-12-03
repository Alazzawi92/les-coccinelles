# Inventaire des variables d'environnement

**Commit analysé :** `e67fb63` · **Date de l'analyse :** 26/11/2026

> **Méthode.** Inventaire construit uniquement à partir des fichiers d'exemple
> (`backend/.env.example`, `frontend-web/.env.example`), de `docker-compose.yml` et des
> références `process.env.*` du code (recherche dans `backend/`, `frontend-web/src`,
> `frontend-web/public`, `database/`). **Aucune valeur des fichiers `.env` réels n'est
> reproduite.** Seuls les **noms** des clés présentes dans les `.env` locaux ont été lus, pour
> comparaison.

**Légende :**
- **Obl.** = obligatoire en production ; **Fac.** = facultative ;
- **Conf.** = confidentielle (secret) ; **Pub.** = publique (peut apparaître dans le navigateur) ;
- les valeurs par défaut citées sont celles écrites **dans le code**, et ne sont jamais
  sensibles.

## 1. Backend (Node.js / Express)

En production, ces variables sont saisies dans la **configuration du site Node.js
AlwaysData**. Il n'y a pas de fichier `.env` sur le serveur : ce point a été constaté pendant
les opérations du 26/11/2026, où un script lancé en SSH ne trouvait pas les variables.
**À confirmer par une capture de l'interface d'administration.** En local, elles viennent de
`backend/.env` (lu par `dotenv`, `server.js` ligne 8) ou de `docker-compose.yml`.

| Variable | Env. | Statut | Description | Défaut dans le code | Nature | Utilisation (fichier : ligne) |
|---|---|---|---|---|---|---|
| `PORT` | dev, prod | Obl. (prod) | Port d'écoute de l'API | `3001` | Pub. | `backend/server.js` : 172 |
| `IP` | prod | Obl. (AlwaysData) | Adresse d'écoute imposée par l'hébergeur ; absente = toutes les interfaces | — (non défini) | Pub. | `backend/server.js` : 176 |
| `MOUNT_PREFIX` | prod | Obl. (AlwaysData) | Préfixe de chemin retiré des URL ; documenté `/api-coccinelles` (`06-OUTILS-DEVOPS.md`, ligne 66) | `''` | Pub. | `backend/server.js` : 22 |
| `NODE_ENV` | dev, prod | Obl. | `production` : Turnstile obligatoire, CORS du réseau local désactivé, logs SQL coupés | — | Pub. | `server.js` : 87 ; `src/config/database.js` : 13 ; `src/middlewares/turnstile.middleware.js` : 16 |
| `FRONTEND_URL` | dev, prod | Obl. | Origine autorisée par CORS et base des liens envoyés par email | `http://localhost:3000` (CORS seulement) | Pub. | `server.js` : 77 ; `src/services/mail.service.js` : 14, 35, 56, 125, 148 |
| `DB_HOST` | dev, prod | Obl. | Hôte MySQL / MariaDB | `localhost` | Conf. (faible) | `src/config/database.js` : 10 ; `scripts/importer-partenaires.js` : 75 |
| `DB_PORT` | dev, prod | Fac. | Port de la base | `3306` | Pub. | `src/config/database.js` : 11 |
| `DB_NAME` | dev, prod | Obl. | Nom de la base | `coccinelles_db` | Conf. (faible) | `src/config/database.js` : 6 ; `scripts/importer-partenaires.js` : 75 |
| `DB_USER` | dev, prod | Obl. | Utilisateur de la base | `root` | **Conf.** | `src/config/database.js` : 7 ; `scripts/importer-partenaires.js` : 75 |
| `DB_PASSWORD` | dev, prod | Obl. | Mot de passe de la base | `''` | **Conf.** | `src/config/database.js` : 8 |
| `JWT_SECRET` | dev, prod | Obl. | Signature des jetons d'accès. Sert **aussi** de clé maîtresse (HKDF) pour les codes 2FA et les appareils de confiance, et de repli pour les liens de fichiers signés | — (aucun : l'API ne peut pas signer sans) | **Conf.** | `src/config/jwt.js` : 8, 24 ; `src/services/deuxFacteurs.service.js` : 14 ; `src/services/appareilsConfiance.service.js` : 29 ; `src/utils/fichiersSignes.js` : 18 |
| `JWT_REFRESH_SECRET` | dev, prod | Obl. | Signature des jetons de rafraîchissement | — | **Conf.** | `src/config/jwt.js` : 17, 29 |
| `JWT_EXPIRES_IN` | dev, prod | Fac. | Durée du jeton d'accès | `15m` | Pub. | `src/config/jwt.js` : 9 |
| `JWT_REFRESH_EXPIRES_IN` | dev, prod | Fac. | Durée du jeton de rafraîchissement | `7d` | Pub. | `src/config/jwt.js` : 18 |
| `FILES_SECRET` | dev, prod | Fac. | Clé dédiée aux liens de fichiers signés ; absente = `JWT_SECRET` | `JWT_SECRET` | **Conf.** | `src/utils/fichiersSignes.js` : 18 |
| `GOOGLE_CLIENT_ID` | dev, prod | Fac. | Identifiant OAuth Google ; vide = connexion Google désactivée (503) | — | Pub. | `src/controllers/authController.js` : 197, 206 |
| `TURNSTILE_SECRET_KEY` | prod (dev fac.) | Obl. (prod) | Clé secrète Cloudflare Turnstile ; vide en production = formulaires bloqués (503) | — | **Conf.** | `src/middlewares/turnstile.middleware.js` : 11 |
| `MAIL_HOST` | dev, prod | Obl. | Serveur SMTP | `smtp.gmail.com` | Pub. | `src/config/mail.js` : 6 |
| `MAIL_PORT` | dev, prod | Fac. | Port SMTP (STARTTLS, `secure: false`) | `587` | Pub. | `src/config/mail.js` : 7 |
| `MAIL_USER` | dev, prod | Obl. | Compte SMTP ; destinataire de repli du formulaire de contact | — | **Conf.** | `src/config/mail.js` : 10 ; `src/routes/contact.routes.js` : 33 |
| `MAIL_PASS` | dev, prod | Obl. | Mot de passe SMTP (mot de passe d'application) | — | **Conf.** | `src/config/mail.js` : 11 |
| `MAIL_FROM` | dev, prod | Fac. | Expéditeur des emails ; destinataire du formulaire de contact | `noreply@lescoccinelles.fr` (`mail.service.js`) | Pub. | `src/services/mail.service.js` : 4 ; `src/routes/contact.routes.js` : 32, 33, 50 |

## 2. Frontend (React, Create React App)

Les variables `REACT_APP_*` sont **lues à la compilation** et **intégrées dans le JavaScript
envoyé au navigateur**. Elles sont donc toutes publiques par nature. En production, elles
sont saisies dans **Vercel → Settings → Environment Variables**. Après toute modification, un
**nouveau build** est nécessaire (« Redeploy »).

| Variable | Env. | Statut | Description | Défaut dans le code | Nature | Utilisation |
|---|---|---|---|---|---|---|
| `REACT_APP_API_URL` | dev, prod | Obl. (prod) | URL de base de l'API (en production : domaine AlwaysData + `MOUNT_PREFIX` + `/api`) | `http://localhost:3002/api` | Pub. | `frontend-web/src/services/api.js` : 10 |
| `REACT_APP_GOOGLE_CLIENT_ID` | dev, prod | Fac. | Même valeur que `GOOGLE_CLIENT_ID` ; vide = bouton Google masqué | — | Pub. | `src/components/ui/GoogleButton/GoogleButton.jsx` : 18 |
| `REACT_APP_TURNSTILE_SITE_KEY` | dev, prod | Obl. (prod) | Clé **publique** Turnstile ; vide = case anti-robot masquée | — | Pub. | `src/components/ui/Turnstile/Turnstile.jsx` : 19 |
| `NODE_ENV` | — | Automatique | Fixée par `react-scripts` (`production` au build) : active le Service Worker | — | Pub. | `src/serviceWorkerRegistration.js` : 94 |
| `PUBLIC_URL` | — | Automatique | Préfixe des ressources (vide : site servi à la racine) | `''` | Pub. | `src/service-worker.js` : 59 ; `src/serviceWorkerRegistration.js` : 98 ; `src/utils/menuPdf.js` : 89 |
| `INLINE_RUNTIME_CHUNK` | build | Fixée | `false` : aucun script en ligne, compatible avec la CSP | — | Pub. | `frontend-web/package.json` : 30 |
| `BUILD_PATH`, `GENERATE_SOURCEMAP` | build | Fac. | Options de `react-scripts`, utilisées seulement par la campagne DP-07 (dossier de sortie, cartes de source) | — | Pub. | Ligne de commande |

## 3. Docker Compose (développement local)

| Variable | Rôle | Emplacement |
|---|---|---|
| `GOOGLE_CLIENT_ID` | Lue depuis le fichier `.env` **à la racine** du dépôt et transmise au backend et au frontend | `docker-compose.yml` : 54, 78 |
| `TURNSTILE_SECRET_KEY` | Idem (backend) ; défaut : clé de **test** Cloudflare, publique et documentée | `docker-compose.yml` : 56 |
| `TURNSTILE_SITE_KEY` | Idem (frontend, devient `REACT_APP_TURNSTILE_SITE_KEY`) ; défaut : clé de test | `docker-compose.yml` : 80 |
| `MYSQL_ROOT_PASSWORD`, `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD` | Création de la base locale par l'image `mysql:8.0` | `docker-compose.yml` : 14-17 |
| `CHOKIDAR_USEPOLLING`, `WATCHPACK_POLLING` | Rechargement à chaud sous Docker Desktop / Windows | `docker-compose.yml` : 81-82 |

Les mots de passe MySQL et les secrets JWT écrits **en clair** dans `docker-compose.yml`
(lignes 14-17 et 49-52) sont des valeurs **de développement**. Ils ne doivent jamais être
réutilisés en production. Ils ne sont pas reproduits ici.

## 4. Écarts entre documentation et code

| Variable | Constat | Recommandation |
|---|---|---|
| `UPLOAD_MAX_SIZE` | **Documentée** (`backend/.env.example`, ligne 36) mais **jamais lue** : les limites sont écrites en dur dans `backend/src/config/limites.js` | Retirer de l'exemple, ou lire la variable |
| `UPLOAD_PATH` | **Documentée** (ligne 37) mais **jamais lue** : les chemins `uploads/` et `stockage/` sont fixés dans `server.js` (lignes 110, 129-134) et `upload.middleware.js` (ligne 18) | Idem |
| `REACT_APP_NAME` | **Documentée** (`frontend-web/.env.example`, ligne 7, `docker-compose.yml`, ligne 77) mais **jamais lue** | Retirer |
| `MOUNT_PREFIX` | **Utilisée** mais **absente** de `backend/.env.example` (seulement décrite dans `06-OUTILS-DEVOPS.md`) | Ajouter à l'exemple, commentée |
| `IP` | **Utilisée** mais **absente** de `backend/.env.example` | Idem |
| `FILES_SECRET` | **Utilisée** mais **non documentée** nulle part | Documenter ; recommandé pour découpler les liens signés de `JWT_SECRET` |
| `REACT_APP_API_URL` | Défaut du code `localhost:3002`, alors que l'exemple et Docker utilisent `3001` | Aligner le défaut sur 3001 |
| `NODE_ENV` (backend) | L'exemple vaut `development` ; en production, il **doit** valoir `production`, sinon Turnstile est désactivé et CORS accepte le réseau local | Le rappeler dans le guide (fait) |

## 5. Aucun secret du backend dans le bundle React — vérifié

- **Par construction** : Create React App n'intègre que les variables préfixées
  `REACT_APP_` (ainsi que `NODE_ENV` et `PUBLIC_URL`). Le code du frontend ne référence que les
  trois variables du § 2, toutes publiques.
- **Par recherche dans le code** : aucune occurrence de `JWT_SECRET`, `MAIL_PASS`,
  `DB_PASSWORD` ou `TURNSTILE_SECRET` dans `frontend-web/src` (seules des mentions du mot
  « JWT » existent, dans les textes de la politique de confidentialité).
- **Par recherche dans un build réel** : le build de production compilé pendant la campagne
  DP-07 (26/11/2026, 9 fichiers JS) ne contient aucune des chaînes `JWT_SECRET`,
  `JWT_REFRESH`, `MAIL_PASS`, `MAIL_USER`, `DB_PASSWORD`, `TURNSTILE_SECRET`, `FILES_SECRET`,
  `GOOGLE_CLIENT_SECRET`, ni la clé secrète de test Turnstile. On y trouve seulement l'URL de
  l'API de test, intégrée comme prévu.
- **Fichiers `.env` non versionnés** : `.gitignore` (lignes 2-4) et `backend/.gitignore`
  (ligne 2). `git ls-files` ne renvoie que les deux fichiers `.env.example`.

## 6. Point d'attention : `JWT_SECRET` a plusieurs rôles

Changer `JWT_SECRET`, ce qui est recommandé après une exposition, a les effets suivants :
- toutes les sessions sont fermées ;
- les codes 2FA en cours deviennent invalides ;
- **tous les appareils de confiance sont oubliés** ;
- les liens de fichiers signés expirent, sauf si `FILES_SECRET` est défini.

Ce comportement est sûr, mais il faut **prévenir les utilisateurs** avant une rotation.

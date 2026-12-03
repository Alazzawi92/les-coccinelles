# Guide d'installation locale (poste de développement)

**Commit analysé :** `e67fb63` · **Date :** 26/11/2026 · **Public visé :** développeur reprenant le projet

> ⚠️ **À lire avant de commencer.** Au commit `e67fb63`, l'installation **sur une base neuve
> n'aboutit pas** à cause de l'anomalie **AN-01** (erreur SQL dans la table `notifications` de
> `database/schema.sql`). Ce guide décrit :
> - la procédure **nominale**, telle que prévue par le projet ;
> - ce qui se passe **réellement** (vérifié le 26/11/2026) ;
> - un **contournement proposé**, dont les étapes clés ont été vérifiées séparément.
>
> **Aucune installation complète de bout en bout n'a été vérifiée** sur un poste neuf.

## 1. Prérequis

| Outil | Version de référence | Remarque |
|---|---|---|
| Windows 10/11 64 bits (ou macOS / Linux) | Windows 11 utilisé pour le projet | WSL 2 requis par Docker Desktop sous Windows |
| Git | Récent | Git Bash recommandé (les commandes ci-dessous sont en syntaxe bash) |
| Docker Desktop (Compose v2) | Avec `docker compose` | Le fichier déclare `version: '3.8'` (attribut ignoré par Compose v2) |
| Node.js + npm | **Node 20** (version des images Docker : 20.20.2) | Nécessaire hors Docker pour `npm run build` et les scripts ; `package-lock.json` v3 → npm ≥ 7 |
| Ports libres | 3000, 3001, 3306 | Un MySQL local déjà actif sur 3306 provoque un conflit |

## 2. Cloner le dépôt

```bash
git clone https://github.com/Alazzawi92/les-coccinelles.git
cd les-coccinelles
git log -1 --format='%h %s'     # Noter le commit installé
```

## 3. Arborescence utile

```
les-coccinelles/
├── docker-compose.yml          # MySQL 8 + API + frontend (développement)
├── .env                        # (à créer, facultatif) clés Google / Turnstile lues par docker-compose
├── backend/                    # API Express — Dockerfile, server.js, src/, scripts/
│   ├── .env.example            # Modèle des variables de l'API
│   ├── uploads/                # Fichiers envoyés (seuls les .gitkeep sont versionnés)
│   └── stockage/               # Stockage privé (non versionné, créé au démarrage)
├── frontend-web/               # React 18 + PWA — Dockerfile, vercel.json, src/, public/
│   └── .env.example
├── database/
│   ├── schema.sql              # Schéma complet (monté dans le conteneur MySQL) — AN-01
│   ├── schema.alwaysdata.sql   # Même schéma sans CREATE DATABASE (phpMyAdmin)
│   ├── migrations/001…010      # Évolutions SQL pour une base EXISTANTE
│   ├── donnees/                # Données de contenu (fermetures 2026-2027)
│   └── seeds/index.js          # Données de démonstration (npm run seed)
└── coccinelles-docs/           # Documentation (dont DP-06 MPD.sql et DP-07 scripts de test)
```

## 4. Fichiers d'environnement

```bash
cp backend/.env.example backend/.env          # Utilisé hors Docker (npm run seed, scripts)
cp frontend-web/.env.example frontend-web/.env  # Utilisé hors Docker (npm start / build)
```
- **Sous Docker**, l'API lit ses variables dans `docker-compose.yml` (lignes 41-56), et non
  dans `backend/.env`. Le dossier `backend/` est monté dans le conteneur : si un
  `backend/.env` existe, `dotenv` le charge aussi, **sans écraser** les variables déjà
  fournies par Compose.
- `.env` à la racine (facultatif) : `GOOGLE_CLIENT_ID`, `TURNSTILE_SITE_KEY`,
  `TURNSTILE_SECRET_KEY`. Sans ce fichier, Compose utilise les **clés de test** Cloudflare,
  publiques et toujours valides.
- Pour `npm run seed` lancé depuis le poste, `backend/.env` doit viser le conteneur :
  `DB_HOST=localhost`, `DB_PORT=3306`, avec l'utilisateur et le mot de passe de
  `docker-compose.yml`.
- Ne **jamais** versionner ces fichiers : c'est assuré par `.gitignore`, lignes 2-4.

## 5. Installer les dépendances

- **Sous Docker** : elles sont installées **dans les images** (`RUN npm install`, Dockerfiles
  ligne 11 pour le backend et ligne 7 pour le frontend). Les volumes anonymes `/app/node_modules`
  évitent qu'elles soient masquées par le code monté.
- **Hors Docker** (seed, build, scripts) : `cd backend && npm ci` puis
  `cd ../frontend-web && npm ci`. `npm ci` respecte exactement les lockfiles.

## 6. Démarrer les conteneurs

```bash
docker compose up -d --build
docker compose ps
```

| Service | Conteneur | Port | Rôle |
|---|---|---|---|
| `mysql` | `coccinelles-mysql` | 3306 | MySQL 8.0 ; au **premier** démarrage seulement, exécute `database/schema.sql` |
| `backend` | `coccinelles-backend` | 3001 | API (`npm run dev` → nodemon), démarre quand MySQL est « healthy » |
| `frontend` | `coccinelles-frontend` | 3000 | Serveur de développement React (`npm start`) |

Volumes : `mysql_data` (nommé `code_mysql_data` quand le dossier s'appelle `code`) pour les
données MySQL ; `./backend/uploads` monté pour les fichiers envoyés.

### 6.1 Ce qui se passe réellement sur un volume vide (AN-01) — **vérifié le 26/11/2026**

Reproduction isolée dans un conteneur `mysql:8.0` jetable, avec la même image, les mêmes
variables et le même montage de `schema.sql` :

1. Le script d'initialisation s'arrête :
   `ERROR 1064 (42000) at line 271: You have an error in your SQL syntax … near 'code VARCHAR(60), …'`.
2. Le conteneur **s'arrête avec le code 1**.
3. Comme `docker-compose.yml` déclare `restart: unless-stopped`, Docker le **relance**. Au
   redémarrage, le dossier de données existe déjà : l'initialisation **n'est pas rejouée** et
   MySQL démarre **normalement** (« ready for connections », bilan de santé OK).
4. La base `coccinelles_db` contient alors **11 tables sur 24**. Les tables `notifications`,
   galerie, consentements, `cms_pages`, `deux_facteurs`, `parametres`, `appareils_confiance`,
   etc. sont absentes.

**Conséquence** : l'API démarre, mais la connexion (table `deux_facteurs` absente), les
paramètres et la plupart des pages sont en erreur, **sans message clair au démarrage**.
L'installation nominale n'est donc **pas fonctionnelle**.

### 6.2 Contournement proposé (non vérifié de bout en bout)

Le principe : remplacer la base incomplète par la structure **réelle** documentée dans
`coccinelles-docs/DP-06-BASE-DE-DONNEES/MPD.sql`. Le chargement de ce fichier sur MySQL 8.0
neuf a été **vérifié** (DP-06, vérification V6 : 24 tables, structure identique), et la
campagne DP-07 a fait tourner l'API sur cette structure.

```bash
# 1. Attendre que coccinelles-mysql soit "healthy" (après le redémarrage décrit ci-dessus)
docker compose ps

# 2. Recréer la base vide puis charger la structure réelle (<mot de passe root> : MYSQL_ROOT_PASSWORD de docker-compose.yml)
docker exec -e MYSQL_PWD=<mot de passe root> coccinelles-mysql mysql -uroot -e "DROP DATABASE coccinelles_db"
docker exec -i -e MYSQL_PWD=<mot de passe root> coccinelles-mysql mysql -uroot < coccinelles-docs/DP-06-BASE-DE-DONNEES/MPD.sql

# 3. Rejouer les données initiales de schema.sql (absentes de MPD.sql) :
#    - parametres (schema.sql lignes 406-408)  - pages CMS (lignes 465-472)
#    à copier dans un fichier puis :  docker exec -i -e MYSQL_PWD=<mot de passe root> coccinelles-mysql mysql -uroot coccinelles_db < donnees-initiales.sql

# 4. Redémarrer l'API
docker restart coccinelles-backend
```
- L'utilisateur MySQL de l'application, créé par l'image avant le script, garde ses droits
  sur `coccinelles_db` après la recréation : les droits portent sur le **nom** de la base.
  **Non vérifié.**
- `MPD.sql` crée la base en `utf8mb4_0900_ai_ci`, comme la base Docker actuelle.
- La **solution définitive** est de corriger l'AN-01 dans `schema.sql`. Ce n'est pas l'objet
  de ce dossier : aucune correction n'est faite ici.

## 7. Comptes et données de démonstration

| Moyen | Contenu | Statut |
|---|---|---|
| `npm run seed` (`backend/package.json`, ligne 9 → `database/seeds/index.js`) | Comptes de démonstration (super admin, admin, 2 parents), enfants, actualités, menus, pages CMS, consentements | **Non vérifié** dans cette analyse. Attention : le script appelle `sequelize.sync()` (ligne 148), qui **crée les tables manquantes à partir des modèles**, avec des règles qui peuvent différer du schéma SQL (DP-06, A6). Sur une base incomplète (AN-01), il masquerait le problème au lieu de le révéler |
| `backend/seeds.js` | Autre script de démonstration (doublon historique) | Non vérifié |
| `backend/creer_admin.js` | Crée ou écrase 2 comptes d'équipe avec un **mot de passe écrit en dur** dans le fichier versionné | ⚠️ **À ne jamais exécuter sur la production** ; changer le mot de passe dès la première connexion en local |
| `database/donnees/fermetures_2026_2027.sql` | Calendrier des fermetures | Contenu public |
| `backend/scripts/importer-partenaires.js` | Partenaires (`backend/assets/partenaires`) | Utilisé en production le 26/11/2026 (constaté) |
| `backend/scripts/code-secours-connexion.js <email>` | Affiche un code 2FA valable 10 minutes quand aucun email ne part (SMTP absent en local) | Utilisé pendant le développement (constaté) |

Les mots de passe des comptes de démonstration ne sont **pas** reproduits ici. Ils figurent
en clair dans les scripts de seed versionnés. C'est acceptable pour un poste local, mais pas
pour un environnement accessible depuis Internet.

## 8. Commandes de vérification

```bash
curl -s http://localhost:3001/health                     # {"status":"ok",...}
curl -s http://localhost:3001/api/parametres/public      # Réglages publics (table parametres)
docker exec coccinelles-mysql mysql -ucoccinelles_user -p coccinelles_db \
  -e "SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA='coccinelles_db'"   # Attendu : 24
# Frontend : http://localhost:3000 (le Service Worker n'est PAS actif en développement)
```
Pour vérifier la PWA et le build de production : `cd frontend-web && npm run build`. La
compilation est **vérifiée** (DP-07, T-FE-01 : code 0, 23 s).

## 9. Logs

```bash
docker compose logs -f backend        # Requêtes HTTP (morgan) et requêtes SQL (NODE_ENV=development)
docker logs -f coccinelles-mysql      # Initialisation MySQL (c'est là qu'apparaît l'AN-01)
docker compose logs -f frontend       # Compilation React
```

## 10. Arrêt et redémarrage

```bash
docker compose stop                   # Arrête, sans rien supprimer
docker compose start                  # Relance
docker restart coccinelles-backend    # Après une modification du backend (nodemon recharge aussi seul)
docker compose down                   # Supprime les conteneurs ; le volume MySQL est conservé
# ⚠️ docker compose down -v supprime AUSSI le volume MySQL (toutes les données locales)
```

## 11. Problèmes connus

| Symptôme | Cause | Solution |
|---|---|---|
| Connexion impossible, erreurs 500, base à 11 tables | **AN-01** | Contournement du § 6.2, puis correction de `schema.sql` |
| `Error: Cannot find module 'dotenv'` en lançant un script | Script lancé hors du dossier `backend/`, ou dépendances non installées | `cd backend && npm ci`, puis relancer |
| Le code 2FA n'arrive pas | `MAIL_*` non configurés sous Docker | `docker exec coccinelles-backend node scripts/code-secours-connexion.js <email>` |
| « Service momentanément indisponible » (503) sur les formulaires | `NODE_ENV=production` sans `TURNSTILE_SECRET_KEY` | Clé de test en local, vraie clé en production |
| Le frontend ne voit pas les modifications sous Windows | Surveillance des fichiers dans un volume monté | Déjà traité : `CHOKIDAR_USEPOLLING` / `WATCHPACK_POLLING` (`docker-compose.yml`, lignes 81-82) |
| Port 3306 déjà utilisé | MySQL installé sur le poste | Arrêter le service local, ou changer le port publié |
| Erreur CORS 403 depuis un téléphone du réseau | Origine non autorisée | En développement, les ports 3000 à 3009 du réseau local sont acceptés (`server.js`, ligne 85) |
| `npm audit fix --force` propose `sequelize@3.30.0` | Suggestion erronée de npm | **Refuser** ; mettre à jour les paquets un par un |

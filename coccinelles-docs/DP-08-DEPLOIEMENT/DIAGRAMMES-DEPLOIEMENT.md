# Diagrammes de déploiement

**Commit analysé :** `e67fb63` · **Date :** 26/11/2026

Chaque diagramme porte une étiquette :
- **[RÉEL]** : correspond à la configuration du dépôt ou à une situation constatée ;
- **[PROPOSÉ]** : procédure recommandée, non mise en œuvre.

Les éléments marqués « ? » sont à confirmer depuis les interfaces d'administration.

---

## 1. Architecture de production [RÉEL]

```mermaid
flowchart LR
  U["Navigateur / PWA installée<br/>(parents, équipe, visiteurs)"]
  subgraph GH["GitHub — Alazzawi92/les-coccinelles (branche main)"]
    R[(Dépôt monorepo)]
  end
  subgraph V["Vercel"]
    F["Frontend React compilé<br/>+ service-worker.js<br/>vercel.json : réécriture SPA, CSP, en-têtes"]
  end
  subgraph A["AlwaysData"]
    N["Site Node.js ?<br/>Express — MOUNT_PREFIX /api-coccinelles<br/>écoute IP:PORT fournis"]
    FS["Disque : backend/uploads<br/>+ backend/stockage (privé)"]
    DB[("MariaDB ?<br/>administrée via phpMyAdmin")]
  end
  SMTP["Serveur SMTP ?"]
  CF["Cloudflare Turnstile"]
  G["Google Identity"]

  U -- "HTTPS (site)" --> F
  U -- "HTTPS /api-coccinelles/api (JWT)" --> N
  U -- "HTTPS /uploads (liens signés)" --> N
  R -- "push sur main → build automatique" --> F
  R -. "git pull manuel en SSH" .-> N
  N --> DB
  N --> FS
  N -- "codes 2FA, notifications" --> SMTP
  N -- "vérification du jeton" --> CF
  N -- "vérification du jeton" --> G
```

## 2. Architecture Docker locale [RÉEL — `docker-compose.yml`]

```mermaid
flowchart TB
  P["Poste du développeur<br/>navigateur"]
  subgraph NET["Réseau Docker coccinelles-network (bridge)"]
    FE["coccinelles-frontend<br/>node:20-alpine — npm start<br/>port 3000"]
    BE["coccinelles-backend<br/>node:20-alpine — nodemon<br/>port 3001"]
    DB[("coccinelles-mysql<br/>mysql:8.0 — port 3306<br/>healthcheck mysqladmin ping")]
  end
  V1[("Volume nommé mysql_data<br/>(code_mysql_data)")]
  B1["./backend → /app (code)<br/>./backend/uploads → /app/uploads"]
  F1["./frontend-web → /app (code)"]
  S["./database/schema.sql<br/>→ /docker-entrypoint-initdb.d<br/>(1er démarrage seulement — AN-01)"]

  P -- "localhost:3000" --> FE
  P -- "localhost:3001/api" --> BE
  BE -- "mysql:3306 (attend service_healthy)" --> DB
  DB --- V1
  S --> DB
  BE --- B1
  FE --- F1
```

## 3. Environnement de test DP-07 [RÉEL — créé puis détruit le 26/11/2026]

```mermaid
flowchart LR
  subgraph H["Poste (hors conteneurs)"]
    SC["Scripts Node.js phase1…phase6"]
    CH["Chrome sans interface<br/>(protocole DevTools)"]
    SS["Serveur statique de test<br/>build de production :3105"]
  end
  subgraph N["Réseau dp07-net"]
    API["dp07-api<br/>image code-backend<br/>code du commit en lecture seule<br/>.env masqué — :3101"]
    M[("dp07-mysql<br/>MySQL 8.0.46 sur tmpfs<br/>base dp07_test (MPD.sql)")]
    MP["dp07-mail<br/>Mailpit (SMTP de test)<br/>:18025"]
  end
  SC -- "HTTP" --> API
  SC -- "docker exec mysql" --> M
  SC -- "lecture des codes 2FA" --> MP
  CH --> SS
  CH -- "appels API (CORS :3105)" --> API
  API --> M
  API -- "SMTP 1025" --> MP
```

## 4. Flux de communication : connexion avec 2FA puis lecture d'un fichier privé [RÉEL]

```mermaid
sequenceDiagram
  autonumber
  participant N as Navigateur
  participant V as Vercel (frontend)
  participant A as API AlwaysData
  participant B as MariaDB
  participant S as SMTP
  N->>V: GET /connexion
  V-->>N: index.html + JS (CSP, en-têtes)
  N->>A: POST /api/auth/login (email, mot de passe, jeton Turnstile)
  A->>B: SELECT users, contrôle bcrypt
  A->>B: UPSERT deux_facteurs (empreinte du code)
  A->>S: email « Votre code de connexion »
  A-->>N: 200 { jeton_2fa }
  N->>A: POST /api/auth/2fa/verifier (code)
  A->>B: SELECT … FOR UPDATE (transaction)
  A-->>N: 200 { accessToken 15 min, refreshToken 7 j }
  N->>A: GET /api/galerie/albums/:id (Bearer)
  A->>B: jointures photos ↔ enfants ↔ consentements
  A-->>N: JSON avec chemins signés ?exp&sig (photos floutées sans consentement)
  N->>A: GET /uploads/photos/…?exp&sig
  A-->>N: 200 (Cache-Control private) ou 403
```

## 5. Première installation locale [RÉEL, avec l'issue constatée de l'AN-01]

```mermaid
flowchart TD
  A["git clone"] --> B["cp .env.example → .env<br/>(backend, frontend, racine facultatif)"]
  B --> C["docker compose up -d --build"]
  C --> D{"Volume MySQL vide ?"}
  D -- "non (volume existant)" --> OK["Base existante utilisée<br/>→ appliquer les migrations manquantes"]
  D -- "oui" --> E["Exécution de schema.sql"]
  E --> F["ERROR 1064 ligne 271 (AN-01)<br/>conteneur arrêté, code 1"]
  F --> G["restart: unless-stopped<br/>MySQL relancé SANS réinitialisation"]
  G --> H["Base à 11 tables sur 24<br/>bilan de santé OK — échec silencieux"]
  H --> I["Contournement PROPOSÉ :<br/>recréer la base + MPD.sql (DP-06)<br/>+ données initiales"]
  I --> J["Vérifier : 24 tables, /health, connexion"]
  OK --> J
```

## 6. Mise à jour de l'application [RÉEL, tel que pratiqué]

```mermaid
flowchart TD
  D1["Développement + tests locaux"] --> D2["git commit"]
  D2 --> D3["git push origin main"]
  D3 --> V["Vercel : build + publication AUTOMATIQUE<br/>(nouveau frontend en ligne)"]
  D3 --> M{"Changement de base ?"}
  M -- "oui" --> P["phpMyAdmin : sélectionner la base<br/>→ exécuter 0XX_*.sql"]
  M -- "non" --> S
  P --> S["SSH : cd ~/les-coccinelles/backend<br/>git pull"]
  S --> R["AlwaysData : redémarrer le site"]
  R --> H["Contrôles : /health, connexion 2FA, pages"]
  V -. "fenêtre d'incompatibilité possible :<br/>frontend publié avant base et API" .-> H
```

## 7. Sauvegarde et restauration [PROPOSÉ — aucune procédure existante]

```mermaid
flowchart TD
  T["Déclencheur : quotidien<br/>ou avant chaque migration"] --> S1["mysqldump --single-transaction<br/>(SSH) ou export phpMyAdmin"]
  T --> S2["tar czf uploads + stockage"]
  S1 --> C["Chiffrement (gpg)"]
  S2 --> C
  C --> O["Copie hors serveur<br/>(rétention recommandée : 7 j / 4 sem.)"]
  O --> R1{"Besoin de restaurer ?"}
  R1 -- "contrôle périodique ou incident" --> R2["Conteneur MariaDB jetable<br/>(version de production)"]
  R2 --> R3["Import de l'archive"]
  R3 --> R4["Contrôles : 24 tables, 32 FK,<br/>volumétrie, compare-modeles,<br/>verifier-photos (lecture)"]
  R4 --> R5{"Conforme ?"}
  R5 -- "oui" --> R6["Restauration en production<br/>(décision documentée)"]
  R5 -- "non" --> R7["Archive suivante + analyse"]
```

## 8. Retour arrière [PROPOSÉ]

```mermaid
flowchart TD
  I["Incident après déploiement<br/>(/health KO, 2FA KO, 500, fuite d'accès)"] --> Q{"Données des familles<br/>exposées ?"}
  Q -- "oui" --> Z["Fermer l'espace parents<br/>(Admin → Paramètres)"]
  Q -- "non" --> W
  Z --> W{"Composant en cause ?"}
  W -- "Frontend" --> F["Vercel : promouvoir le<br/>déploiement précédent"]
  W -- "Backend" --> B["SSH : git checkout &lt;commit noté&gt;<br/>npm ci si besoin → redémarrer"]
  W -- "Base (migration ratée<br/>ou données corrompues)" --> D["Restaurer la sauvegarde<br/>prise avant la migration"]
  F --> C["Checklist après déploiement"]
  B --> C
  D --> B
  C --> N{"Violation de<br/>données personnelles ?"}
  N -- "oui" --> X["Responsable de traitement<br/>+ CNIL sous 72 h si risque"]
  N -- "non" --> J["Journal d'incident +<br/>test de non-régression"]
  X --> J
```

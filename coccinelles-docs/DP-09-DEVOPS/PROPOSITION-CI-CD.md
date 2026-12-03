# Proposition de chaîne CI/CD

**Commit analysé :** `e67fb63` · **Date :** 26/11/2026

> ⚠️ **PROPOSITION PÉDAGOGIQUE — NON INSTALLÉE, NON EXÉCUTÉE.**
> - Aucun fichier n'a été ajouté dans `.github/workflows/`, et le dépôt n'en contient aucun.
> - Le YAML ci-dessous n'a jamais tourné ; il devra être adapté et testé avant usage.
> - Rien de ce document ne décrit l'existant, sauf le § 1.

## 1. Point de départ (existant, vérifié)

- Une seule branche `main`, sans pull request, sans tag ; Vercel publie chaque push
  (aucun « Deployment Check », « Rolling Releases » désactivé : **[Capture candidate]**).
- Backend et migrations livrés à la main sur AlwaysData.
- Aucun test automatisé ; scripts DP-07 réutilisables ; outils non installés : Jest,
  Supertest, Playwright, ESLint en dehors de `react-scripts`.
- Versions de Node : **20** (Docker), **24.x** (build Vercel, [Capture candidate]),
  **inconnue** (AlwaysData, « version par défaut »). La CI doit couvrir **20 et 24**, tant que
  la version de production n'est pas fixée.
- 8 anomalies ouvertes (DP-07), dont l'AN-01, qui fera **échouer** dès le départ toute étape
  « installer le schéma ». C'est voulu : la CI aurait détecté l'AN-01 le 29/10/2026.

## 2. Organisation des branches

```
main ─────────●────────────────●──────────►  (production : protégée, fusion par PR uniquement)
               \              / \
develop ────────●──●──●──●───●───●────────►  (intégration ; déployée sur le staging)
                    \    /
feature/2fa-confiance ●─●                      (une branche par évolution)
```
- `feature/*` → PR vers `develop` → staging ; puis **PR de livraison** `develop` → `main`.
- **Protection de `main`** : PR obligatoire, contrôles CI au vert, 1 validation humaine (la
  candidate ou un relecteur), historique linéaire.
- **Tag** `vX.Y.Z` posé sur `main` à chaque livraison (`GESTION-VERSIONS-PWA.md`, § 7).

## 3. Contrôles avant fusion (pull request)

| # | Contrôle | Outil | Ce qu'il aurait détecté dans ce projet |
|---|---|---|---|
| 1 | Installation reproductible | `npm ci` (backend, frontend) | Dérive des dépendances |
| 2 | Qualité du code | ESLint (config `react-app` fournie par CRA ; à ajouter côté backend) | Code mort (ex. test inatteignable de l'AN-02) |
| 3 | Compilation | `npm run build` (Node 24, comme Vercel) | Erreurs de compilation (un build vert **ne valide pas** le comportement) |
| 4 | Schéma SQL | Chargement de `schema.sql` dans MySQL 8 **et** MariaDB 11.4 jetables → 24 tables | **AN-01** |
| 5 | Migrations | Base créée au dernier tag + nouvelles migrations → comparaison avec `schema.sql` (structure) | Migration absente ou divergente ; migration non rejouable |
| 6 | Cohérence ORM | `compare-modeles.js` (DP-07) | Modèle Sequelize ≠ colonne réelle |
| 7 | Tests API | Jest + Supertest sur une base jetable (scénarios DP-07 portés) | AN-03, AN-04, AN-05, AN-06, AN-08 ; non-régression AN-09, AN-10 |
| 8 | Tests navigateur | Playwright sur le build (responsive, langue, PWA, caches) | Régressions IHM / PWA (T-FE, T-PWA) |
| 9 | Sécurité des dépendances | `npm audit --omit=dev --audit-level=high` | **AN-07** |
| 10 | Version | La version de `package.json` a changé depuis le dernier tag (PR de livraison) | Version bloquée à 1.3.0 |
| 11 | Secrets | Recherche de secrets (ex. gitleaks) | Mot de passe écrit en dur dans `backend/creer_admin.js` |

## 4. Environnements

| Environnement | Frontend | API | Base | Déclenchement |
|---|---|---|---|---|
| CI (éphémère) | build | Node 20 et 24 | MySQL 8.0 + MariaDB 11.4 jetables | chaque push / PR |
| **Staging** (proposé) | Déploiement Vercel « Preview » de `develop` | 2e site Node.js AlwaysData (`/api-coccinelles-staging`) | 2e base MariaDB, données **fictives** uniquement | fusion dans `develop` |
| Production | Vercel `main` | AlwaysData | MariaDB 11.4.13 | **validation humaine** |

La création d'un second site et d'une seconde base sur AlwaysData est **à confirmer** :
offre, quotas et coût.

## 5. Livraison coordonnée en production (avec validation humaine)

Règles :
1. **Aucune migration n'est appliquée automatiquement en production.** La CI vérifie et
   prépare ; une personne sauvegarde puis exécute.
2. **Ordre imposé** : sauvegarde → migration → API → contrôle → frontend.
3. Le frontend n'est publié que si `/health` répond et renvoie le **commit attendu**
   (proposition `GESTION-VERSIONS-PWA.md`, § 7).

Mise en œuvre possible :
- Désactiver la publication **automatique** de `main` dans Vercel, avec le réglage
  `git.deploymentEnabled` de `vercel.json` ou depuis l'interface (**à confirmer dans la
  documentation Vercel en vigueur**). Publier ensuite par `vercel deploy --prod` (jeton
  Vercel en secret GitHub) **après** la mise à jour de l'API.
- Mise à jour de l'API par SSH depuis la CI (clé de déploiement dédiée, limitée), déclenchée
  **manuellement** (`workflow_dispatch`) dans un environnement GitHub `production` qui exige
  une approbation.

## 6. Exemple de workflow GitHub Actions — **PROPOSITION NON INSTALLÉE**

Emplacement prévu s'il était adopté : `.github/workflows/ci-cd.yml`. **Ce fichier n'existe
pas.**

```yaml
# PROPOSITION PÉDAGOGIQUE — NON INSTALLÉE, NON EXÉCUTÉE (Les Coccinelles, DP-09, 26/11/2026)
name: ci-cd

on:
  pull_request:
    branches: [develop, main]
  push:
    branches: [develop]
  workflow_dispatch:            # Mise en production : déclenchement manuel uniquement
    inputs:
      confirmer:
        description: "Sauvegarde faite et migrations appliquées à la main ? (oui)"
        required: true

jobs:
  # ── 1. Schéma et migrations sur bases jetables ───────────────────────────
  base-de-donnees:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        image: ['mysql:8.0', 'mariadb:11.4']
    services:
      db:
        image: ${{ matrix.image }}
        env: { MYSQL_ROOT_PASSWORD: ci, MARIADB_ROOT_PASSWORD: ci }
        ports: ['3306:3306']
        options: --health-cmd="mysqladmin ping -pci" --health-interval=5s --health-retries=30
    steps:
      - uses: actions/checkout@v4
        with: { fetch-depth: 0 }
      - name: Schéma complet (échoue tant que l'AN-01 est ouverte)
        run: |
          mysql -h127.0.0.1 -uroot -pci < database/schema.sql
          test "$(mysql -h127.0.0.1 -uroot -pci -N -e "SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA='coccinelles_db'")" = "24"
      - name: Migrations ajoutées depuis le dernier tag (contrôle, jamais en production)
        run: |
          DERNIER_TAG=$(git describe --tags --abbrev=0 2>/dev/null || echo "")
          echo "Migrations nouvelles :"; git diff --name-only "$DERNIER_TAG" -- database/migrations || true
          # Étape à compléter : base au dernier tag + nouvelles migrations, puis comparaison avec schema.sql

  # ── 2. Backend : tests API (Node 20 et 24) ───────────────────────────────
  backend:
    needs: base-de-donnees
    runs-on: ubuntu-latest
    strategy:
      matrix:
        node: [20, 24]
    services:
      mysql:
        image: mysql:8.0
        env: { MYSQL_ROOT_PASSWORD: ci, MYSQL_DATABASE: coccinelles_test }
        ports: ['3306:3306']
        options: --health-cmd="mysqladmin ping -pci" --health-interval=5s --health-retries=30
      mailpit:
        image: axllent/mailpit
        ports: ['1025:1025', '8025:8025']
    env:
      NODE_ENV: test
      DB_HOST: 127.0.0.1
      DB_NAME: coccinelles_test
      DB_USER: root
      DB_PASSWORD: ci
      JWT_SECRET: ci-uniquement-jamais-en-production-1
      JWT_REFRESH_SECRET: ci-uniquement-jamais-en-production-2
      MAIL_HOST: 127.0.0.1
      MAIL_PORT: 1025
    defaults: { run: { working-directory: backend } }
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '${{ matrix.node }}', cache: npm, cache-dependency-path: backend/package-lock.json }
      - run: mysql -h127.0.0.1 -uroot -pci coccinelles_test < ../database/schema.sql
      - run: npm ci
      - run: npx jest --runInBand          # Jest + Supertest : à installer (non présents aujourd'hui)
      - run: npm audit --omit=dev --audit-level=high

  # ── 3. Frontend : build (Node 24 comme Vercel) + Playwright ──────────────
  frontend:
    runs-on: ubuntu-latest
    defaults: { run: { working-directory: frontend-web } }
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 24, cache: npm, cache-dependency-path: frontend-web/package-lock.json }
      - run: npm ci
      - run: npm run build
        env: { REACT_APP_API_URL: http://localhost:3001/api }
      - run: npm audit --omit=dev --audit-level=high
      - run: npx playwright install --with-deps chromium && npx playwright test   # À installer (dossier e2e/)

  # ── 4. Mise en production : validation humaine obligatoire ───────────────
  production:
    if: github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main' && inputs.confirmer == 'oui'
    needs: [backend, frontend]
    runs-on: ubuntu-latest
    environment: production         # Environnement GitHub avec approbation requise
    steps:
      - name: Mise à jour de l'API (SSH, clé de déploiement dédiée)
        run: |
          echo "${{ secrets.CLE_SSH_DEPLOIEMENT }}" > cle && chmod 600 cle
          ssh -i cle -o StrictHostKeyChecking=yes ${{ secrets.HOTE_SSH }} \
            'cd ~/les-coccinelles/backend && git fetch && git checkout ${{ github.sha }} && npm ci --omit=dev'
          rm -f cle
          # Le redémarrage du site Node.js AlwaysData reste manuel, ou par l'API AlwaysData (à étudier)
      - name: Attente puis contrôle de santé
        run: curl --fail --retry 10 --retry-delay 15 "${{ vars.URL_API }}/health"
      - name: Publication du frontend APRÈS l'API
        run: npx vercel deploy --prod --token="${{ secrets.VERCEL_TOKEN }}" --yes
        working-directory: frontend-web
```

Points volontairement **non automatisés** :
- les migrations SQL et la sauvegarde ;
- le redémarrage AlwaysData ;
- la validation (environnement protégé).

Les secrets (`CLE_SSH_DEPLOIEMENT`, `HOTE_SSH`, `VERCEL_TOKEN`) seraient stockés dans les
**secrets GitHub**, jamais dans le fichier.

## 7. Vérification après déploiement

Automatisable : `/health` (avec la version et le commit), présence des en-têtes HSTS, CSP et
`nosniff`, 403 sur un fichier privé sans signature, page d'accueil en 200. À conserver
**manuel** : la connexion avec un vrai code 2FA (compte de test dédié), et le contrôle
visuel.

## 8. Gestion des incidents et retour arrière

| Situation | Action proposée |
|---|---|
| Échec d'un contrôle CI | La fusion est bloquée ; rien n'est publié |
| `/health` en échec après la mise à jour de l'API | Le job s'arrête **avant** la publication du frontend ; retour de l'API au tag précédent (`git checkout vX.Y.Z`) |
| Régression du frontend | Vercel : promouvoir le déploiement précédent (conservé **30 jours**, [Capture candidate]) |
| Migration ratée | Restaurer la sauvegarde prise juste avant (aucun script de « descente » n'existe) |
| Fuite de données | Fermer l'espace parents (paramètre, sans redéploiement), puis procédure RGPD (`DP-08/SAUVEGARDE…`, § 6.4) |

Après chaque incident : un **test de non-régression** est ajouté à la CI, et une ligne au
changelog.

## 9. Mise en place progressive (proposée)

| Étape | Contenu | Prérequis |
|---|---|---|
| 1 | Workflow avec `npm ci`, `npm run build`, `npm audit` | Aucun |
| 2 | Job « base de données » | Correction de l'AN-01 |
| 3 | Jest + Supertest (port des scripts DP-07) | Exporter `app` depuis `server.js` |
| 4 | Branches `develop` / `feature`, protection de `main`, tags | — |
| 5 | Staging AlwaysData + Preview Vercel | Offre AlwaysData à confirmer |
| 6 | Job de production avec approbation | Clé SSH dédiée, jeton Vercel |
| 7 | Playwright | Dossier `e2e/` |

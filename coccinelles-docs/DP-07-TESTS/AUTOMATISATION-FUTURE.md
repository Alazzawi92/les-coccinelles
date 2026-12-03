# Stratégie d'automatisation des tests — proposition

**Commit analysé :** `e67fb63` · **Date :** 26/11/2026

> **Ce document est une PROPOSITION.** À la date de l'analyse, le projet ne contient **aucune
> suite de tests automatisés**. Les outils cités (Jest, Supertest, Playwright, GitHub Actions)
> ne sont **pas** installés ni configurés, sauf mention explicite dans le tableau du § 1.

## 1. État actuel (vérifié le 26/11/2026)

| Élément | État réel | Vérification |
|---|---|---|
| Fichiers `*.test.js`, `*.spec.js`, `setupTests.js` | **Aucun** | Recherche dans tout le dépôt, hors `node_modules` |
| Script `"test"` dans `backend/package.json` / `frontend-web/package.json` | **Absent** | Lecture des fichiers |
| Jest | Présent **uniquement** dans `frontend-web/node_modules`, comme dépendance indirecte de `react-scripts 5.0.1` ; non configuré, jamais utilisé | `node_modules/.bin/jest` |
| Supertest, Playwright, @testing-library | **Absents** | `node_modules` |
| Intégration continue | **Aucune** : pas de dossier `.github/` ; Vercel déploie chaque push sans tests | Lecture du dépôt |
| Scripts de la campagne DP-07 | **Existants** : `DP-07-TESTS/scripts/` (Node.js natif, `fetch`, protocole DevTools). Ce sont des **scripts ponctuels de vérification**, pas une suite intégrée au projet | Ce dossier |

Les scripts DP-07 constituent toutefois une **base directement réutilisable** : environnement
isolé, comptes fictifs, capture des emails, contrôle de la base et du navigateur.

## 2. Pyramide de tests proposée

```
             ▲  E2E Playwright (≈ 10 parcours critiques)          — lent, peu nombreux
            ▲▲  Intégration API Supertest + MySQL jetable (≈ 80)  — cœur de la stratégie
          ▲▲▲▲  Unitaires Jest (≈ 60 : validateurs, services)      — rapides, nombreux
```

Priorité : l'**intégration API**. Les risques réels du projet (autorisations, transactions,
cascades, validation) se situent à la frontière entre le code et la base ; les 7 KO de la
campagne DP-07 en sont tous issus.

## 3. Jest + Supertest (backend)

**Installation proposée** (développement uniquement) :
`npm i -D jest supertest` dans `backend/`, puis `"test": "jest --runInBand"`.

**Prérequis de code** (petite modification, à valider) : `server.js` démarre l'écoute au
chargement. Il faudrait **exporter `app`** depuis un module `app.js`, et garder `listen` dans
`server.js`, pour que Supertest puisse appeler l'application sans ouvrir de port.

**Exemple de test d'autorisation proposé** (traduction de T-SEC-01) :
```javascript
// backend/tests/autorisations.test.js — PROPOSITION, non présent dans le dépôt
const request = require('supertest');
const app = require('../app');
const { creerParent, jetonPour } = require('./aide');

test('un parent ne lit pas l\'enfant d\'une autre famille (404)', async () => {
  const a = await creerParent(); const b = await creerParent({ avecEnfant: true });
  const res = await request(app).get(`/api/enfants/${b.enfant.id}`)
    .set('Authorization', `Bearer ${jetonPour(a)}`);
  expect(res.status).toBe(404);
});
```

**Tests unitaires prioritaires** : `nirValide`, les règles de `inscription.validator.js`,
`normaliserBiberons`, `signerChemin` / `verifierSignature`, `empreinteCode` / `memeEmpreinte`,
`estFloue`, `cheminDisque` (traversée de chemin), `compterJoursOuvres`.

## 4. Base de données de test isolée

- **Service MySQL 8.0 jetable** (`--tmpfs`), comme dans DP-07, ou service `mysql` de
  GitHub Actions. Base `coccinelles_test`, **jamais** la base de développement.
- Création du schéma à partir de `schema.sql`, **une fois l'AN-01 corrigée**. C'est le premier
  test de la suite : si `schema.sql` ne s'exécute pas, tout échoue (et l'AN-01 aurait été
  détectée le 29/10/2026).
- Remise à zéro entre deux fichiers de test (`TRUNCATE` dans l'ordre des dépendances, ou
  transaction annulée en fin de test).
- Fabriques de données fictives (`@test.invalid`) ; jamais de copie de données réelles.
- Emails : **nodemailer en mode `jsonTransport`**, ou Mailpit, pour lire les codes 2FA sans
  rien envoyer.
- Test de concordance modèles ↔ tables : reprise de `scripts/compare-modeles.js`.

## 5. Tests des transactions et de la concurrence

| Test proposé | Technique | Anomalie couverte |
|---|---|---|
| Inscription « tout ou rien » | Provoquer l'échec d'une pièce (libellé de 300 caractères), puis vérifier `COUNT(*) = 0` | AN-03 |
| Verrou 2FA | 10 requêtes `Promise.all`, attendu 4 × 401 / 6 × 429 (reprise de T-BD-09) | AN-09 |
| Suppression de compte atomique | Simuler l'échec de `User.destroy` (mock) et vérifier qu'aucun document n'est supprimé | — |
| Cascades | Supprimer un compte de l'équipe et vérifier que les suivis sont conservés | AN-02 |

## 6. Tests de non-régression

Chaque anomalie corrigée reçoit **un test qui la reproduit**, écrit **avant** le correctif :
il doit échouer avant la correction et passer après.

| Anomalie | Test de non-régression proposé |
|---|---|
| AN-01 | Chargement de `schema.sql` sur MySQL **et** MariaDB → 24 tables |
| AN-02 | T-BD-07 automatisé |
| AN-03 | T-BD-08 automatisé |
| AN-04 | `POST /api/messages` parent → parent = 403 |
| AN-05 / AN-06 / AN-08 | Valeurs invalides = 400 |
| AN-09 (déjà corrigée) | T-AUTH-08 automatisé (avec horloge simulée par `jest.useFakeTimers`, au lieu d'attendre 61 s) |
| AN-10 (déjà corrigée) | Envoi de `user_id`, `photo`, `actif` → ignorés |
| Audit ZAP | Contrôle des en-têtes (T-SEC-09) et de CORS (T-SEC-10) |

## 7. Playwright (parcours utilisateurs)

À installer dans un dossier `e2e/` séparé (`npm init playwright@latest`). Parcours prioritaires :
1. Visiteur : accueil → présentation → changement de langue et de thème (reprise de T-FE-04 et T-FE-05).
2. Parent : création de compte → email (Mailpit) → validation par l'équipe → connexion 2FA.
3. Parent : inscription d'un enfant avec 6 pièces.
4. Équipe : changement de statut → notification visible côté parent.
5. Parent : galerie, photo floue puis nette après consentement.
6. PWA : hors ligne et inventaire des caches (reprise de T-PWA-03 et T-PWA-04).
7. Responsive : captures 375 / 768 / 1440 px (comparaison visuelle `toHaveScreenshot`).

## 8. GitHub Actions (intégration continue)

Fichier proposé `.github/workflows/tests.yml` (**n'existe pas**) :
```yaml
name: tests
on: [push, pull_request]
jobs:
  backend:
    runs-on: ubuntu-latest
    services:
      mysql:
        image: mysql:8.0
        env: { MYSQL_ROOT_PASSWORD: test, MYSQL_DATABASE: coccinelles_test }
        ports: ['3306:3306']
        options: --health-cmd="mysqladmin ping" --health-interval=5s --health-retries=20
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20 }
      - run: mysql -h127.0.0.1 -uroot -ptest < database/schema.sql   # échoue tant que l'AN-01 n'est pas corrigée
      - run: npm ci && npm test
        working-directory: backend
        env: { NODE_ENV: test, DB_HOST: 127.0.0.1, DB_NAME: coccinelles_test, DB_USER: root, DB_PASSWORD: test, JWT_SECRET: ci-only, JWT_REFRESH_SECRET: ci-only-2 }
      - run: npm audit --omit=dev --audit-level=critical
        working-directory: backend
  frontend:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20 }
      - run: npm ci && npm run build
        working-directory: frontend-web
```
Les secrets de cette CI sont **propres à la CI** et ne servent qu'à la base jetable. Les
secrets de production restent sur AlwaysData et Vercel. Ensuite, n'autoriser le déploiement
Vercel que si le workflow passe (« required status checks » sur `main`).

## 9. Feuille de route proposée

| Étape | Contenu | Effort estimé |
|---|---|---|
| 1 | Corriger l'AN-01, exporter `app`, installer Jest et Supertest, écrire le test « schéma » | 0,5 jour |
| 2 | Porter les scripts DP-07 (auth, autorisations, métier) en tests Supertest | 2 jours |
| 3 | Workflow GitHub Actions (backend + build frontend + `npm audit`) | 0,5 jour |
| 4 | Tests unitaires des validateurs et des utilitaires | 1 jour |
| 5 | Playwright : 3 premiers parcours | 1,5 jour |

Ces efforts sont des **estimations**, et non des mesures.

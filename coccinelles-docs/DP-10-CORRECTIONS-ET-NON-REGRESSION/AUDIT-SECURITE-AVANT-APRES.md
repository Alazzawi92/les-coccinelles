# Audit de sécurité avant / après — DP-10

**Projet :** Les Coccinelles · **Branche :** `fix/stabilisation-securite-cda` · **Date :** 27/11/2026, **mis à jour le 02/12/2026** (contrôle avant push, § 6)

> Aucune requête, aucun scan n'a visé la production (Vercel, AlwaysData). Le scan OWASP ZAP de
> cette campagne est un scan **passif** (« baseline ») sur les conteneurs de test locaux.
> Une alerte d'outil n'est pas considérée comme une vulnérabilité tant qu'elle n'est pas analysée.

## 1. Corrections de sécurité

| # | Sujet | Avant | Après | Preuve |
|---|---|---|---|---|
| 1 | Contrôle d'accès de la messagerie (AN-04) | Parent → parent accepté ; réponse insérée dans le fil d'une autre famille ; destinataire inexistant → 500 | Destinataire actif de l'équipe obligatoire pour un parent ; fil vérifié (racine, participant, destinataire) ; validation des champs ; filtrage des réponses | T-SEC-01, T-NR-10 |
| 2 | Intégrité des données des familles (AN-02) | Suppression d'un compte de l'équipe = suppression des suivis et présences des enfants | `SET NULL` sur les auteurs ; 409 + désactivation si historique de messages ou documents | T-BD-07, T-NR-03 à 05 |
| 3 | Validation des entrées (AN-03, 05, 06, 08, 12) | Libellés et noms de fichiers non bornés ; PUT absence et statuts sans validateur ; 30 février accepté | Règles express-validator + `isIn` dans les modèles + `CHECK` en base | T-SEC-06, T-BD-08, T-NR-07, 11, 12, 13 |
| 4 | Affectation de masse (AN-10, extension) | `...req.body` dans 4 contrôleurs ; `enfant_id` d'une autre famille accepté sur un document | Listes blanches (`utils/champsAutorises.js`) ; appartenance vérifiée | T-NR-14 |
| 5 | Codes HTTP et session (AN-11) | Jeton invalide → 403 ; renouvellement tenté sur tout 403 | 401 `JETON_INVALIDE` ; renouvellement ciblé, unique et sans boucle | T-AUTH-04, T-NR-15 |
| 6 | Divulgation d'informations (AN-14) | Pages HTML d'Express (pile d'appels hors production) ; `err.message` renvoyé par l'ajout de pièces | JSON générique, détail dans les journaux seulement | T-NR-17, T-NR-06 |
| 7 | Fichiers orphelins (AN-03, AN-13) | Lignes vers des fichiers supprimés ; suppression non attendue | Transaction + suppression attendue des seuls fichiers de la requête | T-NR-06 (cohérence base ↔ disque), T-SEC-08 |
| 8 | Dépendances (AN-07) | 1 critical, 6 high (production) | 0 critical, 0 high | T-SEC-12, § 2 |
| 9 | Limitation de débit derrière un proxy | `trust proxy` non réglé : risque de compteur commun à tous les visiteurs sur AlwaysData | `TRUST_PROXY` (désactivé par défaut, à activer après vérification) | Lecture du code ; non testable sans la production |
| 10 | Image Docker du backend | Pas de `.dockerignore` : `COPY . .` copiait le `.env` (secrets) dans l'image | `backend/.dockerignore` (`.env`, `node_modules`, `uploads`, `stockage`) | T-NR-18 : image construite depuis `backend/` (qui contient un `.env`) : ni `.env`, ni `uploads/`, ni `stockage/` dans `/app` |
| 11 | Source maps du frontend | Publiées par défaut par `react-scripts build` (code source et commentaires lisibles) | `GENERATE_SOURCEMAP=false` | T-FE-01 : 0 fichier `.map` |
| 12 | HSTS du frontend | Absent de `vercel.json` (non vérifié en production) | `Strict-Transport-Security: max-age=31536000; includeSubDomains` | Scan ZAP local (§ 3) |
| 13 | En-têtes de l'API | Pas de `Permissions-Policy` ; 404 HTML d'Express sans la CSP de Helmet | `Permissions-Policy` ; 404 JSON avec les en-têtes Helmet | T-NR-17, scan ZAP local (§ 3) |

## 2. Dépendances (npm audit, production : `--omit=dev`)

### 2.1 Chiffres

| Projet | 26/11 (DP-07) | 27/11 avant correction | 27/11 après correction | 02/12 (mêmes versions) |
|---|---|---|---|---|
| Backend | 11 — 1 critical, 3 high, 7 moderate | 11 — identique | **3 moderate** | 3 moderate (inchangé) |
| Frontend | 9 — 3 high, 6 moderate | 9 — identique | **5 moderate** | 1 high, 4 moderate (nouvelle alerte React Router, § 6) → **3 moderate** après passage à React Router 7 (§ 6.1) |

Rapports JSON complets : `journaux/npm-audit-backend-avant.json`, `…-apres.json` (idem frontend).
Les dépendances de **développement** du frontend (`react-scripts` 5 et sa chaîne webpack / jest)
comptent d'autres alertes (`npm audit` sans `--omit=dev` : 36) ; elles ne sont pas livrées aux
navigateurs (seul le build l'est) et ne sont pas traitées ici.

### 2.2 Mises à jour

| Paquet | Avant | Après | Méthode | Risque d'origine dans ce projet |
|---|---|---|---|---|
| `proxy-addr` (critical) | 2.0.7 | corrigée (via `express` 4.22.3) | `npm audit fix` | Usurpation d'IP via `trust proxy` : réel si `TRUST_PROXY` est activé |
| `body-parser` (high) | ≤ 1.20.8 | 1.20.9 | `npm audit fix` | Déni de service sur corps compressé : réel (API publique) |
| `nodemailer` (high) | 6.10.1 | **10.6.1** | Montée majeure ciblée | DoS de l'analyseur d'adresses : réel (adresses saisies par les visiteurs) |
| `sharp` (high) | 0.32.6 | **0.35.5** | Montée majeure ciblée | libvips / libheif / librsvg : réel (photos envoyées par l'équipe) |
| `qs`, `morgan`, `mysql2`, `moment` | — | corrigés | `npm audit fix` | Moyen à faible |
| `axios` (high) | 1.x < 1.20 | 1.21.1 | `npm audit fix` | La plupart des alertes visent l'adaptateur **Node** (proxy, HTTP/2) : peu applicables dans un navigateur |
| `follow-redirects`, `form-data` (high) | — | 1.16.3 / 4.0.6 | `npm audit fix` | Utilisés par axios côté Node seulement : faibles dans le navigateur |
| `react-router-dom` | 6.x | 6.30.6 | `npm audit fix` (reste en v6) | Voir § 2.3 |

`npm audit fix --force` **n'a pas été utilisé** : il proposait `sequelize@3.30.0` (régression
majeure déjà rencontrée sur ce projet) et `react-quill@0.0.2`.
Compatibilité vérifiée : envoi de codes 2FA et d'e-mails captés par Mailpit (nodemailer 10),
génération des miniatures d'une photo (sharp 0.35.5, T-SEC-05, T-NR-03), campagne complète.

### 2.3 Vulnérabilités résiduelles (toutes *moderate*)

| Paquet | Alerte | Correctif disponible | Exploitabilité ici | Mesure compensatoire |
|---|---|---|---|---|
| `uuid` < 11.1.1 (via `sequelize` 6.37.8 et `gaxios` 6.7.1) — compte pour 3 entrées | Absence de contrôle de borne avec le paramètre `buf` de v3/v5/v6 | Seulement via Sequelize 3 (régression) | **Non exploitable** : Sequelize et gaxios n'appellent que v1/v4, sans `buf` | Suivre les versions de Sequelize 6 |
| `react-router` / `react-router-dom` 6.30.6 | Redirection ouverte (barre oblique inverse, `//`, tabulation), injection via `deserializeErrors` (SSR) ; **depuis le 02/12 : ReDoS de `matchPath` / `matchRoutes`, classé *high* (§ 6)** | v7 uniquement (aucune version 6 corrigée) — **résolu le 02/12 : React Router 7.18.7 installé (§ 6.1), plus aucune alerte** | Faible : pas de SSR ; les navigations utilisent des chemins internes ; la seule destination dynamique (`location.state.from`, `Login.jsx` l. 40) vient de l'état interne du routeur, non d'un lien | Migration v7 à planifier |
| `i18next` 23 | `deepExtend` sur des ressources non fiables | v26+ (majeure, avec `react-i18next`) | **Non exploitable** : traductions statiques incluses dans le build | Montée de version à planifier |
| `quill` ≤ 1.3.7 / `react-quill` | XSS dans l'éditeur | Aucun correctif compatible | Faible : éditeur réservé au super admin ; contenus affichés par `dangerouslySetInnerHTML` (actualités, pages CMS, menus) | CSP `script-src 'self'` sans `unsafe-inline` (bloque scripts et gestionnaires en ligne) ; **recommandé** : assainissement côté serveur (`sanitize-html`) |

## 3. Scan OWASP ZAP passif (local, 27/11/2026) — T-SEC-14

**Cibles** (réseau Docker isolé `dp10-net`) : `http://dp10-site:3105` (build de production servi
avec les en-têtes de `frontend-web/vercel.json`, via `serveur-zap.mjs`) et
`http://dp10-api:3001/api/parametres/public` (API de test). Commande :
`zap-baseline.py -t <cible> -m 2 -I` (ZAP stable, conteneur `ghcr.io/zaproxy/zaproxy`).
Rapports : `journaux/zap/`.

### 3.1 Frontend

| Alerte ZAP | Niveau | Analyse | Décision |
|---|---|---|---|
| 10055 CSP : `style-src 'unsafe-inline'` | Moyen | Réel mais connu : styles en ligne de React, Quill et Google Identity | Risque accepté (déjà documenté en DP-07) |
| 90003 Sub Resource Integrity absent | Moyen | Feuille `fonts.googleapis.com` : CSS générée dynamiquement par Google, une empreinte SRI fixe la casserait | Risque accepté ; alternative : héberger les polices |
| 90004 COEP / COOP absents | Faible | COEP bloquerait les iframes Google Identity et Cloudflare Turnstile ; COOP non testable sans Google réel | Non appliqué (non-régression impossible à vérifier, T-AUTH-11) |
| 10049 Contenu mis en cache | Info | Fichiers statiques publics | Normal |
| 10109 Application web moderne | Info | Information | — |

Aucune alerte « Hash Disclosure » ni « PII Disclosure ». Le HSTS ajouté dans `vercel.json` est
présent ; CSP, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy` et `Permissions-Policy` le
sont aussi.

### 3.2 API

| Alerte ZAP | 1er scan (code avant AN-14, 27/11 ≈ 12:00) | Scan final (T-SEC-14 / api, 27/11 ≈ 12:10) | Analyse |
|---|---|---|---|
| 10055 CSP : directives sans repli (`frame-ancestors`, `form-action`, `base-uri`) | Moyen ×4 | **Absente** | Venait des URL inexistantes (`/`, `/api`) : page 404 HTML d'Express avec sa CSP `default-src 'none'`. Corrigé par la réponse 404 JSON, qui porte la CSP complète de Helmet (AN-14) |
| 10063 Permissions-Policy absente | Faible ×4 | **Absente** | En-tête ajouté sur l'API |
| 10049 Contenu non stockable | Info | Info | Voulu : `Cache-Control: no-store` sur les données personnelles |
| 10049 Contenu stockable (`/`, `/robots.txt`) | Info | Info | Réponses 404 sans donnée |

### 3.3 Bilan T-SEC-14

Critère du plan DP-07 : « aucune alerte haute ». Résultat : **0 alerte High** sur le site et sur
l'API (T-SEC-14 OK). Restent 2 alertes Medium et 2 Low sur le frontend, analysées au § 3.1 et
acceptées. Limite : scan **passif** sur un environnement local ; aucun scan actif n'a été mené.

### 3.4 Alertes « Hash Disclosure » et « PII Disclosure » de l'audit d'octobre

Le rapport ZAP du 09/10/2026 avait été généré avec **toutes** les alertes filtrées
(`DP-07-TESTS/AUDIT-SECURITE.md`, § 1) : la liste exacte des alertes d'origine n'existe pas.
Analyse sur le code actuel :
- *Hash Disclosure* : aucune réponse de l'API ne contient d'empreinte bcrypt (`password` exclu,
  T-AUTH-03) ; les empreintes 2FA et d'appareil ne quittent pas la base. Les noms de fichiers du
  build (`main.<hash>.js`) peuvent déclencher cette règle : **faux positif**.
- *PII Disclosure* : règle qui cherche des numéros de carte bancaire ; aucune donnée de ce type
  dans le projet. Une suite de chiffres du bundle JavaScript peut la déclencher : **faux positif
  probable**. Les données personnelles réelles sont protégées par l'authentification et
  `Cache-Control: no-store` (T-SEC-09).
Aucune de ces deux alertes n'apparaît dans le scan local du 27/11/2026.

## 4. Revue des autres points demandés

| Point | Constat | Statut |
|---|---|---|
| Content-Security-Policy | API : stricte (Helmet) ; frontend : stricte sauf `style-src 'unsafe-inline'` | Conforme / risque accepté |
| CORS | Liste blanche d'origines ; origine inconnue → 403 JSON sans en-tête CORS (T-SEC-10) | Conforme |
| HSTS | API : 1 an + preload ; frontend : ajouté | Corrigé |
| Clickjacking | `frame-ancestors 'none'` + `X-Frame-Options` (API `SAMEORIGIN`, frontend `DENY`) | Conforme |
| `X-Content-Type-Options` | `nosniff` partout ; fichiers privés servis avec `Content-Security-Policy: sandbox` | Conforme |
| `Referrer-Policy` | API `no-referrer` ; frontend `strict-origin-when-cross-origin` | Conforme |
| `Permissions-Policy` | Frontend : présent ; API : ajouté | Corrigé |
| Informations sensibles dans les URL | Liens de fichiers privés signés (`exp`, `sig`, 1 h), sans identifiant de session ; jetons de vérification d'e-mail et de mot de passe dans l'URL (usage unique, expirants) | Conforme (usage habituel) |
| `localStorage` | `accessToken` (15 min) et `refreshToken` (7 jours) : lisibles par un script en cas de XSS | **Risque résiduel** (mitigé par la CSP) ; évolution possible : cookie `HttpOnly` |
| Protection des fichiers privés | Justificatifs hors dossier public ; autres fichiers privés signés (T-SEC-04) | Conforme |
| Cookies | Aucun cookie d'authentification (jetons en en-tête) ; consentement cookies en `localStorage` | Conforme |
| Cache du Service Worker | 0 entrée privée sur 12 après visite de l'espace parents (T-PWA-04) | Conforme |
| Injections SQL | Requêtes paramétrées Sequelize ; T-SEC-11 OK | Conforme |
| XSS | React échappe par défaut ; HTML riche limité aux contenus du super admin (voir Quill) | Risque faible documenté |
| Autorisations | T-SEC-01 à 05, T-NR-10, T-NR-14 OK | Conforme |
| Données personnelles exposées | Aucune donnée d'une autre famille obtenue dans les tests ; même réponse pour un compte inexistant ou non autorisé (messagerie) | Conforme |

## 5. Risques résiduels

| Risque | Niveau | Mesure / suite |
|---|---|---|
| Jetons en `localStorage` | Moyen | CSP stricte ; à terme, cookie `HttpOnly` + protection CSRF |
| Contenu HTML du super admin non assaini côté serveur (Quill) | Faible | CSP ; ajouter `sanitize-html` |
| Limitation de débit en mémoire, `TRUST_PROXY` à confirmer en production | Moyen | Vérifier l'IP vue par Express dans les journaux AlwaysData |
| 6 vulnérabilités *moderate* sans correctif compatible (`uuid` via Sequelize, i18next, Quill) ; l'alerte *high* React Router est résolue (§ 6.1) | Faible | Analyse § 2.3 ; surveillance mensuelle `npm audit` |
| Pas de journal d'audit des actions sensibles (OWASP A09) | Moyen | Inchangé depuis DP-07 |
| En-têtes de production non vérifiés (pas d'accès) | Faible | Vérification manuelle après déploiement (guide, étape 7) |
| Google Identity et Turnstile non testés (T-AUTH-11, T-SEC-13) | Faible | Vérification manuelle après déploiement |
| Pas de test navigateur dédié à l'intercepteur 401 | Faible | Guide, étape 7, vérification n° 3 ; test automatisé à ajouter |

## 6. Contrôle avant push du 02/12/2026

**Contexte.** Avant le premier commit de la branche, la campagne complète a été relancée sur le
code testé le 27/11. Aucun fichier source n'avait changé entre-temps (contrôle des dates de
modification). Environnement isolé identique, détruit après usage. Exécution de 12:33:32 à
12:40:01. Journaux : `journaux/campagne-02-12.log`, `journaux/resultats-02-12.json`,
`journaux/npm-audit-*-02-12.json`.

**Résultat.** 109 vérifications élémentaires : **108 OK, 1 KO (T-SEC-12)**. Les 51 autres cas du
plan historique et les 18 nouveaux tests (35 sous-tests) restent réussis. Plan de 55 cas :
52 exécutés, 51 OK, 1 KO, 3 non exécutés (98,1 %).

**Cause du KO.** Le code et les versions n'ont pas changé : de **nouvelles alertes** ont été
publiées pour `react-router` 6.30.6 après le 27/11. Le critère de T-SEC-12 (« aucune vulnérabilité
high / critical en production ») n'est donc plus atteint pour le frontend.

| Alerte (GitHub Advisory) | Niveau | Version corrigée | Exploitabilité dans Les Coccinelles |
|---|---|---|---|
| GHSA-x8j4-g9rr-8j87 — ReDoS polynomial dans `matchPath` / `matchRoutes` (barres obliques finales) | **High** | 7.18.3 | Faible. Le calcul se fait **dans le navigateur** : une adresse piégée (très nombreux `/`) peut ralentir ou figer l'onglet de la personne qui ouvre ce lien. Aucun effet sur le serveur, aucune fuite de données |
| GHSA-7m2v-44vx-v55w — redirection ouverte via une tabulation dans `redirect()` | Moderate | 7.18.3 | Non exploitable : `redirect()` (chargeurs de données) n'est pas utilisé dans le projet |
| GHSA-wrjc-x8rr-h8h6 — redirection ouverte via une barre oblique inverse | Moderate | 7.18.0 | Faible (voir § 2.3) |
| GHSA-337j-9hxr-rhxg — `deserializeErrors()` (SSR) | Moderate | 7.18.0 | Non exploitable : pas de rendu côté serveur |

Recherche dans le code : aucun appel direct à `matchPath`, `matchRoutes` ni `redirect(` dans
`frontend-web/src`. Le routeur les utilise en interne pour chaque navigation.

**Pourquoi ce n'est pas corrigé dans DP-10.** Aucune version 6 n'est corrigée (la dernière est
6.30.6, déjà installée). La seule correction est le passage à React Router 7, une version
majeure. Il faudrait modifier les routes du site, puis relancer les tests navigateur et PWA. Ce
changement de pile (le `CLAUDE.md` du projet indique « React Router 6 ») demande une décision de
la développeuse. `npm audit fix --force` n'a pas été utilisé.

**Mesures en attendant.** Le risque est limité à l'onglet de la personne qui ouvre un lien piégé.
La CSP stricte et l'absence de rendu côté serveur restent en place.

**Décision à prendre avant la mise en production** (fusion dans `main`) :

1. soit **accepter** ce risque faible et le justifier dans le dossier ;
2. soit **migrer vers React Router 7**, puis relancer la campagne pour revenir à T-SEC-12 OK.

**Statut d'AN-07 au 02/12/2026, 12:40.** Corrigée pour le backend (0 high / critical). Pour le
frontend : **1 alerte high résiduelle**, apparue après la correction, analysée, sans correctif
compatible en v6.

### 6.1 Décision et résolution : passage à React Router 7 (02/12/2026)

**Décision de la développeuse :** migrer vers React Router 7.

**Modifications (frontend uniquement) :**

| Élément | Avant | Après |
|---|---|---|
| Dépendance | `react-router-dom` 6.30.6 | `react-router` **7.18.7** (`react-router-dom` désinstallé) |
| Imports | `from 'react-router-dom'` (31 fichiers) | `from 'react-router'` (mêmes composants et hooks : `BrowserRouter`, `Routes`, `Route`, `Link`, `NavLink`, `Navigate`, `Outlet`, `useNavigate`, `useLocation`, `useParams`, `useSearchParams`, `useOutletContext`) |
| `src/router/index.jsx` | `<BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>` | `<BrowserRouter>` : ces deux comportements sont ceux par défaut en v7 |

La migration est restée courte, pour deux raisons : le projet activait déjà les deux options de
compatibilité v7, et il n'utilise que le routeur **déclaratif**, sans chargeurs ni actions ni
`redirect()`. Aucun autre code n'a changé. Pré-requis de React Router 7 : React ≥ 18 (le projet
est en 18) et Node ≥ 20 pour le build.

**Résultats (12:49 → 13:01, `journaux/campagne-02-12-v7.log`, `journaux/resultats-02-12-v7.json`) :**

| Contrôle | Résultat |
|---|---|
| `npm audit --omit=dev` frontend | **3 moderate, 0 high** (`i18next`, `quill`, `react-quill`) — toutes les alertes React Router ont disparu |
| Build de production | « Compiled successfully », 0 source map |
| Campagne complète (plan de 55 cas + 18 nouveaux tests) | **109 / 109 vérifications OK** ; T-SEC-12 **OK** |
| Nouveau test **T-NR-19** (routage, Chrome sans interface, phase 11) | **6 / 6 OK** : 15 pages publiques ; redirections d'un visiteur non connecté (`/parent/…` et `/admin/…` → `/connexion`, adresse inconnue → `/`, actualité inexistante → liste) ; navigation par lien sans rechargement, lien actif signalé, retour arrière ; rôle parent (12 adresses), admin simple (7) et super admin (22), avec les redirections de rôle attendues ; aucune erreur JavaScript ni avertissement React Router |
| Total | **115 / 115 vérifications OK** |

Transparence : à sa première exécution, le sous-test T-NR-19 / redirections-visiteur était KO.
Il attendait l'affichage d'une page pour une actualité inexistante, alors que `Actualites.jsx`
(l. 135, inchangé depuis le commit `ed481f4`) renvoie volontairement vers la liste. Le critère
avait été écrit sans relire ce composant. Il a été aligné sur le comportement prévu par le code,
puis le test a été relancé (les deux exécutions sont dans le journal).

**Statut final d'AN-07 (02/12/2026) : corrigée** : 0 vulnérabilité high / critical en
production, backend et frontend. Restent 6 *moderate*, analysées au § 2.3 : 3 pour `uuid` via
Sequelize, 3 pour i18next et Quill.

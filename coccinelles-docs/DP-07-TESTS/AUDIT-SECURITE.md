# Audit de sécurité — Les Coccinelles

**Commit analysé :** `e67fb63` · **Date de l'analyse :** 26/11/2026

> **Règles suivies :**
> - aucun scan actif n'a été lancé contre la production (Vercel, AlwaysData) ;
> - aucun rapport, aucune capture et aucun nombre d'alertes n'ont été inventés ;
> - chaque point est classé comme **test exécuté** (avec sa référence T-…), **analyse du code**
>   ou **preuve documentaire**.

## 1. Audit OWASP ZAP : preuves réellement disponibles

### 1.1 Ce qui a été retrouvé

| Preuve | Contenu vérifié |
|---|---|
| Rapport HTML `2026-10-09-ZAP-Report-.html` (dossier Téléchargements du poste de développement, 3 471 octets, généré le 09/10/2026 à 15:20:54) | Généré par **ZAP 2.17.0**. Sites inclus : `https://les-coccinelles.vercel.app`, `https://alazzawi.alwaysdata.net`, plus des domaines tiers (`fonts.googleapis.com`, `fonts.gstatic.com`, `dl.google.com`, `content-autofill.googleapis.com`). **Le rapport indique : « No alerts were found within the report parameters. »** |
| Paramètres de ce même rapport | Les listes « Confidence levels — Included » et « Excluded » contiennent **les mêmes niveaux** (User Confirmed, Haut, Moyen, Faible), et « Faux positif » est également exclu. **Toutes les alertes ont donc été filtrées à la génération** : le rapport ne permet pas de savoir quelles alertes avaient été levées. |
| Sessions ZAP enregistrées (`%USERPROFILE%\ZAP\sessions\`) | 4 sessions : 24/07/2026, 31/07/2026 (×2) et **09/10/2026 12:27-12:48**, celle-ci contenant un fichier de données de 4,3 Go. Ce sont des bases HSQLDB binaires. Une recherche des noms d'alertes dans le fichier du 09/10 a été **lancée puis interrompue** (plus d'une heure sans résultat exploitable) : **aucune alerte n'en a été extraite**. |
| Commit `dfe9245` (13/10/2026) « fix: ajoute les en-têtes de sécurité (CSP, CORS) suite à l'audit ZAP » | Ajoute, dans `vercel.json` : CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy et un CORS limité au domaine. Build React sans script en ligne (`INLINE_RUNTIME_CHUNK=false`). Côté API, une origine non autorisée reçoit désormais un **403 JSON** au lieu d'une erreur 500. |
| Commentaires de `backend/server.js` (lignes 34-45) | « Sécurité des headers HTTP (corrections rapport ZAP) » : `hidePoweredBy`, `noSniff`, HSTS d'un an, CSP stricte pour l'API. |
| Documentation du projet | `05-SECURITE-RGPD.md` (lignes 107-110), `02-BACKEND-API.md` (ligne 95) et `09-SYNTHESE-SOUTENANCE.md` (lignes 28, 100, 182, 219) décrivent les catégories corrigées : en-têtes manquants, informations exposées, `X-Powered-By`, `Cache-Control`. |

### 1.2 Conclusion honnête

- **Aucun rapport OWASP ZAP original listant les alertes n'est disponible.** Le seul rapport
  HTML retrouvé a été généré avec des filtres qui excluent toutes les alertes.
- Le **nombre** et le **niveau** des alertes du scan du 09/10/2026 sont donc **inconnus** :
  aucun chiffre n'est avancé.
- Les **catégories** d'alertes traitées ne sont connues que par le message du commit
  `dfe9245`, les commentaires du code et la documentation, tous rédigés après le scan.
- Les **corrections** sont, elles, vérifiables et **testées** : voir le § 2 (T-SEC-09, T-SEC-10).
- **Recommandation pour la soutenance** : régénérer un rapport depuis la session ZAP du
  09/10/2026 (ZAP → Rapport → cocher tous les niveaux de confiance, sauf « Faux positif »
  dans la colonne d'exclusion uniquement), ou relancer un **scan passif** (baseline) sur
  l'environnement **local** de test.

## 2. En-têtes HTTP

### 2.1 API (Express + Helmet) — **testé** (T-SEC-09, 26/11/2026 22:04, API locale isolée)

Configuration : `backend/server.js`, lignes 46-71.

| En-tête | Valeur observée | Rôle |
|---|---|---|
| `Content-Security-Policy` | `default-src 'self';script-src 'self';style-src 'self';img-src 'self' data:;object-src 'none';frame-ancestors 'none';base-uri 'self';font-src 'self' https: data:;form-action 'self';script-src-attr 'none';upgrade-insecure-requests` | L'API ne sert que du JSON : CSP minimale, sans `<object>` ni intégration en iframe |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains; preload` | HTTPS imposé pendant 1 an |
| `X-Content-Type-Options` | `nosniff` | Interdit au navigateur de deviner le type MIME |
| `X-Frame-Options` | `SAMEORIGIN` (valeur par défaut de Helmet) | Anti-clickjacking (doublé par `frame-ancestors 'none'`) |
| `X-Powered-By` | **absent** | Ne révèle pas la technologie du serveur |
| `Cache-Control` (sur `/api`) | `no-store, no-cache, must-revalidate, proxy-revalidate` + `Pragma: no-cache` | Aucune donnée personnelle en cache navigateur ou proxy |
| `Referrer-Policy` | `no-referrer` | Aucune URL transmise à des tiers |
| `Cache-Control` (fichier privé signé) | `private, max-age=3600` (T-SEC-04) | Cache navigateur uniquement, jamais dans un proxy partagé |

Ces en-têtes ont été mesurés sur l'**API locale**. Les en-têtes réellement renvoyés par
**AlwaysData** en production n'ont **pas** été relevés dans cette campagne, conformément à la
consigne de ne pas toucher à la production.

### 2.2 Frontend (Vercel) — **analyse de configuration, non testée**

`frontend-web/vercel.json`, lignes 5-33 : CSP (`script-src 'self'` + Google Identity +
Cloudflare Turnstile ; `connect-src` limité à l'API AlwaysData ; `frame-ancestors 'none'` ;
`object-src 'none'`), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy:
strict-origin-when-cross-origin`, `Permissions-Policy` (caméra, micro et géolocalisation
refusés), `Cache-Control: no-cache, no-store` sur `service-worker.js`.

- Point d'attention : `style-src 'unsafe-inline'` est autorisé, car les styles en ligne sont
  nécessaires à React, Quill et Google.
- La présence effective de ces en-têtes sur `les-coccinelles.vercel.app` n'a **pas** été
  vérifiée, la production étant exclue de la campagne. HSTS côté Vercel n'est pas déclaré
  dans `vercel.json`. Vercel l'ajoute en général sur ses domaines, mais cela n'a pas été
  vérifié.

## 3. CORS — **testé** (T-SEC-10)

- Configuration : `backend/server.js`, lignes 76-96 et 150-155. Liste blanche
  (`FRONTEND_URL`, deux origines locales) ; en développement uniquement, les postes du
  réseau local sur les ports 3000 à 3009.
- Résultat : origine `https://site-malveillant.invalid` → **403**
  `{"success":false,"message":"Origine non autorisée"}`, **sans** en-tête
  `Access-Control-Allow-Origin` ; origine autorisée → 200 avec `Access-Control-Allow-Origin`
  identique et `credentials: true`.
- À noter : les requêtes sans en-tête `Origin` (curl, Postman) sont acceptées. CORS ne
  protège que les navigateurs ; ce sont les jetons et les rôles qui protègent l'API.

## 4. Contrôles d'accès — **testés**

| Mécanisme | Code | Tests |
|---|---|---|
| Authentification JWT (accès 15 min, rafraîchissement 7 j, révocable) | `auth.middleware.js`, `config/jwt.js` | T-AUTH-03, T-AUTH-04 (5 jetons forgés refusés, dont `alg=none`), T-AUTH-10 |
| Double authentification par email (empreinte HMAC, usage unique, 5 essais, blocage 15 min, verrou de ligne) | `deuxFacteursController.js`, `deuxFacteurs.service.js` | T-AUTH-05 à T-AUTH-08, T-BD-09 |
| Rôles (`verifierRole`) | `role.middleware.js` | T-SEC-02 (12 appels parent/admin refusés), T-SEC-03 |
| Propriété des données (filtre `user_id`) | contrôleurs | T-SEC-01 (IDOR → 404), T-MET-06, T-MET-08, T-MET-09 |
| Espace parents fermable | `parametres.middleware.js`, `auth.middleware.js` | T-MET-11 |
| Consentement photo (floutage côté serveur) | `galerieController.js` | T-SEC-05 |
| **Écart constaté** | `messageController.envoyer` | **AN-04** : un parent peut écrire à un autre parent |

## 5. Liens signés — **testés** (T-SEC-04)

`backend/src/utils/fichiersSignes.js` : signature HMAC-SHA256 de `chemin:exp`, validité de
2 à 3 h, comparaison à temps constant, liste blanche de 4 dossiers publics (tous les autres
dossiers sont privés par défaut), chemin normalisé avant la décision.

Résultats : lien signé **200** ; sans signature **403** ; signature modifiée **403** ;
`exp` prolongé **403** ; lien correctement signé mais expiré **403** ;
`/uploads/messages/..%2F..%2F.env` **403**. Les pièces d'inscription sont rangées hors de
`/uploads` (stockage privé, T-MET-02).

## 6. Limitation des tentatives

| Limiteur | Réglage (code) | Test |
|---|---|---|
| Connexion, inscription, Google (`limiteAuth`) | 10 requêtes / 15 min / IP — `auth.routes.js`, lignes 16-22 | **T-SEC-07** : 10 × 401 puis 429, `RateLimit-Limit: 10` |
| Code 2FA (`limite2fa`) | 30 / 15 min / IP, plus 5 codes faux par compte — lignes 93-99 | Blocage par compte : T-AUTH-07. Limite IP de 30 : non testée |
| Suppression de compte | 5 / 15 min — `user.routes.js`, lignes 39-45 | Test antérieur (DP-03, § 6.2) : 429 au 6ᵉ essai |
| Formulaire de contact | 5 requêtes — `contact.routes.js`, ligne 14 | Non testé |

**Limites (analyse du code, non testées)** :
- les compteurs sont **en mémoire** : remis à zéro à chaque redémarrage (constaté pendant la
  campagne), et non partagés si plusieurs instances tournent ;
- `app.set('trust proxy', …)` n'est pas configuré. Derrière le proxy d'AlwaysData,
  l'adresse IP vue par Express pourrait être celle du proxy. Tous les visiteurs
  partageraient alors le même compteur. **À vérifier dans les journaux de production.**

## 7. Validation des entrées et fichiers — **testés**

- express-validator sur l'inscription, les comptes, les absences (à la création), les
  paramètres et le 2FA (T-SEC-06). Lacunes : AN-04, AN-05, AN-06, AN-03 (libellés).
- Fichiers : liste de types MIME, **contrôle du contenu réel** (signature binaire), taille
  limitée (5 Mo pour les documents, 10 Mo pour les photos, 2 Mo pour les avatars), nom de
  fichier aléatoire, suppression en cas de refus (T-SEC-08).
- Injection : un email `' OR 1=1 -- ` est refusé (400) ; un objet `{"$ne": null}` à la place
  du mot de passe est refusé (401) ; requêtes Sequelize paramétrées (T-SEC-11).

## 8. Risques résiduels

| Risque | Niveau | Source |
|---|---|---|
| Perte de données des familles à la suppression d'un compte de l'équipe | Élevé | AN-02 (testé) |
| Installation impossible sur une base neuve (plan de reprise d'activité) | Élevé | AN-01 (testé) |
| Message d'un parent vers une autre famille | Moyen | AN-04 (testé) |
| Dépendances vulnérables (1 critical, 6 high) | Moyen | AN-07 (`npm audit`) |
| Limitation de débit en mémoire, `trust proxy` non réglé | Moyen | § 6 (analyse) |
| Aucune preuve exploitable des alertes ZAP d'origine | Documentaire | § 1 |
| Pas de journal d'audit des actions sensibles (A09 OWASP) | Moyen | `05-SECURITE-RGPD.md`, ligne 126 (« à améliorer ») |
| En-têtes de production non vérifiés dans cette campagne | Faible | § 2 |
| Pas de suite de tests automatisés : une régression peut passer inaperçue | Moyen | `DP-07-TESTS.md`, § 15 |

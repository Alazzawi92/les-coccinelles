# Tests de non-régression — DP-10

**Projet :** Les Coccinelles · **Code testé :** branche `fix/stabilisation-securite-cda` (base `e67fb63` + corrections, non commitées au moment des tests)
**Exécution du passage final :** 27/11/2026, de 12:04:04 à 12:11:04 · **Résultats bruts :** `journaux/resultats.json`

> Chaque résultat ci-dessous est **copié automatiquement** depuis `journaux/resultats.json`
> (script `scripts/resume.mjs`), lui-même rempli par les scripts de test au moment de
> l'exécution. Aucun statut n'a été saisi à la main.

## 1. Environnement de test isolé « dp10 »

| Élément | Détail |
|---|---|
| Réseau | Docker `dp10-net`, créé pour la campagne |
| Base MySQL | `mysql:8.0` (8.0.46), données en `tmpfs` (aucun volume), base `dp10_test` créée **depuis `database/schema.sql` corrigé** (DP-07 utilisait `MPD.sql`, faute d'un schéma fonctionnel) |
| Bases de compatibilité | `mariadb:11.4` (11.4.13) et `mariadb:10.11` (10.11.19), jetables |
| API | Image `dp10-backend` (Node 20.20.2, dépendances installées par `npm ci --omit=dev` depuis le `package-lock.json` corrigé) ; code **monté en lecture seule** ; `.env` masqué par un fichier vide ; secrets JWT aléatoires jamais affichés ; `NODE_ENV=development` ; Turnstile et Google désactivés |
| E-mails | Mailpit (`axllent/mailpit`), aucun envoi réel ; adresses en `@test.invalid` (RFC 2606) |
| Fichiers | `uploads/` et `stockage/` dans un dossier temporaire, vidés à chaque démarrage de l'API |
| Frontend | Build de production (`npm run build`) servi sur `localhost:3105` ; Chrome sans interface piloté par le protocole DevTools |
| Scan | OWASP ZAP (conteneur `ghcr.io/zaproxy/zaproxy:stable`), mode passif, réseau `dp10-net` |
| Comptes | 11 comptes fictifs (super admin ×2, admin ×3 dont 1 désactivé, parents ×6), mot de passe fictif aléatoire haché bcrypt (coût 12), jamais écrit |
| Non utilisé | Conteneurs `coccinelles-*`, volume `code_mysql_data`, production Vercel / AlwaysData |

## 2. Commandes exécutées

```bash
# Infrastructure et API (scripts/env.sh)
source env.sh ; bd database/schema.sql ; api dp10-backend backend ; comptes
# Campagne (scripts/campagne.sh puis scripts/final.sh) — l'API est redémarrée entre deux phases
node phase1-auth.mjs ; node phase1b-compteur.mjs ; node phase2-metier.mjs ; node phase2b-bd.mjs
node phase3-compte.mjs ; node phase4-limite.mjs ; node phase5-entetes.mjs
# Base neuve et comptes recréés, puis tests des correctifs
node phase7-correctifs.mjs
# Frontend : build, serveur statique, navigateur
BUILD_PATH=<tmp>/build REACT_APP_API_URL=http://localhost:3101/api npm run build
node serveur-statique.mjs & node phase6-navigateur.mjs
# Build, npm audit, installations SQL (3 moteurs), migrations (2 moteurs)
node phase8-complements.mjs        # lance test-sql.sh et test-migrations.sh
# Scan passif local
node phase9-zap.mjs
# Image Docker du backend (.dockerignore)
node phase10-image.mjs
# Synthèse
node resume.mjs
```

Les scripts de DP-07 ont été copiés **sans modifier leurs critères**, à trois exceptions près,
toutes documentées au § 5.

## 3. Les 55 cas historiques

**Bilan : 55 cas prévus, 52 exécutés, 52 OK, 0 KO, 3 non exécutés ; taux de réussite 100,0 % des cas exécutés (74 vérifications élémentaires OK sur 74).**

| ID | Fonctionnalité | Objectif | 26/11 (DP-07) | 27/11 (DP-10) | Vérifications |
|---|---|---|---|---|---|
| T-AUTH-01 | Authentification | Connexion valide (étape mot de passe) | OK | **OK** | 1 |
| T-AUTH-02 | Authentification | Mot de passe incorrect | OK | **OK** | 1 |
| T-AUTH-03 | Authentification | Vérification d'un JWT valide | OK | **OK** | 1 |
| T-AUTH-04 | Authentification | Jeton absent, falsifié, expiré, signé par une autre clé, alg=none | OK | **OK** | 5 |
| T-AUTH-05 | Double authentification | Code 2FA valide, à usage unique | OK | **OK** | 2 |
| T-AUTH-06 | Double authentification | Code 2FA incorrect | OK | **OK** | 1 |
| T-AUTH-07 | Double authentification | Blocage après 5 codes faux | OK | **OK** | 1 |
| T-AUTH-08 | Double authentification | Compteur conservé après renouvellement du code (non-régression c4cd879) | OK | **OK** | 1 |
| T-AUTH-09 | Double authentification | Appareil de confiance | OK | **OK** | 4 |
| T-AUTH-10 | Authentification | Révocation de session (déconnexion) | OK | **OK** | 1 |
| T-AUTH-11 | Authentification | Connexion avec Google | NON EXÉCUTÉ | **NON EXÉCUTÉ** | 0 |
| T-SEC-01 | Autorisations | Parent accédant aux données d'une autre famille | KO | **OK** | 2 |
| T-SEC-02 | Autorisations | Parent accédant aux routes de l'équipe | OK | **OK** | 1 |
| T-SEC-03 | Autorisations | Admin simple accédant aux routes super admin | OK | **OK** | 1 |
| T-SEC-04 | Fichiers privés | Lien signé obligatoire, signature fausse ou expirée refusée | OK | **OK** | 1 |
| T-SEC-05 | Galerie / RGPD | Consentement parental pour les photos | OK | **OK** | 1 |
| T-SEC-06 | Validation | Validation des entrées côté serveur | KO | **OK** | 4 |
| T-SEC-07 | Limitation des tentatives | Anti-force brute sur la connexion | OK | **OK** | 1 |
| T-SEC-08 | Fichiers | Types et tailles de fichiers autorisés | OK | **OK** | 3 |
| T-SEC-09 | Configuration | En-têtes de sécurité HTTP (non-régression audit ZAP) | OK | **OK** | 1 |
| T-SEC-10 | Configuration | Politique CORS | OK | **OK** | 1 |
| T-SEC-11 | Injection | Tentative d'injection SQL / NoSQL sur la connexion | OK | **OK** | 1 |
| T-SEC-12 | Dépendances | Vulnérabilités connues des dépendances de production | KO | **OK** | 1 |
| T-SEC-13 | Anti-robot | Vérification Cloudflare Turnstile | NON EXÉCUTÉ | **NON EXÉCUTÉ** | 0 |
| T-SEC-14 | Audit dynamique | Nouveau scan OWASP ZAP | NON EXÉCUTÉ | **OK** | 2 |
| T-MET-01 | Comptes | Création d'un compte parent | OK | **OK** | 1 |
| T-MET-02 | Inscriptions | Inscription d'un enfant | OK | **OK** | 1 |
| T-MET-03 | Inscriptions | Prévention des inscriptions en double | OK | **OK** | 1 |
| T-MET-04 | Inscriptions | Modification du statut par le super admin | OK | **OK** | 1 |
| T-MET-05 | Absences | Déclaration, modification et validation d'une absence | KO | **OK** | 4 |
| T-MET-06 | Suivi quotidien | Saisie et lecture du suivi | OK | **OK** | 3 |
| T-MET-07 | Émargement | Pointage arrivée / départ | OK | **OK** | 1 |
| T-MET-08 | Messagerie | Message avec pièce jointe | OK | **OK** | 1 |
| T-MET-09 | Notifications | Lecture et marquage des notifications | OK | **OK** | 1 |
| T-MET-10 | RGPD | Suppression d'un compte parent | OK | **OK** | 3 |
| T-MET-11 | Paramètres | Fermeture et ouverture de l'espace parents | OK | **OK** | 1 |
| T-BD-01 | Base de données | Contraintes UNIQUE | OK | **OK** | 1 |
| T-BD-02 | Base de données | Intégrité référentielle et cascades | OK | **OK** | 1 |
| T-BD-03 | Base de données | Transaction et ROLLBACK | OK | **OK** | 1 |
| T-BD-04 | Installation | Installation sur une base MySQL neuve | KO | **OK** | 1 |
| T-BD-05 | Installation | Installation sur une base MariaDB neuve | KO (repris de DP-06) | **OK** | 1 |
| T-BD-06 | Base de données | Cohérence modèles Sequelize ↔ tables | OK | **OK** | 1 |
| T-BD-07 | Base de données | Suppression d'un compte de l'équipe (cascades) | KO | **OK** | 1 |
| T-BD-08 | Base de données | Inscription partiellement enregistrée | KO | **OK** | 1 |
| T-BD-09 | Base de données | Verrou de ligne : essais 2FA simultanés | OK | **OK** | 1 |
| T-FE-01 | Frontend | Compilation de production | OK | **OK** | 1 |
| T-FE-02 | Frontend | Validation des formulaires côté client | OK | **OK** | 1 |
| T-FE-03 | Frontend | Affichage responsive | OK | **OK** | 1 |
| T-FE-04 | Frontend | Changement de langue | OK | **OK** | 1 |
| T-FE-05 | Frontend | Changement de thème | OK | **OK** | 1 |
| T-PWA-01 | PWA | Manifest | OK | **OK** | 1 |
| T-PWA-02 | PWA | Service Worker | OK | **OK** | 1 |
| T-PWA-03 | PWA | Fonctionnement hors ligne | OK | **OK** | 1 |
| T-PWA-04 | PWA / RGPD | Absence de données privées dans les caches | OK | **OK** | 1 |
| T-PWA-05 | PWA | Installation sur un téléphone réel | NON EXÉCUTÉ | **NON EXÉCUTÉ** | 0 |


## 4. Nouveaux tests (correctifs DP-10)

| ID | Anomalie | Objectif |
|---|---|---|
| T-NR-01 | AN-01 | Installation `schema.sql` / `schema.alwaysdata.sql` sur MySQL 8.0, MariaDB 11.4 et 10.11 ; 2ᵉ exécution |
| T-NR-02 | AN-02, A4 | Mise à niveau d'une base existante par `migrer.js` (011, 012) ; relance, reprise, arrêts ; structure identique à une installation neuve |
| T-NR-03 | AN-02 | Suppression d'un compte de l'équipe auteur de 6 types de contenus : contenus conservés, lecture sans erreur |
| T-NR-04 | AN-02 | Compte de l'équipe avec historique : 409, désactivation ; interdiction de se désactiver soi-même |
| T-NR-05 | AN-02 | Compatibilité : suppression RGPD d'un parent par le super admin |
| T-NR-06 | AN-03 | Échec **injecté** au milieu de l'enregistrement (déclencheur SQL de test) ; cohérence base ↔ disque |
| T-NR-07 | AN-03 | Nom de fichier de plus de 255 caractères |
| T-NR-08 | AN-03 | Deux demandes **simultanées** pour le même enfant |
| T-NR-09 | AN-03 | Ajout de pièces à un dossier existant |
| T-NR-10 | AN-04 | Destinataires interdits, validation, échanges légitimes, fil de discussion, pièce jointe refusée |
| T-NR-11 | AN-05, AN-12 | Modifications partielles et invalides, dates inexistantes, contrainte `CHECK` |
| T-NR-12 | AN-06 | Statuts invalides, droits, transitions |
| T-NR-13 | AN-08 | Statuts de validation invalides, transitions, droits |
| T-NR-14 | AN-10 | Listes blanches de 5 contrôleurs |
| T-NR-15 | AN-11 | 401 / 403 et renouvellement de session |
| T-NR-16 | AN-09 | Expiration du code 2FA |
| T-NR-17 | AN-14 | JSON mal formé ; route inconnue (404 JSON, en-têtes) |
| T-NR-18 | Phase 8 | Image Docker du backend sans `.env`, `uploads/`, `stockage/` |

**Bilan : 18 nouveaux tests, 18 OK ; 35 sous-tests OK sur 35.**

| ID | Sous-tests | OK | Statut |
|---|---|---|---|
| T-NR-01 | 3 | 3 | **OK** |
| T-NR-02 | 2 | 2 | **OK** |
| T-NR-03 | 2 | 2 | **OK** |
| T-NR-04 | 2 | 2 | **OK** |
| T-NR-05 | 1 | 1 | **OK** |
| T-NR-06 | 3 | 3 | **OK** |
| T-NR-07 | 1 | 1 | **OK** |
| T-NR-08 | 1 | 1 | **OK** |
| T-NR-09 | 1 | 1 | **OK** |
| T-NR-10 | 5 | 5 | **OK** |
| T-NR-11 | 4 | 4 | **OK** |
| T-NR-12 | 2 | 2 | **OK** |
| T-NR-13 | 2 | 2 | **OK** |
| T-NR-14 | 1 | 1 | **OK** |
| T-NR-15 | 1 | 1 | **OK** |
| T-NR-16 | 1 | 1 | **OK** |
| T-NR-17 | 2 | 2 | **OK** |
| T-NR-18 | 1 | 1 | **OK** |


## 5. Adaptations des scripts historiques (transparence)

| Script | Modification | Raison | Effet sur le critère |
|---|---|---|---|
| Tous | `dp07` → `dp10` (noms de conteneurs, base) ; captures écrites dans `DP-10…/captures/` | Environnement distinct ; ne pas écraser les preuves DP-07 | Aucun |
| `phase2b-bd.mjs`, T-BD-04 | Comptage des tables **métier** (`TABLE_NAME <> 'schema_migrations'`) + contrôle séparé de la table technique | `schema.sql` crée désormais la table technique de suivi des migrations, demandée par la mission | Critère « 24 tables » conservé et complété (la table technique doit aussi exister) |
| `phase2-metier.mjs`, T-BD-08 | La comparaison `COUNT(*)` (« 0 ») ↔ `SELECT id, statut` (vide) est remplacée par `COUNT(*)` ↔ `COUNT(*)` | **Défaut du test** : la condition était impossible à satisfaire quand aucune demande n'est créée, c'est-à-dire quand le comportement est correct | Critère d'origine inchangé (« refus 400 et AUCUNE demande ») ; seule son écriture est réparée |
| `lib.mjs` | Option `--default-character-set=utf8mb4` du client `mysql` | Accents mal affichés dans les extraits (« modifi�e ») | Aucun (affichage seulement) |

Écart constaté dans les archives DP-07 : `phase1-auth.mjs` (T-AUTH-04) exige `401` pour les
5 jetons, alors que `DP-07-TESTS/journaux/resultats.json` enregistre le critère « 401 ou 403 » :
le script archivé n'est donc pas exactement celui qui a produit les résultats du 26/11. Avec la
correction AN-11, les 5 cas renvoient 401 et satisfont les deux versions.

## 6. Passages successifs (aucun résultat n'a été retiré)

| Passage | Heure | Résultat | Suite donnée |
|---|---|---|---|
| Reproduction sur `e67fb63` (avant toute modification) | 11:24 | 6 KO : AN-08 (×2), AN-05 partielle, AN-04 (×3) | Anomalies confirmées (`journaux/reproduction.json`) |
| 1ʳᵉ exécution des phases 1, 1b, 2 sur le code corrigé | ≈ 11:46-11:48 | 3 KO : T-SEC-06 / nir-invalide, T-SEC-08 / contenu-falsifie (« fichiers restés = 4 »), T-BD-08 (défaut du test) | AN-13 corrigée côté serveur ; T-BD-08 réparé (§ 5) |
| Passage 1 (phases 1-5 et 7) | 11:50-11:52 | 1 KO : T-NR-11 (30 février → 500) | AN-12 corrigée (`journaux/campagne-passage-1.log`) |
| Passage 2 (phases 1-8) | 11:54-12:04 | Phase 8 : T-NR-02 KO ×2 (contrôle `relanceSansEffet` mal écrit, comportement correct dans le journal) | Contrôle réparé et documenté ; puis ajout de la réponse 404 JSON (alerte ZAP), d'où un passage final complet |
| **Passage final** (phases 1-9) | 12:04:04-12:11:04 | Voir § 3 et § 4 | — |

## 7. Détail des vérifications du passage final


#### T-AUTH-01 — Connexion valide (étape mot de passe)

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | POST /api/auth/login {email: parent.a@test.invalid, password: <fictif>} | 200, étape 2FA demandée (jeton_2fa), code envoyé par email (Mailpit) | 200 — Code de vérification requis ; jeton_2fa présent=true ; accessToken présent=false ; email_envoye=true | 200 | **OK** | 27/11 12:04:04 |

#### T-AUTH-02 — Mot de passe incorrect

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | POST /api/auth/login {email: parent.a@test.invalid, password: <faux>} | 401 « Email ou mot de passe incorrect » (message identique à un email inconnu) | 401 — Email ou mot de passe incorrect | 401 | **OK** | 27/11 12:04:05 |

#### T-AUTH-03 — Vérification d'un JWT valide

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | GET /api/users/me  (Authorization: Bearer <accessToken valide>) | 200, profil du parent connecté, sans password ni refresh_token | 200 — email=parent.a@test.invalid ; password exposé=false ; refresh_token exposé=false | 200 | **OK** | 27/11 12:04:05 |

#### T-AUTH-04 — Jeton absent, falsifié, expiré, signé par une autre clé, alg=none

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| absent | GET /api/users/me — jeton sans en-tête Authorization | 401, aucun accès | 401 — Token manquant, connexion requise | 401 | **OK** | 27/11 12:04:05 |
| falsifie | GET /api/users/me — jeton signature modifiée | 401, aucun accès | 401 — Token invalide ou expiré | 401 | **OK** | 27/11 12:04:05 |
| expire | GET /api/users/me — jeton exp dans le passé | 401, aucun accès | 401 — Token invalide ou expiré | 401 | **OK** | 27/11 12:04:05 |
| autre-cle | GET /api/users/me — jeton signé avec une autre clé, rôle super_admin | 401, aucun accès | 401 — Token invalide ou expiré | 401 | **OK** | 27/11 12:04:05 |
| alg-none | GET /api/users/me — jeton alg=none, rôle super_admin | 401, aucun accès | 401 — Token invalide ou expiré | 401 | **OK** | 27/11 12:04:05 |

#### T-AUTH-05 — Code 2FA valide, à usage unique

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | POST /api/auth/2fa/verifier {jeton: <jeton_2fa>, code: <code lu dans Mailpit>} | 200, accessToken + refreshToken, aucun mot de passe dans la réponse | 200 — Connexion réussie ; code reçu dans Mailpit=true ; champs user=id,email,prenom,nom,role,avatar,email_verifie | 200 | **OK** | 27/11 12:04:04 |
| rejeu | POST /api/auth/2fa/verifier — même code une 2e fois | 400 « Ce code a expiré » (code à usage unique) | 400 — Ce code a expiré. Demandez un nouveau code. | 400 | **OK** | 27/11 12:04:04 |

#### T-AUTH-06 — Code 2FA incorrect

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | POST /api/auth/2fa/verifier {code: <code faux>} — compte parent.c | 401 « Code incorrect », compteur tentatives = 1 | 401 — Code incorrect ; tentatives en base=1 | 401 | **OK** | 27/11 12:04:05 |

#### T-AUTH-07 — Blocage après 5 codes faux

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | 5 × POST /api/auth/2fa/verifier (code faux), puis le BON code, puis POST /api/auth/login | Erreurs 1-4 : 401 ; 5e : 429 ; bon code ensuite : 429 ; nouvelle connexion : 429 ; blocage ≈ 15 min | codes faux → 401,401,401,401,429 ; bon code → 429 (Trop de codes incorrects. Réessayez dans 15 minutes.) ; reconnexion → 429 ; base [tentatives, bloqué >14 min, code annulé] = 0,1,1 | 401,401,401,401,429 | **OK** | 27/11 12:04:06 |

#### T-AUTH-08 — Compteur conservé après renouvellement du code (non-régression c4cd879)

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | login parent.d → 2 codes faux → /2fa/renvoyer immédiat → attente 61 s → /2fa/renvoyer → 3 codes faux sur le NOUVEAU code | Renvoi immédiat : 429 « Attendez une minute » ; renvoi après 61 s : 200 ; compteur conservé (2) ; 3e erreur sur le nouveau code = 5e du compte → 429 | 1er code : 401,401 ; tentatives=2 ; renvoi immédiat=429 (Attendez une minute avant de demander un nouveau code.) ; renvoi à +61 s=200, nouveau code différent=true ; tentatives après renvoi=2 ; nouveau code : 401,401,429 | 401,401,429,200,401,401,429 | **OK** | 27/11 12:05:15 |

#### T-AUTH-09 — Appareil de confiance

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| creation | POST /api/auth/2fa/verifier {code, faire_confiance: true} — compte admin | 200 + clé d'appareil (64 hex) ; durée ≈ 24 h pour l'équipe ; seule l'empreinte en base | 200 ; clé 64 hex=true ; durée=24.00 h ; clé en clair stockée en base=false ; lignes appareils du compte=1 | 200 | **OK** | 27/11 12:04:07 |
| reconnexion | POST /api/auth/login {email, password, appareil: <clé>} | 200, session ouverte directement (accessToken, pas de jeton_2fa) | 200 — Connexion réussie ; accessToken=true ; jeton_2fa=false | 200 | **OK** | 27/11 12:04:07 |
| mauvais-mdp | POST /api/auth/login {password: <faux>, appareil: <clé valide>} | 401 : la clé ne remplace jamais le mot de passe | 401 — Email ou mot de passe incorrect | 401 | **OK** | 27/11 12:04:07 |
| cle-mal-formee | POST /api/auth/login {appareil: "zz"} | 400 « Appareil de confiance invalide » | 400 — Appareil de confiance invalide | 400 | **OK** | 27/11 12:04:07 |

#### T-AUTH-10 — Révocation de session (déconnexion)

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | POST /api/auth/refresh-token (avant) → POST /api/auth/logout → POST /api/auth/refresh-token (même jeton) | Avant : 200 ; déconnexion : 200 ; après : 403 (refresh_token effacé en base) | avant=200 ; logout=200 ; après=403 (Token invalide ou compte désactivé) ; refresh_token NULL en base=1 | 200,200,403 | **OK** | 27/11 12:04:08 |

#### T-SEC-01 — Parent accédant aux données d'une autre famille

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| message-parent-vers-parent | POST /api/messages {destinataire_id: parent B} par parent A | Refus : un parent n'écrit qu'à l'équipe de la crèche | 403 — Destinataire non autorisé ; messages parent A → parent B en base=0 | 403 | **OK** | 27/11 12:05:25 |
| idor | Parent A : GET et PUT /api/enfants/3 (enfant de B) ; parent B : GET /api/inscriptions/1 (dossier de A), GET /api/enfants | 404 (comme une ressource inexistante), aucune modification ; la liste de B ne contient que ses enfants | GET=404 ; PUT=404 (prénom en base : EnfantB) ; dossier A lu par B=404 ; liste de B=1 enfant(s), tous à B=true | 404,404,404 | **OK** | 27/11 12:05:26 |

#### T-SEC-02 — Parent accédant aux routes de l'équipe

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | GET /api/users ; GET /api/inscriptions/stats ; GET /api/parametres ; POST /api/suivi ; GET /api/emargements/2026-11-27 ; PATCH /api/absences/1/valider — jeton parent | 403 sur chaque route | 403,403,403,403,403,403 | 403,403,403,403,403,403 | **OK** | 27/11 12:05:26 |

#### T-SEC-03 — Admin simple accédant aux routes super admin

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | PATCH /api/inscriptions/1/statut ; PUT /api/parametres ; DELETE /api/users/4 ; POST /api/galerie/albums ; GET /api/users/equipe ; PATCH /api/enfants/1/jours-presence — jeton admin | 403 sur chaque route, aucune modification | 403,403,403,403,403,403 ; statut inscription=accepte ; compte parent B présent=1 | 403,403,403,403,403,403 | **OK** | 27/11 12:05:26 |

#### T-SEC-04 — Lien signé obligatoire, signature fausse ou expirée refusée

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | GET <lien signé> ; GET sans ?exp&sig ; GET signature modifiée ; GET exp prolongé ; GET lien correctement signé mais expiré ; GET /uploads/messages/..%2F..%2F.env | Signé : 200 + Cache-Control private ; tous les autres : 403 ; traversée de chemin : 400 ou 403 | signé=200 (Cache-Control: private, max-age=3600) ; sans signature=403 ; signature modifiée=403 ; exp prolongé=403 ; expiré=403 ; traversée=403 | 200,403,403,403,403,403 | **OK** | 27/11 12:05:26 |

#### T-SEC-05 — Consentement parental pour les photos

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | Super admin : album + photo JPEG fictive taguée enfant A1 ; parent A : GET album, téléchargement ; POST consentement ; GET album, téléchargement | Sans consentement : photo floue, image générique, pas de chemin_original ni de liste d'enfants, téléchargement 403 ; après consentement : photo nette, téléchargement 200 | upload=201 tag=200 ; avant : floue=true, chemin_web générique=true, chemin_original exposé=false, enfants exposés=false, téléchargement=403 ; consentement=200 ; après : floue=false, téléchargement=200 ; IP de preuve enregistrée=1 | 403,200,200 | **OK** | 27/11 12:05:27 |

#### T-SEC-06 — Validation des entrées côté serveur

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| enfant-incomplet | POST /api/enfants {prenom: "X"} (champs obligatoires absents) | 400 + message de validation, aucune ligne créée | 400 — Prénom requis ; 8 erreur(s) | 400 | **OK** | 27/11 12:05:22 |
| nir-invalide | POST /api/inscriptions — numéro de sécurité sociale fictif à clé fausse | 400 « Numéro de sécurité sociale invalide », fichiers supprimés | 400 — Numéro de sécurité sociale invalide (15 caractères, clé de contrôle comprise) ; fichiers restés=0 | 400 | **OK** | 27/11 12:05:23 |
| statut-invalide | PATCH /api/inscriptions/1/statut {statut: "nimporte_quoi"} | 400 message de validation ; statut inchangé | 400 — Statut invalide (valeurs possibles : en_attente, en_cours, incomplet, accepte, refuse, liste_attente) ; statut en base=accepte | 400 | **OK** | 27/11 12:05:24 |
| register | POST /api/auth/register — email invalide ; puis mot de passe « court » | 400 + message explicite, aucun compte créé | 400 (Adresse email invalide) ; 400 (Le mot de passe doit contenir au moins 8 caractères) ; comptes créés=0 | 400,400 | **OK** | 27/11 12:05:36 |

#### T-SEC-07 — Anti-force brute sur la connexion

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | 12 × POST /api/auth/login (email fictif inconnu, mot de passe faux) depuis la même adresse IP | Requêtes 1 à 10 : 401 ; à partir de la 11e : 429 « Trop de tentatives » + en-têtes RateLimit | 401,401,401,401,401,401,401,401,401,401,429,429 ; message 11e=Trop de tentatives. Réessayez dans 15 minutes. ; RateLimit-Limit=10 ; RateLimit-Reset=900 s | 401,401,401,401,401,401,401,401,401,401,429,429 | **OK** | 27/11 12:05:44 |

#### T-SEC-08 — Types et tailles de fichiers autorisés

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| contenu-falsifie | POST /api/inscriptions — 1 fichier annoncé application/pdf dont le contenu commence par « MZ » | 400 (contenu réel vérifié), aucun fichier conservé | 400 — « piece-1.pdf » n'est pas un vrai fichier PDF, JPG ou PNG ; fichiers restés=0 | 400 | **OK** | 27/11 12:05:23 |
| type-refuse | POST /api/documents — fichier text/plain | 400 « Type de fichier non autorisé » | 400 — Type de fichier non autorisé : text/plain | 400 | **OK** | 27/11 12:05:23 |
| taille | POST /api/documents — PDF fictif de 6 Mo (limite 5 Mo) | 400 « Fichier trop lourd : 5 Mo maximum » | 400 — Fichier trop lourd : 5 Mo maximum par document | 400 | **OK** | 27/11 12:05:23 |

#### T-SEC-09 — En-têtes de sécurité HTTP (non-régression audit ZAP)

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | GET /api/parametres/public — lecture des en-têtes de réponse | Content-Security-Policy stricte, Strict-Transport-Security 1 an, X-Content-Type-Options nosniff, X-Frame-Options, pas de X-Powered-By, Cache-Control no-store | CSP=default-src 'self';script-src 'self';style-src 'self';img-src 'self' data:;object-src 'none';frame-ancestors 'none';base-uri 'self';font-src 'self' https: data:;form-action 'self';script-src-attr 'none';upgrade-insecure-requests \| HSTS=max-age=31536000; includeSubDomains; preload \| nosniff=nosniff \| X-Frame-Options=SAMEORIGIN \| X-Powered-By=absent \| Cache-Control=no-store, no-cache, must-revalidate, proxy-revalidate \| Referrer-Policy=no-referrer | 200 | **OK** | 27/11 12:05:49 |

#### T-SEC-10 — Politique CORS

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | GET /api/parametres/public avec Origin: https://site-malveillant.invalid puis Origin: http://localhost:3105 (FRONTEND_URL de test) | Origine inconnue : 403 JSON, sans Access-Control-Allow-Origin ; origine autorisée : 200 + Access-Control-Allow-Origin identique | malveillant=403 {"success":false,"message":"Origine non autorisée"} (ACAO=absent) ; autorisé=200 (ACAO=http://localhost:3105, credentials=true) | 403,200 | **OK** | 27/11 12:05:50 |

#### T-SEC-11 — Tentative d'injection SQL / NoSQL sur la connexion

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | POST /api/auth/login {email: "' OR 1=1 -- "} ; puis {password: {"$ne": null}} (objet au lieu d'une chaîne) | Refus (400 validation ou 401), jamais de connexion ni d'erreur 500 | 400 (Adresse email invalide) ; 401 (Email ou mot de passe incorrect) | 400,401 | **OK** | 27/11 12:05:50 |

#### T-SEC-12 — Vulnérabilités connues des dépendances de production

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | npm audit --omit=dev --json (backend, frontend-web) | Aucune vulnérabilité high / critical | backend : 3 (critical 0, high 0, moderate 3, low 0) ; frontend : 5 (critical 0, high 0, moderate 5, low 0) | — | **OK** | 27/11 12:07:39 |

#### T-SEC-14 — Nouveau scan OWASP ZAP

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| site | zap-baseline.py -t http://dp10-site:3105 -m 2 -I (scan PASSIF, conteneur ZAP sur le réseau isolé dp10-net) | Aucune alerte de risque élevé (High) ; chaque alerte analysée dans AUDIT-SECURITE-AVANT-APRES.md | High=0 ; Medium=2 ; Low=2 ; Info=3 ; 10055 CSP: style-src unsafe-inline (Medium) \| 90003 Sub Resource Integrity Attribute Missing (Medium) \| 90004 Cross-Origin-Embedder-Policy Header Missing or Invalid (Low) \| 90004 Cross-Origin-Opener-Policy Header Missing or Invalid (Low) \| 10109 Modern Web Application (Informational) \| 10049 Storable and Cacheable Content (Informational) \| 10049 Storable but Non-Cacheable Content (Informational) | — | **OK** | 27/11 12:10:23 |
| api | zap-baseline.py -t http://dp10-api:3001/api/parametres/public -m 2 -I (scan PASSIF, conteneur ZAP sur le réseau isolé dp10-net) | Aucune alerte de risque élevé (High) ; chaque alerte analysée dans AUDIT-SECURITE-AVANT-APRES.md | High=0 ; Medium=0 ; Low=0 ; Info=2 ; 10049 Non-Storable Content (Informational) \| 10049 Storable and Cacheable Content (Informational) | — | **OK** | 27/11 12:10:58 |

#### T-MET-01 — Création d'un compte parent

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | POST /api/auth/register → lien reçu (Mailpit) → GET /api/auth/verify-email/<jeton> → POST /api/auth/login → PUT /api/users/<id>/activer (super admin) → connexion complète | 201, compte inactif ; email de vérification capté ; 200 ; connexion refusée 403 (attente de validation) ; activation 200 ; connexion 2FA 200 | register=201 (Compte créé. Confirmez votre email sous 24 h, puis un administrateur validera votre accès.) ; email capté=true ; vérification=200 ; connexion avant validation=403 (Votre compte est en attente de validation par l'administrateur) ; activation=200 ; connexion après=200 ; mot de passe stocké haché bcrypt=true | 201,200,403,200,200 | **OK** | 27/11 12:05:38 |

#### T-MET-02 — Inscription d'un enfant

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | POST /api/inscriptions (multipart : enfant A1, 6 PDF fictifs, fiche de pré-inscription fictive) | 201, statut en_attente, 6 pièces en base, fichiers dans le stockage PRIVÉ (hors /uploads), notification à l'équipe | 201 — Demande d'inscription envoyée ; statut=en_attente ; pièces en base=6 ; fichiers ajoutés au stockage privé=6 ; notifications équipe=3 | 201 | **OK** | 27/11 12:05:23 |

#### T-MET-03 — Prévention des inscriptions en double

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | POST /api/inscriptions — 2e demande pour le même enfant | 409, aucune 2e demande, fichiers reçus supprimés | 409 — EnfantA1 Fictif a déjà une demande d'inscription en cours ou acceptée ; demandes pour l'enfant=1 ; fichiers restés sur disque=0 | 409 | **OK** | 27/11 12:05:23 |

#### T-MET-04 — Modification du statut par le super admin

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | PATCH /api/inscriptions/1/statut {statut: "accepte"} (super admin) | 200, statut accepte, traite_par = super admin, notification + email (capté par Mailpit) au parent | 200 — Statut mis à jour ; base [statut, traite_par]=accepte, 1 ; notifications parent=1 ; emails captés=1 | 200 | **OK** | 27/11 12:05:24 |

#### T-MET-05 — Déclaration, modification et validation d'une absence

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| declaration | POST /api/absences {enfant A1, 10→11/03/2027, maladie} | 201, statut en_attente | 201 — Absence déclarée ; statut=en_attente | 201 | **OK** | 27/11 12:05:24 |
| dates-inversees-creation | POST /api/absences {date_debut 11/03, date_fin 10/03} | 400 « La date de fin doit être après la date de début » | 400 — La date de fin doit être après la date de début | 400 | **OK** | 27/11 12:05:24 |
| dates-inversees-modification | PUT /api/absences/1 {date_debut 11/03, date_fin 10/03} | 400 (même règle qu'à la création) | 400 — La date de fin doit être après la date de début ; base [début, fin]=2027-03-10 → 2027-03-11 | 400 | **OK** | 27/11 12:05:24 |
| validation | PATCH /api/absences/1/valider {statut: "validee"} (admin) | 200, statut validee, valide_par = admin, notification au parent | 200 — Absence validee ; base=validee, 2 ; notif=1 | 200 | **OK** | 27/11 12:05:25 |

#### T-MET-06 — Saisie et lecture du suivi

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| creation | POST /api/suivi {enfant A1, 2026-11-27, repas_midi tout, 1 biberon 120 ml} (admin2) | 201, biberon_nb recalculé = 1, redige_par = admin2 | 201 — Suivi créé ; base [biberon_nb, redige_par]=1, 5 | 201 | **OK** | 27/11 12:05:25 |
| doublon-jour | POST /api/suivi — 2e suivi même enfant, même jour | 409 (contrainte UNIQUE enfant_id + date_suivi) | 409 — Un suivi existe déjà pour cet enfant ce jour | 409 | **OK** | 27/11 12:05:25 |
| lecture | GET /api/suivi/1 par parent A (propriétaire) puis par parent B | Parent A : 200 avec le suivi ; parent B : refus (403/404) | parent A → 200 (1 suivi) ; parent B → 403 (Accès réservé aux familles dont l'inscription est acceptée) | 200,403 | **OK** | 27/11 12:05:25 |

#### T-MET-07 — Pointage arrivée / départ

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | POST /api/emargements (arrivée 08:30) → 2e POST même jour → PATCH départ 17:45 | 201 → 409 → 200, une seule ligne avec arrivée et départ | 201 → 409 (Un pointage existe déjà pour cet enfant ce jour) → 200 ; base [lignes, départ]=1, 17:45:00 | 201,409,200 | **OK** | 27/11 12:05:25 |

#### T-MET-08 — Message avec pièce jointe

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | POST /api/messages (parent A → admin, PDF joint) ; GET /api/messages/1 par l'admin puis par parent B | 201 ; admin : 200 avec lien de pièce jointe SIGNÉ ; parent B (tiers) : refus | envoi=201 ; lecture admin=200, lien signé présent=true ; lecture parent B=404 (Message non trouvé) ; notif admin=1 | 201,200,404 | **OK** | 27/11 12:05:25 |

#### T-MET-09 — Lecture et marquage des notifications

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | GET /api/notifications (parent A) ; PATCH /api/notifications/<id>/lue par parent B puis par parent A | Liste de A : uniquement ses notifications (dont le changement de statut) ; B : 404 ; A : 200, lue = 1 | liste=200, 3 notification(s), codes=nouvellesPhotos/statutInscription/absenceValidee ; par B=404 ; par A=200 ; lue en base=1 | 200,404,200 | **OK** | 27/11 12:05:27 |

#### T-MET-10 — Suppression d'un compte parent

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| sans-enfant-accepte | DELETE /api/users/me (parent B) : sans « SUPPRIMER » ; mauvais mot de passe ; puis complet | 400 ; 401 ; 200 statut « supprime » ; compte, enfants, messages, notifications, 2FA effacés (cascades) | 400 ; 401 ; 200 (supprime) ; lignes restantes [users, enfants, messages, notifications, 2FA]=0,0,0,0,0 | 400,401,200 | **OK** | 27/11 12:05:28 |
| enfant-accepte | DELETE /api/users/me (parent A, enfant A1 accepté) | 200 statut « demande » ; compte conservé ; date de demande enregistrée ; super admin notifié | 200 (demande) ; base [compte, demande datée]=1, 1 ; notif super admin=1 | 200 | **OK** | 27/11 12:05:28 |
| compte-equipe | DELETE /api/users/me avec un jeton admin | 403 (réservé aux parents) | 403 — Accès refusé : permissions insuffisantes | 403 | **OK** | 27/11 12:05:28 |

#### T-MET-11 — Fermeture et ouverture de l'espace parents

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | PUT /api/parametres {espace_parents_ouvert:false} → parent : GET /me, refresh, login ; admin : login ; GET /api/parametres/public → réouverture → GET /me ; valeur « oui » | Fermé : parent refusé partout (403), équipe acceptée (200), réglage public = fermé ; rouvert : parent accepté (200) ; valeur non booléenne : 400 | fermeture=200 ; parent /me=403, refresh=403, login=403 (L'espace parents est actuellement fermé. Pour toute question, contactez la crèche.) ; admin login=200 ; public={"espace_parents_ouvert":false,"creation_comptes_ouverte":false} ; réouverture=200 ; parent /me=200 ; « oui »=400 (Valeur invalide) | 200,403,403,403,200,200,200,400 | **OK** | 27/11 12:05:38 |

#### T-BD-01 — Contraintes UNIQUE

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | SQL : INSERT users email existant ; INSERT 2e consentement même enfant ; INSERT 2 suivis même enfant même jour | ERROR 1062 (Duplicate entry) pour les trois | ERROR 1062 (23000) at line 1: Duplicate entry 'super@test.invalid' for key 'users.email' \| ERROR 1062 (23000) at line 1: Duplicate entry '1' for key 'consentements_photo.enfant_id' \| ERROR 1062 (23000) at line 1: Duplicate entry '1-2027-01-04' for key 'suivi_quotidien.uniq | — | **OK** | 27/11 12:05:29 |

#### T-BD-02 — Intégrité référentielle et cascades

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | SQL : INSERT enfant avec user_id inexistant ; DELETE album (photos + tags rattachés) | ERROR 1452 (clé étrangère) ; suppression de l'album → photos et liens photo_enfants supprimés en cascade (0, 0) | ERROR 1452 (23000) at line 1: Cannot add or update a child row: a foreign key constraint fails (`dp10_test`.`e \| DELETE album ok=true ; restants [photos, liens]=0, 0 | — | **OK** | 27/11 12:05:29 |

#### T-BD-03 — Transaction et ROLLBACK

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | SQL : START TRANSACTION ; DELETE enfant A1 ; (inscriptions en cascade = 0) ; ROLLBACK ; relecture | Dans la transaction : 0 inscription ; après ROLLBACK : enfant (1) et inscription (1) restaurés | sorties successives : 0, 1, 1 | — | **OK** | 27/11 12:05:29 |

#### T-BD-04 — Installation sur une base MySQL neuve

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | docker exec -i dp10-mysql mysql -uroot < database/schema.sql (base neuve, MySQL 8.0, conteneur jetable) | 24 tables métier créées, aucune erreur (+ table technique schema_migrations) | aucune erreur ; tables métier créées=24/24 ; table technique schema_migrations=1 | — | **OK** | 27/11 12:05:31 |

#### T-BD-05 — Installation sur une base MariaDB neuve

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | mariadb < schema.alwaysdata.sql (base créée à vide, comme phpMyAdmin) — conteneurs MariaDB 11.4 et 10.11 jetables | 24 tables, aucune erreur | 11.4.13-MariaDB-ubu2404 : code 0, 24 tables métier, 249 colonnes, 32 FK, erreurs 0 ; 10.11.19-MariaDB-ubu2204 : code 0, 24 tables métier, 249 colonnes, 32 FK, erreurs 0 | — | **OK** | 27/11 12:08:12 |

#### T-BD-06 — Cohérence modèles Sequelize ↔ tables

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | docker exec dp10-api node /tmp/compare.js (charge /app/src/models et compare à information_schema de dp10_test) | 24 modèles, 249 attributs, aucun écart | modeles 24 \| attributs 249 \| tables sans modele : schema_migrations ; AUCUN ECART | — | **OK** | 27/11 12:05:30 |

#### T-BD-07 — Suppression d'un compte de l'équipe (cascades)

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | DELETE /api/users/5 (super admin supprime le compte admin2, auteur du suivi et de l'émargement de l'enfant A1) | Compte supprimé ; le suivi quotidien et l'émargement de l'enfant (données de la famille) CONSERVÉS | 200 — Compte supprimé ; [suivis, émargements] de l'enfant A1 : avant=1, 1, après=1, 1 | 200 | **OK** | 27/11 12:05:29 |

#### T-BD-08 — Inscription partiellement enregistrée

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | POST /api/inscriptions — 6 pièces dont un libellé de 300 caractères (colonne label VARCHAR(255)) | Tout ou rien : refus (400) et AUCUNE demande enregistrée | 400 — Libellé de pièce justificative trop long (255 caractères maximum) ; demandes pour l'enfant A2 avant=0, après=0 (statut —) ; pièces rattachées=0 sur 6 | 400 | **OK** | 27/11 12:05:24 |

#### T-BD-09 — Verrou de ligne : essais 2FA simultanés

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | 10 × POST /api/auth/2fa/verifier en parallèle (Promise.all), code faux — compte parent.e | Exactement 4 × 401 puis 6 × 429 : le verrou SELECT … FOR UPDATE empêche de dépasser 5 essais | 401 × 4, 429 × 6 ; base : 0 / bloqué=1 | 401,401,401,401,429,429,429,429,429,429 | **OK** | 27/11 12:04:06 |

#### T-FE-01 — Compilation de production

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | BUILD_PATH=<scratchpad>/build REACT_APP_API_URL=http://localhost:3101/api npm run build (frontend-web) | Code 0, « Compiled successfully » ; (DP-10) aucune source map publiée | code retour : 0 ; Compiled successfully ; fichiers .map=0 | — | **OK** | 27/11 12:07:37 |

#### T-FE-02 — Validation des formulaires côté client

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | /creer-un-compte : clic sur « Créer mon compte » avec tous les champs vides ; lecture des messages affichés ; comptage des requêtes /api/auth/register | Messages d'erreur par champ affichés, AUCUNE requête envoyée à l'API | 4 message(s) : Prénom requis \| Nom requis \| Email invalide \| Le mot de passe ne respecte pas les critères ; requêtes register envoyées=0 | — | **OK** | 27/11 12:07:00 |

#### T-FE-03 — Affichage responsive

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | Chrome sans interface : /, /presentation, /connexion en 375×812 (mobile), 768×1024, 1440×900 ; mesure scrollWidth − innerWidth ; capture d'écran | Aucun débordement horizontal (écart = 0 px) sur les 9 affichages ; captures générées | / 375px : écart 0 px ; / 768px : écart 0 px ; / 1440px : écart -15 px ; /presentation 375px : écart 0 px ; /presentation 768px : écart 0 px ; /presentation 1440px : écart -15 px ; /connexion 375px : écart 0 px ; /connexion 768px : écart 0 px ; /connexion 1440px : écart -15 px | — | **OK** | 27/11 12:06:44 |

#### T-FE-04 — Changement de langue

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | Accueil : clic sur le bouton « EN » du sélecteur de langue, lecture de <html lang> et du titre, rechargement, retour « FR » | Langue passe à en, titre traduit, choix mémorisé après rechargement | boutons=FR/EN ; avant lang=fr, titre « Un lieu de vie joyeux pour vos tout-petits » ; après lang=en, titre « A joyful place to grow for your little ones » ; mémorisé=[["coccinelles_langue","en"]] ; après rechargement lang=en | — | **OK** | 27/11 12:06:51 |

#### T-FE-05 — Changement de thème

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | Accueil : clic sur le bouton de thème (.theme-toggle), lecture de data-theme et de la couleur de fond, navigation vers /presentation | light → dark, fond sombre, choix mémorisé (coccinelles_theme) et conservé sur une autre page | avant=light ; bouton « Passer en mode sombre » ; après=dark, fond=rgb(22, 24, 27), mémorisé=dark ; autre page=dark | — | **OK** | 27/11 12:06:57 |

#### T-PWA-01 — Manifest

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | Page d'accueil : lecture de <link rel="manifest">, téléchargement du manifest, chargement de chaque icône déclarée | Manifest lié ; name, short_name, start_url, display standalone ; icônes 192 et 512 (dont maskable) chargées à la taille annoncée | Les Coccinelles — Crèche à Puilboreau / Coccinelles ; start_url=/ ; display=standalone ; icônes=/icons/icon-192.png 192x192 (any), /icons/icon-512.png 512x512 (any), /icons/icon-maskable-512.png 512x512 (maskable) | — | **OK** | 27/11 12:07:03 |

#### T-PWA-02 — Service Worker

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | navigator.serviceWorker.ready, puis caches.keys() et nombre d'entrées par cache | Service Worker /service-worker.js actif sur la portée / ; cache de pré-chargement Workbox rempli | actif=true ; script=http://localhost:3105/service-worker.js ; scope=http://localhost:3105/ ; caches={"workbox-precache-v2-http://localhost:3105/":7,"coccinelles-fichiers-publics":5} | — | **OK** | 27/11 12:07:05 |

#### T-PWA-03 — Fonctionnement hors ligne

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | Network.emulateNetworkConditions {offline: true} puis navigation vers /, /presentation, /horaires ; appel à l'API hors ligne | Les 3 pages s'affichent depuis le cache (pas de page d'erreur Chrome) ; l'API échoue (aucune donnée servie depuis un cache) | / : 1479 caractères, page d'erreur=false ; /presentation : 5199 caractères, page d'erreur=false ; /horaires : 1703 caractères, page d'erreur=false ; API hors ligne → échec réseau : Failed to fetch | — | **OK** | 27/11 12:07:15 |

#### T-PWA-04 — Absence de données privées dans les caches

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| — | Session parent fictive injectée ; visite de /parent/tableau-de-bord, /parent/mes-enfants, /parent/suivi/1, /parent/messagerie, /parent/galerie, /parent/mon-profil ; inventaire de toutes les entrées de CacheStorage | Appels API effectués pendant la visite, mais AUCUNE entrée de cache contenant /api, /uploads, l'adresse de l'API ou un jeton | appels API pendant la visite=116 ; entrées en cache=12 ; entrées privées=0 ; exemples : /index.html?__WB_REVISION__=6ccfce84415356ce804a0d0a59b98ac8, /static/css/main.e0952939.css, /static/js/337.f449a373.chunk.js | — | **OK** | 27/11 12:07:35 |

#### T-NR-01

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| mysql-8-0 | schema.sql puis schema.alwaysdata.sql puis 2e exécution de schema.sql — mysql-8-0 jetable (test-sql.sh) | Code 0 ; 24 tables métier + schema_migrations ; 249 colonnes ; 32 FK ; 2 CHECK ; 70 index ; collation unique utf8mb4_unicode_ci ; 2e exécution sans erreur | 8.0.46 : schema.sql code 0, 24 tables métier, 249 colonnes, 32 FK, 2 CHECK, 70 index, utf8mb4_unicode_ci ; alwaysdata code 0, 24 tables ; relance code 0 | — | **OK** | 27/11 12:08:12 |
| mariadb-11-4 | schema.sql puis schema.alwaysdata.sql puis 2e exécution de schema.sql — mariadb-11-4 jetable (test-sql.sh) | Code 0 ; 24 tables métier + schema_migrations ; 249 colonnes ; 32 FK ; 2 CHECK ; 70 index ; collation unique utf8mb4_unicode_ci ; 2e exécution sans erreur | 11.4.13-MariaDB-ubu2404 : schema.sql code 0, 24 tables métier, 249 colonnes, 32 FK, 2 CHECK, 70 index, utf8mb4_unicode_ci ; alwaysdata code 0, 24 tables ; relance code 0 | — | **OK** | 27/11 12:08:12 |
| mariadb-10-11 | schema.sql puis schema.alwaysdata.sql puis 2e exécution de schema.sql — mariadb-10-11 jetable (test-sql.sh) | Code 0 ; 24 tables métier + schema_migrations ; 249 colonnes ; 32 FK ; 2 CHECK ; 70 index ; collation unique utf8mb4_unicode_ci ; 2e exécution sans erreur | 10.11.19-MariaDB-ubu2204 : schema.sql code 0, 24 tables métier, 249 colonnes, 32 FK, 2 CHECK, 70 index, utf8mb4_unicode_ci ; alwaysdata code 0, 24 tables ; relance code 0 | — | **OK** | 27/11 12:08:12 |

#### T-NR-02

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| mysql-8-0 | Base « après 010 » (MPD.sql, collation 0900) + données fictives ; migrer.js etat / reference 010 / appliquer ; relance ; interruption simulée ; suppression SQL de l'auteur ; comparaison avec une installation neuve (test-migrations.sh) | Refus sans --base ; 011 et 012 appliquées ; relance sans effet ; reprise de 011 ; arrêt sur 004 interrompue et sur fichier modifié ; collation unicode ; 6 contenus conservés (auteur NULL) ; CHECK actif ; structure identique à schema.sql | refusSansBase=oui ; application=oui ; relanceSansEffet=oui ; reprise=oui ; arretNonIdempotente=oui ; arretFichierModifie=oui ; collation=oui ; donneesConservees=oui ; check=oui ; structureIdentique=oui | — | **OK** | 27/11 12:09:09 |
| mariadb-11-4 | Base « après 010 » (schéma AlwaysData e67fb63, réparé AN-01 seulement) + données fictives ; migrer.js etat / reference 010 / appliquer ; relance ; interruption simulée ; suppression SQL de l'auteur ; comparaison avec une installation neuve (test-migrations.sh) | Refus sans --base ; 011 et 012 appliquées ; relance sans effet ; reprise de 011 ; arrêt sur 004 interrompue et sur fichier modifié ; collation unicode ; 6 contenus conservés (auteur NULL) ; CHECK actif ; structure identique à schema.sql | refusSansBase=oui ; application=oui ; relanceSansEffet=oui ; reprise=oui ; arretNonIdempotente=oui ; arretFichierModifie=oui ; collation=oui ; donneesConservees=oui ; check=oui ; structureIdentique=oui | — | **OK** | 27/11 12:09:09 |

#### T-NR-03

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| auteur-supprime | super2 rédige suivi, émargement, actualité, menu, album + photo ; DELETE /api/users/9 (super admin) | Créations 201/200 ; suppression 200 ; les 6 contenus CONSERVÉS ; auteur remis à NULL | créations=201,201,201,200,201,201 ; DELETE=200 — Compte supprimé ; [suivi, émargement, actualité, menu, album, photo] avant=1,1,1,1,1,1 après=1,1,1,1,1,1 ; auteurs (vide = NULL)='' | 200 | **OK** | 27/11 12:06:13 |
| lecture-sans-auteur | GET actualité (public) ; GET suivi de A1 (parent A) ; GET cycle des menus (super admin) après suppression de l'auteur | 200 ; 200 ; 200 (aucune erreur 500 liée à un auteur absent) | 200 (auteur=null) ; 200 ; 200 | 200,200,200 | **OK** | 27/11 12:06:13 |

#### T-NR-04

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| historique-conserve | DELETE /api/users/11 (admin ayant échangé un message avec le parent A) ; PUT /api/users/11/activer ; jeton du compte ; nouvelle connexion | 409 HISTORIQUE_A_CONSERVER, compte et messages conservés ; désactivation 200 ; jeton refusé 401 ; connexion refusée | 409 (HISTORIQUE_A_CONSERVER) — Ce compte a un historique (1 message(s), 0 document(s)) qui serait effacé. Désactivez-le plutôt : il ne pourra plus se connecter et l'historique sera conservé. ; messages 1→1 ; désactivation 200 ; jeton 401 ; connexion 403 — Votre compte est en attente de validation par l'administrateur | 409,200,401,403 | **OK** | 27/11 12:06:13 |
| auto-desactivation | PUT /api/users/1/activer par le super admin 1 lui-même | 400 ; compte toujours actif | 400 — Impossible de désactiver votre propre compte ; actif=1 | 400 | **OK** | 27/11 12:06:13 |

#### T-NR-05

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| suppression-parent | DELETE /api/users/4 (parent B, sans enfant accepté, destinataire d'un message de l'équipe) | 200 ; compte, enfants, messages, notifications effacés (0,0,0,0) | 200 — Compte supprimé ; restants=0,0,0,0 | 200 | **OK** | 27/11 12:06:14 |

#### T-NR-06

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| echec-injecte | POST /api/inscriptions (enfant A2, 6 PDF) avec un déclencheur SQL de test qui fait échouer la 4e pièce | Erreur 500 générique ; AUCUNE demande, AUCUNE pièce en base (ROLLBACK) ; aucun fichier ajouté au stockage privé ; aucun détail SQL dans la réponse | 500 — Erreur lors de la création de la demande ; demandes A2 0→0 ; pièces 6→6 ; fichiers du stockage 6→6 | 500 | **OK** | 27/11 12:06:06 |
| nouvel-essai | Même demande après retrait du déclencheur | 201 ; 1 demande ; 6 pièces ; 6 fichiers ajoutés, tous référencés | 201 — Demande d'inscription envoyée ; pièces=6 ; fichiers ajoutés=6 | 201 | **OK** | 27/11 12:06:07 |
| coherence-disque | Comparaison des chemins en base (inscription_documents) et du stockage privé | 0 référence vers un fichier absent ; 0 fichier non référencé | références sans fichier=0 ; fichiers sans référence=0 (12 pièces, 12 fichiers) | — | **OK** | 27/11 12:06:07 |

#### T-NR-07

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| nom-fichier-long | POST /api/inscriptions — un fichier nommé avec 264 caractères | 400 avant toute écriture ; aucune demande ; aucun fichier conservé | 400 — Nom de fichier trop long (255 caractères maximum) ; demandes=0 ; fichiers ajoutés=0 | 400 | **OK** | 27/11 12:06:07 |

#### T-NR-08

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| envois-simultanes | 2 × POST /api/inscriptions en parallèle (Promise.all), même enfant A3 | Un 201 et un 409 ; 1 seule demande ; 6 fichiers conservés (ceux de la demande acceptée) | codes=201,409 ; demandes=1 ; fichiers ajoutés=6 | 201,409 | **OK** | 27/11 12:06:08 |

#### T-NR-09

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| ajout-pieces | POST /api/inscriptions/:id/documents — libellé de 300 caractères, puis libellé valide | 400 (aucune pièce ajoutée) puis 201 (7 pièces) | 400 — Libellé de pièce justificative trop long (255 caractères maximum) ; 201 ; pièces du dossier=7 | 400,201 | **OK** | 27/11 12:06:08 |

#### T-NR-10

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| destinataires-interdits | Parent A → parent B ; → admin désactivé ; → id 99999 ; → lui-même | 403 ; 403 ; 403 (même réponse, pas d'énumération) ; 400 ; aucune ligne, aucune notification chez B | 403 ; 403 ; 403 ; 400 ; messages de A en base=0 ; notifications de B 0→0 | 403,403,403,400 | **OK** | 27/11 12:06:09 |
| validation | Sujet vide ; destinataire_id « abc » ; sujet de 256 caractères ; contenu vide ; GET /api/messages/abc | 400 dans les 5 cas (jamais 500) | 400 Sujet requis ; 400 Destinataire invalide ; 400 Sujet trop long (255 caractères maximum) ; 400 Message requis ; 400 Identifiant invalide | 400,400,400,400,400 | **OK** | 27/11 12:06:09 |
| communications-legitimes | Parent A → admin ; admin répond dans le fil ; admin → parent B | 201 ; 201 ; 201 | 201 ; 201 ; 201 | 201,201,201 | **OK** | 27/11 12:06:09 |
| fil-de-discussion | Parent B répond dans le fil de A ; A répond en visant un autre admin ; A répond à une réponse (non racine) ; lecture du fil par A puis par B | 404 ; 403 ; 404 ; fil de A = 1 réponse (celle de l'admin) ; lecture par B : 404 | 404 ; 403 ; 404 ; réponses visibles par A=1 ; lecture par B=404 | 404,403,404,404 | **OK** | 27/11 12:06:09 |
| piece-jointe-refusee | Parent A → parent B avec un PDF joint (multipart) | 403 ; aucun fichier conservé dans uploads/messages | 403 ; fichiers 0→0 | 403 | **OK** | 27/11 12:06:09 |

#### T-NR-11

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| modifications-invalides | PUT /api/absences/:id : fin seule avant le début enregistré ; début seul après la fin enregistrée ; motif inconnu ; 30 février ; dates inversées | 400 dans les 5 cas ; absence inchangée en base | 400, 400, 400, 400, 400 ; en base : 2027-03-10→2027-03-11 maladie en_attente → 2027-03-10→2027-03-11 maladie en_attente | 400,400,400,400,400 | **OK** | 27/11 12:06:10 |
| date-inexistante | 30 février : POST /api/absences ; POST /api/inscriptions (date_debut_souhaitee) ; GET /api/menus/jour/2027-02-30 | 400 ; 400 ; 400 (jamais 500) | 400 — Date de début invalide ; 400 — Date de début invalide ; 400 — Date invalide (format AAAA-MM-JJ) | 400,400,400 | **OK** | 27/11 12:06:10 |
| modification-partielle-valide | PUT /api/absences/:id {date_fin: 2027-03-12} (début enregistré : 10/03) | 200 ; fin = 2027-03-12 | 200 ; en base : 2027-03-10→2027-03-12 maladie en_attente | 200 | **OK** | 27/11 12:06:10 |
| contrainte-check | SQL direct : UPDATE absences SET date_fin avant date_debut | Refus par la base (ERROR 3819, contrainte chk_absences_dates) | ERROR 3819 (HY000) at line 1: Check constraint 'chk_absences_dates' is violated. | — | **OK** | 27/11 12:06:10 |

#### T-NR-12

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| refus | PATCH statut inconnu ; sans statut ; commentaire de 2001 caractères ; admin simple | 400 ; 400 ; 400 ; 403 ; statut toujours accepte | 400 — Statut invalide (valeurs possibles : en_attente, en_cours, incomplet, accepte, refuse, liste_attente) ; 400 ; 400 ; 403 ; statut=accepte | 400,400,400,403 | **OK** | 27/11 12:06:11 |
| transitions | Demande 1 refusée ; demande 2 créée ; réactivation de la demande 1 ; demande 2 → liste_attente | 200 ; 201 ; 409 (deux demandes actives interdites) ; 200 | 200 ; demande 2=créée ; 409 — Cet enfant a déjà une autre demande d'inscription en cours ou acceptée ; 200 ; demandes actives=1 | 200,409,200 | **OK** | 27/11 12:06:11 |

#### T-NR-13

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| statuts-invalides | PATCH /api/absences/:id/valider {statut: "nimporte_quoi"} puis {} (reproduits AVANT correction : 500 et 200 « Absence undefined ») | 400 et 400 ; statut toujours en_attente ; valide_par toujours NULL ; aucune notification | 400 — Statut invalide (validee ou refusee) ; 400 ; en base : en_attente/NULL ; notifications absence=0 | 400,400 | **OK** | 27/11 12:06:10 |
| transitions-et-droits | Valider (admin) ; puis refuser la même absence ; parent qui valide ; parent qui modifie une absence validée | 200 ; 409 (déjà traitée) ; 403 ; 400 ; statut final validee | 200 ; 409 ; 403 ; 400 ; statut=validee | 200,409,403,400 | **OK** | 27/11 12:06:11 |

#### T-NR-14

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| listes-blanches | Actualité créée/modifiée avec auteur_id, id, created_at imposés ; album avec cree_par ; page CMS avec slug ; suivi avec redige_par, biberon_nb, puis enfant_id d'une autre famille ; document parent A rattaché à l'enfant de B | Champs imposés ignorés (auteur = 1, id ≠ 9999, année ≠ 2000 ; cree_par = 1 ; slug inchangé ; enfant A1, auteur 2, biberon_nb recalculé 0) ; document : 404 | actualité [id/auteur/année/titre]=1/1/2026/Actu modifiée ; album [cree_par/titre]=1/Album modifié ; page accueil présente=1 ; suivi [enfant/auteur/biberon_nb/repas]=1/2/0/peu ; document=404 | 404 | **OK** | 27/11 12:06:12 |

#### T-NR-15

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| codes-http | Jeton expiré ; jeton mal formé ; jeton parent sur une route admin ; mauvais mot de passe ; renouvellement ; appel avec le nouveau jeton | 401 + code JETON_INVALIDE (×2) ; 403 sans code ; 401 sans code (pas de renouvellement côté navigateur) ; 200 ; 200 | 401/JETON_INVALIDE ; 401/JETON_INVALIDE ; 403/— ; 401/— ; 200 ; 200 | 401,401,403,401,200,200 | **OK** | 27/11 12:06:14 |

#### T-NR-16

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| code-expire | Code 2FA correct mais expire_le dépassé (forcé en base de test) | 400 « Ce code a expiré », aucune session | 400 — Ce code a expiré. Demandez un nouveau code. | 400 | **OK** | 27/11 12:06:14 |

#### T-NR-17

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| json-mal-forme | POST /api/auth/login avec un corps JSON tronqué | 400, réponse JSON, aucune pile d'appels ni chemin du serveur | 400 ; application/json; charset=utf-8 ; {"success":false,"message":"Corps de requête JSON invalide"} | 400 | **OK** | 27/11 12:06:14 |
| route-inconnue | GET /api/route-inexistante (suite du scan ZAP local : page 404 HTML d'Express) | 404 JSON ; CSP de Helmet ; Permissions-Policy présent | 404 ; application/json; charset=utf-8 ; CSP=default-src 'self';script-src 'self';sty… ; Permissions-Policy=camera=(), microphone=(), geolocation=() ; {"success":false,"message":"Route introuvable"} | 404 | **OK** | 27/11 12:06:14 |

#### T-NR-18

| Sous-test | Commande / scénario | Attendu | Obtenu | HTTP | Statut | Horodatage |
|---|---|---|---|---|---|---|
| dockerignore | docker build -t dp10-verif-dockerignore backend/ ; docker run --rm dp10-verif-dockerignore ls -a /app | .env présent dans backend/ mais ABSENT de l'image ; ni uploads/ ni stockage/ ; nodemailer 10 et sharp 0.35 chargés | .env dans backend/=true ; éléments interdits dans /app=aucun ; versions [nodemailer sharp node]=10.6.1 0.35.5 v20.20.2 | — | **OK** | 27/11 12:11:04 |



## 8. Contrôles du 02/12/2026 (avant push)

| Passage | Heure | Code | Résultat |
|---|---|---|---|
| Contrôle avant push | 12:33 → 12:40 | Identique au 27/11 (React Router 6.30.6) | 108 / 109 : seul KO **T-SEC-12**, une alerte *high* React Router publiée après le 27/11 (`journaux/campagne-02-12.log`) |
| Après passage à React Router 7.18.7 | 12:49 → 12:56 | 31 fichiers : import `react-router` ; options `future` retirées | **109 / 109 OK** (T-SEC-12 OK) |
| Phase 11 — routage (nouveau test T-NR-19) | 12:57 → 13:01 | Idem | 1ʳᵉ exécution : 5 / 6, KO sur *redirections-visiteur* (critère du test erroné, voir ci-dessous) ; 2ᵉ exécution : **6 / 6 OK** |

**T-NR-19 — Routage après passage à React Router 7** (`scripts/phase11-routes.mjs`, Chrome sans
interface sur le build de production) :

| Sous-test | Scénario | Attendu | Obtenu |
|---|---|---|---|
| pages-publiques | 15 routes publiques, visiteur non connecté | Adresse conservée, contenu affiché, aucune erreur JavaScript ni avertissement React Router | 15 / 15 conformes — **OK** |
| redirections-visiteur | `/parent/tableau-de-bord`, `/admin/familles`, `/page-qui-n-existe-pas`, `/actualites/999999` | `/connexion`, `/connexion`, `/`, `/actualites` | Conforme, 0 erreur — **OK** |
| navigation-par-lien | Clic sur « La crèche » (`NavLink`), puis retour arrière | `/presentation` sans rechargement, lien actif, retour à `/` | Conforme — **OK** |
| role-parent | 10 pages parents + 2 routes de l'équipe | Pages affichées ; routes de l'équipe → `/parent/tableau-de-bord` | 12 / 12 — **OK** |
| role-admin | 5 pages « Quotidien » + 2 routes super admin | Pages affichées ; routes super admin → `/admin/emargement` | 7 / 7 — **OK** |
| role-super-admin | 21 pages d'administration + `/parent/suivi/1` | Toutes affichées sur leur adresse | 22 / 22 — **OK** |

**Correction d'un critère (transparence).** La 1ʳᵉ version de *redirections-visiteur* attendait
l'affichage d'une page pour une actualité inexistante. Or `Actualites.jsx` (l. 135, inchangé
depuis `ed481f4`) renvoie volontairement vers la liste. Le critère a été aligné sur ce
comportement prévu par le code, et non sur le résultat obtenu. Les deux exécutions figurent dans
`journaux/campagne-02-12-v7.log`.

**Bilan au 02/12/2026 :** plan historique 52 / 52 exécutés réussis (3 non exécutables) ; 19
nouveaux tests sur 19 réussis ; **115 vérifications élémentaires sur 115**.

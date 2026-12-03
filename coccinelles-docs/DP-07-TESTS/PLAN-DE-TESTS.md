# Plan de tests — Les Coccinelles

**Commit testé :** `e67fb63` · **Date d'exécution :** 26/11/2026 · **Environnement :** Local isolé dp07 (Windows 11, Docker) — API Node 20 (image code-backend, code monté en lecture seule) + MySQL 8.0.46 sur tmpfs (base dp07_test) + Mailpit ; navigateur Chrome sans interface ; commit e67fb63

> Ce plan contient **55 cas de test**. Chaque cas indique son résultat **réellement obtenu**,
> copié depuis le journal de la campagne (`journaux/resultats.json`). Le détail de chaque
> vérification, avec la commande, le code HTTP et un extrait anonymisé, figure dans
> `RESULTATS-TESTS.md`.
>
> Statuts : **OK** = conforme à l'attendu ; **KO** = écart constaté (voir `RAPPORT-ANOMALIES.md`) ;
> **NON EXÉCUTÉ** = non réalisable dans l'environnement isolé ; **BLOQUÉ** = empêché par un
> prérequis. Un cas regroupant plusieurs vérifications est KO dès qu'une seule l'est.

## Vue d'ensemble

| ID | Fonctionnalité | Objectif | Type | Priorité | Statut |
|---|---|---|---|---|---|
| [T-AUTH-01](#t-auth-01) | Authentification | Connexion valide (étape mot de passe) | Fonctionnel | Haute | **OK** |
| [T-AUTH-02](#t-auth-02) | Authentification | Mot de passe incorrect | Sécurité | Haute | **OK** |
| [T-AUTH-03](#t-auth-03) | Authentification | Vérification d'un JWT valide | Sécurité | Haute | **OK** |
| [T-AUTH-04](#t-auth-04) | Authentification | Jeton absent, falsifié, expiré, signé par une autre clé, alg=none | Sécurité | Haute | **OK** |
| [T-AUTH-05](#t-auth-05) | Double authentification | Code 2FA valide, à usage unique | Fonctionnel | Haute | **OK** |
| [T-AUTH-06](#t-auth-06) | Double authentification | Code 2FA incorrect | Sécurité | Haute | **OK** |
| [T-AUTH-07](#t-auth-07) | Double authentification | Blocage après 5 codes faux | Sécurité | Haute | **OK** |
| [T-AUTH-08](#t-auth-08) | Double authentification | Compteur conservé après renouvellement du code (non-régression c4cd879) | Non-régression | Haute | **OK** |
| [T-AUTH-09](#t-auth-09) | Double authentification | Appareil de confiance | Fonctionnel / Sécurité | Moyenne | **OK** |
| [T-AUTH-10](#t-auth-10) | Authentification | Révocation de session (déconnexion) | Sécurité | Haute | **OK** |
| [T-AUTH-11](#t-auth-11) | Authentification | Connexion avec Google | Fonctionnel | Moyenne | **NON EXÉCUTÉ** |
| [T-SEC-01](#t-sec-01) | Autorisations | Parent accédant aux données d'une autre famille | Sécurité | Critique | **KO** |
| [T-SEC-02](#t-sec-02) | Autorisations | Parent accédant aux routes de l'équipe | Sécurité | Critique | **OK** |
| [T-SEC-03](#t-sec-03) | Autorisations | Admin simple accédant aux routes super admin | Sécurité | Critique | **OK** |
| [T-SEC-04](#t-sec-04) | Fichiers privés | Lien signé obligatoire, signature fausse ou expirée refusée | Sécurité | Critique | **OK** |
| [T-SEC-05](#t-sec-05) | Galerie / RGPD | Consentement parental pour les photos | Sécurité / Fonctionnel | Critique | **OK** |
| [T-SEC-06](#t-sec-06) | Validation | Validation des entrées côté serveur | Validation | Haute | **KO** |
| [T-SEC-07](#t-sec-07) | Limitation des tentatives | Anti-force brute sur la connexion | Sécurité | Haute | **OK** |
| [T-SEC-08](#t-sec-08) | Fichiers | Types et tailles de fichiers autorisés | Sécurité | Haute | **OK** |
| [T-SEC-09](#t-sec-09) | Configuration | En-têtes de sécurité HTTP (non-régression audit ZAP) | Sécurité / Non-régression | Haute | **OK** |
| [T-SEC-10](#t-sec-10) | Configuration | Politique CORS | Sécurité | Haute | **OK** |
| [T-SEC-11](#t-sec-11) | Injection | Tentative d'injection SQL / NoSQL sur la connexion | Sécurité | Haute | **OK** |
| [T-SEC-12](#t-sec-12) | Dépendances | Vulnérabilités connues des dépendances de production | Sécurité | Moyenne | **KO** |
| [T-SEC-13](#t-sec-13) | Anti-robot | Vérification Cloudflare Turnstile | Sécurité | Moyenne | **NON EXÉCUTÉ** |
| [T-SEC-14](#t-sec-14) | Audit dynamique | Nouveau scan OWASP ZAP | Sécurité | Moyenne | **NON EXÉCUTÉ** |
| [T-MET-01](#t-met-01) | Comptes | Création d'un compte parent | Fonctionnel / Intégration | Haute | **OK** |
| [T-MET-02](#t-met-02) | Inscriptions | Inscription d'un enfant | Fonctionnel / Intégration | Critique | **OK** |
| [T-MET-03](#t-met-03) | Inscriptions | Prévention des inscriptions en double | Fonctionnel | Haute | **OK** |
| [T-MET-04](#t-met-04) | Inscriptions | Modification du statut par le super admin | Fonctionnel / Intégration | Haute | **OK** |
| [T-MET-05](#t-met-05) | Absences | Déclaration, modification et validation d'une absence | Fonctionnel / Validation | Haute | **KO** |
| [T-MET-06](#t-met-06) | Suivi quotidien | Saisie et lecture du suivi | Fonctionnel | Haute | **OK** |
| [T-MET-07](#t-met-07) | Émargement | Pointage arrivée / départ | Fonctionnel | Moyenne | **OK** |
| [T-MET-08](#t-met-08) | Messagerie | Message avec pièce jointe | Fonctionnel / Sécurité | Haute | **OK** |
| [T-MET-09](#t-met-09) | Notifications | Lecture et marquage des notifications | Fonctionnel / Sécurité | Moyenne | **OK** |
| [T-MET-10](#t-met-10) | RGPD | Suppression d'un compte parent | Fonctionnel / Sécurité | Critique | **OK** |
| [T-MET-11](#t-met-11) | Paramètres | Fermeture et ouverture de l'espace parents | Fonctionnel / Sécurité | Haute | **OK** |
| [T-BD-01](#t-bd-01) | Base de données | Contraintes UNIQUE | Base de données | Haute | **OK** |
| [T-BD-02](#t-bd-02) | Base de données | Intégrité référentielle et cascades | Base de données | Haute | **OK** |
| [T-BD-03](#t-bd-03) | Base de données | Transaction et ROLLBACK | Base de données | Haute | **OK** |
| [T-BD-04](#t-bd-04) | Installation | Installation sur une base MySQL neuve | Base de données / Déploiement | Critique | **KO** |
| [T-BD-05](#t-bd-05) | Installation | Installation sur une base MariaDB neuve | Base de données / Déploiement | Critique | **KO** |
| [T-BD-06](#t-bd-06) | Base de données | Cohérence modèles Sequelize ↔ tables | Base de données | Haute | **OK** |
| [T-BD-07](#t-bd-07) | Base de données | Suppression d'un compte de l'équipe (cascades) | Base de données / RGPD | Critique | **KO** |
| [T-BD-08](#t-bd-08) | Base de données | Inscription partiellement enregistrée | Base de données / Intégration | Haute | **KO** |
| [T-BD-09](#t-bd-09) | Base de données | Verrou de ligne : essais 2FA simultanés | Base de données / Sécurité | Haute | **OK** |
| [T-FE-01](#t-fe-01) | Frontend | Compilation de production | Build | Critique | **OK** |
| [T-FE-02](#t-fe-02) | Frontend | Validation des formulaires côté client | Validation / IHM | Moyenne | **OK** |
| [T-FE-03](#t-fe-03) | Frontend | Affichage responsive | IHM | Haute | **OK** |
| [T-FE-04](#t-fe-04) | Frontend | Changement de langue | IHM | Moyenne | **OK** |
| [T-FE-05](#t-fe-05) | Frontend | Changement de thème | IHM | Basse | **OK** |
| [T-PWA-01](#t-pwa-01) | PWA | Manifest | PWA | Moyenne | **OK** |
| [T-PWA-02](#t-pwa-02) | PWA | Service Worker | PWA | Moyenne | **OK** |
| [T-PWA-03](#t-pwa-03) | PWA | Fonctionnement hors ligne | PWA | Moyenne | **OK** |
| [T-PWA-04](#t-pwa-04) | PWA / RGPD | Absence de données privées dans les caches | Sécurité / PWA | Critique | **OK** |
| [T-PWA-05](#t-pwa-05) | PWA | Installation sur un téléphone réel | PWA | Basse | **NON EXÉCUTÉ** |

**Bilan :** 55 cas prévus · 50 exécutés dans cette campagne (43 OK, 7 KO) · 1 résultat repris d'une campagne documentée · 4 non exécutés.

---

## Fiches détaillées

### T-AUTH-01

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Authentification |
| **Objectif** | Connexion valide (étape mot de passe) |
| **Type de test** | Fonctionnel |
| **Priorité** | Haute |
| **Préconditions** | Environnement isolé dp07 démarré (API sur la base jetable dp07_test, Mailpit), comptes fictifs créés |
| **Jeu de données fictif** | parent.a@test.invalid + mot de passe fictif |
| **Étapes d'exécution** | POST /api/auth/login |
| **Résultat attendu** | HTTP 200, étape 2FA demandée, aucun jeton de session à ce stade, email de code envoyé |
| **Résultat réellement obtenu** | 200 — Code de vérification requis ; jeton_2fa présent=true ; accessToken présent=false ; email_envoye=true |
| **Code HTTP** | 200 |
| **Date d'exécution** | 26/11/2026 21:56:55 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-AUTH-01 |

### T-AUTH-02

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Authentification |
| **Objectif** | Mot de passe incorrect |
| **Type de test** | Sécurité |
| **Priorité** | Haute |
| **Préconditions** | Environnement isolé dp07 démarré (API sur la base jetable dp07_test, Mailpit), comptes fictifs créés |
| **Jeu de données fictif** | parent.a@test.invalid + mot de passe faux |
| **Étapes d'exécution** | POST /api/auth/login |
| **Résultat attendu** | HTTP 401, message générique (pas d'énumération des comptes) |
| **Résultat réellement obtenu** | 401 — Email ou mot de passe incorrect |
| **Code HTTP** | 401 |
| **Date d'exécution** | 26/11/2026 21:56:56 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-AUTH-02 |

### T-AUTH-03

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Authentification |
| **Objectif** | Vérification d'un JWT valide |
| **Type de test** | Sécurité |
| **Priorité** | Haute |
| **Préconditions** | Session parent A ouverte |
| **Jeu de données fictif** | accessToken valide |
| **Étapes d'exécution** | GET /api/users/me avec Authorization: Bearer |
| **Résultat attendu** | HTTP 200, profil sans password ni refresh_token |
| **Résultat réellement obtenu** | 200 — email=parent.a@test.invalid ; password exposé=false ; refresh_token exposé=false |
| **Code HTTP** | 200 |
| **Date d'exécution** | 26/11/2026 21:56:56 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-AUTH-03 |

### T-AUTH-04

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Authentification |
| **Objectif** | Jeton absent, falsifié, expiré, signé par une autre clé, alg=none |
| **Type de test** | Sécurité |
| **Priorité** | Haute |
| **Préconditions** | Session parent A ouverte |
| **Jeu de données fictif** | 5 jetons forgés dans le conteneur de test |
| **Étapes d'exécution** | GET /api/users/me avec chaque jeton |
| **Résultat attendu** | Accès refusé (401 / 403), aucune donnée |
| **Résultat réellement obtenu** | [absent] 401 — Token manquant, connexion requise ⏵ [falsifie] 403 — Token invalide ou expiré ⏵ [expire] 403 — Token invalide ou expiré ⏵ [autre-cle] 403 — Token invalide ou expiré ⏵ [alg-none] 403 — Token invalide ou expiré |
| **Code HTTP** | 401 / 403 |
| **Date d'exécution** | 26/11/2026 21:56:57 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-AUTH-04 |

### T-AUTH-05

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Double authentification |
| **Objectif** | Code 2FA valide, à usage unique |
| **Type de test** | Fonctionnel |
| **Priorité** | Haute |
| **Préconditions** | Étape T-AUTH-01 franchie |
| **Jeu de données fictif** | Code à 6 chiffres lu dans Mailpit |
| **Étapes d'exécution** | POST /api/auth/2fa/verifier, puis rejeu du même code |
| **Résultat attendu** | HTTP 200 + jetons ; rejeu refusé (400) |
| **Résultat réellement obtenu** | 200 — Connexion réussie ; code reçu dans Mailpit=true ; champs user=id,email,prenom,nom,role,avatar,email_verifie ⏵ [rejeu] 400 — Ce code a expiré. Demandez un nouveau code. |
| **Code HTTP** | 200 / 400 |
| **Date d'exécution** | 26/11/2026 21:56:55 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-AUTH-05 |

### T-AUTH-06

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Double authentification |
| **Objectif** | Code 2FA incorrect |
| **Type de test** | Sécurité |
| **Priorité** | Haute |
| **Préconditions** | Environnement isolé dp07 démarré (API sur la base jetable dp07_test, Mailpit), comptes fictifs créés |
| **Jeu de données fictif** | parent.c@test.invalid, code faux |
| **Étapes d'exécution** | POST /api/auth/2fa/verifier |
| **Résultat attendu** | HTTP 401, compteur tentatives = 1 en base |
| **Résultat réellement obtenu** | 401 — Code incorrect ; tentatives en base=1 |
| **Code HTTP** | 401 |
| **Date d'exécution** | 26/11/2026 21:56:58 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-AUTH-06 |

### T-AUTH-07

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Double authentification |
| **Objectif** | Blocage après 5 codes faux |
| **Type de test** | Sécurité |
| **Priorité** | Haute |
| **Préconditions** | T-AUTH-06 exécuté |
| **Jeu de données fictif** | parent.c@test.invalid |
| **Étapes d'exécution** | 5 codes faux, puis le bon code, puis nouvelle connexion |
| **Résultat attendu** | Erreurs 1 à 4 : 401 ; 5e : 429 ; bon code et reconnexion : 429 ; blocage 15 min |
| **Résultat réellement obtenu** | codes faux → 401,401,401,401,429 ; bon code → 429 (Trop de codes incorrects. Réessayez dans 15 minutes.) ; reconnexion → 429 ; base [tentatives, bloqué >14 min, code annulé] = 0,1,1 |
| **Code HTTP** | 401,401,401,401,429 |
| **Date d'exécution** | 26/11/2026 21:56:58 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-AUTH-07 |

### T-AUTH-08

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Double authentification |
| **Objectif** | Compteur conservé après renouvellement du code (non-régression c4cd879) |
| **Type de test** | Non-régression |
| **Priorité** | Haute |
| **Préconditions** | Environnement isolé dp07 démarré (API sur la base jetable dp07_test, Mailpit), comptes fictifs créés |
| **Jeu de données fictif** | parent.d@test.invalid |
| **Étapes d'exécution** | 2 codes faux, renvoi immédiat, attente 61 s, renvoi, 3 codes faux |
| **Résultat attendu** | Renvoi immédiat 429 ; renvoi à +61 s 200 ; compteur conservé ; blocage à la 5e erreur cumulée |
| **Résultat réellement obtenu** | 1er code : 401,401 ; tentatives=2 ; renvoi immédiat=429 (Attendez une minute avant de demander un nouveau code.) ; renvoi à +61 s=200, nouveau code différent=true ; tentatives après renvoi=2 ; nouveau code : 401,401,429 |
| **Code HTTP** | 401,401,429,200,401,401,429 |
| **Date d'exécution** | 26/11/2026 21:58:59 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-AUTH-08 |

### T-AUTH-09

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Double authentification |
| **Objectif** | Appareil de confiance |
| **Type de test** | Fonctionnel / Sécurité |
| **Priorité** | Moyenne |
| **Préconditions** | Environnement isolé dp07 démarré (API sur la base jetable dp07_test, Mailpit), comptes fictifs créés |
| **Jeu de données fictif** | admin@test.invalid |
| **Étapes d'exécution** | Code + faire_confiance:true ; reconnexion avec la clé ; clé + mauvais mot de passe ; clé mal formée |
| **Résultat attendu** | Clé 64 hex, 24 h pour l'équipe, empreinte seule en base ; session directe ; 401 ; 400 |
| **Résultat réellement obtenu** | [creation] 200 ; clé 64 hex=true ; durée=24.00 h ; clé en clair stockée en base=false ; lignes appareils du compte=1 ⏵ [reconnexion] 200 — Connexion réussie ; accessToken=true ; jeton_2fa=false ⏵ [mauvais-mdp] 401 — Email ou mot de passe incorrect ⏵ [cle-mal-formee] 400 — Appareil de confiance invalide |
| **Code HTTP** | 200 / 401 / 400 |
| **Date d'exécution** | 26/11/2026 21:57:00 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-AUTH-09 |

### T-AUTH-10

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Authentification |
| **Objectif** | Révocation de session (déconnexion) |
| **Type de test** | Sécurité |
| **Priorité** | Haute |
| **Préconditions** | Session parent A ouverte |
| **Jeu de données fictif** | refreshToken de parent A |
| **Étapes d'exécution** | refresh → logout → refresh avec le même jeton |
| **Résultat attendu** | 200 → 200 → 403 ; refresh_token NULL en base |
| **Résultat réellement obtenu** | avant=200 ; logout=200 ; après=403 (Token invalide ou compte désactivé) ; refresh_token NULL en base=1 |
| **Code HTTP** | 200,200,403 |
| **Date d'exécution** | 26/11/2026 21:57:02 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-AUTH-10 |

### T-AUTH-11

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Authentification |
| **Objectif** | Connexion avec Google |
| **Type de test** | Fonctionnel |
| **Priorité** | Moyenne |
| **Préconditions** | Compte Google réel et client OAuth |
| **Jeu de données fictif** | — |
| **Étapes d'exécution** | POST /api/auth/google |
| **Résultat attendu** | Session ou compte en attente |
| **Résultat réellement obtenu** | Nécessite un vrai compte Google et un identifiant OAuth : impossible avec des données exclusivement fictives et sans accès externe. |
| **Code HTTP** | — |
| **Date d'exécution** | — |
| **Statut** | **NON EXÉCUTÉ** |
| **Référence de la preuve** | — |

### T-SEC-01

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Autorisations |
| **Objectif** | Parent accédant aux données d'une autre famille |
| **Type de test** | Sécurité |
| **Priorité** | Critique |
| **Préconditions** | Parents A et B avec un enfant chacun |
| **Jeu de données fictif** | Enfants EnfantA1 / EnfantB fictifs |
| **Étapes d'exécution** | Parent A : GET/PUT enfant de B ; parent B : GET dossier de A ; parent A : message à parent B |
| **Résultat attendu** | 404 sur les ressources d'autrui, aucune modification ; un parent ne peut écrire qu'à l'équipe |
| **Résultat réellement obtenu** | [message-parent-vers-parent] 201 — Message envoyé ; messages parent A → parent B en base=1 ⏵ [idor] GET=404 ; PUT=404 (prénom en base : EnfantB) ; dossier A lu par B=404 ; liste de B=1 enfant(s), tous à B=true |
| **Code HTTP** | 201 / 404,404,404 |
| **Date d'exécution** | 26/11/2026 22:01:20 |
| **Statut** | **KO** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-SEC-01 |

### T-SEC-02

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Autorisations |
| **Objectif** | Parent accédant aux routes de l'équipe |
| **Type de test** | Sécurité |
| **Priorité** | Critique |
| **Préconditions** | Session parent A |
| **Jeu de données fictif** | — |
| **Étapes d'exécution** | 6 routes admin appelées avec un jeton parent |
| **Résultat attendu** | 403 sur chaque route |
| **Résultat réellement obtenu** | 403,403,403,403,403,403 |
| **Code HTTP** | 403,403,403,403,403,403 |
| **Date d'exécution** | 26/11/2026 22:01:21 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-SEC-02 |

### T-SEC-03

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Autorisations |
| **Objectif** | Admin simple accédant aux routes super admin |
| **Type de test** | Sécurité |
| **Priorité** | Critique |
| **Préconditions** | Session admin |
| **Jeu de données fictif** | — |
| **Étapes d'exécution** | 6 routes super admin appelées avec un jeton admin |
| **Résultat attendu** | 403 sur chaque route, aucune modification |
| **Résultat réellement obtenu** | 403,403,403,403,403,403 ; statut inscription=accepte ; compte parent B présent=1 |
| **Code HTTP** | 403,403,403,403,403,403 |
| **Date d'exécution** | 26/11/2026 22:01:22 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-SEC-03 |

### T-SEC-04

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Fichiers privés |
| **Objectif** | Lien signé obligatoire, signature fausse ou expirée refusée |
| **Type de test** | Sécurité |
| **Priorité** | Critique |
| **Préconditions** | Message avec PDF fictif joint |
| **Jeu de données fictif** | Pièce jointe /uploads/messages/… |
| **Étapes d'exécution** | GET signé ; sans signature ; signature modifiée ; exp prolongé ; lien expiré ; traversée de chemin |
| **Résultat attendu** | Signé 200 + Cache-Control private ; tous les autres refusés |
| **Résultat réellement obtenu** | signé=200 (Cache-Control: private, max-age=3600) ; sans signature=403 ; signature modifiée=403 ; exp prolongé=403 ; expiré=403 ; traversée=403 |
| **Code HTTP** | 200,403,403,403,403,403 |
| **Date d'exécution** | 26/11/2026 22:01:21 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-SEC-04 |

### T-SEC-05

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Galerie / RGPD |
| **Objectif** | Consentement parental pour les photos |
| **Type de test** | Sécurité / Fonctionnel |
| **Priorité** | Critique |
| **Préconditions** | Inscription de A1 acceptée |
| **Jeu de données fictif** | Album fictif, photo JPEG générée (64×64) |
| **Étapes d'exécution** | Photo taguée A1 ; parent : album + téléchargement ; consentement ; album + téléchargement |
| **Résultat attendu** | Sans consentement : floue, original et liste d'enfants masqués, téléchargement 403 ; après : nette, 200 |
| **Résultat réellement obtenu** | upload=201 tag=200 ; avant : floue=true, chemin_web générique=true, chemin_original exposé=false, enfants exposés=false, téléchargement=403 ; consentement=200 ; après : floue=false, téléchargement=200 ; IP de preuve enregistrée=1 |
| **Code HTTP** | 403,200,200 |
| **Date d'exécution** | 26/11/2026 22:01:23 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-SEC-05 |

### T-SEC-06

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Validation |
| **Objectif** | Validation des entrées côté serveur |
| **Type de test** | Validation |
| **Priorité** | Haute |
| **Préconditions** | Environnement isolé dp07 démarré (API sur la base jetable dp07_test, Mailpit), comptes fictifs créés |
| **Jeu de données fictif** | Données invalides fictives |
| **Étapes d'exécution** | Enfant incomplet ; NIR à clé fausse ; inscription email invalide / mot de passe court ; statut d'inscription inconnu |
| **Résultat attendu** | 400 avec message explicite dans chaque cas, aucune écriture |
| **Résultat réellement obtenu** | [enfant-incomplet] 400 — Prénom requis ; 8 erreur(s) ⏵ [nir-invalide] 400 — Numéro de sécurité sociale invalide (15 caractères, clé de contrôle comprise) ; fichiers restés=4 ⏵ [statut-invalide] 500 — Erreur lors du changement de statut ; statut en base=accepte ⏵ [register] 400 (Adresse email invalide) ; 400 (Le mot de passe doit contenir au moins 8 caractères) ; comptes créés=0 |
| **Code HTTP** | 400 / 500 / 400,400 |
| **Date d'exécution** | 26/11/2026 22:01:16 |
| **Statut** | **KO** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-SEC-06 |

### T-SEC-07

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Limitation des tentatives |
| **Objectif** | Anti-force brute sur la connexion |
| **Type de test** | Sécurité |
| **Priorité** | Haute |
| **Préconditions** | API redémarrée (compteur vide) |
| **Jeu de données fictif** | inconnu@test.invalid |
| **Étapes d'exécution** | 12 connexions erronées |
| **Résultat attendu** | 1 à 10 : 401 ; dès la 11e : 429 + en-têtes RateLimit |
| **Résultat réellement obtenu** | 401,401,401,401,401,401,401,401,401,401,429,429 ; message 11e=Trop de tentatives. Réessayez dans 15 minutes. ; RateLimit-Limit=10 ; RateLimit-Reset=894 s |
| **Code HTTP** | 401,401,401,401,401,401,401,401,401,401,429,429 |
| **Date d'exécution** | 26/11/2026 22:03:54 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-SEC-07 |

### T-SEC-08

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Fichiers |
| **Objectif** | Types et tailles de fichiers autorisés |
| **Type de test** | Sécurité |
| **Priorité** | Haute |
| **Préconditions** | Session parent A |
| **Jeu de données fictif** | Faux PDF (contenu « MZ »), fichier texte, PDF de 6 Mo |
| **Étapes d'exécution** | Envoi de chaque fichier |
| **Résultat attendu** | 400 dans les 3 cas, aucun fichier conservé |
| **Résultat réellement obtenu** | [contenu-falsifie] 400 — « piece-1.pdf » n'est pas un vrai fichier PDF, JPG ou PNG ; fichiers restés=4 ⏵ [type-refuse] 400 — Type de fichier non autorisé : text/plain ⏵ [taille] 400 — Fichier trop lourd : 5 Mo maximum par document |
| **Code HTTP** | 400 |
| **Date d'exécution** | 26/11/2026 22:01:17 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-SEC-08 |

### T-SEC-09

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Configuration |
| **Objectif** | En-têtes de sécurité HTTP (non-régression audit ZAP) |
| **Type de test** | Sécurité / Non-régression |
| **Priorité** | Haute |
| **Préconditions** | Environnement isolé dp07 démarré (API sur la base jetable dp07_test, Mailpit), comptes fictifs créés |
| **Jeu de données fictif** | — |
| **Étapes d'exécution** | GET /api/parametres/public |
| **Résultat attendu** | CSP stricte, HSTS 1 an, nosniff, pas de X-Powered-By, Cache-Control no-store |
| **Résultat réellement obtenu** | CSP=default-src 'self';script-src 'self';style-src 'self';img-src 'self' data:;object-src 'none';frame-ancestors 'none';base-uri 'self';font-src 'self' https: data:;form-action 'self';script-src-attr 'none';upgrade-insecure-requests \| HSTS=max-age=31536000; includeSubDomains; preload \| nosniff=nosniff \| X-Frame-Options=SAMEORIGIN \| X-Powered-By=absent \| Cache-Control=no-store, no-cache, must-revalidate, proxy-revalidate \| Referrer-Policy=no-referrer |
| **Code HTTP** | 200 |
| **Date d'exécution** | 26/11/2026 22:04:27 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-SEC-09 |

### T-SEC-10

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Configuration |
| **Objectif** | Politique CORS |
| **Type de test** | Sécurité |
| **Priorité** | Haute |
| **Préconditions** | Environnement isolé dp07 démarré (API sur la base jetable dp07_test, Mailpit), comptes fictifs créés |
| **Jeu de données fictif** | Origines fictives |
| **Étapes d'exécution** | Requête avec Origin malveillante puis autorisée |
| **Résultat attendu** | 403 JSON sans en-tête CORS ; origine autorisée : 200 + ACAO |
| **Résultat réellement obtenu** | malveillant=403 {"success":false,"message":"Origine non autorisée"} (ACAO=absent) ; autorisé=200 (ACAO=http://localhost:3105, credentials=true) |
| **Code HTTP** | 403,200 |
| **Date d'exécution** | 26/11/2026 22:04:27 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-SEC-10 |

### T-SEC-11

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Injection |
| **Objectif** | Tentative d'injection SQL / NoSQL sur la connexion |
| **Type de test** | Sécurité |
| **Priorité** | Haute |
| **Préconditions** | Environnement isolé dp07 démarré (API sur la base jetable dp07_test, Mailpit), comptes fictifs créés |
| **Jeu de données fictif** | "' OR 1=1 -- ", {"$ne": null} |
| **Étapes d'exécution** | POST /api/auth/login |
| **Résultat attendu** | Refus 400 / 401, jamais de connexion ni de 500 |
| **Résultat réellement obtenu** | 400 (Adresse email invalide) ; 401 (Email ou mot de passe incorrect) |
| **Code HTTP** | 400,401 |
| **Date d'exécution** | 26/11/2026 22:04:27 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-SEC-11 |

### T-SEC-12

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Dépendances |
| **Objectif** | Vulnérabilités connues des dépendances de production |
| **Type de test** | Sécurité |
| **Priorité** | Moyenne |
| **Préconditions** | Accès au registre npm |
| **Jeu de données fictif** | package-lock.json |
| **Étapes d'exécution** | npm audit --omit=dev (backend, frontend) |
| **Résultat attendu** | Aucune vulnérabilité high / critical |
| **Résultat réellement obtenu** | backend : 11 (1 critical : proxy-addr ; 3 high : body-parser, nodemailer, sharp ; 7 moderate) ; frontend-web : 9 (3 high : axios, follow-redirects, form-data ; 6 moderate) |
| **Code HTTP** | — |
| **Date d'exécution** | 26/11/2026 22:12:00 |
| **Statut** | **KO** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-SEC-12 |

### T-SEC-13

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Anti-robot |
| **Objectif** | Vérification Cloudflare Turnstile |
| **Type de test** | Sécurité |
| **Priorité** | Moyenne |
| **Préconditions** | Clé Turnstile |
| **Jeu de données fictif** | — |
| **Étapes d'exécution** | Formulaire avec jeton Turnstile |
| **Résultat attendu** | Jeton vérifié par Cloudflare |
| **Résultat réellement obtenu** | Turnstile est volontairement désactivé dans l'environnement isolé (TURNSTILE_SECRET_KEY vide, NODE_ENV=development) : le tester impose un appel à un service externe. |
| **Code HTTP** | — |
| **Date d'exécution** | — |
| **Statut** | **NON EXÉCUTÉ** |
| **Référence de la preuve** | — |

### T-SEC-14

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Audit dynamique |
| **Objectif** | Nouveau scan OWASP ZAP |
| **Type de test** | Sécurité |
| **Priorité** | Moyenne |
| **Préconditions** | ZAP + cible locale |
| **Jeu de données fictif** | — |
| **Étapes d'exécution** | Scan passif / actif |
| **Résultat attendu** | Aucune alerte haute |
| **Résultat réellement obtenu** | Aucun scan n'a été lancé dans cette campagne : actif interdit sur la production ; non réalisé sur la cible locale faute de temps. Voir AUDIT-SECURITE.md. |
| **Code HTTP** | — |
| **Date d'exécution** | — |
| **Statut** | **NON EXÉCUTÉ** |
| **Référence de la preuve** | — |

### T-MET-01

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Comptes |
| **Objectif** | Création d'un compte parent |
| **Type de test** | Fonctionnel / Intégration |
| **Priorité** | Haute |
| **Préconditions** | Environnement isolé dp07 démarré (API sur la base jetable dp07_test, Mailpit), comptes fictifs créés, création de comptes ouverte |
| **Jeu de données fictif** | parent.f@test.invalid |
| **Étapes d'exécution** | register → lien de vérification (Mailpit) → vérification → connexion → activation super admin → connexion |
| **Résultat attendu** | 201 ; 200 ; 403 (attente) ; 200 ; 200 ; mot de passe haché |
| **Résultat réellement obtenu** | register=201 (Compte créé. Confirmez votre email sous 24 h, puis un administrateur validera votre accès.) ; email capté=true ; vérification=200 ; connexion avant validation=403 (Votre compte est en attente de validation par l'administrateur) ; activation=200 ; connexion après=200 ; mot de passe stocké haché bcrypt=true |
| **Code HTTP** | 201,200,403,200,200 |
| **Date d'exécution** | 26/11/2026 22:03:42 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-MET-01 |

### T-MET-02

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Inscriptions |
| **Objectif** | Inscription d'un enfant |
| **Type de test** | Fonctionnel / Intégration |
| **Priorité** | Critique |
| **Préconditions** | Parent A avec enfant A1 |
| **Jeu de données fictif** | 6 PDF fictifs, fiche de pré-inscription fictive |
| **Étapes d'exécution** | POST /api/inscriptions (multipart) |
| **Résultat attendu** | 201, en_attente, 6 pièces en stockage privé, équipe notifiée |
| **Résultat réellement obtenu** | 201 — Demande d'inscription envoyée ; statut=en_attente ; pièces en base=6 ; fichiers ajoutés au stockage privé=6 ; notifications équipe=3 |
| **Code HTTP** | 201 |
| **Date d'exécution** | 26/11/2026 22:01:17 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-MET-02 |

### T-MET-03

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Inscriptions |
| **Objectif** | Prévention des inscriptions en double |
| **Type de test** | Fonctionnel |
| **Priorité** | Haute |
| **Préconditions** | T-MET-02 exécuté |
| **Jeu de données fictif** | Même enfant |
| **Étapes d'exécution** | 2e POST /api/inscriptions |
| **Résultat attendu** | 409, aucune 2e demande, fichiers supprimés |
| **Résultat réellement obtenu** | 409 — EnfantA1 Fictif a déjà une demande d'inscription en cours ou acceptée ; demandes pour l'enfant=1 ; fichiers restés sur disque=0 |
| **Code HTTP** | 409 |
| **Date d'exécution** | 26/11/2026 22:01:17 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-MET-03 |

### T-MET-04

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Inscriptions |
| **Objectif** | Modification du statut par le super admin |
| **Type de test** | Fonctionnel / Intégration |
| **Priorité** | Haute |
| **Préconditions** | T-MET-02 exécuté |
| **Jeu de données fictif** | statut = accepte |
| **Étapes d'exécution** | PATCH /api/inscriptions/:id/statut |
| **Résultat attendu** | 200, traite_par renseigné, notification + email au parent |
| **Résultat réellement obtenu** | 200 — Statut mis à jour ; base [statut, traite_par]=accepte, 1 ; notifications parent=1 ; emails captés=1 |
| **Code HTTP** | 200 |
| **Date d'exécution** | 26/11/2026 22:01:18 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-MET-04 |

### T-MET-05

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Absences |
| **Objectif** | Déclaration, modification et validation d'une absence |
| **Type de test** | Fonctionnel / Validation |
| **Priorité** | Haute |
| **Préconditions** | Inscription acceptée |
| **Jeu de données fictif** | Absence 10→11/03/2027 |
| **Étapes d'exécution** | POST ; POST dates inversées ; PUT dates inversées ; PATCH valider |
| **Résultat attendu** | 201 ; 400 ; 400 ; 200 |
| **Résultat réellement obtenu** | [declaration] 201 — Absence déclarée ; statut=en_attente ⏵ [dates-inversees-creation] 400 — La date de fin doit être après la date de début ⏵ [dates-inversees-modification] 200 — Absence mise à jour ; base [début, fin]=2027-03-11 → 2027-03-10 ⏵ [validation] 200 — Absence validee ; base=validee, 2 ; notif=1 |
| **Code HTTP** | 201 / 400 / 200 |
| **Date d'exécution** | 26/11/2026 22:01:18 |
| **Statut** | **KO** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-MET-05 |

### T-MET-06

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Suivi quotidien |
| **Objectif** | Saisie et lecture du suivi |
| **Type de test** | Fonctionnel |
| **Priorité** | Haute |
| **Préconditions** | Inscription acceptée |
| **Jeu de données fictif** | Repas, humeur, 1 biberon 120 ml |
| **Étapes d'exécution** | POST (admin2) ; 2e POST même jour ; GET parent A / parent B |
| **Résultat attendu** | 201 ; 409 ; 200 / refus |
| **Résultat réellement obtenu** | [creation] 201 — Suivi créé ; base [biberon_nb, redige_par]=1, 5 ⏵ [doublon-jour] 409 — Un suivi existe déjà pour cet enfant ce jour ⏵ [lecture] parent A → 200 (1 suivi) ; parent B → 403 (Accès réservé aux familles dont l'inscription est acceptée) |
| **Code HTTP** | 201 / 409 / 200,403 |
| **Date d'exécution** | 26/11/2026 22:01:20 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-MET-06 |

### T-MET-07

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Émargement |
| **Objectif** | Pointage arrivée / départ |
| **Type de test** | Fonctionnel |
| **Priorité** | Moyenne |
| **Préconditions** | Inscription acceptée |
| **Jeu de données fictif** | Arrivée 08:30, départ 17:45 |
| **Étapes d'exécution** | POST ; 2e POST ; PATCH départ |
| **Résultat attendu** | 201 ; 409 ; 200 |
| **Résultat réellement obtenu** | 201 → 409 (Un pointage existe déjà pour cet enfant ce jour) → 200 ; base [lignes, départ]=1, 17:45:00 |
| **Code HTTP** | 201,409,200 |
| **Date d'exécution** | 26/11/2026 22:01:20 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-MET-07 |

### T-MET-08

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Messagerie |
| **Objectif** | Message avec pièce jointe |
| **Type de test** | Fonctionnel / Sécurité |
| **Priorité** | Haute |
| **Préconditions** | Sessions parent A, admin, parent B |
| **Jeu de données fictif** | PDF fictif joint |
| **Étapes d'exécution** | POST message ; GET par l'admin ; GET par parent B |
| **Résultat attendu** | 201 ; 200 avec lien signé ; refus |
| **Résultat réellement obtenu** | envoi=201 ; lecture admin=200, lien signé présent=true ; lecture parent B=404 (Message non trouvé) ; notif admin=1 |
| **Code HTTP** | 201,200,404 |
| **Date d'exécution** | 26/11/2026 22:01:20 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-MET-08 |

### T-MET-09

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Notifications |
| **Objectif** | Lecture et marquage des notifications |
| **Type de test** | Fonctionnel / Sécurité |
| **Priorité** | Moyenne |
| **Préconditions** | Notifications générées |
| **Jeu de données fictif** | — |
| **Étapes d'exécution** | GET liste ; PATCH lue par B puis par A |
| **Résultat attendu** | Liste propre à A ; 404 ; 200 |
| **Résultat réellement obtenu** | liste=200, 3 notification(s), codes=nouvellesPhotos/absenceValidee/statutInscription ; par B=404 ; par A=200 ; lue en base=1 |
| **Code HTTP** | 200,404,200 |
| **Date d'exécution** | 26/11/2026 22:01:23 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-MET-09 |

### T-MET-10

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | RGPD |
| **Objectif** | Suppression d'un compte parent |
| **Type de test** | Fonctionnel / Sécurité |
| **Priorité** | Critique |
| **Préconditions** | Parent B sans enfant accepté, parent A avec enfant accepté |
| **Jeu de données fictif** | — |
| **Étapes d'exécution** | DELETE /api/users/me (B : 3 essais ; A ; admin) |
| **Résultat attendu** | B : 400, 401, 200 supprimé + cascades ; A : demande enregistrée ; admin : 403 |
| **Résultat réellement obtenu** | [sans-enfant-accepte] 400 ; 401 ; 200 (supprime) ; lignes restantes [users, enfants, messages, notifications, 2FA]=0,0,0,0,0 ⏵ [enfant-accepte] 200 (demande) ; base [compte, demande datée]=1, 1 ; notif super admin=1 ⏵ [compte-equipe] 403 — Accès refusé : permissions insuffisantes |
| **Code HTTP** | 400,401,200 / 200 / 403 |
| **Date d'exécution** | 26/11/2026 22:02:44 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-MET-10 |

### T-MET-11

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Paramètres |
| **Objectif** | Fermeture et ouverture de l'espace parents |
| **Type de test** | Fonctionnel / Sécurité |
| **Priorité** | Haute |
| **Préconditions** | Session super admin et parent |
| **Jeu de données fictif** | espace_parents_ouvert false / true / "oui" |
| **Étapes d'exécution** | PUT /api/parametres puis accès parent et équipe |
| **Résultat attendu** | Fermé : parent 403 partout, équipe 200 ; rouvert : 200 ; valeur invalide : 400 |
| **Résultat réellement obtenu** | fermeture=200 ; parent /me=403, refresh=403, login=403 (L'espace parents est actuellement fermé. Pour toute question, contactez la crèche.) ; admin login=200 ; public={"espace_parents_ouvert":false,"creation_comptes_ouverte":false} ; réouverture=200 ; parent /me=200 ; « oui »=400 (Valeur invalide) |
| **Code HTTP** | 200,403,403,403,200,200,200,400 |
| **Date d'exécution** | 26/11/2026 22:03:42 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-MET-11 |

### T-BD-01

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Base de données |
| **Objectif** | Contraintes UNIQUE |
| **Type de test** | Base de données |
| **Priorité** | Haute |
| **Préconditions** | Base jetable |
| **Jeu de données fictif** | Doublons fictifs |
| **Étapes d'exécution** | INSERT email existant ; 2e consentement ; 2 suivis même jour |
| **Résultat attendu** | ERROR 1062 ×3 |
| **Résultat réellement obtenu** | ERROR 1062 (23000) at line 1: Duplicate entry 'super@test.invalid' for key 'users.email' \| ERROR 1062 (23000) at line 1: Duplicate entry '1' for key 'consentements_photo.enfant_id' \| ERROR 1062 (23000) at line 1: Duplicate entry '1-2027-01-04' for key 'suivi_quotidien.uniq |
| **Code HTTP** | — |
| **Date d'exécution** | 26/11/2026 22:02:46 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-BD-01 |

### T-BD-02

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Base de données |
| **Objectif** | Intégrité référentielle et cascades |
| **Type de test** | Base de données |
| **Priorité** | Haute |
| **Préconditions** | Base jetable |
| **Jeu de données fictif** | user_id 9999 |
| **Étapes d'exécution** | INSERT enfant orphelin ; DELETE album |
| **Résultat attendu** | ERROR 1452 ; photos et liens supprimés en cascade |
| **Résultat réellement obtenu** | ERROR 1452 (23000) at line 1: Cannot add or update a child row: a foreign key constraint fails (`dp07_test`.`e \| DELETE album ok=true ; restants [photos, liens]=0, 0 |
| **Code HTTP** | — |
| **Date d'exécution** | 26/11/2026 22:02:47 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-BD-02 |

### T-BD-03

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Base de données |
| **Objectif** | Transaction et ROLLBACK |
| **Type de test** | Base de données |
| **Priorité** | Haute |
| **Préconditions** | Base jetable |
| **Jeu de données fictif** | Enfant A1 |
| **Étapes d'exécution** | START TRANSACTION ; DELETE ; ROLLBACK |
| **Résultat attendu** | Données restaurées |
| **Résultat réellement obtenu** | sorties successives : 0, 1, 1 |
| **Code HTTP** | — |
| **Date d'exécution** | 26/11/2026 22:02:47 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-BD-03 |

### T-BD-04

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Installation |
| **Objectif** | Installation sur une base MySQL neuve |
| **Type de test** | Base de données / Déploiement |
| **Priorité** | Critique |
| **Préconditions** | Conteneur MySQL 8.0 jetable |
| **Jeu de données fictif** | database/schema.sql |
| **Étapes d'exécution** | mysql < schema.sql |
| **Résultat attendu** | 24 tables, aucune erreur |
| **Résultat réellement obtenu** | ERROR 1064 (42000) at line 271: You have an error in your SQL syntax; check the manual that corresponds to your MySQL server version for the right syn ; tables créées=11/24 |
| **Code HTTP** | — |
| **Date d'exécution** | 26/11/2026 22:02:49 |
| **Statut** | **KO** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-BD-04 |

### T-BD-05

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Installation |
| **Objectif** | Installation sur une base MariaDB neuve |
| **Type de test** | Base de données / Déploiement |
| **Priorité** | Critique |
| **Préconditions** | Conteneur MariaDB 10.11 jetable |
| **Jeu de données fictif** | database/schema.alwaysdata.sql |
| **Étapes d'exécution** | mariadb < schema.alwaysdata.sql |
| **Résultat attendu** | 24 tables, aucune erreur |
| **Résultat réellement obtenu** | Résultat repris de DP-06-BASE-DE-DONNEES/VERIFICATION.md (vérification V4, 26/11/2026, même commit e67fb63) : ERROR 1064 sur notifications, 11 tables sur 24. Non réexécuté dans cette campagne. |
| **Code HTTP** | — |
| **Date d'exécution** | 26/11/2026 (campagne DP-06) |
| **Statut** | **KO** |
| **Référence de la preuve** | DP-06-BASE-DE-DONNEES/VERIFICATION.md, V4 |

### T-BD-06

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Base de données |
| **Objectif** | Cohérence modèles Sequelize ↔ tables |
| **Type de test** | Base de données |
| **Priorité** | Haute |
| **Préconditions** | API de test sur dp07_test |
| **Jeu de données fictif** | — |
| **Étapes d'exécution** | Script de comparaison exécuté dans le conteneur |
| **Résultat attendu** | 24 modèles, 249 attributs, aucun écart |
| **Résultat réellement obtenu** | modeles 24 \| attributs 249 \| tables sans modele : aucune ; AUCUN ECART |
| **Code HTTP** | — |
| **Date d'exécution** | 26/11/2026 22:02:48 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-BD-06 |

### T-BD-07

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Base de données |
| **Objectif** | Suppression d'un compte de l'équipe (cascades) |
| **Type de test** | Base de données / RGPD |
| **Priorité** | Critique |
| **Préconditions** | admin2 auteur d'un suivi et d'un émargement |
| **Jeu de données fictif** | Compte admin2 |
| **Étapes d'exécution** | DELETE /api/users/5 (super admin) |
| **Résultat attendu** | Compte supprimé, données des familles CONSERVÉES |
| **Résultat réellement obtenu** | 200 — Compte supprimé ; [suivis, émargements] de l'enfant A1 : avant=1, 1, après=0, 0 |
| **Code HTTP** | 200 |
| **Date d'exécution** | 26/11/2026 22:02:46 |
| **Statut** | **KO** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-BD-07 |

### T-BD-08

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Base de données |
| **Objectif** | Inscription partiellement enregistrée |
| **Type de test** | Base de données / Intégration |
| **Priorité** | Haute |
| **Préconditions** | Enfant A2 sans demande |
| **Jeu de données fictif** | Libellé de pièce de 300 caractères |
| **Étapes d'exécution** | POST /api/inscriptions |
| **Résultat attendu** | Tout ou rien : refus et aucune demande enregistrée |
| **Résultat réellement obtenu** | 500 — Erreur lors de la création de la demande ; demandes pour l'enfant A2 avant=0, après=1 (statut en_attente) ; pièces rattachées=5 sur 6 ; contrôle différé : les 5 lignes inscription_documents de la demande n°2 pointent vers des fichiers SUPPRIMÉS du disque (le bloc catch efface les fichiers mais pas les lignes déjà créées) |
| **Code HTTP** | 500 |
| **Date d'exécution** | 26/11/2026 22:01:18 |
| **Statut** | **KO** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-BD-08 |

### T-BD-09

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Base de données |
| **Objectif** | Verrou de ligne : essais 2FA simultanés |
| **Type de test** | Base de données / Sécurité |
| **Priorité** | Haute |
| **Préconditions** | Environnement isolé dp07 démarré (API sur la base jetable dp07_test, Mailpit), comptes fictifs créés |
| **Jeu de données fictif** | parent.e@test.invalid |
| **Étapes d'exécution** | 10 codes faux envoyés en parallèle |
| **Résultat attendu** | Exactement 4 × 401 puis 6 × 429 |
| **Résultat réellement obtenu** | 401 × 4, 429 × 6 ; base : 0 / bloqué=1 |
| **Code HTTP** | 401,401,401,401,429,429,429,429,429,429 |
| **Date d'exécution** | 26/11/2026 21:56:59 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-BD-09 |

### T-FE-01

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Frontend |
| **Objectif** | Compilation de production |
| **Type de test** | Build |
| **Priorité** | Critique |
| **Préconditions** | Dépendances installées |
| **Jeu de données fictif** | — |
| **Étapes d'exécution** | npm run build |
| **Résultat attendu** | Code 0, « Compiled successfully » |
| **Résultat réellement obtenu** | Code de sortie 0 ; « Compiled successfully. » ; durée 23,2 s ; main.js 287,03 kB gzip, CSS 35,67 kB gzip ; build/service-worker.js (27 796 octets) et build/manifest.json présents ; 2 avertissements Browserslist (base caniuse-lite datée de 6 mois) |
| **Code HTTP** | — |
| **Date d'exécution** | 26/11/2026 22:05:05 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-FE-01 |

### T-FE-02

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Frontend |
| **Objectif** | Validation des formulaires côté client |
| **Type de test** | Validation / IHM |
| **Priorité** | Moyenne |
| **Préconditions** | Build servi en local |
| **Jeu de données fictif** | Formulaire vide |
| **Étapes d'exécution** | /creer-un-compte : envoi sans saisie |
| **Résultat attendu** | Messages par champ, aucune requête API |
| **Résultat réellement obtenu** | 4 message(s) : Prénom requis \| Nom requis \| Email invalide \| Le mot de passe ne respecte pas les critères ; requêtes register envoyées=0 |
| **Code HTTP** | — |
| **Date d'exécution** | 26/11/2026 22:09:33 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-FE-02 ; captures/formulaire-creer-compte-erreurs.png |

### T-FE-03

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Frontend |
| **Objectif** | Affichage responsive |
| **Type de test** | IHM |
| **Priorité** | Haute |
| **Préconditions** | Build servi en local |
| **Jeu de données fictif** | 3 pages × 3 tailles |
| **Étapes d'exécution** | Mesure du débordement + captures |
| **Résultat attendu** | Aucun débordement horizontal |
| **Résultat réellement obtenu** | / 375px : écart 0 px ; / 768px : écart 0 px ; / 1440px : écart -15 px ; /presentation 375px : écart 0 px ; /presentation 768px : écart 0 px ; /presentation 1440px : écart -15 px ; /connexion 375px : écart 0 px ; /connexion 768px : écart 0 px ; /connexion 1440px : écart -15 px |
| **Code HTTP** | — |
| **Date d'exécution** | 26/11/2026 22:09:16 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-FE-03 ; captures/responsive-accueil-mobile-375px.png, captures/responsive-accueil-tablette-768px.png, captures/responsive-accueil-ordinateur-1440px.png, captures/responsive-presentation-mobile-375px.png, captures/responsive-presentation-tablette-768px.png, captures/responsive-presentation-ordinateur-1440px.png, captures/responsive-connexion-mobile-375px.png, captures/responsive-connexion-tablette-768px.png, captures/responsive-connexion-ordinateur-1440px.png |

### T-FE-04

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Frontend |
| **Objectif** | Changement de langue |
| **Type de test** | IHM |
| **Priorité** | Moyenne |
| **Préconditions** | Build servi en local |
| **Jeu de données fictif** | FR → EN |
| **Étapes d'exécution** | Clic sur EN, rechargement |
| **Résultat attendu** | lang=en, textes traduits, choix mémorisé |
| **Résultat réellement obtenu** | boutons=FR/EN ; avant lang=fr, titre « Un lieu de vie joyeux pour vos tout-petits » ; après lang=en, titre « A joyful place to grow for your little ones » ; mémorisé=[["coccinelles_langue","en"]] ; après rechargement lang=en |
| **Code HTTP** | — |
| **Date d'exécution** | 26/11/2026 22:09:23 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-FE-04 ; captures/langue-anglais-accueil.png |

### T-FE-05

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | Frontend |
| **Objectif** | Changement de thème |
| **Type de test** | IHM |
| **Priorité** | Basse |
| **Préconditions** | Build servi en local |
| **Jeu de données fictif** | Clair → sombre |
| **Étapes d'exécution** | Clic sur le bouton de thème, autre page |
| **Résultat attendu** | data-theme=dark, mémorisé, conservé |
| **Résultat réellement obtenu** | avant=light ; bouton « Passer en mode sombre » ; après=dark, fond=rgb(22, 24, 27), mémorisé=dark ; autre page=dark |
| **Code HTTP** | — |
| **Date d'exécution** | 26/11/2026 22:09:29 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-FE-05 ; captures/theme-sombre-accueil.png |

### T-PWA-01

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | PWA |
| **Objectif** | Manifest |
| **Type de test** | PWA |
| **Priorité** | Moyenne |
| **Préconditions** | Build servi en local |
| **Jeu de données fictif** | — |
| **Étapes d'exécution** | Lecture du manifest, chargement des icônes |
| **Résultat attendu** | Champs requis, icônes 192/512/maskable valides |
| **Résultat réellement obtenu** | Les Coccinelles — Crèche à Puilboreau / Coccinelles ; start_url=/ ; display=standalone ; icônes=/icons/icon-192.png 192x192 (any), /icons/icon-512.png 512x512 (any), /icons/icon-maskable-512.png 512x512 (maskable) |
| **Code HTTP** | — |
| **Date d'exécution** | 26/11/2026 22:09:36 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-PWA-01 |

### T-PWA-02

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | PWA |
| **Objectif** | Service Worker |
| **Type de test** | PWA |
| **Priorité** | Moyenne |
| **Préconditions** | Build servi en local |
| **Jeu de données fictif** | — |
| **Étapes d'exécution** | navigator.serviceWorker.ready, caches.keys() |
| **Résultat attendu** | SW actif sur /, pré-cache rempli |
| **Résultat réellement obtenu** | actif=true ; script=http://localhost:3105/service-worker.js ; scope=http://localhost:3105/ ; caches={"workbox-precache-v2-http://localhost:3105/":7,"coccinelles-fichiers-publics":5} |
| **Code HTTP** | — |
| **Date d'exécution** | 26/11/2026 22:09:37 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-PWA-02 |

### T-PWA-03

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | PWA |
| **Objectif** | Fonctionnement hors ligne |
| **Type de test** | PWA |
| **Priorité** | Moyenne |
| **Préconditions** | SW actif |
| **Jeu de données fictif** | — |
| **Étapes d'exécution** | Mode hors ligne émulé, 3 pages, 1 appel API |
| **Résultat attendu** | Pages affichées depuis le cache ; API indisponible |
| **Résultat réellement obtenu** | / : 1479 caractères, page d'erreur=false ; /presentation : 5199 caractères, page d'erreur=false ; /horaires : 1703 caractères, page d'erreur=false ; API hors ligne → échec réseau : Failed to fetch |
| **Code HTTP** | — |
| **Date d'exécution** | 26/11/2026 22:09:47 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-PWA-03 ; captures/hors-ligne-horaires.png |

### T-PWA-04

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | PWA / RGPD |
| **Objectif** | Absence de données privées dans les caches |
| **Type de test** | Sécurité / PWA |
| **Priorité** | Critique |
| **Préconditions** | SW actif, session parent fictive |
| **Jeu de données fictif** | 6 pages de l'espace parents |
| **Étapes d'exécution** | Visite puis inventaire de CacheStorage |
| **Résultat attendu** | Aucune entrée /api, /uploads, API ou jeton |
| **Résultat réellement obtenu** | appels API pendant la visite=114 ; entrées en cache=12 ; entrées privées=0 ; exemples : /index.html?__WB_REVISION__=961f8db87b9de2ae4cbc466ae862e668, /static/css/main.f7332c61.css, /static/js/239.20368178.chunk.js |
| **Code HTTP** | — |
| **Date d'exécution** | 26/11/2026 22:10:08 |
| **Statut** | **OK** |
| **Référence de la preuve** | RESULTATS-TESTS.md § T-PWA-04 |

### T-PWA-05

| Champ | Contenu |
|---|---|
| **Fonctionnalité** | PWA |
| **Objectif** | Installation sur un téléphone réel |
| **Type de test** | PWA |
| **Priorité** | Basse |
| **Préconditions** | Téléphone Android / iOS |
| **Jeu de données fictif** | — |
| **Étapes d'exécution** | Installer l'application depuis le navigateur |
| **Résultat attendu** | Icône et lancement en plein écran |
| **Résultat réellement obtenu** | Aucun appareil physique disponible dans l'environnement d'analyse. |
| **Code HTTP** | — |
| **Date d'exécution** | — |
| **Statut** | **NON EXÉCUTÉ** |
| **Référence de la preuve** | — |

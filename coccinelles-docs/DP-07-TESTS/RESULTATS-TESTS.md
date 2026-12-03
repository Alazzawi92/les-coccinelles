# Résultats des tests — Les Coccinelles

**Commit testé :** `e67fb63` · **Date :** 26/11/2026, de 21:56:55 à 22:12:00 (heure de Paris)
**Environnement :** Local isolé dp07 (Windows 11, Docker) — API Node 20 (image code-backend, code monté en lecture seule) + MySQL 8.0.46 sur tmpfs (base dp07_test) + Mailpit ; navigateur Chrome sans interface ; commit e67fb63

## 1. Synthèse

| Indicateur | Cas de test | Vérifications élémentaires |
|---|---|---|
| Prévus | **55** | — |
| Exécutés dans cette campagne | **50** | **71** |
| Réussis (OK) | **43** | 64 |
| Échoués (KO) | **7** | 7 |
| Résultat repris d'une campagne documentée | 1 (KO) | — |
| Non exécutés ou bloqués | **4** | — |
| **Taux de réussite (sur les seuls tests exécutés)** | **86,0 %** (43 / 50) | 90,1 % (64 / 71) |

Un **cas de test** (ex. T-SEC-04) peut regrouper plusieurs **vérifications élémentaires**
(ex. sans signature, signature modifiée, lien expiré). Le taux est calculé **uniquement** sur
les tests exécutés : les cas non exécutés et le résultat repris en sont exclus.

**Cas KO de cette campagne :** T-SEC-01, T-SEC-06, T-SEC-12, T-MET-05, T-BD-04, T-BD-07, T-BD-08. Chacun correspond à une anomalie du `RAPPORT-ANOMALIES.md`.

## 2. Conditions d'exécution

- **Isolation :** réseau Docker dédié `dp07-net` ; base MySQL dans un conteneur jetable dont les
  données sont en mémoire (`--tmpfs`, aucun volume créé) ; structure chargée depuis
  `DP-06-BASE-DE-DONNEES/MPD.sql`, car `schema.sql` ne s'exécute pas (T-BD-04). Les bases
  existantes (Docker local `code_mysql_data`, AlwaysData) n'ont **jamais** été contactées.
- **API :** le code du commit `e67fb63` est monté **en lecture seule**. Le fichier
  `backend/.env` est **masqué par un fichier vide** : aucun secret réel n'est chargé. Les
  secrets JWT de test ont été générés aléatoirement pour la campagne et n'ont jamais été
  affichés. `NODE_ENV=development` (Turnstile désactivé), `FRONTEND_URL=http://localhost:3105`.
- **Emails :** serveur SMTP de test **Mailpit**, qui capte les messages sans jamais les
  envoyer. 18 emails captés, tous adressés à des adresses `@test.invalid`, domaine réservé
  qui ne peut recevoir aucun email réel.
- **Comptes fictifs :** `super@`, `admin@`, `admin2@`, `parent.a@` … `parent.f@test.invalid`,
  enfants « EnfantA1 / A2 / B Fictif ». Le mot de passe fictif commun n'est reproduit nulle part.
- **Limitation de débit :** l'API de test a été redémarrée entre les phases (`docker restart
  dp07-api`) pour remettre à zéro le compteur en mémoire (10 connexions / 15 min).
- **Fin de campagne :** conteneurs, réseau et image Mailpit supprimés ; les conteneurs et le
  volume du projet n'ont pas été modifiés.
- **Scripts :** `scripts/` (phase1 à phase6). Commandes de reproduction dans `PREUVES-TECHNIQUES.md`.

## 3. Détail par cas de test

### T-AUTH-01 — Connexion valide (étape mot de passe)

**Statut : OK**


| | |
|---|---|
| Commande | `POST /api/auth/login {email: parent.a@test.invalid, password: <fictif>}` |
| Attendu | 200, étape 2FA demandée (jeton_2fa), code envoyé par email (Mailpit) |
| Obtenu | 200 — Code de vérification requis ; jeton_2fa présent=true ; accessToken présent=false ; email_envoye=true |
| HTTP | 200 |
| Date | 26/11/2026 21:56:55 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":true,"message":"Code de vérification requis","data":{"jeton_2fa":"<JWT masqué>","email_masque":"p***@test.invalid","email_envoye":true,"confiance_heures":720}}
```

### T-AUTH-02 — Mot de passe incorrect

**Statut : OK**


| | |
|---|---|
| Commande | `POST /api/auth/login {email: parent.a@test.invalid, password: <faux>}` |
| Attendu | 401 « Email ou mot de passe incorrect » (message identique à un email inconnu) |
| Obtenu | 401 — Email ou mot de passe incorrect |
| HTTP | 401 |
| Date | 26/11/2026 21:56:56 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":false,"message":"Email ou mot de passe incorrect"}
```

### T-AUTH-03 — Vérification d'un JWT valide

**Statut : OK**


| | |
|---|---|
| Commande | `GET /api/users/me  (Authorization: Bearer <accessToken valide>)` |
| Attendu | 200, profil du parent connecté, sans password ni refresh_token |
| Obtenu | 200 — email=parent.a@test.invalid ; password exposé=false ; refresh_token exposé=false |
| HTTP | 200 |
| Date | 26/11/2026 21:56:56 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":true,"message":"Succès","data":{"id":3,"email":"parent.a@test.invalid","google_id":null,"role":"parent","prenom":"ParentA","nom":"Fictif","telephone":null,"adresse":null,"avatar":null,"actif":true,"suppression_demandee_le":null,"email_verifie":true,"token_expire":null,"created_at":"2026-11-26T20:54:45.000Z","updated_at":"2026-11-26T20:56:55.000Z","a_mot_de_passe":true}}
```

### T-AUTH-04 — Jeton absent, falsifié, expiré, signé par une autre clé, alg=none

**Statut : OK**

#### Vérification « absent »

| | |
|---|---|
| Commande | `GET /api/users/me — jeton sans en-tête Authorization` |
| Attendu | 401, aucun accès |
| Obtenu | 401 — Token manquant, connexion requise |
| HTTP | 401 |
| Date | 26/11/2026 21:56:57 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":false,"message":"Token manquant, connexion requise"}
```

#### Vérification « falsifie »

| | |
|---|---|
| Commande | `GET /api/users/me — jeton signature modifiée` |
| Attendu | Accès refusé (401 ou 403), aucune donnée renvoyée |
| Obtenu | 403 — Token invalide ou expiré |
| HTTP | 403 |
| Date | 26/11/2026 21:56:57 |
| Verdict | **OK** |
| Note | Verdict initial du script : KO (le script attendait 401). Le code 403 est la convention du projet : auth.middleware.js lignes 44-49, et frontend-web/src/services/api.js ligne 68 renouvelle la session sur un 403. Accès bien refusé. Écart de convention HTTP signalé en anomalie mineure (AN-11). |

Extrait anonymisé de la sortie :
```
{"success":false,"message":"Token invalide ou expiré"}
```

#### Vérification « expire »

| | |
|---|---|
| Commande | `GET /api/users/me — jeton exp dans le passé` |
| Attendu | Accès refusé (401 ou 403), aucune donnée renvoyée |
| Obtenu | 403 — Token invalide ou expiré |
| HTTP | 403 |
| Date | 26/11/2026 21:56:57 |
| Verdict | **OK** |
| Note | Verdict initial du script : KO (le script attendait 401). Le code 403 est la convention du projet : auth.middleware.js lignes 44-49, et frontend-web/src/services/api.js ligne 68 renouvelle la session sur un 403. Accès bien refusé. Écart de convention HTTP signalé en anomalie mineure (AN-11). |

Extrait anonymisé de la sortie :
```
{"success":false,"message":"Token invalide ou expiré"}
```

#### Vérification « autre-cle »

| | |
|---|---|
| Commande | `GET /api/users/me — jeton signé avec une autre clé, rôle super_admin` |
| Attendu | Accès refusé (401 ou 403), aucune donnée renvoyée |
| Obtenu | 403 — Token invalide ou expiré |
| HTTP | 403 |
| Date | 26/11/2026 21:56:57 |
| Verdict | **OK** |
| Note | Verdict initial du script : KO (le script attendait 401). Le code 403 est la convention du projet : auth.middleware.js lignes 44-49, et frontend-web/src/services/api.js ligne 68 renouvelle la session sur un 403. Accès bien refusé. Écart de convention HTTP signalé en anomalie mineure (AN-11). |

Extrait anonymisé de la sortie :
```
{"success":false,"message":"Token invalide ou expiré"}
```

#### Vérification « alg-none »

| | |
|---|---|
| Commande | `GET /api/users/me — jeton alg=none, rôle super_admin` |
| Attendu | Accès refusé (401 ou 403), aucune donnée renvoyée |
| Obtenu | 403 — Token invalide ou expiré |
| HTTP | 403 |
| Date | 26/11/2026 21:56:57 |
| Verdict | **OK** |
| Note | Verdict initial du script : KO (le script attendait 401). Le code 403 est la convention du projet : auth.middleware.js lignes 44-49, et frontend-web/src/services/api.js ligne 68 renouvelle la session sur un 403. Accès bien refusé. Écart de convention HTTP signalé en anomalie mineure (AN-11). |

Extrait anonymisé de la sortie :
```
{"success":false,"message":"Token invalide ou expiré"}
```

### T-AUTH-05 — Code 2FA valide, à usage unique

**Statut : OK**


| | |
|---|---|
| Commande | `POST /api/auth/2fa/verifier {jeton: <jeton_2fa>, code: <code lu dans Mailpit>}` |
| Attendu | 200, accessToken + refreshToken, aucun mot de passe dans la réponse |
| Obtenu | 200 — Connexion réussie ; code reçu dans Mailpit=true ; champs user=id,email,prenom,nom,role,avatar,email_verifie |
| HTTP | 200 |
| Date | 26/11/2026 21:56:55 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":true,"message":"Connexion réussie","data":{"accessToken":"<JWT masqué>","refreshToken":"<JWT masqué>","user":{"id":3,"email":"parent.a@test.invalid","prenom":"ParentA","nom":"Fictif","role":"parent","avatar":null,"email_verifie":true}}}
```

#### Vérification « rejeu »

| | |
|---|---|
| Commande | `POST /api/auth/2fa/verifier — même code une 2e fois` |
| Attendu | 400 « Ce code a expiré » (code à usage unique) |
| Obtenu | 400 — Ce code a expiré. Demandez un nouveau code. |
| HTTP | 400 |
| Date | 26/11/2026 21:56:55 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":false,"message":"Ce code a expiré. Demandez un nouveau code."}
```

### T-AUTH-06 — Code 2FA incorrect

**Statut : OK**


| | |
|---|---|
| Commande | `POST /api/auth/2fa/verifier {code: <code faux>} — compte parent.c` |
| Attendu | 401 « Code incorrect », compteur tentatives = 1 |
| Obtenu | 401 — Code incorrect ; tentatives en base=1 |
| HTTP | 401 |
| Date | 26/11/2026 21:56:58 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":false,"message":"Code incorrect"}
```

### T-AUTH-07 — Blocage après 5 codes faux

**Statut : OK**


| | |
|---|---|
| Commande | `5 × POST /api/auth/2fa/verifier (code faux), puis le BON code, puis POST /api/auth/login` |
| Attendu | Erreurs 1-4 : 401 ; 5e : 429 ; bon code ensuite : 429 ; nouvelle connexion : 429 ; blocage ≈ 15 min |
| Obtenu | codes faux → 401,401,401,401,429 ; bon code → 429 (Trop de codes incorrects. Réessayez dans 15 minutes.) ; reconnexion → 429 ; base [tentatives, bloqué >14 min, code annulé] = 0,1,1 |
| HTTP | 401,401,401,401,429 |
| Date | 26/11/2026 21:56:58 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":false,"message":"Trop de codes incorrects. Réessayez dans 15 minutes."}
```

### T-AUTH-08 — Compteur conservé après renouvellement du code (non-régression c4cd879)

**Statut : OK**


| | |
|---|---|
| Commande | `login parent.d → 2 codes faux → /2fa/renvoyer immédiat → attente 61 s → /2fa/renvoyer → 3 codes faux sur le NOUVEAU code` |
| Attendu | Renvoi immédiat : 429 « Attendez une minute » ; renvoi après 61 s : 200 ; compteur conservé (2) ; 3e erreur sur le nouveau code = 5e du compte → 429 |
| Obtenu | 1er code : 401,401 ; tentatives=2 ; renvoi immédiat=429 (Attendez une minute avant de demander un nouveau code.) ; renvoi à +61 s=200, nouveau code différent=true ; tentatives après renvoi=2 ; nouveau code : 401,401,429 |
| HTTP | 401,401,429,200,401,401,429 |
| Date | 26/11/2026 21:58:59 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":true,"message":"Nouveau code envoyé","data":null}
```

### T-AUTH-09 — Appareil de confiance

**Statut : OK**

#### Vérification « creation »

| | |
|---|---|
| Commande | `POST /api/auth/2fa/verifier {code, faire_confiance: true} — compte admin` |
| Attendu | 200 + clé d'appareil (64 hex) ; durée ≈ 24 h pour l'équipe ; seule l'empreinte en base |
| Obtenu | 200 ; clé 64 hex=true ; durée=24.00 h ; clé en clair stockée en base=false ; lignes appareils du compte=1 |
| HTTP | 200 |
| Date | 26/11/2026 21:57:00 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":true,"message":"Connexion réussie","data":{"accessToken":"<JWT masqué>","refreshToken":"<JWT masqué>","user":{"id":2,"email":"admin@test.invalid","prenom":"Testeur","nom":"Admin","role":"admin","avatar":null,"email_verifie":true},"appareil_confiance":"<empreinte/clé masquée>","appareil_expire_le":"2026-11-27T20:57:00.154Z"}}
```

#### Vérification « reconnexion »

| | |
|---|---|
| Commande | `POST /api/auth/login {email, password, appareil: <clé>}` |
| Attendu | 200, session ouverte directement (accessToken, pas de jeton_2fa) |
| Obtenu | 200 — Connexion réussie ; accessToken=true ; jeton_2fa=false |
| HTTP | 200 |
| Date | 26/11/2026 21:57:01 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":true,"message":"Connexion réussie","data":{"accessToken":"<JWT masqué>","refreshToken":"<JWT masqué>","user":{"id":2,"email":"admin@test.invalid","prenom":"Testeur","nom":"Admin","role":"admin","avatar":null,"email_verifie":true}}}
```

#### Vérification « mauvais-mdp »

| | |
|---|---|
| Commande | `POST /api/auth/login {password: <faux>, appareil: <clé valide>}` |
| Attendu | 401 : la clé ne remplace jamais le mot de passe |
| Obtenu | 401 — Email ou mot de passe incorrect |
| HTTP | 401 |
| Date | 26/11/2026 21:57:01 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":false,"message":"Email ou mot de passe incorrect"}
```

#### Vérification « cle-mal-formee »

| | |
|---|---|
| Commande | `POST /api/auth/login {appareil: "zz"}` |
| Attendu | 400 « Appareil de confiance invalide » |
| Obtenu | 400 — Appareil de confiance invalide |
| HTTP | 400 |
| Date | 26/11/2026 21:57:01 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":false,"message":"Appareil de confiance invalide","erreurs":[{"type":"field","value":"zz","msg":"Appareil de confiance invalide","path":"appareil","location":"body"}]}
```

### T-AUTH-10 — Révocation de session (déconnexion)

**Statut : OK**


| | |
|---|---|
| Commande | `POST /api/auth/refresh-token (avant) → POST /api/auth/logout → POST /api/auth/refresh-token (même jeton)` |
| Attendu | Avant : 200 ; déconnexion : 200 ; après : 403 (refresh_token effacé en base) |
| Obtenu | avant=200 ; logout=200 ; après=403 (Token invalide ou compte désactivé) ; refresh_token NULL en base=1 |
| HTTP | 200,200,403 |
| Date | 26/11/2026 21:57:02 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":false,"message":"Token invalide ou compte désactivé"}
```

### T-AUTH-11 — Connexion avec Google

**Statut : NON EXÉCUTÉ** — Nécessite un vrai compte Google et un identifiant OAuth : impossible avec des données exclusivement fictives et sans accès externe.

### T-SEC-01 — Parent accédant aux données d'une autre famille

**Statut : KO**

#### Vérification « message-parent-vers-parent »

| | |
|---|---|
| Commande | `POST /api/messages {destinataire_id: parent B} par parent A` |
| Attendu | Refus : un parent n'écrit qu'à l'équipe de la crèche |
| Obtenu | 201 — Message envoyé ; messages parent A → parent B en base=1 |
| HTTP | 201 |
| Date | 26/11/2026 22:01:20 |
| Verdict | **KO** |

Extrait anonymisé de la sortie :
```
{"success":true,"message":"Message envoyé","data":{"lu":false,"id":2,"expediteur_id":3,"destinataire_id":"4","sujet":"Test","contenu":"Parent vers parent","parent_id":null,"piece_jointe":null,"piece_jointe_nom":null,"created_at":"2026-11-26T21:01:20.802Z"}}
```

#### Vérification « idor »

| | |
|---|---|
| Commande | `Parent A : GET et PUT /api/enfants/3 (enfant de B) ; parent B : GET /api/inscriptions/1 (dossier de A), GET /api/enfants` |
| Attendu | 404 (comme une ressource inexistante), aucune modification ; la liste de B ne contient que ses enfants |
| Obtenu | GET=404 ; PUT=404 (prénom en base : EnfantB) ; dossier A lu par B=404 ; liste de B=1 enfant(s), tous à B=true |
| HTTP | 404,404,404 |
| Date | 26/11/2026 22:01:21 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":false,"message":"Enfant non trouvé"}
```

### T-SEC-02 — Parent accédant aux routes de l'équipe

**Statut : OK**


| | |
|---|---|
| Commande | `GET /api/users ; GET /api/inscriptions/stats ; GET /api/parametres ; POST /api/suivi ; GET /api/emargements/2026-11-26 ; PATCH /api/absences/1/valider — jeton parent` |
| Attendu | 403 sur chaque route |
| Obtenu | 403,403,403,403,403,403 |
| HTTP | 403,403,403,403,403,403 |
| Date | 26/11/2026 22:01:21 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"statuts":[403,403,403,403,403,403]}
```

### T-SEC-03 — Admin simple accédant aux routes super admin

**Statut : OK**


| | |
|---|---|
| Commande | `PATCH /api/inscriptions/1/statut ; PUT /api/parametres ; DELETE /api/users/4 ; POST /api/galerie/albums ; GET /api/users/equipe ; PATCH /api/enfants/1/jours-presence — jeton admin` |
| Attendu | 403 sur chaque route, aucune modification |
| Obtenu | 403,403,403,403,403,403 ; statut inscription=accepte ; compte parent B présent=1 |
| HTTP | 403,403,403,403,403,403 |
| Date | 26/11/2026 22:01:22 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"statuts":[403,403,403,403,403,403]}
```

### T-SEC-04 — Lien signé obligatoire, signature fausse ou expirée refusée

**Statut : OK**


| | |
|---|---|
| Commande | `GET <lien signé> ; GET sans ?exp&sig ; GET signature modifiée ; GET exp prolongé ; GET lien correctement signé mais expiré ; GET /uploads/messages/..%2F..%2F.env` |
| Attendu | Signé : 200 + Cache-Control private ; tous les autres : 403 ; traversée de chemin : 400 ou 403 |
| Obtenu | signé=200 (Cache-Control: private, max-age=3600) ; sans signature=403 ; signature modifiée=403 ; exp prolongé=403 ; expiré=403 ; traversée=403 |
| HTTP | 200,403,403,403,403,403 |
| Date | 26/11/2026 22:01:21 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":false,"message":"Lien de fichier invalide ou expiré"}
```

### T-SEC-05 — Consentement parental pour les photos

**Statut : OK**


| | |
|---|---|
| Commande | `Super admin : album + photo JPEG fictive taguée enfant A1 ; parent A : GET album, téléchargement ; POST consentement ; GET album, téléchargement` |
| Attendu | Sans consentement : photo floue, image générique, pas de chemin_original ni de liste d'enfants, téléchargement 403 ; après consentement : photo nette, téléchargement 200 |
| Obtenu | upload=201 tag=200 ; avant : floue=true, chemin_web générique=true, chemin_original exposé=false, enfants exposés=false, téléchargement=403 ; consentement=200 ; après : floue=false, téléchargement=200 ; IP de preuve enregistrée=1 |
| HTTP | 403,200,200 |
| Date | 26/11/2026 22:01:23 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"avant":{"floue":true,"chemin_web":"/images/photo-floue.jpg"},"telechargement_avant":{"success":false,"message":"Téléchargement non autorisé : consentement RGPD requis"}}
```

### T-SEC-06 — Validation des entrées côté serveur

**Statut : KO**

#### Vérification « enfant-incomplet »

| | |
|---|---|
| Commande | `POST /api/enfants {prenom: "X"} (champs obligatoires absents)` |
| Attendu | 400 + message de validation, aucune ligne créée |
| Obtenu | 400 — Prénom requis ; 8 erreur(s) |
| HTTP | 400 |
| Date | 26/11/2026 22:01:16 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":false,"message":"Prénom requis","erreurs":[{"type":"field","value":"X","msg":"Prénom requis","path":"prenom","location":"body"},{"type":"field","value":"","msg":"Nom requis","path":"nom","location":"body"},{"type":"field","msg":"Date de naissance invalide","path":"date_naissance","location":"body"},{"type":"field","msg":"Sexe invalide","path":"sexe","location":"body"},{"type":"field","value":"","msg":"Allergies requises (indiquer « Aucune » si besoin)","path":"allergies","location":"body"},{"type":"field","value":"","msg":"Traitements requis (indiquer « Aucun » si besoin)","path":"m…
```

#### Vérification « nir-invalide »

| | |
|---|---|
| Commande | `POST /api/inscriptions — numéro de sécurité sociale fictif à clé fausse` |
| Attendu | 400 « Numéro de sécurité sociale invalide », fichiers supprimés |
| Obtenu | 400 — Numéro de sécurité sociale invalide (15 caractères, clé de contrôle comprise) ; fichiers restés=4 |
| HTTP | 400 |
| Date | 26/11/2026 22:01:17 |
| Verdict | **OK** |
| Note | Verdict initial du script : KO (« fichiers restés=4 »). Le comptage avait été fait juste après la réponse, alors que la suppression (fs.unlink, asynchrone) n était pas terminée. Contrôle différé du même jour : 6 fichiers dans le stockage privé, tous référencés en base ; 0 fichier orphelin. |

Extrait anonymisé de la sortie :
```
{"success":false,"message":"Numéro de sécurité sociale invalide (15 caractères, clé de contrôle comprise)","erreurs":[{"type":"field","value":"{\"seul_responsable\":true,\"place_fratrie\":\"1er enfant\",\"parent1\":{\"nom\":\"Fictif\",\"prenom\":\"ParentA\",\"telephone\":\"06 00 00 00 01\",\"email\":\"parent.a@test.invalid\",\"adresse\":\"1 rue Fictive, 00000 Testville\",\"situation_familiale\":\"celibataire\"},\"employeur1\":{\"profession\":\"Testeur\",\"sans_emploi\":true},\"numero_securite_sociale\":\"123456789012345\"}","msg":"Numéro de sécurité sociale invalide (15 caractères, clé de cont…
```

#### Vérification « statut-invalide »

| | |
|---|---|
| Commande | `PATCH /api/inscriptions/1/statut {statut: "nimporte_quoi"}` |
| Attendu | 400 message de validation ; statut inchangé |
| Obtenu | 500 — Erreur lors du changement de statut ; statut en base=accepte |
| HTTP | 500 |
| Date | 26/11/2026 22:01:18 |
| Verdict | **KO** |

Extrait anonymisé de la sortie :
```
{"success":false,"message":"Erreur lors du changement de statut"}
```

#### Vérification « register »

| | |
|---|---|
| Commande | `POST /api/auth/register — email invalide ; puis mot de passe « court »` |
| Attendu | 400 + message explicite, aucun compte créé |
| Obtenu | 400 (Adresse email invalide) ; 400 (Le mot de passe doit contenir au moins 8 caractères) ; comptes créés=0 |
| HTTP | 400,400 |
| Date | 26/11/2026 22:03:40 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":false,"message":"Le mot de passe doit contenir au moins 8 caractères","erreurs":[{"type":"field","value":"court","msg":"Le mot de passe doit contenir au moins 8 caractères","path":"password","location":"body"},{"type":"field","value":"court","msg":"Le mot de passe doit contenir au moins un chiffre","path":"password","location":"body"},{"type":"field","value":"court","msg":"Le mot de passe doit contenir au moins une majuscule","path":"password","location":"body"}]}
```

### T-SEC-07 — Anti-force brute sur la connexion

**Statut : OK**


| | |
|---|---|
| Commande | `12 × POST /api/auth/login (email fictif inconnu, mot de passe faux) depuis la même adresse IP` |
| Attendu | Requêtes 1 à 10 : 401 ; à partir de la 11e : 429 « Trop de tentatives » + en-têtes RateLimit |
| Obtenu | 401,401,401,401,401,401,401,401,401,401,429,429 ; message 11e=Trop de tentatives. Réessayez dans 15 minutes. ; RateLimit-Limit=10 ; RateLimit-Reset=894 s |
| HTTP | 401,401,401,401,401,401,401,401,401,401,429,429 |
| Date | 26/11/2026 22:03:54 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":false,"message":"Trop de tentatives. Réessayez dans 15 minutes."}
```

### T-SEC-08 — Types et tailles de fichiers autorisés

**Statut : OK**

#### Vérification « contenu-falsifie »

| | |
|---|---|
| Commande | `POST /api/inscriptions — 1 fichier annoncé application/pdf dont le contenu commence par « MZ »` |
| Attendu | 400 (contenu réel vérifié), aucun fichier conservé |
| Obtenu | 400 — « piece-1.pdf » n'est pas un vrai fichier PDF, JPG ou PNG ; fichiers restés=4 |
| HTTP | 400 |
| Date | 26/11/2026 22:01:17 |
| Verdict | **OK** |
| Note | Verdict initial du script : KO (« fichiers restés=4 »). Le comptage avait été fait juste après la réponse, alors que la suppression (fs.unlink, asynchrone) n était pas terminée. Contrôle différé du même jour : 6 fichiers dans le stockage privé, tous référencés en base ; 0 fichier orphelin. |

Extrait anonymisé de la sortie :
```
{"success":false,"message":"« piece-1.pdf » n'est pas un vrai fichier PDF, JPG ou PNG"}
```

#### Vérification « type-refuse »

| | |
|---|---|
| Commande | `POST /api/documents — fichier text/plain` |
| Attendu | 400 « Type de fichier non autorisé » |
| Obtenu | 400 — Type de fichier non autorisé : text/plain |
| HTTP | 400 |
| Date | 26/11/2026 22:01:17 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":false,"message":"Type de fichier non autorisé : text/plain"}
```

#### Vérification « taille »

| | |
|---|---|
| Commande | `POST /api/documents — PDF fictif de 6 Mo (limite 5 Mo)` |
| Attendu | 400 « Fichier trop lourd : 5 Mo maximum » |
| Obtenu | 400 — Fichier trop lourd : 5 Mo maximum par document |
| HTTP | 400 |
| Date | 26/11/2026 22:01:17 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":false,"message":"Fichier trop lourd : 5 Mo maximum par document"}
```

### T-SEC-09 — En-têtes de sécurité HTTP (non-régression audit ZAP)

**Statut : OK**


| | |
|---|---|
| Commande | `GET /api/parametres/public — lecture des en-têtes de réponse` |
| Attendu | Content-Security-Policy stricte, Strict-Transport-Security 1 an, X-Content-Type-Options nosniff, X-Frame-Options, pas de X-Powered-By, Cache-Control no-store |
| Obtenu | CSP=default-src 'self';script-src 'self';style-src 'self';img-src 'self' data:;object-src 'none';frame-ancestors 'none';base-uri 'self';font-src 'self' https: data:;form-action 'self';script-src-attr 'none';upgrade-insecure-requests \| HSTS=max-age=31536000; includeSubDomains; preload \| nosniff=nosniff \| X-Frame-Options=SAMEORIGIN \| X-Powered-By=absent \| Cache-Control=no-store, no-cache, must-revalidate, proxy-revalidate \| Referrer-Policy=no-referrer |
| HTTP | 200 |
| Date | 26/11/2026 22:04:27 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"content-security-policy":"default-src 'self';script-src 'self';style-src 'self';img-src 'self' data:;object-src 'none';frame-ancestors 'none';base-uri 'self';font-src 'self' https: data:;form-action 'self';script-src-attr 'none';upgrade-insecure-requests","strict-transport-security":"max-age=31536000; includeSubDomains; preload"}
```

### T-SEC-10 — Politique CORS

**Statut : OK**


| | |
|---|---|
| Commande | `GET /api/parametres/public avec Origin: https://site-malveillant.invalid puis Origin: http://localhost:3105 (FRONTEND_URL de test)` |
| Attendu | Origine inconnue : 403 JSON, sans Access-Control-Allow-Origin ; origine autorisée : 200 + Access-Control-Allow-Origin identique |
| Obtenu | malveillant=403 {"success":false,"message":"Origine non autorisée"} (ACAO=absent) ; autorisé=200 (ACAO=http://localhost:3105, credentials=true) |
| HTTP | 403,200 |
| Date | 26/11/2026 22:04:27 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":false,"message":"Origine non autorisée"}
```

### T-SEC-11 — Tentative d'injection SQL / NoSQL sur la connexion

**Statut : OK**


| | |
|---|---|
| Commande | `POST /api/auth/login {email: "' OR 1=1 -- "} ; puis {password: {"$ne": null}} (objet au lieu d'une chaîne)` |
| Attendu | Refus (400 validation ou 401), jamais de connexion ni d'erreur 500 |
| Obtenu | 400 (Adresse email invalide) ; 401 (Email ou mot de passe incorrect) |
| HTTP | 400,401 |
| Date | 26/11/2026 22:04:27 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":false,"message":"Adresse email invalide","erreurs":[{"type":"field","value":"' OR 1=1 -- ","msg":"Adresse email invalide","path":"email","location":"body"}]}
```

### T-SEC-12 — Vulnérabilités connues des dépendances de production

**Statut : KO**


| | |
|---|---|
| Commande | `npm audit --omit=dev --json (backend puis frontend-web) — lecture seule, aucune mise à jour` |
| Attendu | Aucune vulnérabilité de niveau high ou critical dans les dépendances de production |
| Obtenu | backend : 11 (1 critical : proxy-addr ; 3 high : body-parser, nodemailer, sharp ; 7 moderate) ; frontend-web : 9 (3 high : axios, follow-redirects, form-data ; 6 moderate) |
| HTTP | — |
| Date | 26/11/2026 22:12:00 |
| Verdict | **KO** |

Extrait anonymisé de la sortie :
```
backend {critical:1,high:3,moderate:7} ; frontend {high:3,moderate:6}
```

### T-SEC-13 — Vérification Cloudflare Turnstile

**Statut : NON EXÉCUTÉ** — Turnstile est volontairement désactivé dans l'environnement isolé (TURNSTILE_SECRET_KEY vide, NODE_ENV=development) : le tester impose un appel à un service externe.

### T-SEC-14 — Nouveau scan OWASP ZAP

**Statut : NON EXÉCUTÉ** — Aucun scan n'a été lancé dans cette campagne : actif interdit sur la production ; non réalisé sur la cible locale faute de temps. Voir AUDIT-SECURITE.md.

### T-MET-01 — Création d'un compte parent

**Statut : OK**


| | |
|---|---|
| Commande | `POST /api/auth/register → lien reçu (Mailpit) → GET /api/auth/verify-email/<jeton> → POST /api/auth/login → PUT /api/users/<id>/activer (super admin) → connexion complète` |
| Attendu | 201, compte inactif ; email de vérification capté ; 200 ; connexion refusée 403 (attente de validation) ; activation 200 ; connexion 2FA 200 |
| Obtenu | register=201 (Compte créé. Confirmez votre email sous 24 h, puis un administrateur validera votre accès.) ; email capté=true ; vérification=200 ; connexion avant validation=403 (Votre compte est en attente de validation par l'administrateur) ; activation=200 ; connexion après=200 ; mot de passe stocké haché bcrypt=true |
| HTTP | 201,200,403,200,200 |
| Date | 26/11/2026 22:03:42 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":true,"message":"Compte créé. Confirmez votre email sous 24 h, puis un administrateur validera votre accès.","data":{"id":10,"email":"parent.f@test.invalid","prenom":"Nouveau","nom":"Fictif","role":"parent"}}
```

### T-MET-02 — Inscription d'un enfant

**Statut : OK**


| | |
|---|---|
| Commande | `POST /api/inscriptions (multipart : enfant A1, 6 PDF fictifs, fiche de pré-inscription fictive)` |
| Attendu | 201, statut en_attente, 6 pièces en base, fichiers dans le stockage PRIVÉ (hors /uploads), notification à l'équipe |
| Obtenu | 201 — Demande d'inscription envoyée ; statut=en_attente ; pièces en base=6 ; fichiers ajoutés au stockage privé=6 ; notifications équipe=3 |
| HTTP | 201 |
| Date | 26/11/2026 22:01:17 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":true,"message":"Demande d'inscription envoyée","statut":"en_attente"}
```

### T-MET-03 — Prévention des inscriptions en double

**Statut : OK**


| | |
|---|---|
| Commande | `POST /api/inscriptions — 2e demande pour le même enfant` |
| Attendu | 409, aucune 2e demande, fichiers reçus supprimés |
| Obtenu | 409 — EnfantA1 Fictif a déjà une demande d'inscription en cours ou acceptée ; demandes pour l'enfant=1 ; fichiers restés sur disque=0 |
| HTTP | 409 |
| Date | 26/11/2026 22:01:17 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":false,"message":"EnfantA1 Fictif a déjà une demande d'inscription en cours ou acceptée"}
```

### T-MET-04 — Modification du statut par le super admin

**Statut : OK**


| | |
|---|---|
| Commande | `PATCH /api/inscriptions/1/statut {statut: "accepte"} (super admin)` |
| Attendu | 200, statut accepte, traite_par = super admin, notification + email (capté par Mailpit) au parent |
| Obtenu | 200 — Statut mis à jour ; base [statut, traite_par]=accepte, 1 ; notifications parent=1 ; emails captés=1 |
| HTTP | 200 |
| Date | 26/11/2026 22:01:18 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":true,"message":"Statut mis à jour","data":{"id":1,"enfant_id":1,"user_id":3,"statut":"accepte","date_debut_souhaitee":"2027-03-01","jours_souhaites":"Lundi,Mardi,Mercredi,Jeudi,Vendredi","temps_accueil":"temps_plein","commentaire_parent":null,"preinscription":{"parent1":{"nom":"Fictif","email":"parent.a@test.invalid","prenom":"ParentA","adresse":"1 rue Fictive, 00000 Testville","telephone":"06 00 00 00 01","situation_familiale":"celibataire"},"employeur1":{"profession":"Testeur","sans_emploi":true},"place_fratrie":"1er enfant","seul_responsable":true},"commentaire_admin":null,"trait…
```

### T-MET-05 — Déclaration, modification et validation d'une absence

**Statut : KO**

#### Vérification « declaration »

| | |
|---|---|
| Commande | `POST /api/absences {enfant A1, 10→11/03/2027, maladie}` |
| Attendu | 201, statut en_attente |
| Obtenu | 201 — Absence déclarée ; statut=en_attente |
| HTTP | 201 |
| Date | 26/11/2026 22:01:18 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"message":"Absence déclarée","statut":"en_attente"}
```

#### Vérification « dates-inversees-creation »

| | |
|---|---|
| Commande | `POST /api/absences {date_debut 11/03, date_fin 10/03}` |
| Attendu | 400 « La date de fin doit être après la date de début » |
| Obtenu | 400 — La date de fin doit être après la date de début |
| HTTP | 400 |
| Date | 26/11/2026 22:01:18 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":false,"message":"La date de fin doit être après la date de début","erreurs":[{"type":"field","value":"2027-03-10","msg":"La date de fin doit être après la date de début","path":"date_fin","location":"body"}]}
```

#### Vérification « dates-inversees-modification »

| | |
|---|---|
| Commande | `PUT /api/absences/1 {date_debut 11/03, date_fin 10/03}` |
| Attendu | 400 (même règle qu'à la création) |
| Obtenu | 200 — Absence mise à jour ; base [début, fin]=2027-03-11 → 2027-03-10 |
| HTTP | 200 |
| Date | 26/11/2026 22:01:19 |
| Verdict | **KO** |

Extrait anonymisé de la sortie :
```
{"success":true,"message":"Absence mise à jour","data":{"id":1,"enfant_id":1,"user_id":3,"date_debut":"2027-03-11","date_fin":"2027-03-10","motif":"maladie","description":null,"justificatif":null,"statut":"en_attente","valide_par":null,"date_validation":null,"created_at":"2026-11-26T21:01:18.000Z","updated_at":"2026-11-26T21:01:18.925Z"}}
```

#### Vérification « validation »

| | |
|---|---|
| Commande | `PATCH /api/absences/1/valider {statut: "validee"} (admin)` |
| Attendu | 200, statut validee, valide_par = admin, notification au parent |
| Obtenu | 200 — Absence validee ; base=validee, 2 ; notif=1 |
| HTTP | 200 |
| Date | 26/11/2026 22:01:19 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":true,"message":"Absence validee","data":null}
```

### T-MET-06 — Saisie et lecture du suivi

**Statut : OK**

#### Vérification « creation »

| | |
|---|---|
| Commande | `POST /api/suivi {enfant A1, 2026-11-26, repas_midi tout, 1 biberon 120 ml} (admin2)` |
| Attendu | 201, biberon_nb recalculé = 1, redige_par = admin2 |
| Obtenu | 201 — Suivi créé ; base [biberon_nb, redige_par]=1, 5 |
| HTTP | 201 |
| Date | 26/11/2026 22:01:20 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"message":"Suivi créé"}
```

#### Vérification « doublon-jour »

| | |
|---|---|
| Commande | `POST /api/suivi — 2e suivi même enfant, même jour` |
| Attendu | 409 (contrainte UNIQUE enfant_id + date_suivi) |
| Obtenu | 409 — Un suivi existe déjà pour cet enfant ce jour |
| HTTP | 409 |
| Date | 26/11/2026 22:01:20 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":false,"message":"Un suivi existe déjà pour cet enfant ce jour"}
```

#### Vérification « lecture »

| | |
|---|---|
| Commande | `GET /api/suivi/1 par parent A (propriétaire) puis par parent B` |
| Attendu | Parent A : 200 avec le suivi ; parent B : refus (403/404) |
| Obtenu | parent A → 200 (1 suivi) ; parent B → 403 (Accès réservé aux familles dont l'inscription est acceptée) |
| HTTP | 200,403 |
| Date | 26/11/2026 22:01:20 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":false,"code":"INSCRIPTION_REQUISE","message":"Accès réservé aux familles dont l'inscription est acceptée"}
```

### T-MET-07 — Pointage arrivée / départ

**Statut : OK**


| | |
|---|---|
| Commande | `POST /api/emargements (arrivée 08:30) → 2e POST même jour → PATCH départ 17:45` |
| Attendu | 201 → 409 → 200, une seule ligne avec arrivée et départ |
| Obtenu | 201 → 409 (Un pointage existe déjà pour cet enfant ce jour) → 200 ; base [lignes, départ]=1, 17:45:00 |
| HTTP | 201,409,200 |
| Date | 26/11/2026 22:01:20 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":false,"message":"Un pointage existe déjà pour cet enfant ce jour"}
```

### T-MET-08 — Message avec pièce jointe

**Statut : OK**


| | |
|---|---|
| Commande | `POST /api/messages (parent A → admin, PDF joint) ; GET /api/messages/1 par l'admin puis par parent B` |
| Attendu | 201 ; admin : 200 avec lien de pièce jointe SIGNÉ ; parent B (tiers) : refus |
| Obtenu | envoi=201 ; lecture admin=200, lien signé présent=true ; lecture parent B=404 (Message non trouvé) ; notif admin=1 |
| HTTP | 201,200,404 |
| Date | 26/11/2026 22:01:20 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":false,"message":"Message non trouvé"}
```

### T-MET-09 — Lecture et marquage des notifications

**Statut : OK**


| | |
|---|---|
| Commande | `GET /api/notifications (parent A) ; PATCH /api/notifications/<id>/lue par parent B puis par parent A` |
| Attendu | Liste de A : uniquement ses notifications (dont le changement de statut) ; B : 404 ; A : 200, lue = 1 |
| Obtenu | liste=200, 3 notification(s), codes=nouvellesPhotos/absenceValidee/statutInscription ; par B=404 ; par A=200 ; lue en base=1 |
| HTTP | 200,404,200 |
| Date | 26/11/2026 22:01:23 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":false,"message":"Notification non trouvée"}
```

### T-MET-10 — Suppression d'un compte parent

**Statut : OK**

#### Vérification « sans-enfant-accepte »

| | |
|---|---|
| Commande | `DELETE /api/users/me (parent B) : sans « SUPPRIMER » ; mauvais mot de passe ; puis complet` |
| Attendu | 400 ; 401 ; 200 statut « supprime » ; compte, enfants, messages, notifications, 2FA effacés (cascades) |
| Obtenu | 400 ; 401 ; 200 (supprime) ; lignes restantes [users, enfants, messages, notifications, 2FA]=0,0,0,0,0 |
| HTTP | 400,401,200 |
| Date | 26/11/2026 22:02:44 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":true,"message":"Votre compte et vos données ont été supprimés","data":{"statut":"supprime"}}
```

#### Vérification « enfant-accepte »

| | |
|---|---|
| Commande | `DELETE /api/users/me (parent A, enfant A1 accepté)` |
| Attendu | 200 statut « demande » ; compte conservé ; date de demande enregistrée ; super admin notifié |
| Obtenu | 200 (demande) ; base [compte, demande datée]=1, 1 ; notif super admin=1 |
| HTTP | 200 |
| Date | 26/11/2026 22:02:45 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":true,"message":"Votre demande a été transmise à la crèche","data":{"statut":"demande","suppression_demandee_le":"2026-11-26T21:02:44.926Z"}}
```

#### Vérification « compte-equipe »

| | |
|---|---|
| Commande | `DELETE /api/users/me avec un jeton admin` |
| Attendu | 403 (réservé aux parents) |
| Obtenu | 403 — Accès refusé : permissions insuffisantes |
| HTTP | 403 |
| Date | 26/11/2026 22:02:45 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":false,"message":"Accès refusé : permissions insuffisantes"}
```

### T-MET-11 — Fermeture et ouverture de l'espace parents

**Statut : OK**


| | |
|---|---|
| Commande | `PUT /api/parametres {espace_parents_ouvert:false} → parent : GET /me, refresh, login ; admin : login ; GET /api/parametres/public → réouverture → GET /me ; valeur « oui »` |
| Attendu | Fermé : parent refusé partout (403), équipe acceptée (200), réglage public = fermé ; rouvert : parent accepté (200) ; valeur non booléenne : 400 |
| Obtenu | fermeture=200 ; parent /me=403, refresh=403, login=403 (L'espace parents est actuellement fermé. Pour toute question, contactez la crèche.) ; admin login=200 ; public={"espace_parents_ouvert":false,"creation_comptes_ouverte":false} ; réouverture=200 ; parent /me=200 ; « oui »=400 (Valeur invalide) |
| HTTP | 200,403,403,403,200,200,200,400 |
| Date | 26/11/2026 22:03:42 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"success":false,"message":"L'espace parents est actuellement fermé. Pour toute question, contactez la crèche."}
```

### T-BD-01 — Contraintes UNIQUE

**Statut : OK**


| | |
|---|---|
| Commande | `SQL : INSERT users email existant ; INSERT 2e consentement même enfant ; INSERT 2 suivis même enfant même jour` |
| Attendu | ERROR 1062 (Duplicate entry) pour les trois |
| Obtenu | ERROR 1062 (23000) at line 1: Duplicate entry 'super@test.invalid' for key 'users.email' \| ERROR 1062 (23000) at line 1: Duplicate entry '1' for key 'consentements_photo.enfant_id' \| ERROR 1062 (23000) at line 1: Duplicate entry '1-2027-01-04' for key 'suivi_quotidien.uniq |
| HTTP | — |
| Date | 26/11/2026 22:02:46 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
ERROR 1062 (23000) at line 1: Duplicate entry 'super@test.invalid' for key 'users.email'
```

### T-BD-02 — Intégrité référentielle et cascades

**Statut : OK**


| | |
|---|---|
| Commande | `SQL : INSERT enfant avec user_id inexistant ; DELETE album (photos + tags rattachés)` |
| Attendu | ERROR 1452 (clé étrangère) ; suppression de l'album → photos et liens photo_enfants supprimés en cascade (0, 0) |
| Obtenu | ERROR 1452 (23000) at line 1: Cannot add or update a child row: a foreign key constraint fails (`dp07_test`.`e \| DELETE album ok=true ; restants [photos, liens]=0, 0 |
| HTTP | — |
| Date | 26/11/2026 22:02:47 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
ERROR 1452 (23000) at line 1: Cannot add or update a child row: a foreign key constraint fails (`dp07_test`.`enfants`, CONSTRAINT `enfants_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE)
```

### T-BD-03 — Transaction et ROLLBACK

**Statut : OK**


| | |
|---|---|
| Commande | `SQL : START TRANSACTION ; DELETE enfant A1 ; (inscriptions en cascade = 0) ; ROLLBACK ; relecture` |
| Attendu | Dans la transaction : 0 inscription ; après ROLLBACK : enfant (1) et inscription (1) restaurés |
| Obtenu | sorties successives : 0, 1, 1 |
| HTTP | — |
| Date | 26/11/2026 22:02:47 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
0
1
1
```

### T-BD-04 — Installation sur une base MySQL neuve

**Statut : KO**


| | |
|---|---|
| Commande | `docker exec -i dp07-mysql mysql -uroot < database/schema.sql (base neuve, MySQL 8.0, conteneur jetable)` |
| Attendu | 24 tables créées, aucune erreur |
| Obtenu | ERROR 1064 (42000) at line 271: You have an error in your SQL syntax; check the manual that corresponds to your MySQL server version for the right syn ; tables créées=11/24 |
| HTTP | — |
| Date | 26/11/2026 22:02:49 |
| Verdict | **KO** |

Extrait anonymisé de la sortie :
```
ERROR 1064 (42000) at line 271: You have an error in your SQL syntax; check the manual that corresponds to your MySQL server version for the right syntax to use near 'code           VARCHAR(60),                             
  params         JSON, ' at line 7

```

### T-BD-05 — Installation sur une base MariaDB neuve

**Statut : KO** — *résultat repris, non réexécuté.* Résultat repris de DP-06-BASE-DE-DONNEES/VERIFICATION.md (vérification V4, 26/11/2026, même commit e67fb63) : ERROR 1064 sur notifications, 11 tables sur 24. Non réexécuté dans cette campagne.

### T-BD-06 — Cohérence modèles Sequelize ↔ tables

**Statut : OK**


| | |
|---|---|
| Commande | `docker exec dp07-api node /tmp/compare.js (charge /app/src/models et compare à information_schema de dp07_test)` |
| Attendu | 24 modèles, 249 attributs, aucun écart |
| Obtenu | modeles 24 \| attributs 249 \| tables sans modele : aucune ; AUCUN ECART |
| HTTP | — |
| Date | 26/11/2026 22:02:48 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
modeles 24 | attributs 249 | tables sans modele : aucune
AUCUN ECART
```

### T-BD-07 — Suppression d'un compte de l'équipe (cascades)

**Statut : KO**


| | |
|---|---|
| Commande | `DELETE /api/users/5 (super admin supprime le compte admin2, auteur du suivi et de l'émargement de l'enfant A1)` |
| Attendu | Compte supprimé ; le suivi quotidien et l'émargement de l'enfant (données de la famille) CONSERVÉS |
| Obtenu | 200 — Compte supprimé ; [suivis, émargements] de l'enfant A1 : avant=1, 1, après=0, 0 |
| HTTP | 200 |
| Date | 26/11/2026 22:02:46 |
| Verdict | **KO** |

Extrait anonymisé de la sortie :
```
{"success":true,"message":"Compte supprimé","data":null}
```

### T-BD-08 — Inscription partiellement enregistrée

**Statut : KO**


| | |
|---|---|
| Commande | `POST /api/inscriptions — 6 pièces dont un libellé de 300 caractères (colonne label VARCHAR(255))` |
| Attendu | Tout ou rien : refus (400) et AUCUNE demande enregistrée |
| Obtenu | 500 — Erreur lors de la création de la demande ; demandes pour l'enfant A2 avant=0, après=1 (statut en_attente) ; pièces rattachées=5 sur 6 ; contrôle différé : les 5 lignes inscription_documents de la demande n°2 pointent vers des fichiers SUPPRIMÉS du disque (le bloc catch efface les fichiers mais pas les lignes déjà créées) |
| HTTP | 500 |
| Date | 26/11/2026 22:01:18 |
| Verdict | **KO** |

Extrait anonymisé de la sortie :
```
{"success":false,"message":"Erreur lors de la création de la demande"}
```

### T-BD-09 — Verrou de ligne : essais 2FA simultanés

**Statut : OK**


| | |
|---|---|
| Commande | `10 × POST /api/auth/2fa/verifier en parallèle (Promise.all), code faux — compte parent.e` |
| Attendu | Exactement 4 × 401 puis 6 × 429 : le verrou SELECT … FOR UPDATE empêche de dépasser 5 essais |
| Obtenu | 401 × 4, 429 × 6 ; base : 0 / bloqué=1 |
| HTTP | 401,401,401,401,429,429,429,429,429,429 |
| Date | 26/11/2026 21:56:59 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"statuts":[401,401,401,401,429,429,429,429,429,429]}
```

### T-FE-01 — Compilation de production

**Statut : OK**


| | |
|---|---|
| Commande | `cd frontend-web && BUILD_PATH=<scratchpad>/dp07/build REACT_APP_API_URL=http://localhost:3101/api GENERATE_SOURCEMAP=false npm run build` |
| Attendu | Code de sortie 0, « Compiled successfully », service-worker.js et manifest.json générés |
| Obtenu | Code de sortie 0 ; « Compiled successfully. » ; durée 23,2 s ; main.js 287,03 kB gzip, CSS 35,67 kB gzip ; build/service-worker.js (27 796 octets) et build/manifest.json présents ; 2 avertissements Browserslist (base caniuse-lite datée de 6 mois) |
| HTTP | — |
| Date | 26/11/2026 22:05:05 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
Creating an optimized production build... Compiled successfully. 287.03 kB build/static/js/main.1c5ed416.js
```

### T-FE-02 — Validation des formulaires côté client

**Statut : OK**


| | |
|---|---|
| Commande | `/creer-un-compte : clic sur « Créer mon compte » avec tous les champs vides ; lecture des messages affichés ; comptage des requêtes /api/auth/register` |
| Attendu | Messages d'erreur par champ affichés, AUCUNE requête envoyée à l'API |
| Obtenu | 4 message(s) : Prénom requis \| Nom requis \| Email invalide \| Le mot de passe ne respecte pas les critères ; requêtes register envoyées=0 |
| HTTP | — |
| Date | 26/11/2026 22:09:33 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
["formulaire-creer-compte-erreurs.png"]
```

### T-FE-03 — Affichage responsive

**Statut : OK**


| | |
|---|---|
| Commande | `Chrome sans interface : /, /presentation, /connexion en 375×812 (mobile), 768×1024, 1440×900 ; mesure scrollWidth − innerWidth ; capture d'écran` |
| Attendu | Aucun débordement horizontal (écart = 0 px) sur les 9 affichages ; captures générées |
| Obtenu | / 375px : écart 0 px ; / 768px : écart 0 px ; / 1440px : écart -15 px ; /presentation 375px : écart 0 px ; /presentation 768px : écart 0 px ; /presentation 1440px : écart -15 px ; /connexion 375px : écart 0 px ; /connexion 768px : écart 0 px ; /connexion 1440px : écart -15 px |
| HTTP | — |
| Date | 26/11/2026 22:09:16 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
["responsive-accueil-mobile-375px.png","responsive-accueil-tablette-768px.png","responsive-accueil-ordinateur-1440px.png","responsive-presentation-mobile-375px.png","responsive-presentation-tablette-768px.png","responsive-presentation-ordinateur-1440px.png","responsive-connexion-mobile-375px.png","responsive-connexion-tablette-768px.png","responsive-connexion-ordinateur-1440px.png"]
```

### T-FE-04 — Changement de langue

**Statut : OK**


| | |
|---|---|
| Commande | `Accueil : clic sur le bouton « EN » du sélecteur de langue, lecture de <html lang> et du titre, rechargement, retour « FR »` |
| Attendu | Langue passe à en, titre traduit, choix mémorisé après rechargement |
| Obtenu | boutons=FR/EN ; avant lang=fr, titre « Un lieu de vie joyeux pour vos tout-petits » ; après lang=en, titre « A joyful place to grow for your little ones » ; mémorisé=[["coccinelles_langue","en"]] ; après rechargement lang=en |
| HTTP | — |
| Date | 26/11/2026 22:09:23 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
["langue-anglais-accueil.png"]
```

### T-FE-05 — Changement de thème

**Statut : OK**


| | |
|---|---|
| Commande | `Accueil : clic sur le bouton de thème (.theme-toggle), lecture de data-theme et de la couleur de fond, navigation vers /presentation` |
| Attendu | light → dark, fond sombre, choix mémorisé (coccinelles_theme) et conservé sur une autre page |
| Obtenu | avant=light ; bouton « Passer en mode sombre » ; après=dark, fond=rgb(22, 24, 27), mémorisé=dark ; autre page=dark |
| HTTP | — |
| Date | 26/11/2026 22:09:29 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
["theme-sombre-accueil.png"]
```

### T-PWA-01 — Manifest

**Statut : OK**


| | |
|---|---|
| Commande | `Page d'accueil : lecture de <link rel="manifest">, téléchargement du manifest, chargement de chaque icône déclarée` |
| Attendu | Manifest lié ; name, short_name, start_url, display standalone ; icônes 192 et 512 (dont maskable) chargées à la taille annoncée |
| Obtenu | Les Coccinelles — Crèche à Puilboreau / Coccinelles ; start_url=/ ; display=standalone ; icônes=/icons/icon-192.png 192x192 (any), /icons/icon-512.png 512x512 (any), /icons/icon-maskable-512.png 512x512 (maskable) |
| HTTP | — |
| Date | 26/11/2026 22:09:36 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"lien":"http://localhost:3105/manifest.json","name":"Les Coccinelles — Crèche à Puilboreau","short_name":"Coccinelles","start_url":"/","display":"standalone","theme_color":"#FF7A45","icones":[{"src":"/icons/icon-192.png","attendu":"192x192","reel":"192x192","purpose":"any"},{"src":"/icons/icon-512.png","attendu":"512x512","reel":"512x512","purpose":"any"},{"src":"/icons/icon-maskable-512.png","attendu":"512x512","reel":"512x512","purpose":"maskable"}]}
```

### T-PWA-02 — Service Worker

**Statut : OK**


| | |
|---|---|
| Commande | `navigator.serviceWorker.ready, puis caches.keys() et nombre d'entrées par cache` |
| Attendu | Service Worker /service-worker.js actif sur la portée / ; cache de pré-chargement Workbox rempli |
| Obtenu | actif=true ; script=http://localhost:3105/service-worker.js ; scope=http://localhost:3105/ ; caches={"workbox-precache-v2-http://localhost:3105/":7,"coccinelles-fichiers-publics":5} |
| HTTP | — |
| Date | 26/11/2026 22:09:37 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"actif":true,"script":"http://localhost:3105/service-worker.js","scope":"http://localhost:3105/","controle":true,"caches":{"workbox-precache-v2-http://localhost:3105/":7,"coccinelles-fichiers-publics":5}}
```

### T-PWA-03 — Fonctionnement hors ligne

**Statut : OK**


| | |
|---|---|
| Commande | `Network.emulateNetworkConditions {offline: true} puis navigation vers /, /presentation, /horaires ; appel à l'API hors ligne` |
| Attendu | Les 3 pages s'affichent depuis le cache (pas de page d'erreur Chrome) ; l'API échoue (aucune donnée servie depuis un cache) |
| Obtenu | / : 1479 caractères, page d'erreur=false ; /presentation : 5199 caractères, page d'erreur=false ; /horaires : 1703 caractères, page d'erreur=false ; API hors ligne → échec réseau : Failed to fetch |
| HTTP | — |
| Date | 26/11/2026 22:09:47 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
["hors-ligne-horaires.png"]
```

### T-PWA-04 — Absence de données privées dans les caches

**Statut : OK**


| | |
|---|---|
| Commande | `Session parent fictive injectée ; visite de /parent/tableau-de-bord, /parent/mes-enfants, /parent/suivi/1, /parent/messagerie, /parent/galerie, /parent/mon-profil ; inventaire de toutes les entrées de CacheStorage` |
| Attendu | Appels API effectués pendant la visite, mais AUCUNE entrée de cache contenant /api, /uploads, l'adresse de l'API ou un jeton |
| Obtenu | appels API pendant la visite=114 ; entrées en cache=12 ; entrées privées=0 ; exemples : /index.html?__WB_REVISION__=961f8db87b9de2ae4cbc466ae862e668, /static/css/main.f7332c61.css, /static/js/239.20368178.chunk.js |
| HTTP | — |
| Date | 26/11/2026 22:10:08 |
| Verdict | **OK** |

Extrait anonymisé de la sortie :
```
{"entrees_privees":[],"total":12}
```

### T-PWA-05 — Installation sur un téléphone réel

**Statut : NON EXÉCUTÉ** — Aucun appareil physique disponible dans l'environnement d'analyse.

## 4. Résultats repris de campagnes déjà documentées (non réexécutés)

Ces résultats ont été obtenus **avant** cette campagne, le même jour et sur le même commit.
Ils ne sont **pas** comptés dans les statistiques ci-dessus.

| Source | Date | Test | Résultat documenté |
|---|---|---|---|
| DP-06-BASE-DE-DONNEES/VERIFICATION.md, V4 | 26/11/2026 | Installation de `schema.alwaysdata.sql` sur MariaDB 10.11 neuve | **KO** : ERROR 1064 sur `notifications`, 11 tables sur 24 (= T-BD-05) |
| DP-06-BASE-DE-DONNEES/VERIFICATION.md, V6 | 26/11/2026 | Exécution de `MPD.sql` sur une base neuve | OK : structure identique à la base Docker |
| DP-03-COMPOSANTS-METIER.md, § 2.3 | 26/11/2026 | Création / modification d'un enfant avec `photo`, `user_id`, `actif` imposés | OK : champs ignorés (liste blanche, commit e67fb63) |
| DP-03-COMPOSANTS-METIER.md, § 2.7 | 26/11/2026 | Appareil de confiance : compte parent (30 j), compte passé admin (limite 24 h), clé d'un autre compte, après changement de mot de passe | OK : 30 jours ; non reconnue ; non reconnue ; non reconnue |
| DP-03-COMPOSANTS-METIER.md, § 6.2 | 26/11/2026 | Suppression de compte : chemin malveillant vers le fichier d'une autre famille ; 6e essai en 15 min | OK : fichier d'autrui conservé ; 429 |
| DP-03-COMPOSANTS-METIER.md, § 1.5 | 26/11/2026 | `Inscription.build({statut:'nimporte_quoi'}).validate()` | Valeur **acceptée** par le modèle (confirmé ici par T-SEC-06 « statut-invalide » : HTTP 500) |

## 5. Ce qui n'est PAS un résultat de test

La simple lecture du code n'a jamais été comptée comme un test réussi. Les constats faits
par lecture (configuration Helmet, règles du Service Worker, etc.) figurent dans
`AUDIT-SECURITE.md` et `PREUVES-TECHNIQUES.md` et y sont présentés comme des **analyses**.
Tout constat a été confirmé par une exécution réelle avant d'être noté OK ou KO.

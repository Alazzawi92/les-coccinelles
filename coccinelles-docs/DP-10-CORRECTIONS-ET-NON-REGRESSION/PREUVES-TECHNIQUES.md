# Preuves techniques — DP-10

**Projet :** Les Coccinelles · **Branche :** `fix/stabilisation-securite-cda` · **Date :** 27/11/2026

> Extraits **réels** : code de la branche (numéros de ligne de la version testée) et sorties
> copiées depuis les journaux de `journaux/`. Les secrets sont masqués à l'écriture
> (`<JWT masqué>`, `<mot de passe fictif>`) ; aucune donnée réelle n'a été utilisée.

## 1. État du dépôt

```text
$ git branch --show-current
fix/stabilisation-securite-cda
$ git log --oneline -1
e67fb63 fix(securite): champs enfant en liste blanche, fichiers d'autrui protégés
$ git status --short (fichiers suivis)
 M backend/package-lock.json
 M backend/package.json
 M backend/server.js
 M backend/src/controllers/absenceController.js
 M backend/src/controllers/actualiteController.js
 M backend/src/controllers/cmsController.js
 M backend/src/controllers/documentController.js
 M backend/src/controllers/galerieController.js
 M backend/src/controllers/inscriptionController.js
 M backend/src/controllers/menuController.js
 M backend/src/controllers/messageController.js
 M backend/src/controllers/suiviController.js
 M backend/src/controllers/userController.js
 M backend/src/middlewares/auth.middleware.js
 M backend/src/middlewares/upload.middleware.js
 M backend/src/middlewares/validate.middleware.js
 M backend/src/models/Absence.js
 M backend/src/models/Actualite.js
 M backend/src/models/Emargement.js
 M backend/src/models/GalerieAlbum.js
 M backend/src/models/GaleriePhoto.js
 M backend/src/models/Inscription.js
 M backend/src/models/Menu.js
 M backend/src/models/SuiviQuotidien.js
 M backend/src/routes/absence.routes.js
 M backend/src/routes/inscription.routes.js
 M backend/src/routes/message.routes.js
 M backend/src/validators/inscription.validator.js
 M coccinelles-docs/01-BASE-DE-DONNEES.md
 M database/schema.alwaysdata.sql
 M database/schema.sql
 M frontend-web/package-lock.json
 M frontend-web/package.json
 M frontend-web/src/services/api.js
 M frontend-web/vercel.json
```

## 2. Fichiers modifiés et créés

```text
backend/package-lock.json                        | 1283 +++++++++++-----------
 backend/package.json                             |    7 +-
 backend/server.js                                |   39 +
 backend/src/controllers/absenceController.js     |   15 +-
 backend/src/controllers/actualiteController.js   |    8 +-
 backend/src/controllers/cmsController.js         |    6 +-
 backend/src/controllers/documentController.js    |   25 +-
 backend/src/controllers/galerieController.js     |    8 +-
 backend/src/controllers/inscriptionController.js |  183 +--
 backend/src/controllers/menuController.js        |    4 +-
 backend/src/controllers/messageController.js     |   64 +-
 backend/src/controllers/suiviController.js       |   12 +-
 backend/src/controllers/userController.js        |   51 +-
 backend/src/middlewares/auth.middleware.js       |    8 +-
 backend/src/middlewares/upload.middleware.js     |    5 +-
 backend/src/middlewares/validate.middleware.js   |    7 +-
 backend/src/models/Absence.js                    |    3 +-
 backend/src/models/Actualite.js                  |    2 +-
 backend/src/models/Emargement.js                 |    2 +-
 backend/src/models/GalerieAlbum.js               |    2 +-
 backend/src/models/GaleriePhoto.js               |    2 +-
 backend/src/models/Inscription.js                |    4 +-
 backend/src/models/Menu.js                       |    2 +-
 backend/src/models/SuiviQuotidien.js             |    2 +-
 backend/src/routes/absence.routes.js             |   29 +-
 backend/src/routes/inscription.routes.js         |    7 +-
 backend/src/routes/message.routes.js             |   26 +-
 backend/src/validators/inscription.validator.js  |   47 +-
 coccinelles-docs/01-BASE-DE-DONNEES.md           |  447 +-------
 database/schema.alwaysdata.sql                   |  138 ++-
 database/schema.sql                              |  135 ++-
 frontend-web/package-lock.json                   |  327 +++---
 frontend-web/package.json                        |    2 +-
 frontend-web/src/services/api.js                 |   49 +-
 frontend-web/vercel.json                         |    3 +-
 35 files changed, 1466 insertions(+), 1488 deletions(-)

Nouveaux fichiers :
?? backend/.dockerignore
?? backend/scripts/migrer.js
?? backend/src/utils/champsAutorises.js
?? backend/src/utils/fichiersRecus.js
?? coccinelles-docs/DP-10-CORRECTIONS-ET-NON-REGRESSION/
?? database/migrations/011_integrite_donnees_equipe.sql
?? database/migrations/012_collation_unicode.sql
```

## 3. Emplacements des correctifs (version finale)

| Anomalie | Fichier : lignes |
|---|---|
| AN-01 | `database/schema.sql` : 280 |
| AN-02 | `database/migrations/011_integrite_donnees_equipe.sql` : 47 |
| AN-02 | `backend/src/controllers/userController.js` : 209 |
| AN-03 | `backend/src/controllers/inscriptionController.js` : 129 |
| AN-03 | `backend/src/validators/inscription.validator.js` : 132 |
| AN-04 | `backend/src/controllers/messageController.js` : 45 |
| AN-04 | `backend/src/routes/message.routes.js` : 13 |
| AN-05 | `backend/src/routes/absence.routes.js` : 27 |
| AN-05 | `backend/src/controllers/absenceController.js` : 91 |
| AN-06 | `backend/src/validators/inscription.validator.js` : 166 |
| AN-08 | `backend/src/routes/absence.routes.js` : 40 |
| AN-10 | `backend/src/utils/champsAutorises.js` : 7 |
| AN-11 | `backend/src/middlewares/auth.middleware.js` : 51 |
| AN-11 | `frontend-web/src/services/api.js` : 67 |
| AN-13 | `backend/src/utils/fichiersRecus.js` : 19 |
| AN-14 | `backend/server.js` : 164 |
| A4 | `backend/scripts/migrer.js` : 72 |

## 4. Reproduction avant correction (code `e67fb63`)

`journaux/reproduction.json` (27/11/2026 11:24, API isolée sur la base `MPD.sql`) :

```text
KO  AN-08/statut-inconnu — attendu : 400, statut inchangé ; obtenu : 500 — Erreur lors de la validation ; statut en base=en_attente
KO  AN-08/statut-absent — attendu : 400, statut inchangé ; obtenu : 200 — Absence undefined ; statut en base=en_attente
KO  AN-05/partielle — attendu : 400, dates inchangées ; obtenu : 200 — Absence mise à jour ; en base=2027-03-10 → 2027-03-01
KO  AN-04/parent_id-autre-conversation — attendu : 403 ; la réponse n'apparaît pas dans la conversation de A ; obtenu : 201 — Message envoyé ; message de B visible dans le fil de A=true
KO  AN-04/destinataire-inexistant — attendu : 400 ou 403/404 ; obtenu : 500 — Erreur lors de l'envoi
KO  AN-04/sujet-vide — attendu : 400 ; obtenu : 201 — Message envoyé
```

## 5. Installation SQL sur bases neuves

`journaux/sql-installation-mysql-8-0.log` (extrait) :

```text
### mysql:8.0 — 8.0.46
## 1. schema.sql (installation initiale, base neuve)
code retour mysql : 0
TABLES	25
METIER	24
COLONNES	249
FK	32
FK_CASCADE	19
FK_SET_NULL	13
CHECK	2
INDEX	70
COLLATIONS	utf8mb4_unicode_ci
MIGRATIONS_TERMINEES	12
## 2. schema.alwaysdata.sql (base créée à vide puis import, comme phpMyAdmin)
code retour mysql : 0
TABLES	25
METIER	24
COLONNES	249
FK	32
FK_CASCADE	19
FK_SET_NULL	13
CHECK	2
INDEX	70
COLLATIONS	utf8mb4_unicode_ci
MIGRATIONS_TERMINEES	12
## 3. Seconde exécution de schema.sql (relançable ?)
```

`journaux/sql-installation-mariadb-11-4.log` (extrait) :

```text
### mariadb:11.4 — 11.4.13-MariaDB-ubu2404
## 1. schema.sql (installation initiale, base neuve)
code retour mysql : 0
TABLES	25
METIER	24
COLONNES	249
FK	32
FK_CASCADE	19
FK_SET_NULL	13
CHECK	2
INDEX	70
COLLATIONS	utf8mb4_unicode_ci
MIGRATIONS_TERMINEES	12
## 2. schema.alwaysdata.sql (base créée à vide puis import, comme phpMyAdmin)
```

## 6. Mise à niveau d'une base existante (`migrer.js`)

`journaux/sql-migration-mariadb-11-4.log` (extrait) :

```text
### mariadb:11.4 — 11.4.13-MariaDB-ubu2404
## 0. Base existante = schéma AlwaysData du commit e67fb63 (réparé AN-01 seulement), base créée par l'hébergeur
Collations avant : utf8mb4_uca1400_ai_ci,utf8mb4_unicode_ci
## 1. Données fictives : admin 5 auteur d'un suivi, d'un émargement, d'une actualité, d'un menu, d'un album + photo
## 2. Contrôles préalables (doivent renvoyer 0)
absences incohérentes	0
fermetures incohérentes	0
emails en double	0
## 3. migrer.js sans --base (doit être refusé)
Refusé : ajoutez --base=coccinelles_db pour confirmer la base visée (dp10-mig-mariadb-11-4).
code retour : 2
## 4. migrer.js etat (avant)
## 5. migrer.js reference 010
## 6. migrer.js appliquer --simulation
Exécution de 011_integrite_donnees_equipe.sql (simulation : rien n'est exécuté)
Exécution de 012_collation_unicode.sql (simulation : rien n'est exécuté)
Base à jour.
## 7. migrer.js appliquer
Exécution de 011_integrite_donnees_equipe.sql
  ✔ 011_integrite_donnees_equipe.sql terminée
Exécution de 012_collation_unicode.sql
  ✔ 012_collation_unicode.sql terminée
Base à jour.
code retour : 0
## 8. migrer.js etat (après)
## 9. Relance (aucune migration ne doit être rejouée)
Base à jour.
## 10. Interruption simulée de 011 (statut remis à en_cours) puis reprise
Reprise de 011_integrite_donnees_equipe.sql
  ✔ 011_integrite_donnees_equipe.sql terminée
Base à jour.
## 11. Interruption simulée d'une migration NON idempotente (004) : doit s'arrêter
Migration arrêtée : 004_notifications_code.sql a été interrompue et n'est pas relançable : vérifier la base à la main, puis la marquer terminée
code retour : 1
## 12. Fichier d'une migration terminée modifié : doit s'arrêter
Migration arrêtée : 012_collation_unicode.sql a été modifiée depuis son exécution : vérification manuelle requise
code retour : 1
Collations après : utf8mb4_unicode_ci ; base : utf8mb4_unicode_ci
## 13. Suppression du compte admin 5 (DELETE SQL direct) : données conservées ?
suivi	1	1
emargement	1	1
actualite	1	1
menu	1	1
album	1	1
photo	1	1
## 14. CHECK actif après migration
--------------
UPDATE absences SET date_fin='2027-03-01' WHERE enfant_id=1
--------------

ERROR 4025 (23000) at line 1: CONSTRAINT `chk_absences_dates` failed for `coccinelles_db`.`absences`
## 15. Comparaison de structure : base migrée ↔ installation neuve (schema.sql)
STRUCTURES IDENTIQUES (colonnes, types, NULL, FK + règles ON DELETE, index uniques)

```

## 7. Campagne finale (journal console)

`journaux/campagne.log`, une ligne par vérification :

```text
===== phase1-auth.mjs (2026-11-27T12:04:04+01:00)
OK    T-AUTH-01 — 200 — Code de vérification requis ; jeton_2fa présent=true ; accessToken présent=false ; email_envoye=true
OK    T-AUTH-05 — 200 — Connexion réussie ; code reçu dans Mailpit=true ; champs user=id,email,prenom,nom,role,avatar,email_verifie
OK    T-AUTH-05/rejeu — 400 — Ce code a expiré. Demandez un nouveau code.
OK    T-AUTH-02 — 401 — Email ou mot de passe incorrect
OK    T-AUTH-03 — 200 — email=parent.a@test.invalid ; password exposé=false ; refresh_token exposé=false
OK    T-AUTH-04/absent — 401 — Token manquant, connexion requise
OK    T-AUTH-04/falsifie — 401 — Token invalide ou expiré
OK    T-AUTH-04/expire — 401 — Token invalide ou expiré
OK    T-AUTH-04/autre-cle — 401 — Token invalide ou expiré
OK    T-AUTH-04/alg-none — 401 — Token invalide ou expiré
OK    T-AUTH-06 — 401 — Code incorrect ; tentatives en base=1
OK    T-AUTH-07 — codes faux → 401,401,401,401,429 ; bon code → 429 (Trop de codes incorrects. Réessayez dans 15 minutes.) ; reconnexion → 429 ; base [tentatives, bloqué >14 min, code annulé] = 0,1,1
OK    T-BD-TX-02 — 401 × 4, 429 × 6 ; base : 0 / bloqué=1
OK    T-AUTH-09/creation — 200 ; clé 64 hex=true ; durée=24.00 h ; clé en clair stockée en base=false ; lignes appareils du compte=1
OK    T-AUTH-09/reconnexion — 200 — Connexion réussie ; accessToken=true ; jeton_2fa=false
OK    T-AUTH-09/mauvais-mdp — 401 — Email ou mot de passe incorrect
OK    T-AUTH-09/cle-mal-formee — 400 — Appareil de confiance invalide
OK    T-AUTH-10 — avant=200 ; logout=200 ; après=403 (Token invalide ou compte désactivé) ; refresh_token NULL en base=1
===== phase1b-compteur.mjs (2026-11-27T12:04:13+01:00)
OK    T-AUTH-08 — 1er code : 401,401 ; tentatives=2 ; renvoi immédiat=429 (Attendez une minute avant de demander un nouveau code.) ; renvoi à +61 s=200, nouveau code différent=true ; tentatives après renvoi=2 ; nouveau code : 401,401,429
===== phase2-metier.mjs (2026-11-27T12:05:21+01:00)
OK    T-SEC-06/enfant-incomplet — 400 — Prénom requis ; 8 erreur(s)
OK    T-MET-02 — 201 — Demande d'inscription envoyée ; statut=en_attente ; pièces en base=6 ; fichiers ajoutés au stockage privé=6 ; notifications équipe=3
OK    T-MET-03 — 409 — EnfantA1 Fictif a déjà une demande d'inscription en cours ou acceptée ; demandes pour l'enfant=1 ; fichiers restés sur disque=0
OK    T-SEC-06/nir-invalide — 400 — Numéro de sécurité sociale invalide (15 caractères, clé de contrôle comprise) ; fichiers restés=0
OK    T-SEC-08/contenu-falsifie — 400 — « piece-1.pdf » n'est pas un vrai fichier PDF, JPG ou PNG ; fichiers restés=0
OK    T-SEC-08/type-refuse — 400 — Type de fichier non autorisé : text/plain
OK    T-SEC-08/taille — 400 — Fichier trop lourd : 5 Mo maximum par document
OK    T-BD-08 — 400 — Libellé de pièce justificative trop long (255 caractères maximum) ; demandes pour l'enfant A2 avant=0, après=0 (statut —) ; pièces rattachées=0 sur 6
OK    T-MET-04 — 200 — Statut mis à jour ; base [statut, traite_par]=accepte, 1 ; notifications parent=1 ; emails captés=1
OK    T-SEC-06/statut-invalide — 400 — Statut invalide (valeurs possibles : en_attente, en_cours, incomplet, accepte, refuse, liste_attente) ; statut en base=accepte
OK    T-MET-05/declaration — 201 — Absence déclarée ; statut=en_attente
OK    T-MET-05/dates-inversees-creation — 400 — La date de fin doit être après la date de début
OK    T-MET-05/dates-inversees-modification — 400 — La date de fin doit être après la date de début ; base [début, fin]=2027-03-10 → 2027-03-11
OK    T-MET-05/validation — 200 — Absence validee ; base=validee, 2 ; notif=1
OK    T-MET-06/creation — 201 — Suivi créé ; base [biberon_nb, redige_par]=1, 5
OK    T-MET-06/doublon-jour — 409 — Un suivi existe déjà pour cet enfant ce jour
OK    T-MET-06/lecture — parent A → 200 (1 suivi) ; parent B → 403 (Accès réservé aux familles dont l'inscription est acceptée)
OK    T-MET-07 — 201 → 409 (Un pointage existe déjà pour cet enfant ce jour) → 200 ; base [lignes, départ]=1, 17:45:00
OK    T-MET-08 — envoi=201 ; lecture admin=200, lien signé présent=true ; lecture parent B=404 (Message non trouvé) ; notif admin=1
OK    T-SEC-01/message-parent-vers-parent — 403 — Destinataire non autorisé ; messages parent A → parent B en base=0
OK    T-SEC-04 — signé=200 (Cache-Control: private, max-age=3600) ; sans signature=403 ; signature modifiée=403 ; exp prolongé=403 ; expiré=403 ; traversée=403
OK    T-SEC-01/idor — GET=404 ; PUT=404 (prénom en base : EnfantB) ; dossier A lu par B=404 ; liste de B=1 enfant(s), tous à B=true
OK    T-SEC-02 — 403,403,403,403,403,403
OK    T-SEC-03 — 403,403,403,403,403,403 ; statut inscription=accepte ; compte parent B présent=1
OK    T-SEC-05 — upload=201 tag=200 ; avant : floue=true, chemin_web générique=true, chemin_original exposé=false, enfants exposés=false, téléchargement=403 ; consentement=200 ; après : floue=false, téléchargement=200 ; IP de preuve enregistrée=1
OK    T-MET-09 — liste=200, 3 notification(s), codes=nouvellesPhotos/statutInscription/absenceValidee ; par B=404 ; par A=200 ; lue en base=1
===== phase2b-bd.mjs (2026-11-27T12:05:27+01:00)
OK    T-MET-10/sans-enfant-accepte — 400 ; 401 ; 200 (supprime) ; lignes restantes [users, enfants, messages, notifications, 2FA]=0,0,0,0,0
OK    T-MET-10/enfant-accepte — 200 (demande) ; base [compte, demande datée]=1, 1 ; notif super admin=1
OK    T-MET-10/compte-equipe — 403 — Accès refusé : permissions insuffisantes
OK    T-BD-07 — 200 — Compte supprimé ; [suivis, émargements] de l'enfant A1 : avant=1, 1, après=1, 1
OK    T-BD-01 — ERROR 1062 (23000) at line 1: Duplicate entry 'super@test.invalid' for key 'users.email' | ERROR 1062 (23000) at line 1: Duplicate entry '1' for key 'consentements_photo.enfant_id' | ERROR 1062 (23000) at line 1: Duplicate entry '1-2027-01-04' …
OK    T-BD-02 — ERROR 1452 (23000) at line 1: Cannot add or update a child row: a foreign key constraint fails (`dp10_test`.`e | DELETE album ok=true ; restants [photos, liens]=0, 0
OK    T-BD-03 — sorties successives : 0, 1, 1
OK    T-BD-06 — modeles 24 | attributs 249 | tables sans modele : schema_migrations ; AUCUN ECART
OK    T-BD-04 — aucune erreur ; tables métier créées=24/24 ; table technique schema_migrations=1
===== phase3-compte.mjs (2026-11-27T12:05:36+01:00)
OK    T-SEC-06/register — 400 (Adresse email invalide) ; 400 (Le mot de passe doit contenir au moins 8 caractères) ; comptes créés=0
OK    T-MET-01 — register=201 (Compte créé. Confirmez votre email sous 24 h, puis un administrateur validera votre accès.) ; email capté=true ; vérification=200 ; connexion avant validation=403 (Votre compte est en attente de validation par l'administrateur) ;…
OK    T-MET-11 — fermeture=200 ; parent /me=403, refresh=403, login=403 (L'espace parents est actuellement fermé. Pour toute question, contactez la crèche.) ; admin login=200 ; public={"espace_parents_ouvert":false,"creation_comptes_ouverte":false} ; réouvertu…
===== phase4-limite.mjs (2026-11-27T12:05:44+01:00)
OK    T-SEC-07 — 401,401,401,401,401,401,401,401,401,401,429,429 ; message 11e=Trop de tentatives. Réessayez dans 15 minutes. ; RateLimit-Limit=10 ; RateLimit-Reset=900 s
===== phase5-entetes.mjs (2026-11-27T12:05:49+01:00)
OK    T-SEC-09 — CSP=default-src 'self';script-src 'self';style-src 'self';img-src 'self' data:;object-src 'none';frame-ancestors 'none';base-uri 'self';font-src 'self' https: data:;form-action 'self';script-src-attr 'none';upgrade-insecure-requests | HSTS=max…
OK    T-SEC-10 — malveillant=403 {"success":false,"message":"Origine non autorisée"} (ACAO=absent) ; autorisé=200 (ACAO=http://localhost:3105, credentials=true)
OK    T-SEC-11 — 400 (Adresse email invalide) ; 401 (Email ou mot de passe incorrect)
===== phase7-correctifs.mjs (2026-11-27T12:06:03+01:00)
OK    T-NR-06/echec-injecte — 500 — Erreur lors de la création de la demande ; demandes A2 0→0 ; pièces 6→6 ; fichiers du stockage 6→6
OK    T-NR-06/nouvel-essai — 201 — Demande d'inscription envoyée ; pièces=6 ; fichiers ajoutés=6
OK    T-NR-06/coherence-disque — références sans fichier=0 ; fichiers sans référence=0 (12 pièces, 12 fichiers)
OK    T-NR-07/nom-fichier-long — 400 — Nom de fichier trop long (255 caractères maximum) ; demandes=0 ; fichiers ajoutés=0
OK    T-NR-08/envois-simultanes — codes=201,409 ; demandes=1 ; fichiers ajoutés=6
OK    T-NR-09/ajout-pieces — 400 — Libellé de pièce justificative trop long (255 caractères maximum) ; 201 ; pièces du dossier=7
OK    T-NR-10/destinataires-interdits — 403 ; 403 ; 403 ; 400 ; messages de A en base=0 ; notifications de B 0→0
OK    T-NR-10/validation — 400 Sujet requis ; 400 Destinataire invalide ; 400 Sujet trop long (255 caractères maximum) ; 400 Message requis ; 400 Identifiant invalide
OK    T-NR-10/communications-legitimes — 201 ; 201 ; 201
OK    T-NR-10/fil-de-discussion — 404 ; 403 ; 404 ; réponses visibles par A=1 ; lecture par B=404
OK    T-NR-10/piece-jointe-refusee — 403 ; fichiers 0→0
OK    T-NR-11/modifications-invalides — 400, 400, 400, 400, 400 ; en base : 2027-03-10→2027-03-11 maladie en_attente → 2027-03-10→2027-03-11 maladie en_attente
OK    T-NR-11/date-inexistante — 400 — Date de début invalide ; 400 — Date de début invalide ; 400 — Date invalide (format AAAA-MM-JJ)
OK    T-NR-11/modification-partielle-valide — 200 ; en base : 2027-03-10→2027-03-12 maladie en_attente
OK    T-NR-11/contrainte-check — ERROR 3819 (HY000) at line 1: Check constraint 'chk_absences_dates' is violated.
OK    T-NR-13/statuts-invalides — 400 — Statut invalide (validee ou refusee) ; 400 ; en base : en_attente/NULL ; notifications absence=0
OK    T-NR-13/transitions-et-droits — 200 ; 409 ; 403 ; 400 ; statut=validee
OK    T-NR-12/refus — 400 — Statut invalide (valeurs possibles : en_attente, en_cours, incomplet, accepte, refuse, liste_attente) ; 400 ; 400 ; 403 ; statut=accepte
OK    T-NR-12/transitions — 200 ; demande 2=créée ; 409 — Cet enfant a déjà une autre demande d'inscription en cours ou acceptée ; 200 ; demandes actives=1
OK    T-NR-14/listes-blanches — actualité [id/auteur/année/titre]=1/1/2026/Actu modifiée ; album [cree_par/titre]=1/Album modifié ; page accueil présente=1 ; suivi [enfant/auteur/biberon_nb/repas]=1/2/0/peu ; document=404
OK    T-NR-03/auteur-supprime — créations=201,201,201,200,201,201 ; DELETE=200 — Compte supprimé ; [suivi, émargement, actualité, menu, album, photo] avant=1,1,1,1,1,1 après=1,1,1,1,1,1 ; auteurs (vide = NULL)=''
OK    T-NR-03/lecture-sans-auteur — 200 (auteur=null) ; 200 ; 200
OK    T-NR-04/historique-conserve — 409 (HISTORIQUE_A_CONSERVER) — Ce compte a un historique (1 message(s), 0 document(s)) qui serait effacé. Désactivez-le plutôt : il ne pourra plus se connecter et l'historique sera conservé. ; messages 1→1 ; désactivation 20…
OK    T-NR-04/auto-desactivation — 400 — Impossible de désactiver votre propre compte ; actif=1
OK    T-NR-05/suppression-parent — 200 — Compte supprimé ; restants=0,0,0,0
OK    T-NR-15/codes-http — 401/JETON_INVALIDE ; 401/JETON_INVALIDE ; 403/— ; 401/— ; 200 ; 200
OK    T-NR-16/code-expire — 400 — Ce code a expiré. Demandez un nouveau code.
OK    T-NR-17/json-mal-forme — 400 ; application/json; charset=utf-8 ; {"success":false,"message":"Corps de requête JSON invalide"}
OK    T-NR-17/route-inconnue — 404 ; application/json; charset=utf-8 ; CSP=default-src 'self';script-src 'self';sty… ; Permissions-Policy=camera=(), microphone=(), geolocation=() ; {"success":false,"message":"Route introuvable"}
===== phase6-navigateur.mjs (2026-11-27T12:06:20+01:00)
OK    T-FE-03 — / 375px : écart 0 px ; / 768px : écart 0 px ; / 1440px : écart -15 px ; /presentation 375px : écart 0 px ; /presentation 768px : écart 0 px ; /presentation 1440px : écart -15 px ; /connexion 375px : écart 0 px ; /connexion 768px : écart 0 px ; …
OK    T-FE-04 — boutons=FR/EN ; avant lang=fr, titre « Un lieu de vie joyeux
OK    T-FE-05 — avant=light ; bouton « Passer en mode sombre » ; après=dark, fond=rgb(22, 24, 27), mémorisé=dark ; autre page=dark
OK    T-FE-02 — 4 message(s) : Prénom requis | Nom requis | Email invalide | Le mot de passe ne respecte pas les critères ; requêtes register envoyées=0
OK    T-PWA-01 — Les Coccinelles — Crèche à Puilboreau / Coccinelles ; start_url=/ ; display=standalone ; icônes=/icons/icon-192.png 192x192 (any), /icons/icon-512.png 512x512 (any), /icons/icon-maskable-512.png 512x512 (maskable)
OK    T-PWA-02 — actif=true ; script=http://localhost:3105/service-worker.js ; scope=http://localhost:3105/ ; caches={"workbox-precache-v2-http://localhost:3105/":7,"coccinelles-fichiers-publics":5}
OK    T-PWA-03 — / : 1479 caractères, page d'erreur=false ; /presentation : 5199 caractères, page d'erreur=false ; /horaires : 1703 caractères, page d'erreur=false ; API hors ligne → échec réseau : Failed to fetch
OK    T-PWA-04 — appels API pendant la visite=116 ; entrées en cache=12 ; entrées privées=0 ; exemples : /index.html?__WB_REVISION__=6ccfce84415356ce804a0d0a59b98ac8, /static/css/main.e0952939.css, /static/js/337.f449a373.chunk.js
===== phase8-complements.mjs (2026-11-27T12:07:36+01:00)
OK    T-FE-01 — code retour : 0 ; Compiled successfully ; fichiers .map=0
OK    T-SEC-12 — backend : 3 (critical 0, high 0, moderate 3, low 0) ; frontend : 5 (critical 0, high 0, moderate 5, low 0)
OK    T-BD-05 — 11.4.13-MariaDB-ubu2404 : code 0, 24 tables métier, 249 colonnes, 32 FK, erreurs 0 ; 10.11.19-MariaDB-ubu2204 : code 0, 24 tables métier, 249 colonnes, 32 FK, erreurs 0
OK    T-NR-01/mysql-8-0 — 8.0.46 : schema.sql code 0, 24 tables métier, 249 colonnes, 32 FK, 2 CHECK, 70 index, utf8mb4_unicode_ci ; alwaysdata code 0, 24 tables ; relance code 0
OK    T-NR-01/mariadb-11-4 — 11.4.13-MariaDB-ubu2404 : schema.sql code 0, 24 tables métier, 249 colonnes, 32 FK, 2 CHECK, 70 index, utf8mb4_unicode_ci ; alwaysdata code 0, 24 tables ; relance code 0
OK    T-NR-01/mariadb-10-11 — 10.11.19-MariaDB-ubu2204 : schema.sql code 0, 24 tables métier, 249 colonnes, 32 FK, 2 CHECK, 70 index, utf8mb4_unicode_ci ; alwaysdata code 0, 24 tables ; relance code 0
OK    T-NR-02/mysql-8-0 — refusSansBase=oui ; application=oui ; relanceSansEffet=oui ; reprise=oui ; arretNonIdempotente=oui ; arretFichierModifie=oui ; collation=oui ; donneesConservees=oui ; check=oui ; structureIdentique=oui
OK    T-NR-02/mariadb-11-4 — refusSansBase=oui ; application=oui ; relanceSansEffet=oui ; reprise=oui ; arretNonIdempotente=oui ; arretFichierModifie=oui ; collation=oui ; donneesConservees=oui ; check=oui ; structureIdentique=oui
===== phase9-zap.mjs (2026-11-27T12:09:38+01:00)
OK    T-SEC-14/site — High=0 ; Medium=2 ; Low=2 ; Info=3 ; 10055 CSP: style-src unsafe-inline (Medium) | 90003 Sub Resource Integrity Attribute Missing (Medium) | 90004 Cross-Origin-Embedder-Policy Header Missing or Invalid (Low) | 90004 Cross-Origin-Opener-Po…
OK    T-SEC-14/api — High=0 ; Medium=0 ; Low=0 ; Info=2 ; 10049 Non-Storable Content (Informational) | 10049 Storable and Cacheable Content (Informational)
===== phase10-image.mjs (2026-11-27T12:11:02+01:00)
OK    T-NR-18/dockerignore — .env dans backend/=true ; éléments interdits dans /app=aucun ; versions [nodemailer sharp node]=10.6.1 0.35.5 v20.20.2
```

## 8. Compilation de production

`journaux/build-production.log` (extrait) :

```text
Compiled successfully.
File sizes after gzip:
  281 kB     build\static\js\main.00877d48.js
  128.14 kB  build\static\js\612.d9fe4ccb.chunk.js
  46.32 kB   build\static\js\52.2b457289.chunk.js
  35.62 kB   build\static\css\main.e0952939.css
  33.4 kB    build\static\js\337.f449a373.chunk.js
  11.71 kB   build\static\js\82.524eccbf.chunk.js
code retour : 0
```

## 9. Audit des dépendances

```text
backend       avant : {"info":0,"low":0,"moderate":7,"high":3,"critical":1,"total":11}
              après : {"info":0,"low":0,"moderate":3,"high":0,"critical":0,"total":3}
frontend-web  avant : {"info":0,"low":0,"moderate":6,"high":3,"critical":0,"total":9}
              après : {"info":0,"low":0,"moderate":5,"high":0,"critical":0,"total":5}
```

## 10. Scan ZAP passif local

```text
[site] WARN-NEW: Storable and Cacheable Content [10049] x 6 
[site] WARN-NEW: CSP: style-src unsafe-inline [10055] x 3 
[site] WARN-NEW: Modern Web Application [10109] x 3 
[site] WARN-NEW: Sub Resource Integrity Attribute Missing [90003] x 3 
[site] WARN-NEW: Cross-Origin-Embedder-Policy Header Missing or Invalid [90004] x 6 
[site] FAIL-NEW: 0	FAIL-INPROG: 0	WARN-NEW: 5	WARN-INPROG: 0	INFO: 0	IGNORE: 0	PASS: 63
[api] WARN-NEW: Non-Storable Content [10049] x 6 
[api] FAIL-NEW: 0	FAIL-INPROG: 0	WARN-NEW: 1	WARN-INPROG: 0	INFO: 0	IGNORE: 0	PASS: 67
```

## 11. Image Docker du backend (`.dockerignore`)

```text
image sha256:de0c3bae0471…
.env présent dans backend/ : true
contenu de /app :
.
..
.dockerignore
.gitignore
Dockerfile
assets
creer_admin.js
node_modules
package-lock.json
package.json
scripts
seeds.js
server.js
src
versions : 10.6.1 0.35.5 v20.20.2

```

## 12. Captures d'écran (Chrome sans interface, build de production)

Dossier `captures/`, produites par `phase6-navigateur.mjs` lors du passage final :

- `captures/espace-parent-fictif-profil.png`
- `captures/formulaire-creer-compte-erreurs.png`
- `captures/hors-ligne-horaires.png`
- `captures/langue-anglais-accueil.png`
- `captures/responsive-accueil-mobile-375px.png`
- `captures/responsive-accueil-ordinateur-1440px.png`
- `captures/responsive-accueil-tablette-768px.png`
- `captures/responsive-connexion-mobile-375px.png`
- `captures/responsive-connexion-ordinateur-1440px.png`
- `captures/responsive-connexion-tablette-768px.png`
- `captures/responsive-presentation-mobile-375px.png`
- `captures/responsive-presentation-ordinateur-1440px.png`
- `captures/responsive-presentation-tablette-768px.png`
- `captures/theme-sombre-accueil.png`

## 13. Scripts fournis

Dossier `scripts/` : `env.sh` (environnement isolé), `campagne.sh`, `final.sh`,
`phase*.mjs` (tests), `test-sql.sh`, `test-migrations.sh`, `serveur-zap.mjs`, `resume.mjs`
(synthèse), `reproduction.mjs` (reproduction avant correction). Le fichier `mdp.txt` (mot de
passe fictif) et les secrets JWT aléatoires ne sont **pas** fournis.

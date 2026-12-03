# Rapport d'anomalies — Les Coccinelles

**Commit analysé :** `e67fb63` · **Date :** 26/11/2026 · **Campagne :** DP-07 (environnement local isolé)

> **Aucune anomalie n'a été corrigée pendant cette phase.** Le code source n'a pas été modifié.
> Chaque anomalie « ouverte » a été **reproduite par un test exécuté**, sauf mention contraire.
> Les deux anomalies historiques (AN-09, AN-10) sont corrigées, et leur non-régression a été
> vérifiée par un test (AN-09) ou par un test documenté antérieurement (AN-10).

**Échelle de gravité :**
- 🔴 **Critique** : perte de données ou installation impossible ;
- 🟠 **Majeure** : contournement d'une règle d'accès ou incohérence de données ;
- 🟡 **Moyenne** : validation manquante ou risque indirect ;
- ⚪ **Mineure** : écart de convention.

## Tableau de synthèse

| ID | Titre | Gravité | Test | Statut |
|---|---|---|---|---|
| AN-01 | `schema.sql` / `schema.alwaysdata.sql` : erreur SQL dans la table `notifications` | 🔴 Critique | T-BD-04, T-BD-05 | Ouverte |
| AN-02 | Supprimer un compte de l'équipe efface les données des familles (cascade) | 🔴 Critique | T-BD-07 | Ouverte |
| AN-03 | Inscription partiellement enregistrée, avec des références vers des fichiers supprimés | 🟠 Majeure | T-BD-08 | Ouverte |
| AN-04 | Un parent peut envoyer un message à un autre parent | 🟠 Majeure | T-SEC-01 | Ouverte |
| AN-05 | Modification d'une absence sans validation (dates inversées acceptées) | 🟡 Moyenne | T-MET-05 | Ouverte |
| AN-06 | Statut d'inscription non validé : erreur 500 au lieu de 400 | 🟡 Moyenne | T-SEC-06 | Ouverte |
| AN-07 | Dépendances de production avec vulnérabilités connues | 🟡 Moyenne | T-SEC-12 | Ouverte |
| AN-08 | Statut de validation d'une absence non contrôlé | 🟡 Moyenne | — (lecture du code) | **À confirmer** |
| AN-09 | *Historique* — compteur d'erreurs 2FA remis à zéro à chaque nouveau code | 🔴 (à l'époque) | T-AUTH-08 | **Corrigée** (`c4cd879`), non-régression OK |
| AN-10 | *Historique* — affectation de masse sur la fiche enfant | 🔴 (à l'époque) | DP-03 § 2.3 | **Corrigée** (`e67fb63`), non-régression OK (test antérieur) |
| AN-11 | Jeton invalide ou expiré : HTTP 403 au lieu de 401 | ⚪ Mineure | T-AUTH-04 | Choix de conception, à documenter |

---

## AN-01 🔴 Erreur SQL dans la définition de la table `notifications`

| | |
|---|---|
| **Description** | Les colonnes `code` et `params` sont placées **à l'intérieur** de la liste `ENUM(` de la colonne `type`. Le script ne s'exécute plus sur une base neuve. |
| **Gravité** | Critique : impossible d'installer l'application sur un nouveau poste, de recréer la base Docker sur un volume vide ou de restaurer la production depuis le script. |
| **Étapes de reproduction** | 1. Démarrer un MySQL 8.0 vide (conteneur jetable). 2. `mysql -uroot < database/schema.sql`. 3. Compter les tables de `coccinelles_db`. |
| **Résultat attendu** | 24 tables, aucune erreur. |
| **Résultat observé** | `ERROR 1064 (42000) at line 271: You have an error in your SQL syntax` ; **11 tables sur 24** (T-BD-04, 26/11/2026 22:02). Même résultat sur MariaDB 10.11 avec `schema.alwaysdata.sql` (T-BD-05, repris de DP-06). |
| **Cause identifiée** | Insertion mal placée des deux colonnes lors du commit `eed83f8` (29/10/2026), le même qui ajoute la migration 004. La migration est correcte, mais sa reprise dans le schéma complet est fautive. |
| **Fichiers concernés** | `database/schema.sql`, lignes 276-279 ; `database/schema.alwaysdata.sql` (même bloc) ; copie dans `coccinelles-docs/01-BASE-DE-DONNEES.md`, lignes 427-428. |
| **Correctif proposé** | Déplacer `code VARCHAR(60), params JSON,` après `) DEFAULT 'info',`, puis rejouer le script dans un conteneur jetable. Ajouter ce chargement à l'intégration continue (voir `AUTOMATISATION-FUTURE.md`). |
| **Statut** | Ouverte. Les bases existantes (Docker local, AlwaysData) ne sont pas touchées, car elles ont été créées avant ce commit. |
| **Non-régression** | Non applicable (non corrigée). |

## AN-02 🔴 Supprimer un compte de l'équipe efface les données des familles

| | |
|---|---|
| **Description** | Les clés `suivi_quotidien.redige_par`, `emargements.signe_par`, `actualites.auteur_id`, `menus.redige_par`, `galerie_albums.cree_par` et `galerie_photos.cree_par` sont en `ON DELETE CASCADE`. |
| **Gravité** | Critique : perte silencieuse de données des enfants (journal du jour, présences). |
| **Étapes de reproduction** | 1. Le compte admin2 rédige le suivi et l'émargement de l'enfant A1. 2. Le super admin appelle `DELETE /api/users/5`. 3. Compter les suivis et émargements de l'enfant A1. |
| **Résultat attendu** | Compte supprimé ; suivi et émargement de l'enfant **conservés**. |
| **Résultat observé** | HTTP 200 « Compte supprimé » ; suivis et émargements de l'enfant A1 : **1, 1 → 0, 0** (T-BD-07, 26/11/2026 22:02). |
| **Cause identifiée** | Règles `ON DELETE CASCADE` sur des colonnes d'auteur (schéma SQL), combinées avec `user.destroy()` pour un compte qui n'est pas un parent (`backend/src/controllers/userController.js`, ligne 217). |
| **Fichiers concernés** | `database/schema.sql`, lignes 139, 157, 236, 264, 306, 321 ; `userController.js`, lignes 203-222. |
| **Correctif proposé** | Rendre ces colonnes nullables avec `ON DELETE SET NULL` (migration 011), ou utiliser `RESTRICT` et **désactiver** les comptes de l'équipe (`actif = 0`) au lieu de les supprimer. |
| **Statut** | Ouverte. |
| **Non-régression** | Non applicable. |

## AN-03 🟠 Inscription partiellement enregistrée

| | |
|---|---|
| **Description** | `Inscription.create` puis `InscriptionDocument.create` (×6) ne sont pas dans une transaction. Si une pièce échoue, la demande reste en base ; le bloc `catch` supprime les fichiers du disque, mais pas les lignes déjà créées. |
| **Gravité** | Majeure : demande incomplète visible par l'équipe et pièces « fantômes » ; le parent est bloqué, car la demande compte comme active (T-MET-03). |
| **Étapes de reproduction** | Envoyer `POST /api/inscriptions` avec 6 PDF fictifs, dont un libellé de 300 caractères (colonne `label VARCHAR(255)`, aucune règle de validation sur `labels`). |
| **Résultat attendu** | Refus (400) et **aucune** demande enregistrée. |
| **Résultat observé** | HTTP **500** ; 1 demande `en_attente` créée ; **5 pièces sur 6** en base, et ces 5 lignes pointent vers des fichiers **supprimés du disque** (vérifié par comparaison des chemins en base et du stockage privé) (T-BD-08, 26/11/2026 22:01). |
| **Cause identifiée** | Absence de transaction ; absence de validation de la longueur des `labels` ; suppression des fichiers dans le `catch` sans annulation en base. |
| **Fichiers concernés** | `backend/src/controllers/inscriptionController.js`, lignes 141-157 et 172-177 ; `backend/src/validators/inscription.validator.js` (pas de règle `labels`). |
| **Correctif proposé** | `sequelize.transaction()` englobant la création de la demande et des pièces (l'option `transaction` est passée à chaque `create`) ; règle `body('labels.*').isLength({ max: 255 })`. |
| **Statut** | Ouverte. |
| **Non-régression** | Non applicable. |

## AN-04 🟠 Un parent peut envoyer un message à un autre parent

| | |
|---|---|
| **Description** | `POST /api/messages` accepte n'importe quel `destinataire_id`. Côté interface, un parent ne voit que l'équipe (`GET /api/users/admins`), mais l'API ne le vérifie pas. |
| **Gravité** | Majeure : un parent peut contacter une autre famille, ce qui crée en plus une notification portant son nom chez le destinataire. Les identifiants sont des entiers séquentiels, donc faciles à deviner. |
| **Étapes de reproduction** | Parent A : `POST /api/messages {destinataire_id: <id du parent B>, sujet, contenu}`. |
| **Résultat attendu** | Refus (403 ou 400) : un parent n'écrit qu'à l'équipe de la crèche. |
| **Résultat observé** | HTTP **201** « Message envoyé » ; 1 message parent A → parent B en base (T-SEC-01, 26/11/2026 22:01). |
| **Cause identifiée** | Aucun contrôle du rôle du destinataire dans `envoyer`. Le champ `parent_id` (fil de discussion) n'est pas contrôlé non plus ; ce second point a été **observé par lecture du code**, sans test. |
| **Fichier concerné** | `backend/src/controllers/messageController.js`, lignes 28-53 ; `backend/src/routes/message.routes.js`, ligne 10 (aucun validateur). |
| **Correctif proposé** | Si l'expéditeur est un parent, vérifier que le destinataire est un compte `admin` ou `super_admin` actif (sinon 403), et valider `destinataire_id`, `sujet` et `contenu` avec express-validator. |
| **Statut** | Ouverte. |
| **Non-régression** | Non applicable. |

## AN-05 🟡 Modification d'une absence sans validation

| | |
|---|---|
| **Description** | Les règles `reglesAbsence` (date de fin ≥ date de début, motif) ne s'appliquent qu'à la création. |
| **Étapes de reproduction** | `PUT /api/absences/:id {date_debut: "2027-03-11", date_fin: "2027-03-10"}` sur une absence en attente. |
| **Résultat attendu** | 400, comme à la création. |
| **Résultat observé** | HTTP **200** « Absence mise à jour » ; en base : 2027-03-11 → 2027-03-10 (T-MET-05, 26/11/2026 22:01). La création, elle, renvoie bien 400. |
| **Cause identifiée** | Route sans validateur. |
| **Fichiers concernés** | `backend/src/routes/absence.routes.js`, ligne 45 ; `backend/src/controllers/absenceController.js`, lignes 79-88. |
| **Correctif proposé** | Ajouter `reglesAbsence` (en champs facultatifs) et `validerDonnees` sur la route PUT ; ajouter une contrainte `CHECK (date_fin >= date_debut)` en base. |
| **Statut** | Ouverte. |

## AN-06 🟡 Statut d'inscription non validé : erreur 500

| | |
|---|---|
| **Description** | `PATCH /api/inscriptions/:id/statut` transmet `statut` sans le vérifier. Le modèle Sequelize accepte la valeur ; seul le mode strict de MySQL la refuse. |
| **Étapes de reproduction** | Super admin : `PATCH /api/inscriptions/1/statut {statut: "nimporte_quoi"}`. |
| **Résultat attendu** | 400 avec un message clair. |
| **Résultat observé** | HTTP **500** « Erreur lors du changement de statut » ; le statut est resté `accepte` (T-SEC-06, 26/11/2026 22:01). Le même constat avait été fait au niveau du modèle dans DP-03 (§ 1.5). |
| **Cause identifiée** | Pas de règle `isIn` sur la route ; un `ENUM` Sequelize n'est pas vérifié par `validate()`. |
| **Fichiers concernés** | `backend/src/routes/inscription.routes.js`, ligne 42 ; `inscriptionController.js`, lignes 236-246. |
| **Correctif proposé** | `body('statut').isIn([...6 statuts])` + `validerDonnees`. |
| **Statut** | Ouverte. Aucune donnée corrompue, puisque la base refuse la valeur, mais la réponse est inadaptée. |

## AN-07 🟡 Dépendances de production vulnérables

| | |
|---|---|
| **Description** | `npm audit --omit=dev` (lecture seule, 26/11/2026) : **backend** 11 vulnérabilités (1 critical `proxy-addr`, 3 high `body-parser`, `nodemailer`, `sharp`, 7 moderate) ; **frontend** 9 (3 high `axios`, `follow-redirects`, `form-data`, 6 moderate). |
| **Résultat attendu** | Aucune vulnérabilité high ou critical. |
| **Résultat observé** | Voir ci-dessus (T-SEC-12). Rapports complets : `journaux/npm-audit-*.json`. |
| **Cause identifiée** | Versions non mises à jour. Attention : pour `sequelize` et `uuid`, `npm audit fix --force` propose `sequelize@3.30.0`, une **régression majeure** déjà rencontrée sur ce projet, à ne pas appliquer. |
| **Correctif proposé** | `npm audit fix` **sans** `--force`, puis mise à jour ciblée des paquets directs (`nodemailer`, `sharp`, `axios`, `morgan`, `mysql2`, `react-router-dom`), avec relance de la campagne de non-régression. |
| **Statut** | Ouverte. L'exploitabilité réelle de chaque alerte dans ce projet n'a pas été évaluée. |

## AN-08 🟡 Statut de validation d'une absence non contrôlé — *à confirmer*

| | |
|---|---|
| **Description** | `PATCH /api/absences/:id/valider` enregistre `req.body.statut` sans liste de valeurs (`absenceController.js`, lignes 90-96). |
| **Statut** | **Constat issu de la lecture du code, non testé** dans cette campagne. Comportement probable, par analogie avec AN-06 : erreur 500 sur une valeur inconnue. À confirmer par un test avant tout correctif. |

## AN-09 Historique — Compteur d'erreurs 2FA remis à zéro (corrigée)

| | |
|---|---|
| **Description d'origine** | Avant le 12/11/2026, chaque nouveau code (1 par minute) remettait `tentatives` à 0. On pouvait donc essayer des codes sans jamais être bloqué. |
| **Gravité à l'époque** | Critique (force brute du second facteur). |
| **Cause** | `creerCode` faisait un `upsert` avec `tentatives: 0` et `bloque_jusqu: null` (`backend/src/services/deuxFacteurs.service.js`). |
| **Correctif historique** | Commit `c4cd879` (12/11/2026) : le nouveau code ne met à jour que l'empreinte, l'expiration et la date d'envoi ; le compteur appartient au **compte**. |
| **Statut** | Corrigée. |
| **Non-régression (vérifiée)** | **T-AUTH-08 OK** (26/11/2026 21:58) : 2 erreurs → renvoi à +61 s → compteur toujours à 2 → la 3ᵉ erreur sur le nouveau code (5ᵉ au total) donne **429**. Complété par T-AUTH-07 (blocage) et T-BD-09 (10 essais simultanés : exactement 4 × 401 puis 6 × 429). |

## AN-10 Historique — Affectation de masse sur la fiche enfant (corrigée)

| | |
|---|---|
| **Description d'origine** | `Enfant.create({ ...req.body })` et `enfant.update(req.body)` acceptaient `user_id`, `photo` et `actif`. |
| **Correctif historique** | Commit `e67fb63` : liste blanche `CHAMPS_MODIFIABLES` (`enfantController.js`, lignes 5-11). |
| **Statut** | Corrigée. |
| **Non-régression** | Test manuel **antérieur** (DP-03, § 2.3, 26/11/2026) : champs imposés ignorés. Ce test n'a **pas** été réexécuté dans cette campagne. T-SEC-01 confirme en complément qu'un `PUT` sur l'enfant d'une autre famille renvoie 404 et ne modifie rien. |

## AN-11 ⚪ Jeton invalide : HTTP 403 au lieu de 401

| | |
|---|---|
| **Constat** | Un jeton falsifié, expiré, signé par une autre clé ou en `alg=none` est **refusé** (aucun accès), mais avec le code 403 « Token invalide ou expiré » (T-AUTH-04). |
| **Analyse** | Choix volontaire : l'intercepteur Axios renouvelle la session sur un 403 (`frontend-web/src/services/api.js`, ligne 68). Selon la RFC 9110, 401 serait plus juste pour une authentification invalide. |
| **Proposition** | Documenter la convention ; si elle évolue, modifier ensemble `auth.middleware.js` (lignes 44-49) et l'intercepteur. |

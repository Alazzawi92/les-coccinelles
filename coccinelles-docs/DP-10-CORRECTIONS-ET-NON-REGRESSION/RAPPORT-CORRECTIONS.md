# Rapport de corrections — Les Coccinelles (DP-10)

**Branche :** `fix/stabilisation-securite-cda`, créée depuis `main` au commit `e67fb63`
**Période :** 27/11/2026 · **Campagne de référence :** DP-07 du 26/11/2026 (`DP-07-TESTS/RAPPORT-ANOMALIES.md`, conservé tel quel)
**Environnement de test :** local isolé « dp10 » (conteneurs jetables, données fictives, Mailpit), détaillé dans `TESTS-NON-REGRESSION.md`

> Une anomalie n'est déclarée **corrigée** qu'après un test exécuté sur la version finale du code
> (campagne du 27/11/2026). Les extraits « avant » proviennent de `git show e67fb63:<fichier>` ;
> les extraits « après » de la branche de correction (numéros de ligne de la version finale).

## Synthèse

| ID | Titre | Gravité | Statut final | Tests de validation |
|---|---|---|---|---|
| AN-01 | Erreur SQL dans `notifications` (installation impossible) | 🔴 Critique | **Corrigée** | T-BD-04, T-BD-05, T-NR-01 |
| AN-02 | Suppression d'un compte de l'équipe = perte des données des familles | 🔴 Critique | **Corrigée** | T-BD-07, T-NR-02, T-NR-03, T-NR-04, T-NR-05 |
| AN-03 | Inscription partiellement enregistrée | 🟠 Majeure | **Corrigée** | T-BD-08, T-NR-06 à T-NR-09 |
| AN-04 | Communication entre parents (et fil de discussion d'une autre famille) | 🟠 Majeure | **Corrigée** | T-SEC-01, T-MET-08, T-NR-10 |
| AN-05 | Modification d'une absence sans validation | 🟡 Moyenne | **Corrigée** | T-MET-05, T-NR-11 |
| AN-06 | Statut d'inscription non validé (500) | 🟡 Moyenne | **Corrigée** | T-SEC-06, T-NR-12 |
| AN-07 | Dépendances vulnérables | 🟡 Moyenne | **Corrigée** : 0 high / critical. Une alerte *high* React Router, publiée après le 27/11, a été résolue le 02/12 par le passage à React Router 7 (`AUDIT-SECURITE-AVANT-APRES.md` § 6) | T-SEC-12, T-NR-19 |
| AN-08 | Statut de validation d'une absence non contrôlé | 🟡 Moyenne | **Confirmée puis corrigée** | Reproduction avant correction, T-NR-13 |
| AN-09 | *Historique* — compteur 2FA | — | Non-régression **OK** (mécanisme non modifié) | T-AUTH-05 à 09, T-BD-09, T-NR-16 |
| AN-10 | *Historique* — affectation de masse | — | Non-régression **OK** ; principe étendu à 5 autres contrôleurs | T-SEC-01, T-NR-14 |
| AN-11 | Jeton invalide : 403 au lieu de 401 | ⚪ Mineure | **Corrigée** (backend + intercepteur) | T-AUTH-04, T-NR-15 |
| AN-12 | *Nouvelle* — date inexistante (30 février) : erreur 500 | 🟡 Moyenne | **Corrigée** | T-NR-11 / date-inexistante |
| AN-13 | *Nouvelle* — fichiers refusés encore présents à la réception du refus | ⚪ Mineure | **Corrigée** | T-SEC-06 / nir-invalide, T-SEC-08 / contenu-falsifie |
| AN-14 | *Nouvelle* — pages d'erreur HTML d'Express (404, JSON mal formé) | ⚪ Mineure | **Corrigée** | T-NR-17 |

AN-12 à AN-14 ont été **découvertes pendant cette campagne** (voir § 12 à 14).

---

## AN-01 — Erreur de syntaxe dans les schémas SQL

| | |
|---|---|
| **Description initiale** | `database/schema.sql` et `schema.alwaysdata.sql` s'arrêtaient sur `ERROR 1064 at line 271` : 11 tables créées sur 24 (T-BD-04, T-BD-05) |
| **Gravité** | 🔴 Critique : aucune installation neuve possible (nouveau poste, volume Docker vide, plan de reprise) |
| **Cause technique** | Commit `eed83f8` : en reportant la migration 004 dans le schéma complet, les colonnes `code` et `params` ont été collées **à l'intérieur** de la liste `ENUM(` de `notifications.type` |
| **Fichiers** | `database/schema.sql`, `database/schema.alwaysdata.sql` |

**Avant** (`e67fb63`, `schema.sql` l. 276-279) :

```sql
  type        ENUM(
  code           VARCHAR(60),                             -- Clé de traduction (notifications.<code>)
  params         JSON,                                    -- Valeurs du texte traduit
                'info',                                   -- Information générale
```

**Après** (`schema.sql` l. 280-289) :

```sql
  type        ENUM(
                'info',                                   -- Information générale
                …
                'alerte'                                  -- Alerte importante
              ) DEFAULT 'info',
  code        VARCHAR(60),                                -- Clé de traduction (notifications.<code>), migration 004
  params      JSON,                                       -- Valeurs du texte traduit, migration 004
```

**Corrections associées dans les deux schémas** : les 6 valeurs ENUM sont conservées ; colonnes
placées dans l'ordre de la migration 004 (`AFTER type`, puis `AFTER code`) ; collation explicite
sur chaque table (§ AN-02 et constat A3) ; `INSERT IGNORE` sur les pages CMS (script relançable,
constat A8) ; en-tête corrigé (« 20 tables » → 24 + 1 technique) et numérotation des tables
1 à 24 ; table technique `schema_migrations`. `schema.alwaysdata.sql` est **régénéré** à partir de
`schema.sql` (seul l'en-tête diffère, vérifié par `diff`).

**Justification** : réparation minimale de la syntaxe, sans toucher aux migrations historiques
(004 était correcte). Cohérence vérifiée avec la migration 004 (ordre des colonnes) et avec les
modèles Sequelize (T-BD-06 : 24 modèles, 249 attributs, aucun écart).

**Résultats** : T-BD-04 OK (MySQL 8.0.46 : 24 tables métier + `schema_migrations`, aucune
erreur) ; T-BD-05 OK (MariaDB 11.4.13 et 10.11.19) ; T-NR-01 OK sur les 3 moteurs (249 colonnes,
32 FK, 2 CHECK, 70 index, une seule collation, 2ᵉ exécution sans erreur).

**Statut : corrigée.**

---

## AN-02 — Perte de données lors de la suppression d'un compte de l'équipe

| | |
|---|---|
| **Description initiale** | `DELETE /api/users/5` (auxiliaire) supprimait en cascade le suivi et l'émargement de l'enfant A1 : 1, 1 → 0, 0 (T-BD-07) |
| **Gravité** | 🔴 Critique : perte silencieuse du journal des enfants et des présences (base de facturation) |
| **Cause technique** | 6 clés étrangères d'**auteur** en `ON DELETE CASCADE` (`suivi_quotidien.redige_par`, `emargements.signe_par`, `actualites.auteur_id`, `menus.redige_par`, `galerie_albums.cree_par`, `galerie_photos.cree_par`), combinées avec `user.destroy()` pour tout compte non parent |
| **Fichiers** | `database/migrations/011_integrite_donnees_equipe.sql` (nouveau), `schema.sql`, `schema.alwaysdata.sql`, 6 modèles Sequelize, `backend/src/controllers/userController.js` |

**Analyse des 20 clés vers `users`** : 10 relations de *propriété* (données du compte : enfants,
inscriptions, absences, documents, messages ×2, notifications, consentements, 2FA, appareils)
restent en `CASCADE` (effacement RGPD des parents) ; 4 relations d'auteur étaient déjà en
`SET NULL` ; les 6 relations d'auteur en `CASCADE` passent en `SET NULL`. Tableau complet :
`MIGRATIONS-ET-INTEGRITE.md`, § 3.

**Avant** (`userController.js` l. 215-217) :

```javascript
    // Parent : toutes ses données ET ses fichiers (RGPD) ; équipe : le compte seul
    if (user.role === 'parent') await supprimerCompteEtDonnees(user);
    else await user.destroy();
```

**Après** (`userController.js` l. 209-247, extrait) :

```javascript
const historiqueEquipe = async (userId) => {
  const [messages, documents] = await Promise.all([
    Message.count({ where: { [Op.or]: [{ expediteur_id: userId }, { destinataire_id: userId }] } }),
    Document.count({ where: { user_id: userId } })
  ]);
  return { messages, documents };
};
…
    // Compte de l'équipe : jamais de perte silencieuse de l'historique
    const historique = await historiqueEquipe(user.id);
    if (historique.messages > 0 || historique.documents > 0) {
      return res.status(409).json({ success: false, code: 'HISTORIQUE_A_CONSERVER', message: `… Désactivez-le plutôt …`, data: historique });
    }
    await user.destroy(); // Contenus rédigés conservés (auteur remis à NULL par la base)
```

**Schéma (après)** : `redige_par INT NULL` + `CONSTRAINT fk_suivi_redige_par FOREIGN KEY (redige_par) REFERENCES users(id) ON DELETE SET NULL` (et de même pour les 5 autres).
**Modèles** : `allowNull: true` sur les 6 attributs.
**Compléments** : un super admin ne peut plus désactiver son propre compte (`toggleActif`) ;
le test `req.user.role === 'admin'`, impossible à atteindre (route réservée au super admin,
constat A5), est retiré.

**Justification** : `SET NULL` garde la donnée métier et laisse possible la suppression d'un
compte sans historique (invitation erronée) ; `RESTRICT` aurait bloqué toute suppression. Les
messages et documents ne peuvent pas passer en `SET NULL` sans casser l'effacement RGPD des
parents (`expediteur_id` / `destinataire_id` sont obligatoires) : l'API refuse donc la suppression
d'un compte de l'équipe qui en possède et oriente vers la **désactivation**, conformément à la
règle n° 5 de `01-BASE-DE-DONNEES.md` (« désactivation plutôt que suppression quand l'historique
compte »).

**Résultats** : T-BD-07 OK (suivis, émargements : 1, 1 → 1, 1) ; T-NR-03 OK (6 contenus de
l'auteur supprimé conservés, auteur `NULL`, lectures sans erreur) ; T-NR-04 OK (409, messages
conservés, désactivation effective : jeton 401, connexion refusée) ; T-NR-05 OK (suppression
RGPD d'un parent toujours complète) ; T-NR-02 OK (migration de bases existantes MySQL et MariaDB).

**Statut : corrigée.**

---

## AN-03 — Inscription partiellement enregistrée

| | |
|---|---|
| **Description initiale** | Libellé de 300 caractères sur la 6ᵉ pièce : HTTP 500, demande créée avec 5 pièces sur 6 pointant vers des fichiers supprimés (T-BD-08) |
| **Gravité** | 🟠 Majeure |
| **Cause technique** | `Inscription.create` puis 6 `InscriptionDocument.create` en `Promise.all`, **sans transaction** ; aucune règle sur `labels` (colonne `VARCHAR(255)`) ; le `catch` supprimait les fichiers mais pas les lignes |
| **Fichiers** | `backend/src/controllers/inscriptionController.js`, `backend/src/validators/inscription.validator.js`, `backend/src/routes/inscription.routes.js`, `backend/src/utils/fichiersRecus.js` (nouveau) |

**Avant** (`inscriptionController.js` l. 141-157) :

```javascript
    const inscription = await Inscription.create({ enfant_id, user_id: req.user.id, … });
    await Promise.all(fichiers.map((f, i) => InscriptionDocument.create({
      inscription_id: inscription.id, label: labelsEnvoyes[i] || f.originalname, …
    })));
```

**Après** (`inscriptionController.js` l. 129-178, extrait) :

```javascript
    const { inscription, enfant } = await sequelize.transaction(async (t) => {
      const enfant = await Enfant.findOne({
        where: { id: req.body.enfant_id, user_id: req.user.id },
        transaction: t,
        lock: t.LOCK.UPDATE          // Deux envois simultanés pour le même enfant passent l'un après l'autre
      });
      if (!enfant) throw new RefusMetier(404, 'Enfant non trouvé');
      …
      const demandeActive = await Inscription.findOne({ where: { enfant_id: enfant.id, statut: STATUTS_ACTIFS }, transaction: t });
      if (demandeActive) throw new RefusMetier(409, …);
      const inscription = await Inscription.create({ … }, { transaction: t });
      for (const [i, f] of fichiers.entries()) {
        await InscriptionDocument.create({ … }, { transaction: t });
      }
      return { inscription, enfant }; // COMMIT ici
    });
    // Notifications de l'équipe APRÈS le COMMIT
```

**Validation ajoutée** (`inscription.validator.js` l. 131-148) : chaque libellé est un texte non
vide de 255 caractères au plus, pas plus de libellés que de fichiers, nom d'origine de chaque
fichier ≤ 255 caractères. Les mêmes règles protègent `POST /api/inscriptions/:id/documents`
(`validerAjoutPieces`), dont l'enregistrement passe aussi en transaction et qui ne renvoie plus
`err.message` au navigateur.

**Fichiers physiques** : en cas d'échec, seuls les fichiers reçus par **cette** requête (noms
aléatoires générés par multer) sont supprimés, et la suppression est **attendue** avant la réponse
(AN-13). Aucun fichier d'une autre demande ne peut être concerné.

**Justification** : la transaction garantit le « tout ou rien » en base ; le verrou de ligne sur
l'enfant règle la course entre deux envois simultanés sans ajouter de contrainte d'unicité
(impossible en SQL : la règle « une seule demande active » dépend du statut).

**Résultats** : T-BD-08 OK (400, aucune demande) ; T-NR-06 OK (échec **injecté** sur la 4ᵉ pièce
par un déclencheur SQL de test : 500 générique, 0 demande, 0 pièce, 0 fichier ajouté ; base et
disque cohérents : 0 référence sans fichier, 0 fichier sans référence) ; T-NR-07 OK (nom de
fichier de 264 caractères : 400) ; T-NR-08 OK (2 envois parallèles : 201 + 409, 1 demande,
6 fichiers) ; T-NR-09 OK ; T-MET-02 / T-MET-03 OK (non-régression).

**Statut : corrigée.**

---

## AN-04 — Communication non autorisée entre parents

| | |
|---|---|
| **Description initiale** | `POST /api/messages {destinataire_id: <parent B>}` par le parent A : 201 (T-SEC-01) |
| **Constats supplémentaires (reproduits avant correction, `reproduction.json`)** | Parent B s'insère dans la conversation A ↔ équipe via `parent_id` : 201 et message visible par A ; destinataire inexistant : 500 ; sujet et contenu vides : 201 |
| **Gravité** | 🟠 Majeure : contact entre familles, notification au nom d'un autre parent, fuite possible dans un fil |
| **Cause technique** | Aucune règle sur le destinataire ni sur `parent_id` ; route sans validateur |
| **Fichiers** | `backend/src/controllers/messageController.js`, `backend/src/routes/message.routes.js` |

**Avant** (`message.routes.js` l. 10 ; `messageController.js` l. 30-38) :

```javascript
router.post('/', verifierToken, uploadPieceJointe.single('fichier'), messageController.envoyer);
…
    const { destinataire_id, sujet, contenu, parent_id } = req.body;
    const message = await Message.create({ expediteur_id: req.user.id, destinataire_id, sujet, contenu, parent_id: parent_id || null, … });
```

**Après** (`message.routes.js` l. 13-28 ; `messageController.js` l. 45-72, extrait) :

```javascript
const reglesEnvoi = [
  body('destinataire_id').isInt({ min: 1 }).withMessage('Destinataire invalide').toInt(),
  body('parent_id').optional({ values: 'falsy' }).isInt({ min: 1 }).withMessage('Conversation invalide').toInt(),
  body('sujet').isString().bail().trim().notEmpty().isLength({ max: 255 }),
  body('contenu').isString().bail().trim().notEmpty().isLength({ max: 10000 })
];
…
    const destinataire = await User.findByPk(destinataireId, { attributes: ['id', 'role', 'actif'] });
    if (!destinataire || !destinataire.actif) return refuser(req, res, 'Destinataire non autorisé', 403);
    if (req.user.role === 'parent' && !ROLES_EQUIPE.includes(destinataire.role)) return refuser(req, res, 'Destinataire non autorisé', 403);
    if (parentId) {
      const racine = await Message.findOne({ where: { id: parentId, parent_id: null,
        [Op.or]: [{ expediteur_id: req.user.id }, { destinataire_id: req.user.id }] } });
      if (!racine) return refuser(req, res, 'Conversation non trouvée', 404);
      const autre = racine.expediteur_id === req.user.id ? racine.destinataire_id : racine.expediteur_id;
      if (autre !== destinataireId) return refuser(req, res, 'Le destinataire ne fait pas partie de cette conversation', 403);
    }
```

**Défense en profondeur** : `getConversation` ne renvoie que les réponses échangées entre les
deux participants du fil (une réponse insérée avant le correctif n'est plus affichée). La pièce
jointe d'un envoi refusé est supprimée avant la réponse ; la notification n'est créée qu'après
l'enregistrement du message ; les identifiants d'URL sont validés (`GET /api/messages/abc` → 400).
Même réponse (403) pour un compte inexistant ou inaccessible : pas d'énumération des comptes.

**Résultats** : T-SEC-01 OK (403, 0 message) ; T-NR-10 OK (5 sous-tests : destinataires
interdits, validation, communications légitimes parent ↔ équipe, fil de discussion, pièce jointe
refusée et supprimée) ; T-MET-08 OK.

**Statut : corrigée.**

---

## AN-05 — Validation des dates d'absence

| | |
|---|---|
| **Description initiale** | `PUT /api/absences/:id {date_debut: 2027-03-11, date_fin: 2027-03-10}` : 200 (T-MET-05) ; reproduit aussi en modification partielle (`date_fin` seule) |
| **Cause technique** | Route PUT sans validateur ; aucune comparaison avec la valeur déjà enregistrée ; aucune contrainte en base |
| **Fichiers** | `backend/src/routes/absence.routes.js`, `backend/src/controllers/absenceController.js`, migration 011, schémas |

**Avant** (`absence.routes.js` l. 45) : `router.put('/:id', verifierToken, verifierInscriptionAcceptee, absenceController.modifier);`

**Après** : `router.put('/:id', verifierToken, verifierInscriptionAcceptee, reglesModification, validerDonnees, absenceController.modifier);`
(`absence.routes.js` l. 66 ; règles l. 27-38 : chaque champ facultatif mais contrôlé — date
calendaire réelle, motif dans la liste, précisions ≤ 1000 caractères) et, dans le contrôleur
(l. 88-91) :

```javascript
    const debut = modifs.date_debut ?? String(absence.date_debut).slice(0, 10);
    const fin   = modifs.date_fin   ?? String(absence.date_fin).slice(0, 10);
    if (fin < debut) return erreur(res, 'La date de fin doit être après la date de début', 400);
```

**Base** : `CONSTRAINT chk_absences_dates CHECK (date_fin >= date_debut)` (et
`chk_fermetures_dates`), après vérification qu'aucune donnée existante ne la viole (requêtes en
tête de la migration 011 ; 0 ligne dans les bases de test).

**Résultats** : T-MET-05 OK ; T-NR-11 OK (5 modifications invalides → 400 et absence inchangée ;
modification partielle valide → 200 ; `UPDATE` SQL direct → erreur 3819 ; dates inexistantes →
400).

**Statut : corrigée.**

---

## AN-06 — Validation des statuts d'inscription

| | |
|---|---|
| **Description initiale** | `PATCH /api/inscriptions/1/statut {statut: "nimporte_quoi"}` : 500 (T-SEC-06) |
| **Cause technique** | Aucune règle sur la route ; un `ENUM` Sequelize n'est pas contrôlé par `validate()` (constat A6) |
| **Fichiers** | `inscription.validator.js` (l. 162-170), `inscription.routes.js`, `inscriptionController.js` (l. 266-275), `models/Inscription.js` |

**Après** : `validerStatut` = `body('statut').isIn(STATUTS_INSCRIPTION)` + commentaire ≤ 2000
caractères, sur la route réservée au super admin ; `validate: { isIn: [...] }` dans le modèle
(défense en profondeur, vérifiée : `Inscription.build({statut:'nimporte_quoi'}).validate()` est
désormais refusé). **Transitions** : la directrice garde la liberté de corriger un statut (aucune
règle métier documentée ne l'interdit), sauf un cas incohérent désormais refusé (409) : réactiver
une demande alors que l'enfant a déjà une **autre** demande active.

**Résultats** : T-SEC-06 OK (400, statut inchangé) ; T-NR-12 OK (statut inconnu, absent,
commentaire trop long → 400 ; admin simple → 403 ; réactivation en conflit → 409) ; T-MET-04 OK.

**Statut : corrigée.**

---

## AN-07 — Dépendances vulnérables

Détail complet : `AUDIT-SECURITE-AVANT-APRES.md`, § 2.

| | Avant (26/11 et 27/11, identiques) | Après |
|---|---|---|
| Backend (production) | 11 : 1 critical, 3 high, 7 moderate | **3 moderate**, 0 high, 0 critical |
| Frontend (production) | 9 : 3 high, 6 moderate | **5 moderate**, 0 high, 0 critical |

**Démarche** : (1) `npm audit fix` **sans** `--force` sur les deux projets (corrige `proxy-addr`,
`body-parser`, `qs`, `morgan`, `mysql2`, `moment`, `axios`, `follow-redirects`, `form-data`,
`react-router-dom` 6.30.6) ; (2) montées majeures ciblées et justifiées : `nodemailer` 6.10 → 10.6.1
et `sharp` 0.32 → 0.35.5 ; (3) tests complets après chaque groupe. Sequelize reste en 6.37.8 (le
« correctif » proposé, 3.30.0, est une régression) ; React Router reste en 6 (la v7 est une
réécriture) ; i18next 23 et Quill sans correctif compatible.
**Contrainte nouvelle** : Node.js ≥ 20.9 (champ `engines` ajouté au `package.json` du backend).

**Résultats** : T-SEC-12 OK (0 high / critical) ; e-mails (Mailpit) et images (photo de galerie
traitée par `sharp` 0.35.5, T-SEC-05 et T-NR-03) fonctionnels.

**Statut : corrigée pour les niveaux critical et high**, vulnérabilités *moderate* résiduelles
analysées et non exploitables dans ce projet (voir audit).

**Complément du 02/12/2026 : passage à React Router 7.** Le contrôle avant push a fait
apparaître une nouvelle alerte *high* sur `react-router` 6.30.6 (ReDoS de `matchPath`), sans
version 6 corrigée. Sur décision de la développeuse, `react-router-dom` 6 a été remplacé par
`react-router` 7.18.7 : les imports de 31 fichiers changent de paquet, et les options
`future` de `src/router/index.jsx` sont retirées, car leur comportement est le défaut en v7.
Résultat : frontend à **3 moderate, 0 high**. Campagne complète : 109 / 109 OK. Nouveau test de
routage T-NR-19 : 6 / 6 OK, sur 60 adresses visitées avec 4 profils.
`CLAUDE.md`, `README.md` et `03-FRONTEND-WEB.md` indiquent désormais React Router 7.

---

## AN-08 — Validation des statuts d'absence

**Reproduction avant correction** (code `e67fb63`, 27/11/2026 11:24, `reproduction.json`) :
`{statut: "nimporte_quoi"}` → **500** ; `{}` → **200 « Absence undefined »** (`valide_par` et la
date de validation renseignés, notification « Absence undefined » envoyée au parent).
L'anomalie est **confirmée**, avec un effet de plus que prévu.

**Après** : `reglesValidation = [body('statut').isIn(['validee', 'refusee'])]` sur la route
(`absence.routes.js` l. 40-42, 69) ; dans le contrôleur (l. 107), seule une absence en attente se
traite (409 sinon), comme dans l'interface d'administration (boutons affichés pour le statut
« en attente » uniquement) ; `validate: { isIn }` dans le modèle.

**Résultats** : T-NR-13 OK (statut inconnu / absent → 400, aucune écriture, aucune notification ;
validation → 200 ; 2ᵉ traitement → 409 ; parent → 403) ; T-MET-05 / validation OK.

**Statut : confirmée, puis corrigée.**

---

## AN-09 — Double authentification (vérification historique)

Mécanisme **non modifié**. Non-régression exécutée : T-AUTH-05 (code à usage unique), T-AUTH-06
(compteur), T-AUTH-07 (blocage à la 5ᵉ erreur, 15 min), T-AUTH-08 (compteur conservé après renvoi
à +61 s), T-AUTH-09 (appareil de confiance, 24 h pour l'équipe), T-BD-09 (10 essais simultanés :
4 × 401 puis 6 × 429) — tous OK. Ajout : T-NR-16 (code correct mais expiré → 400), OK.

**Statut : non-régression vérifiée.**

---

## AN-10 — Affectation de masse (vérification historique et extension)

La liste blanche des fiches enfants (`enfantController.js`, `CHAMPS_MODIFIABLES`) est intacte.
Recherche de `create(req.body` / `update(req.body` / `...req.body` dans tous les contrôleurs :
**5 occurrences** trouvées dans des routes de l'équipe, corrigées par un utilitaire commun
`backend/src/utils/champsAutorises.js` :

| Contrôleur | Avant | Après |
|---|---|---|
| `actualiteController` | `{ ...req.body, auteur_id }`, `update(req.body)` | `titre, contenu, extrait, publie` |
| `cmsController` | `{ ...req.body, modifie_par }` | `titre, contenu, meta_description, publie` (le `slug` ne change plus) |
| `galerieController` | `{ ...req.body, cree_par }`, `update(req.body)` | `titre, description, couverture, visible_parents, visible_public` |
| `suiviController` | `{ ...req.body, redige_par }`, `{ ...req.body }` | Champs de saisie ; en modification, ni l'enfant, ni la date, ni l'auteur |
| `documentController.uploader` | `enfant_id` / `inscription_id` non vérifiés | Pour un parent : enfant et demande de **sa** famille (404 sinon) ; catégorie dans la liste |

**Résultats** : T-NR-14 OK (champs imposés ignorés ; document rattaché à l'enfant d'une autre
famille → 404) ; T-SEC-01 / idor OK.

**Statut : non-régression vérifiée ; correctif étendu.**

---

## AN-11 — Codes HTTP 401 / 403

| | |
|---|---|
| **Constat** | Jeton falsifié, expiré, `alg=none` : 403. L'intercepteur Axios renouvelait la session sur **tout** 403 (droits insuffisants, espace parents fermé…), soit un appel inutile à chaque refus |
| **Fichiers** | `backend/src/middlewares/auth.middleware.js` (l. 44-53), `frontend-web/src/services/api.js` (l. 60-110) |

**Après** : jeton invalide ou expiré → **401** + `code: 'JETON_INVALIDE'` ; 403 réservé aux droits
insuffisants. L'intercepteur ne renouvelle la session que pour ce code (ou pour l'ancien 403
« Token invalide ou expiré », compatibilité pendant le déploiement) ; une seule requête de
renouvellement est partagée par les appels simultanés ; `_retry` limite à un seul essai ; le
renouvellement utilise `axios` brut (non intercepté) : **aucune boucle possible**. Un 401 de
connexion (mot de passe ou code 2FA faux) ne déclenche plus de renouvellement.

**Résultats** : T-AUTH-04 OK (5 cas en 401) ; T-AUTH-10 OK (refresh révoqué → 403, inchangé) ;
T-NR-15 OK (401 + code sur jeton expiré ou mal formé ; 403 sans code sur route interdite ; 401 sans
code sur mauvais mot de passe ; renouvellement puis nouvel appel → 200). L'intercepteur lui-même
est vérifié par lecture du code et par la compilation (T-FE-01) ; il n'existe pas de test
navigateur dédié (voir risques résiduels).

**Statut : corrigée.**

---

## AN-12 — *Nouvelle* : date inexistante acceptée puis refusée par MySQL (500)

**Découverte** : 1ᵉʳ passage de T-NR-11 (27/11/2026 11:52, `journaux/campagne-passage-1.log`) :
`PUT /api/absences/:id {date_debut: "2027-02-30"}` → **500**.
**Cause** : `!isNaN(new Date('2027-02-30T00:00:00Z'))` est vrai (JavaScript convertit en 2 mars) ;
MySQL refuse la date. Même contrôle à la création d'absence (expression régulière seule), dans la
demande d'inscription et dans `menuController.dateValide`.
**Correction** : `isISO8601({ strict: true, strictSeparator: true })` (contrôle du calendrier,
déjà utilisé pour les fermetures) dans `absence.routes.js` et `inscription.validator.js` ;
aller-retour `toISOString()` dans `menuController`.
**Résultat** : T-NR-11 / date-inexistante OK (400 ; 400 ; 400). **Statut : corrigée.**

## AN-13 — *Nouvelle* : fichiers refusés encore sur le disque au moment de la réponse

**Découverte** : 1ʳᵉ exécution de la phase 2 (27/11/2026 11:47) : T-SEC-06 / nir-invalide et
T-SEC-08 / contenu-falsifie KO, « fichiers restés = 4 », alors que le stockage était propre
quelques secondes plus tard.
**Cause** : `fs.unlink(…, () => {})` non attendu : la réponse 400 partait avant la fin des
suppressions. Ce n'est pas une fuite durable, mais un client qui renvoie aussitôt sa demande, ou
un contrôle immédiat, voit des fichiers « fantômes ».
**Correction** : `backend/src/utils/fichiersRecus.js` (`supprimerFichiersRecus`, promesses
attendues), utilisé par `validerDonnees`, `verifierContenuFichiers`, le validateur d'inscription
et les contrôleurs d'inscription, de messagerie et de documents.
**Résultat** : T-SEC-06 et T-SEC-08 OK sans modification de leur critère. **Statut : corrigée.**

## AN-14 — *Nouvelle* : pages d'erreur HTML d'Express

**Découverte** : lecture de `server.js` (aucun gestionnaire d'erreur final) et scan ZAP passif
local (alerte 10055 sur `/` et `/api`, réponses 404 HTML d'Express).
**Correction** (`server.js`) : réponse 404 JSON pour toute route inconnue ; gestionnaire final
JSON (400 pour un JSON mal formé, 413 pour un corps trop gros, 500 générique sinon, détail
seulement dans les journaux du serveur) ; en-tête `Permissions-Policy` sur l'API.
**Résultat** : T-NR-17 OK. **Statut : corrigée.**

---

## Autres modifications (phase 8, détaillées dans `AUDIT-SECURITE-AVANT-APRES.md`)

`TRUST_PROXY` (configuration de `trust proxy` par variable, désactivée par défaut) ;
`backend/.dockerignore` (le `.env` n'entre plus dans l'image) ; `GENERATE_SOURCEMAP=false` au
build ; `Strict-Transport-Security` dans `vercel.json` ; documentation `01-BASE-DE-DONNEES.md`
mise à jour (constats A2, § 7 de DP-06).

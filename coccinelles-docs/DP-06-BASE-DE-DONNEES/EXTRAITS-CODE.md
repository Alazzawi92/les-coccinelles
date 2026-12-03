# Extraits de code — Couche d'accès aux données

**Projet :** Les Coccinelles · **Commit analysé :** `e67fb63` · **Date de l'analyse :** 26/11/2026

> Tous les extraits sont **copiés tels quels** depuis le commit `e67fb63` par un script, à
> partir des numéros de ligne indiqués. Aucun extrait n'a été réécrit.
> Aucune clé secrète, aucun mot de passe et aucune donnée personnelle n'y figurent.
>
> **Tests.** Le projet ne contient **pas de tests automatisés** : aucun script `test` dans
> `backend/package.json`, aucun fichier `*.test.js`. Les seuls résultats cités sont ceux des
> **tests manuels réellement effectués** le 26/11/2026 sur l'environnement Docker local, avec
> des comptes fictifs (déjà consignés dans `DP-03-COMPOSANTS-METIER.md`), et ceux des
> vérifications faites pour ce dossier. Quand aucun test n'a été fait, c'est écrit.

## Architecture en couches de l'accès aux données

```
Route (express-validator, verifierToken, verifierRole)
  └─> Contrôleur (règles métier, filtrage par propriétaire)
        └─> Service (opérations transverses : suppression de compte, 2FA…)
              └─> Modèle Sequelize (models/*.js + associations models/index.js)
                    └─> Pilote mysql2 ──> MySQL 8 (dev) / MariaDB (prod)
```

La connexion est configurée une seule fois dans `backend/src/config/database.js`
(dialecte `mysql`, pool de 10 connexions, colonnes `created_at` / `updated_at`). Les
identifiants viennent des variables d'environnement `DB_*`, jamais du code.

## Sommaire

| # | Exemple | Fichier |
|---|---|---|
| 1 | Modèle Sequelize complet | `models/Enfant.js` |
| 2 | Association `hasMany` | `models/index.js` |
| 3 | Association `belongsTo` | `models/index.js` |
| 4 | Association `belongsToMany` | `models/index.js` |
| 5 | Opération CREATE | `controllers/inscriptionController.js` |
| 6 | Opération READ | `controllers/enfantController.js` |
| 7 | Opération UPDATE | `controllers/enfantController.js` |
| 8 | Opération DELETE | `controllers/absenceController.js`, `controllers/galerieController.js` |
| 9 | Recherche filtrée par propriétaire | `controllers/enfantController.js` |
| 10 | Requête avec jointure | `controllers/galerieController.js` |
| 11 | Requête avec agrégation | `controllers/inscriptionController.js`, `controllers/actualiteController.js` |
| 12 | Transaction SQL | `services/suppressionCompte.service.js` |
| 13 | Transaction avec verrouillage de ligne | `controllers/deuxFacteursController.js` |
| 14 | Migration SQL | `database/migrations/002_biberons_detail.sql` |
| 15 | Suppression sécurisée d'un compte | `routes/user.routes.js`, `controllers/userController.js`, `services/suppressionCompte.service.js` |

Sauf mention contraire, les chemins sont relatifs à `backend/src/`.

---

## 1. Modèle Sequelize complet

- **Fichier** : `backend/src/models/Enfant.js`
- **Élément** : modèle `Enfant` (`sequelize.define`)
- **Lignes** : 1 à 30 (fichier entier)

```javascript
// backend/src/models/Enfant.js — lignes 1 à 30
 1 │ // Modèle Sequelize pour la table enfants
 2 │ const { DataTypes } = require('sequelize');
 3 │ const sequelize     = require('../config/database');
 4 │
 5 │ const Enfant = sequelize.define('Enfant', {
 6 │   id:             { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
 7 │   user_id:        { type: DataTypes.INTEGER, allowNull: false },
 8 │   prenom:         { type: DataTypes.STRING(100), allowNull: false },
 9 │   nom:            { type: DataTypes.STRING(100), allowNull: false },
10 │   date_naissance: { type: DataTypes.DATEONLY, allowNull: false },
11 │   sexe:           { type: DataTypes.ENUM('M', 'F'), allowNull: false },
12 │   groupe:         { type: DataTypes.STRING(50) },
13 │   allergies:      { type: DataTypes.TEXT },
14 │   medicaments:    { type: DataTypes.TEXT },
15 │   medecin_nom:    { type: DataTypes.STRING(200) },
16 │   medecin_tel:    { type: DataTypes.STRING(20) },
17 │   photo:          { type: DataTypes.STRING(255) },
18 │   actif:          { type: DataTypes.BOOLEAN, defaultValue: true },
19 │   // Jours de la semaine où l'enfant vient habituellement (contrat de garde),
20 │   // ex: ["lundi","mercredi","vendredi"]. NULL = vient tous les jours ouvrés
21 │   // (lundi à vendredi) — comportement par défaut pour les enfants existants.
22 │   jours_presence: { type: DataTypes.JSON }
23 │ }, {
24 │   tableName:  'enfants',
25 │   timestamps: true,
26 │   createdAt:  'created_at',
27 │   updatedAt:  'updated_at'
28 │ });
29 │
30 │ module.exports = Enfant;
```

- **Explication** : `sequelize.define` associe la classe `Enfant` à la table `enfants`
  (`tableName`). Chaque attribut reprend le type de la colonne (`STRING(100)` ↔
  `VARCHAR(100)`, `DATEONLY` ↔ `DATE`, `ENUM` ↔ `ENUM`, `JSON` ↔ `JSON`).
  `allowNull: false` reproduit `NOT NULL`, et `defaultValue: true` reproduit `DEFAULT TRUE`.
  Les options `createdAt` / `updatedAt` font correspondre les horodatages automatiques aux
  colonnes en snake_case.
- **Règle métier** : un enfant appartient obligatoirement à un compte parent (`user_id` non
  nul). Il a un prénom, un nom, une date de naissance et un sexe obligatoires. `actif` permet
  de le désactiver sans perdre son historique. `jours_presence` à `NULL` signifie « tous les
  jours ouvrés ».
- **Sécurité** : le modèle ne contient que des déclarations. Les données de santé
  (`allergies`, `medicaments`) ne sont lues que par des requêtes filtrées par propriétaire
  (voir § 9). Les champs modifiables par un formulaire sont limités par une liste blanche
  (voir § 7).
- **Tests** : la concordance des types, de `NULL` et des valeurs par défaut entre le modèle et
  la colonne réelle a été vérifiée pour ce dossier (`VERIFICATION.md`, § 4). Aucun test
  automatisé.

---

## 2. Association `hasMany`

- **Fichier** : `backend/src/models/index.js`
- **Élément** : associations `User → Enfant` et `Enfant → Inscription`
- **Lignes** : 31 à 42

```javascript
// backend/src/models/index.js — lignes 31 à 42
31 │ // User → Enfants (1 parent peut avoir plusieurs enfants)
32 │ User.hasMany(Enfant,    { foreignKey: 'user_id', as: 'enfants' });
33 │ Enfant.belongsTo(User,  { foreignKey: 'user_id', as: 'parent' });
34 │
35 │ // User → Inscriptions
36 │ User.hasMany(Inscription,      { foreignKey: 'user_id',    as: 'inscriptions' });
37 │ Inscription.belongsTo(User,    { foreignKey: 'user_id',    as: 'parent' });
38 │ Inscription.belongsTo(User,    { foreignKey: 'traite_par', as: 'admin' });
39 │
40 │ // Enfant → Inscriptions (1 enfant peut avoir plusieurs dossiers)
41 │ Enfant.hasMany(Inscription,    { foreignKey: 'enfant_id', as: 'inscriptions' });
42 │ Inscription.belongsTo(Enfant,  { foreignKey: 'enfant_id', as: 'enfant' });
```

- **Explication** : `User.hasMany(Enfant, { foreignKey: 'user_id', as: 'enfants' })` déclare
  la relation 1–N portée par la clé étrangère `enfants.user_id`. L'alias `as` sert dans les
  `include` (jointures) et pour les méthodes générées (`user.getEnfants()`). Chaque
  `hasMany` est accompagné du `belongsTo` inverse, pour naviguer dans les deux sens.
- **Règle métier** : un parent a 0 à n enfants ; un enfant peut avoir plusieurs demandes
  d'inscription dans le temps.
- **Sécurité** : l'association ne remplace pas la contrainte SQL `FOREIGN KEY … ON DELETE
  CASCADE`. C'est la base qui garantit l'intégrité, même pour une requête faite hors de
  l'application.
- **Tests** : utilisé à chaque lecture d'inscription (§ 10). Aucun test automatisé.

---

## 3. Association `belongsTo`

- **Fichier** : `backend/src/models/index.js`
- **Élément** : `Inscription.belongsTo(User)` avec deux rôles différents
- **Lignes** : 35 à 38

```javascript
// backend/src/models/index.js — lignes 35 à 38
35 │ // User → Inscriptions
36 │ User.hasMany(Inscription,      { foreignKey: 'user_id',    as: 'inscriptions' });
37 │ Inscription.belongsTo(User,    { foreignKey: 'user_id',    as: 'parent' });
38 │ Inscription.belongsTo(User,    { foreignKey: 'traite_par', as: 'admin' });
```

- **Explication** : la table `inscriptions` référence `users` **deux fois** : `user_id` (le
  parent qui dépose) et `traite_par` (l'admin qui traite). Deux `belongsTo` vers le même
  modèle, distingués par leur alias (`parent`, `admin`), permettent de joindre l'un ou
  l'autre sans ambiguïté.
- **Règle métier** : une demande a toujours un parent ; elle n'a un « admin » qu'une fois
  traitée (`traite_par` nullable, `ON DELETE SET NULL`).
- **Sécurité** : à la lecture, les attributs du compte joint sont restreints
  (`attributes: ['id', 'prenom', 'nom', 'email', 'telephone']`, voir
  `inscriptionController.js`, ligne 191). Le mot de passe et le jeton de rafraîchissement ne
  sont jamais joints.
- **Tests** : aucun test spécifique pendant cette analyse.

---

## 4. Association `belongsToMany` (table associative)

- **Fichier** : `backend/src/models/index.js`
- **Élément** : `GaleriePhoto ↔ Enfant` via `photo_enfants`
- **Lignes** : 97 à 105

```javascript
// backend/src/models/index.js — lignes 97 à 105
 97 │ // Photos ↔ Enfants (many-to-many via photo_enfants)
 98 │ // La table pivot n'a pas de timestamps : on déclare un modèle explicite pour éviter
 99 │ // que Sequelize tente de sélectionner created_at (inexistant dans photo_enfants)
100 │ const PhotoEnfant = sequelize.define('photo_enfants', {}, {
101 │   tableName:  'photo_enfants',
102 │   timestamps: false
103 │ });
104 │ GaleriePhoto.belongsToMany(Enfant,  { through: PhotoEnfant, foreignKey: 'photo_id',  as: 'enfants' });
105 │ Enfant.belongsToMany(GaleriePhoto,  { through: PhotoEnfant, foreignKey: 'enfant_id', as: 'photos' });
```

Utilisation, qui remplace les liens d'une photo (`backend/src/controllers/galerieController.js`,
fonction `taguerEnfants`, lignes 242 à 257) :

```javascript
// backend/src/controllers/galerieController.js — lignes 242 à 257
242 │ const taguerEnfants = async (req, res) => {
243 │   try {
244 │     const photo = await GaleriePhoto.findByPk(req.params.id);
245 │     if (!photo) return erreur(res, 'Photo non trouvée', 404);
246 │
247 │     const { enfant_ids } = req.body;
248 │     if (!Array.isArray(enfant_ids)) return erreur(res, 'enfant_ids doit être un tableau', 400);
249 │
250 │     const enfants = await Enfant.findAll({
251 │       where: { id: { [Op.in]: enfant_ids } }
252 │     });
253 │
254 │     await photo.setEnfants(enfants); // Remplace toutes les associations
255 │     return succes(res, null, `${enfants.length} enfant(s) tagué(s) sur la photo`);
256 │   } catch (err) { return erreur(res, 'Erreur lors du tagging'); }
257 │ };
```

- **Explication** : la relation N–N passe par la table associative `photo_enfants` (clé
  primaire composite `photo_id, enfant_id`). Comme cette table n'a pas de colonnes
  d'horodatage, un modèle explicite `timestamps: false` est déclaré : sans lui, Sequelize
  chercherait `created_at`. Sequelize génère `photo.setEnfants(...)`, qui supprime puis
  insère les lignes de la table associative pour refléter exactement la liste reçue.
- **Règle métier** : une photo peut montrer plusieurs enfants, et un enfant figurer sur
  plusieurs photos. Ce lien sert à décider du floutage (consentement de chaque enfant
  présent).
- **Sécurité** : `Op.in` construit une requête paramétrée. Les identifiants inexistants sont
  simplement ignorés, car seuls les enfants trouvés sont liés. La route est réservée à
  l'équipe.
- **Tests** : aucun test spécifique pendant cette analyse.

---

## 5. Opération CREATE

- **Fichier** : `backend/src/controllers/inscriptionController.js`
- **Fonction** : `creer`
- **Lignes** : 138 à 157

```javascript
// backend/src/controllers/inscriptionController.js — lignes 138 à 157
138 │     // Champs autorisés uniquement (jamais statut, commentaire_admin... envoyés
139 │     // par le parent). En multipart tout arrive en texte : '' → null, JSON parsé.
140 │     const { enfant_id, date_debut_souhaitee, jours_souhaites, temps_accueil, commentaire_parent, preinscription } = req.body;
141 │     const inscription = await Inscription.create({
142 │       enfant_id,
143 │       user_id:              req.user.id,
144 │       date_debut_souhaitee: date_debut_souhaitee || null,
145 │       jours_souhaites:      jours_souhaites || null,
146 │       temps_accueil:        temps_accueil || null,
147 │       commentaire_parent:   commentaire_parent || null,
148 │       preinscription:       typeof preinscription === 'string' ? JSON.parse(preinscription) : preinscription
149 │     });
150 │
151 │     // Rattacher les pièces justificatives (labels[] dans le même ordre que les fichiers)
152 │     await Promise.all(fichiers.map((f, i) => InscriptionDocument.create({
153 │       inscription_id: inscription.id,
154 │       label:          labelsEnvoyes[i] || f.originalname,
155 │       fichier_path:   cheminPrive(f),                 // Stockage privé (hors dossier public)
156 │       fichier_nom:    f.originalname
157 │     })));
```

- **Explication** : `Inscription.create` produit un `INSERT` paramétré et renvoie l'instance
  avec son `id`. Cet `id` sert ensuite à créer les lignes enfants
  (`InscriptionDocument.create`), une par pièce justificative.
- **Règle métier** : avant ces lignes, la fonction vérifie (lignes 105 à 136) que les
  6 pièces sont présentes, que l'enfant appartient au parent connecté, que la date de début
  n'est pas antérieure à la naissance et qu'aucune autre demande n'est active pour cet enfant.
- **Sécurité** : **liste blanche des champs**. Seuls six champs sont repris de `req.body` ;
  `user_id` vient du jeton (`req.user.id`), jamais du formulaire, et `statut` garde sa valeur
  par défaut (`en_attente`). Les fichiers sont rangés dans un **stockage privé**
  (`cheminPrive`), hors du dossier public.
- **Point d'amélioration** : la demande et ses pièces sont créées sans transaction commune.
  Si la création d'une pièce échouait, la demande resterait enregistrée avec des pièces
  manquantes (voir `VERIFICATION.md`, A9).
- **Tests** : aucun test de création d'inscription pendant cette analyse.

---

## 6. Opération READ

- **Fichier** : `backend/src/controllers/enfantController.js`
- **Fonction** : `getEnfant`
- **Lignes** : 42 à 56

```javascript
// backend/src/controllers/enfantController.js — lignes 42 à 56
42 │ // GET /api/enfants/:id — Détail d'un enfant (vérifier que c'est l'enfant du parent)
43 │ const getEnfant = async (req, res) => {
44 │   try {
45 │     const filtre = req.user.role === 'parent'
46 │       ? { id: req.params.id, user_id: req.user.id } // Parent → son enfant seulement
47 │       : { id: req.params.id };                        // Admin → n'importe quel enfant
48 │
49 │     const enfant = await Enfant.findOne({ where: filtre });
50 │     if (!enfant) return erreur(res, 'Enfant non trouvé', 404);
51 │
52 │     return succes(res, enfant);
53 │   } catch (err) {
54 │     return erreur(res, 'Erreur lors de la récupération');
55 │   }
56 │ };
```

- **Explication** : `Enfant.findOne({ where: filtre })` produit un
  `SELECT … WHERE id = ? AND user_id = ? LIMIT 1`. Le filtre est construit selon le rôle.
- **Règle métier** : un parent ne voit que ses propres enfants ; l'équipe voit tous les
  enfants.
- **Sécurité** : protection contre l'**IDOR** (référence directe à un objet). Si un parent
  demande l'identifiant de l'enfant d'une autre famille, la requête ne renvoie rien et la
  réponse est un **404**, identique à celle d'un enfant inexistant. Elle ne révèle donc même
  pas que l'enfant existe.
- **Tests** : aucun test spécifique pendant cette analyse.

---

## 7. Opération UPDATE

- **Fichier** : `backend/src/controllers/enfantController.js`
- **Fonctions** : `champsAutorises` (lignes 5 à 11) et `modifier` (lignes 58 à 73)

```javascript
// backend/src/controllers/enfantController.js — lignes 5 à 11
 5 │ // Champs qu'un formulaire peut modifier (liste blanche). Tout le reste est
 6 │ // ignoré : user_id (déplacer l'enfant sur un autre compte), photo (chemin de
 7 │ // fichier : la suppression de compte effacerait le fichier d'une autre
 8 │ // famille), actif, jours_presence (route dédiée)...
 9 │ const CHAMPS_MODIFIABLES = ['prenom', 'nom', 'date_naissance', 'sexe', 'allergies', 'medicaments', 'medecin_nom', 'medecin_tel'];
10 │ const champsAutorises = (corps) =>
11 │   Object.fromEntries(CHAMPS_MODIFIABLES.filter(c => corps[c] !== undefined).map(c => [c, corps[c]]));
```

```javascript
// backend/src/controllers/enfantController.js — lignes 58 à 73
58 │ // PUT /api/enfants/:id — Modifier un enfant
59 │ const modifier = async (req, res) => {
60 │   try {
61 │     const filtre = req.user.role === 'parent'
62 │       ? { id: req.params.id, user_id: req.user.id }
63 │       : { id: req.params.id };
64 │
65 │     const enfant = await Enfant.findOne({ where: filtre });
66 │     if (!enfant) return erreur(res, 'Enfant non trouvé', 404);
67 │
68 │     await enfant.update(champsAutorises(req.body));
69 │     return succes(res, enfant, 'Enfant mis à jour');
70 │   } catch (err) {
71 │     return erreur(res, 'Erreur lors de la mise à jour');
72 │   }
73 │ };
```

- **Explication** : l'enregistrement est d'abord relu avec le filtre de propriété, puis
  `enfant.update(...)` produit un `UPDATE` qui ne porte que sur les colonnes modifiées.
  `updated_at` est mis à jour automatiquement.
- **Règle métier** : un parent modifie l'identité et les informations de santé de son enfant ;
  il ne peut pas changer le rattachement (`user_id`), la photo, l'état actif ni les jours de
  garde (route dédiée, réservée à l'équipe).
- **Sécurité** : correction d'une faille d'**affectation de masse** (*mass assignment*) dans
  le commit `e67fb63`. Avant ce commit, `enfant.update(req.body)` acceptait n'importe quel
  champ, y compris un autre `user_id` ou un chemin de fichier.
- **Tests (manuels, 26/11/2026, Docker local — DP-03, § 2.3)** : création et modification
  d'un enfant en envoyant `photo`, `user_id` et `actif`. Résultat : réponses **201 / 200**,
  `photo` = `null`, `user_id` inchangé et `actif` = `true`. Les champs imposés ont bien été
  ignorés.

---

## 8. Opération DELETE

**a) Suppression simple, filtrée par propriétaire**

- **Fichier** : `backend/src/controllers/absenceController.js`
- **Fonction** : `supprimer`
- **Lignes** : 107 à 115

```javascript
// backend/src/controllers/absenceController.js — lignes 107 à 115
107 │ const supprimer = async (req, res) => {
108 │   try {
109 │     const filtre = req.user.role === 'parent' ? { id: req.params.id, user_id: req.user.id } : { id: req.params.id };
110 │     const absence = await Absence.findOne({ where: filtre });
111 │     if (!absence) return erreur(res, 'Absence non trouvée', 404);
112 │     await absence.destroy();
113 │     return succes(res, null, 'Absence supprimée');
114 │   } catch (err) { return erreur(res, 'Erreur lors de la suppression'); }
115 │ };
```

**b) Suppression en cascade (base + fichiers)**

- **Fichier** : `backend/src/controllers/galerieController.js`
- **Fonction** : suppression d'un album
- **Lignes** : 150 à 164

```javascript
// backend/src/controllers/galerieController.js — lignes 150 à 164
150 │   try {
151 │     const album = await GalerieAlbum.findByPk(req.params.id, {
152 │       include: [{ model: GaleriePhoto, as: 'photos' }]
153 │     });
154 │     if (!album) return erreur(res, 'Album non trouvé', 404);
155 │
156 │     // Supprimer les fichiers physiques de toutes les photos
157 │     for (const photo of album.photos) {
158 │       supprimerFichiersPhoto(photo);
159 │     }
160 │
161 │     await album.destroy(); // Cascade sur galerie_photos et photo_enfants
162 │     return succes(res, null, 'Album supprimé');
163 │   } catch (err) { return erreur(res, 'Erreur lors de la suppression'); }
164 │ };
```

- **Explication** : `instance.destroy()` produit un `DELETE … WHERE id = ?`. Dans le cas b),
  une seule instruction suffit. La base supprime d'elle-même les photos de l'album
  (`galerie_photos.album_id ON DELETE CASCADE`), puis leurs liens avec les enfants
  (`photo_enfants.photo_id ON DELETE CASCADE`). Les fichiers sur disque ne sont pas gérés
  par la base : ils sont effacés en code avant la suppression.
- **Règle métier** : un parent ne peut supprimer que ses propres absences. Supprimer un album
  supprime toutes ses photos.
- **Sécurité** : filtre `user_id` pour les parents (même principe qu'au § 6) ; aucune photo
  orpheline grâce aux cascades.
- **Tests** : aucun test spécifique pendant cette analyse.

---

## 9. Recherche avec filtrage par propriétaire

- **Fichier** : `backend/src/controllers/enfantController.js`
- **Fonction** : `lister`
- **Lignes** : 13 à 30

```javascript
// backend/src/controllers/enfantController.js — lignes 13 à 30
13 │ // GET /api/enfants — Mes enfants ou tous (admin)
14 │ const lister = async (req, res) => {
15 │   try {
16 │     const filtre = req.user.role === 'parent'
17 │       ? { user_id: req.user.id, actif: true }  // Parent → ses enfants seulement
18 │       : {};                                      // Admin → tous les enfants
19 │
20 │     const enfants = await Enfant.findAll({
21 │       where: filtre,
22 │       include: [{ model: User, as: 'parent', attributes: ['id', 'prenom', 'nom', 'email'] }],
23 │       order: [['prenom', 'ASC']]
24 │     });
25 │     return succes(res, enfants);
26 │   } catch (err) {
27 │     console.error('Erreur lister enfants :', err);
28 │     return erreur(res, 'Erreur lors de la récupération des enfants');
29 │   }
30 │ };
```

- **Explication** : le `where` dépend du rôle lu dans le jeton vérifié (`req.user`, posé par
  le middleware `verifierToken`). Pour un parent, la requête devient
  `WHERE user_id = ? AND actif = 1`. Le tri `ORDER BY prenom` est fait par la base.
- **Règle métier** : un parent voit ses enfants actifs ; l'équipe voit tous les enfants, avec
  leur parent.
- **Sécurité** : le filtre provient **du serveur** (`req.user.id`), jamais d'un paramètre de
  requête modifiable par le client. La jointure vers `User` limite les colonnes à
  `id, prenom, nom, email` : pas de mot de passe ni de jeton.
- **Tests** : aucun test spécifique pendant cette analyse.

---

## 10. Requête avec jointure

- **Fichier** : `backend/src/controllers/galerieController.js`
- **Fonction** : `getAlbum`
- **Lignes** : 87 à 101 (requête) et 105 à 131 (exploitation du résultat)

```javascript
// backend/src/controllers/galerieController.js — lignes 87 à 101
 87 │ // Récupère un album avec ses photos + vérification consentement RGPD pour les parents
 88 │ const getAlbum = async (req, res) => {
 89 │   try {
 90 │     const album = await GalerieAlbum.findByPk(req.params.id, {
 91 │       include: [{
 92 │         model: GaleriePhoto,
 93 │         as:    'photos',
 94 │         include: [{
 95 │           model:   Enfant,
 96 │           as:      'enfants',
 97 │           through: { attributes: [] }, // Ne pas inclure les colonnes pivot
 98 │           include: [{ model: Consentement, as: 'consentement', attributes: ['consenti'] }]
 99 │         }]
100 │       }]
101 │     });
```

```javascript
// backend/src/controllers/galerieController.js — lignes 105 à 131
105 │     // Pour les parents : masquer les photos sans consentement ou flouter
106 │     if (req.user.role === 'parent') {
107 │       // Album non visible par les parents : même réponse qu'un album inexistant
108 │       if (!album.visible_parents) return erreur(res, 'Album non trouvé', 404);
109 │
110 │       const idsEnfantsConsentis = await enfantsConsentisDuParent(req.user.id);
111 │
112 │       // Marquer chaque photo : floue = au moins 1 enfant sans consentement
113 │       const photosTraitees = album.photos.map(photo => {
114 │         const floue = estFloue(photo, idsEnfantsConsentis);
115 │         const { enfants, ...donneesPhoto } = photo.toJSON();   // eslint: enfants volontairement retiré
116 │
117 │         return {
118 │           ...donneesPhoto,
119 │           // "enfants" n'est JAMAIS envoyé à un parent : il contenait la fiche
120 │           // complète (santé, médecin...) des autres enfants tagués
121 │           floue,
122 │           // Remplacer les chemins si floue
123 │           chemin_web:       floue ? '/images/photo-floue.jpg'  : photo.chemin_web,
124 │           chemin_miniature: floue ? '/images/photo-floue-thumb.jpg' : photo.chemin_miniature,
125 │           // Ne jamais exposer l'original aux parents
126 │           chemin_original: undefined
127 │         };
128 │       });
129 │
130 │       return succes(res, { ...album.toJSON(), photos: photosTraitees });
131 │     }
```

- **Explication** : les `include` imbriqués produisent une requête avec **quatre jointures** :
  `galerie_albums` → `galerie_photos` → `photo_enfants` (table associative, colonnes
  exclues par `through: { attributes: [] }`) → `enfants` → `consentements_photo`. On obtient
  en un seul aller-retour l'album, ses photos, les enfants présents sur chaque photo et le
  consentement de chacun.
- **Règle métier** : une photo est floutée pour un parent dès qu'au moins un enfant présent
  n'a pas de consentement (RG15). Un album masqué aux parents leur renvoie un 404 (RG16).
- **Sécurité** : la liste `enfants` est **retirée** de chaque photo avant l'envoi à un parent,
  car elle contiendrait la fiche des autres enfants (santé, médecin). `chemin_original`
  n'est jamais transmis, et les chemins d'une photo floutée sont remplacés par une image
  générique.
- **Tests** : aucun test spécifique pendant cette analyse.

Autre jointure, filtrée par propriétaire (`inscriptionController.js`, `getInscription`,
lignes 180 à 199) :

```javascript
// backend/src/controllers/inscriptionController.js — lignes 180 à 199
180 │ // GET /api/inscriptions/:id
181 │ const getInscription = async (req, res) => {
182 │   try {
183 │     const filtre = req.user.role === 'parent'
184 │       ? { id: req.params.id, user_id: req.user.id }
185 │       : { id: req.params.id };
186 │
187 │     const inscription = await Inscription.findOne({
188 │       where: filtre,
189 │       include: [
190 │         { model: Enfant, as: 'enfant' },
191 │         { model: User,   as: 'parent', attributes: ['id', 'prenom', 'nom', 'email', 'telephone'] }
192 │       ]
193 │     });
194 │     if (!inscription) return erreur(res, 'Inscription non trouvée', 404);
195 │     return succes(res, inscription);
196 │   } catch (err) {
197 │     return erreur(res, 'Erreur lors de la récupération');
198 │   }
199 │ };
```

---

## 11. Requête avec agrégation

**a) Comptage par statut**

- **Fichier** : `backend/src/controllers/inscriptionController.js`
- **Fonction** : `stats`
- **Lignes** : 41 à 56

```javascript
// backend/src/controllers/inscriptionController.js — lignes 41 à 56
41 │ // GET /api/inscriptions/stats (admin)
42 │ const stats = async (req, res) => {
43 │   try {
44 │     const { Op } = require('sequelize');
45 │     const statuts = ['en_attente', 'en_cours', 'incomplet', 'accepte', 'refuse', 'liste_attente'];
46 │     const resultat = {};
47 │
48 │     for (const statut of statuts) {
49 │       resultat[statut] = await Inscription.count({ where: { statut } });
50 │     }
51 │     resultat.total = await Inscription.count();
52 │     return succes(res, resultat);
53 │   } catch (err) {
54 │     return erreur(res, 'Erreur statistiques');
55 │   }
56 │ };
```

**b) Comptage + pagination**

- **Fichier** : `backend/src/controllers/actualiteController.js`
- **Fonction** : `lister`
- **Lignes** : 5 à 21

```javascript
// backend/src/controllers/actualiteController.js — lignes 5 à 21
 5 │ const lister = async (req, res) => {
 6 │   try {
 7 │     const page     = parseInt(req.query.page)  || 1;
 8 │     const limite   = parseInt(req.query.limite) || 10;
 9 │     const filtrePubication = req.user ? {} : { publie: true }; // Admin voit tout
10 │
11 │     const { count, rows } = await Actualite.findAndCountAll({
12 │       where:   filtrePubication,
13 │       include: [{ model: User, as: 'auteur', attributes: ['id', 'prenom', 'nom'] }],
14 │       order:   [['date_publication', 'DESC']],
15 │       limit:   limite,
16 │       offset:  (page - 1) * limite
17 │     });
18 │
19 │     return succes(res, { total: count, page, pages: Math.ceil(count / limite), actualites: rows });
20 │   } catch (err) { console.error('[ACTUALITES] lister:', err); return erreur(res, 'Erreur récupération actualités'); }
21 │ };
```

- **Explication** : `Model.count({ where })` produit un `SELECT COUNT(*) … WHERE statut = ?`.
  `findAndCountAll` exécute deux requêtes : un `COUNT(*)` pour le total, et un `SELECT …
  LIMIT ? OFFSET ?` avec jointure sur l'auteur. Le nombre de pages en est déduit.
- **Règle métier** : le tableau de bord de l'équipe affiche le nombre de demandes par statut ;
  la liste des actualités est paginée, et le public ne voit que les actualités publiées.
- **Sécurité** : la route de statistiques est réservée à l'équipe. Pour les actualités, le
  filtre `publie: true` s'applique à toute personne non connectée.
- **Limite constatée** : le projet n'emploie **ni `GROUP BY` ni `sequelize.fn`**. Le comptage
  par statut exécute 7 requêtes (une par statut, plus le total) là où une seule requête
  `GROUP BY statut` suffirait (`VERIFICATION.md`, § 8).
- **Tests** : aucun test spécifique pendant cette analyse.

---

## 12. Transaction SQL

- **Fichier** : `backend/src/services/suppressionCompte.service.js`
- **Fonction** : `supprimerCompteEtDonnees`
- **Lignes** : 98 à 106

```javascript
// backend/src/services/suppressionCompte.service.js — lignes 98 à 106
 98 │   // 2. Suppression en base, tout ou rien (transaction)
 99 │   await sequelize.transaction(async (transaction) => {
100 │     // Documents de l'équipe sur ses enfants : sinon gardés sans enfant (SET NULL)
101 │     if (documents.length) {
102 │       await Document.destroy({ where: { id: documents.map(d => d.id) }, transaction });
103 │     }
104 │     // Le reste suit par les suppressions en cascade de la base
105 │     await User.destroy({ where: { id: user.id }, transaction });
106 │   });
```

- **Explication** : `sequelize.transaction(async (transaction) => …)` est une transaction
  **gérée** par Sequelize. Elle est validée (`COMMIT`) automatiquement si la fonction se
  termine, et annulée (`ROLLBACK`) si une erreur est levée. Chaque requête de la
  transaction reçoit l'option `{ transaction }`.
- **Règle métier** : supprimer un compte, c'est tout ou rien. Les documents déposés par
  l'équipe pour les enfants du parent sont supprimés explicitement, car leur clé
  `enfant_id` est en `SET NULL` (ils resteraient sinon sans enfant). Le reste suit par les
  cascades de la base.
- **Sécurité** : aucune suppression partielle n'est possible. Les fichiers ne sont effacés du
  disque **qu'après** la validation de la transaction (lignes 108 à 115) : si la base
  échoue, aucun fichier n'est perdu.
- **Tests** : voir § 15.

---

## 13. Transaction avec verrouillage de ligne

- **Fichier** : `backend/src/controllers/deuxFacteursController.js`
- **Fonction** : `verifier`
- **Lignes** : 43 à 73

```javascript
// backend/src/controllers/deuxFacteursController.js — lignes 43 à 73
43 │ // POST /api/auth/2fa/verifier — Vérifie le code reçu par email, puis ouvre la session
44 │ const verifier = async (req, res) => {
45 │   try {
46 │     const user = req.compte;
47 │
48 │     // Transaction + ligne verrouillée : un code ne peut pas servir deux fois,
49 │     // et des essais en parallèle ne contournent pas le compteur
50 │     const statut = await sequelize.transaction(async (transaction) => {
51 │       const ligne = await DeuxFacteurs.findByPk(user.id, { transaction, lock: transaction.LOCK.UPDATE });
52 │       const maintenant = new Date();
53 │       if (ligne?.bloque_jusqu && new Date(ligne.bloque_jusqu) > maintenant) return 'bloque';
54 │       if (!ligne?.code_empreinte || new Date(ligne.expire_le) <= maintenant) return 'expire';
55 │
56 │       if (memeEmpreinte(ligne.code_empreinte, empreinteCode(user.id, req.body.code))) {
57 │         await ligne.update({ code_empreinte: null, expire_le: null, envoye_le: null, tentatives: 0 }, { transaction });
58 │         return 'ok';
59 │       }
60 │
61 │       // Code faux : au bout de 5 erreurs sur le compte, le code est annulé et
62 │       // le compte bloqué 15 minutes (le compteur repart ensuite de zéro)
63 │       const tentatives = ligne.tentatives + 1;
64 │       if (tentatives >= MAX_TENTATIVES) {
65 │         await ligne.update({
66 │           code_empreinte: null, expire_le: null, envoye_le: null, tentatives: 0,
67 │           bloque_jusqu: new Date(maintenant.getTime() + DUREE_BLOCAGE_MS)
68 │         }, { transaction });
69 │         return 'bloque';
70 │       }
71 │       await ligne.update({ tentatives }, { transaction });
72 │       return 'faux';
73 │     });
```

- **Explication** : `findByPk(user.id, { transaction, lock: transaction.LOCK.UPDATE })`
  produit un `SELECT … FOR UPDATE`. La ligne `deux_facteurs` du compte est **verrouillée**
  jusqu'à la fin de la transaction. Une deuxième requête simultanée sur le même compte
  attend la fin de la première, puis lit l'état déjà mis à jour (code consommé ou compteur
  augmenté).
- **Règle métier** : un code n'est utilisable qu'une fois. Au bout de 5 codes faux
  (`MAX_TENTATIVES`), le code est annulé et le compte est bloqué 15 minutes
  (`DUREE_BLOCAGE_MS`).
- **Sécurité** : sans verrou, un attaquant pourrait envoyer plusieurs essais en parallèle :
  chacun lirait `tentatives = 0` avant que les autres ne l'augmentent, et la limite de 5
  serait contournée. Le code est comparé par **empreinte HMAC** (`empreinteCode`) avec une
  comparaison à temps constant (`memeEmpreinte`). Le code en clair n'est jamais stocké.
- **Tests** : aucun test de requêtes simultanées n'a été réalisé pendant cette analyse.

---

## 14. Migration SQL

- **Fichier** : `database/migrations/002_biberons_detail.sql`
- **Élément** : ajout d'une colonne `JSON` et reprise des données existantes
- **Lignes** : 1 à 29 (fichier entier)

```sql
-- database/migrations/002_biberons_detail.sql — lignes 1 à 29
 1 │ -- ============================================================
 2 │ -- MIGRATION : 002_biberons_detail.sql
 3 │ -- RÔLE      : Détail de chaque biberon dans le suivi quotidien.
 4 │ --             Avant : un compteur (biberon_nb) + UNE quantité pour
 5 │ --             tous les biberons (biberon_ml).
 6 │ --             Après : un tableau JSON [{ "heure": "08:30", "ml": 120 }]
 7 │ --             (même principe que la colonne "siestes").
 8 │ --             biberon_nb est conservé (calculé par le serveur à chaque
 9 │ --             enregistrement) ; biberon_ml devient un ancien champ.
10 │ -- À exécuter une seule fois sur une base existante (locale et AlwaysData).
11 │ -- ============================================================
12 │
13 │ ALTER TABLE suivi_quotidien
14 │   ADD COLUMN biberons JSON NULL AFTER biberon_ml;  -- Tableau [{heure, ml}] : un élément par biberon
15 │
16 │ -- Reprise des données existantes : N biberons de X ml → N lignes de X ml
17 │ -- (heure inconnue → null). La table "nombres" génère 0..19.
18 │ UPDATE suivi_quotidien s
19 │ SET s.biberons = (
20 │   SELECT JSON_ARRAYAGG(JSON_OBJECT('heure', NULL, 'ml', s.biberon_ml))
21 │   FROM (
22 │     SELECT 0 AS n UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4
23 │     UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9
24 │     UNION ALL SELECT 10 UNION ALL SELECT 11 UNION ALL SELECT 12 UNION ALL SELECT 13 UNION ALL SELECT 14
25 │     UNION ALL SELECT 15 UNION ALL SELECT 16 UNION ALL SELECT 17 UNION ALL SELECT 18 UNION ALL SELECT 19
26 │   ) AS nombres
27 │   WHERE nombres.n < s.biberon_nb
28 │ )
29 │ WHERE s.biberon_nb > 0 AND s.biberons IS NULL;
```

- **Explication** : la migration se fait en deux temps. `ALTER TABLE … ADD COLUMN … AFTER`
  ajoute la colonne à un emplacement précis. Ensuite, un `UPDATE` avec une sous-requête
  corrélée transforme chaque ancienne ligne : une table de nombres générée à la volée
  (`SELECT 0 UNION ALL …`) produit N lignes pour N biberons, et `JSON_ARRAYAGG` les regroupe
  en un tableau JSON. La condition `s.biberons IS NULL` évite de réécrire une ligne déjà
  convertie.
- **Règle métier** : passer d'un compteur unique (« 3 biberons de 120 ml ») à un détail par
  biberon (heure et quantité), sans perdre l'historique déjà saisi.
- **Sécurité** : aucune donnée n'est supprimée ; l'ancien champ `biberon_ml` est conservé.
- **Tests** : aucun test d'exécution de cette migration pendant cette analyse. La colonne
  `biberons` est bien présente dans la base Docker.

Autre exemple, plus court (création de table, `database/migrations/009_appareils_confiance.sql`,
lignes 15 à 24) :

```sql
-- database/migrations/009_appareils_confiance.sql — lignes 15 à 24
15 │ CREATE TABLE IF NOT EXISTS appareils_confiance (
16 │   id               INT AUTO_INCREMENT PRIMARY KEY,
17 │   user_id          INT NOT NULL,                        -- Compte concerné
18 │   cle_empreinte    CHAR(64) NOT NULL,                   -- Empreinte HMAC de la clé gardée par le navigateur
19 │   expire_le        DATETIME NOT NULL,                   -- Fin de la confiance (30 jours ou 24 heures)
20 │   created_at       DATETIME DEFAULT CURRENT_TIMESTAMP,  -- Date de la confiance (sert à recalculer la durée selon le rôle)
21 │   FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
22 │   UNIQUE KEY unique_cle (cle_empreinte),
23 │   INDEX idx_appareils_user (user_id)
24 │ );
```

---

## 15. Suppression sécurisée d'un compte

**a) Route : contrôles avant le contrôleur**

- **Fichier** : `backend/src/routes/user.routes.js` — **Lignes** : 36 à 50

```javascript
// backend/src/routes/user.routes.js — lignes 36 à 50
36 │ // DELETE /api/users/me — « Supprimer mon compte » (parents uniquement, RGPD)
37 │ // Mot de passe (si le compte en a un) + mot « SUPPRIMER » tapé en toutes lettres.
38 │ // Limite : 5 essais / 15 min (le mot de passe ne doit pas pouvoir être deviné ici)
39 │ const limiteSuppression = rateLimit({
40 │   windowMs: 15 * 60 * 1000,
41 │   max:      5,
42 │   message:  { success: false, message: 'Trop de tentatives. Réessayez dans 15 minutes.' },
43 │   standardHeaders: true,
44 │   legacyHeaders:   false
45 │ });
46 │ router.delete('/me', limiteSuppression, verifierToken, verifierRole('parent'),
47 │   [body('confirmation').equals('SUPPRIMER').withMessage('Tapez SUPPRIMER pour confirmer'),
48 │    body('password').optional().isString().isLength({ max: 200 })],
49 │   validerDonnees, userController.supprimerMonCompte
50 │ );
```

**b) Contrôleur : réauthentification et choix entre suppression et demande**

- **Fichier** : `backend/src/controllers/userController.js` — **Fonction** :
  `supprimerMonCompte` — **Lignes** : 33 à 66

```javascript
// backend/src/controllers/userController.js — lignes 33 à 66
33 │ const supprimerMonCompte = async (req, res) => {
34 │   try {
35 │     const user = await User.findByPk(req.user.id);
36 │
37 │     // Compte avec mot de passe : il est exigé (téléphone resté ouvert, etc.)
38 │     if (user.password && !(await bcrypt.compare(req.body.password || '', user.password))) {
39 │       return erreur(res, 'Mot de passe incorrect', 401);
40 │     }
41 │
42 │     if (await aUnEnfantAccepte(user.id)) {
43 │       // Demande déjà envoyée : rien de plus (pas de nouvelle notification)
44 │       if (!user.suppression_demandee_le) {
45 │         await user.update({ suppression_demandee_le: new Date() });
46 │         const superAdmins = await User.findAll({ where: { role: 'super_admin', actif: true }, attributes: ['id'] });
47 │         await Promise.all(superAdmins.map(admin => creerNotification(
48 │           admin.id,
49 │           'Demande de suppression de compte',
50 │           `${user.prenom} ${user.nom} demande la suppression de son compte et de ses données`,
51 │           'alerte',
52 │           '/admin/familles',
53 │           { code: 'suppressionDemandee', params: { parent: `${user.prenom} ${user.nom}` } }
54 │         )));
55 │       }
56 │       return succes(res, { statut: 'demande', suppression_demandee_le: user.suppression_demandee_le },
57 │         'Votre demande a été transmise à la crèche');
58 │     }
59 │
60 │     await supprimerCompteEtDonnees(user);
61 │     return succes(res, { statut: 'supprime' }, 'Votre compte et vos données ont été supprimés');
62 │   } catch (err) {
63 │     console.error('Erreur suppression de compte :', err);
64 │     return erreur(res, 'Erreur lors de la suppression du compte');
65 │   }
66 │ };
```

**c) Service : chemins de fichiers sûrs et fichiers partagés**

- **Fichier** : `backend/src/services/suppressionCompte.service.js` — **Fonctions** :
  `cheminDisque`, `fichierEncoreUtilise`, `aUnEnfantAccepte` — **Lignes** : 28 à 67

```javascript
// backend/src/services/suppressionCompte.service.js — lignes 28 à 67
28 │ // Chemin enregistré en base → fichier sur le disque (ou null si inconnu).
29 │ // Seul le NOM du fichier est repris, dans un dossier imposé : un chemin
30 │ // modifié (« ../../.env ») ne peut jamais viser un autre fichier.
31 │ const cheminDisque = (chemin) => {
32 │   if (!chemin || typeof chemin !== 'string') return null;
33 │   const propre = chemin.split('?')[0];                         // Sans signature éventuelle
34 │   const nom = path.basename(propre);
35 │   if (propre.startsWith('/prive/justificatifs/')) return path.join(DOSSIER_PRIVE, 'justificatifs', nom);
36 │   const dossier = propre.split('/')[2];                         // "/uploads/<dossier>/<fichier>"
37 │   if (propre.startsWith('/uploads/') && DOSSIERS_FAMILLE.includes(dossier)) return path.join(RACINE_UPLOADS, dossier, nom);
38 │   return null;
39 │ };
40 │
41 │ // Colonnes de la base qui peuvent pointer vers un fichier des dossiers famille
42 │ const COLONNES_FICHIERS = [
43 │   ['users', 'avatar'], ['enfants', 'photo'], ['documents', 'chemin_fichier'],
44 │   ['inscription_documents', 'fichier_path'], ['absences', 'justificatif'], ['messages', 'piece_jointe'],
45 │   ['galerie_photos', 'chemin_original'], ['galerie_photos', 'chemin_web'], ['galerie_photos', 'chemin_miniature']
46 │ ];
47 │
48 │ // Vrai si un fichier est encore utilisé par une AUTRE ligne de la base.
49 │ // Appelé après la suppression du compte : ses propres lignes n'existent
50 │ // plus, donc toute référence restante appartient à quelqu'un d'autre et
51 │ // le fichier est conservé (défense contre un chemin enregistré à tort).
52 │ const fichierEncoreUtilise = async (cheminFichier) => {
53 │   const nom = path.basename(cheminFichier).replace(/[\\%_]/g, c => `\\${c}`); // Échappe les jokers de LIKE
54 │   for (const [table, colonne] of COLONNES_FICHIERS) {
55 │     const [lignes] = await sequelize.query(
56 │       `SELECT 1 FROM ${table} WHERE ${colonne} LIKE :motif LIMIT 1`, // Tables et colonnes : liste fixe ci-dessus
57 │       { replacements: { motif: `%${nom}%` } }
58 │     );
59 │     if (lignes.length) return true;
60 │   }
61 │   return false;
62 │ };
63 │
64 │ // Vrai si le parent a au moins un enfant ACCEPTÉ à la crèche (inscrit ou
65 │ // accueilli) : la suppression passe alors par l'équipe
66 │ const aUnEnfantAccepte = async (userId) =>
67 │   (await Inscription.count({ where: { user_id: userId, statut: 'accepte' } })) > 0;
```

**d) Service : collecte des fichiers, transaction, effacement du disque**

- **Fichier** : `backend/src/services/suppressionCompte.service.js` — **Fonction** :
  `supprimerCompteEtDonnees` — **Lignes** : 69 à 116

```javascript
// backend/src/services/suppressionCompte.service.js — lignes 69 à 116
 69 │ // Supprime le compte et toutes ses données, puis ses fichiers.
 70 │ // Renvoie le nombre de fichiers supprimés du disque.
 71 │ const supprimerCompteEtDonnees = async (user) => {
 72 │   // 1. Liste des fichiers à supprimer (lue AVANT la suppression en base)
 73 │   const enfants    = await Enfant.findAll({ where: { user_id: user.id }, attributes: ['id', 'photo'] });
 74 │   const idsEnfants = enfants.map(e => e.id);
 75 │   const surLesEnfants = idsEnfants.length ? [{ enfant_id: { [Op.in]: idsEnfants } }] : [];
 76 │
 77 │   const [documents, pieces, absences, messages] = await Promise.all([
 78 │     // Documents du parent + documents déposés par l'équipe pour ses enfants
 79 │     Document.findAll({ where: { [Op.or]: [{ user_id: user.id }, ...surLesEnfants] }, attributes: ['id', 'chemin_fichier'] }),
 80 │     // Pièces justificatives de ses demandes d'inscription
 81 │     InscriptionDocument.findAll({
 82 │       include: [{ model: Inscription, as: 'inscription', where: { user_id: user.id }, attributes: [] }],
 83 │       attributes: ['fichier_path']
 84 │     }),
 85 │     Absence.findAll({ where: { [Op.or]: [{ user_id: user.id }, ...surLesEnfants] }, attributes: ['justificatif'] }),
 86 │     Message.findAll({ where: { [Op.or]: [{ expediteur_id: user.id }, { destinataire_id: user.id }] }, attributes: ['piece_jointe'] })
 87 │   ]);
 88 │
 89 │   const fichiers = [
 90 │     user.avatar,
 91 │     ...enfants.map(e => e.photo),
 92 │     ...documents.map(d => d.chemin_fichier),
 93 │     ...pieces.map(p => p.fichier_path),
 94 │     ...absences.map(a => a.justificatif),
 95 │     ...messages.map(m => m.piece_jointe)
 96 │   ].map(cheminDisque).filter(Boolean);
 97 │
 98 │   // 2. Suppression en base, tout ou rien (transaction)
 99 │   await sequelize.transaction(async (transaction) => {
100 │     // Documents de l'équipe sur ses enfants : sinon gardés sans enfant (SET NULL)
101 │     if (documents.length) {
102 │       await Document.destroy({ where: { id: documents.map(d => d.id) }, transaction });
103 │     }
104 │     // Le reste suit par les suppressions en cascade de la base
105 │     await User.destroy({ where: { id: user.id }, transaction });
106 │   });
107 │
108 │   // 3. Fichiers supprimés du disque une fois la base à jour, SAUF ceux
109 │   //    encore utilisés par une autre famille ou par la galerie
110 │   let supprimes = 0;
111 │   for (const fichier of new Set(fichiers)) {
112 │     if (await fichierEncoreUtilise(fichier)) continue;
113 │     await fs.promises.unlink(fichier).then(() => { supprimes++; }).catch(() => {}); // Déjà absent : rien à faire
114 │   }
115 │   return supprimes;
116 │ };
```

- **Explication** : la suppression suit quatre étapes.
  1. La route vérifie le jeton, le rôle `parent`, le mot `SUPPRIMER` et la forme du mot de
     passe, et limite le débit à 5 essais par 15 minutes.
  2. Le contrôleur exige le mot de passe et choisit entre deux cas : **demande à la
     crèche**, si un enfant est accepté, ou **suppression immédiate** sinon.
  3. Le service lit la liste des fichiers **avant** la suppression en base, car les lignes
     qui les référencent vont disparaître.
  4. Le service supprime en base dans une transaction, puis efface les fichiers.
- **Règle métier** (RG20) : un parent sans enfant accepté peut supprimer son compte
  immédiatement. Si un enfant est inscrit ou accueilli, la crèche organise le départ ; la
  date de la demande est enregistrée (`suppression_demandee_le`, migration 010) et les
  super admins sont notifiés une seule fois.
- **Sécurité** :
  - **réauthentification** par mot de passe, confirmation explicite et limitation de débit ;
  - **transaction** : tout ou rien en base ;
  - `cheminDisque` ne garde que le **nom** du fichier, placé dans un dossier imposé :
    un chemin forgé comme `../../.env` ne peut pas viser un autre fichier ;
  - `fichierEncoreUtilise` : un fichier encore référencé par une **autre** ligne de la base
    est conservé. La requête `LIKE` est paramétrée (`:motif`), et les jokers `%`, `_` et
    `\` sont échappés. Les noms de tables et de colonnes viennent d'une liste fixe
    (`COLONNES_FICHIERS`), jamais de l'utilisateur ;
  - les photos de groupe de la galerie restent à la crèche : seul le lien vers l'enfant
    disparaît (cascade sur `photo_enfants`).
- **Tests (manuels, 26/11/2026, Docker local, comptes fictifs — DP-03, § 6.2)** :

| Cas | Résultat obtenu |
|---|---|
| Sans le mot SUPPRIMER | 400 — « Tapez SUPPRIMER pour confirmer » |
| Mauvais mot de passe | 401 — « Mot de passe incorrect » |
| Aucun enfant accepté | 200 — compte, enfant et documents supprimés ; 4 fichiers sur 4 effacés du disque |
| Enfant accepté | 200 — compte conservé, date de demande enregistrée, 1 notification par super admin actif |
| Deuxième demande | 200 — aucune nouvelle notification |
| Compte de l'équipe | 403 — « Accès refusé : permissions insuffisantes » |
| 6ᵉ essai en 15 minutes | 429 — limitation de débit |
| Chemin malveillant pointant vers le fichier d'une autre famille | Fichier de l'autre famille **conservé** ; seul l'avatar du compte supprimé est effacé |

- **Limites** : il n'existe pas d'export des données en libre-service. La limitation de débit
  est gardée en mémoire et repart à zéro au redémarrage du serveur.

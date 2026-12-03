# 📘 DP-03 — Développer des composants métier
# Dossier professionnel — Titre CDA (RNCP37873)
# Activité-type 1 : Développer une application sécurisée
# Projet : Les Coccinelles (plateforme web d'une crèche associative)

> **Source des extraits** : code du dépôt au commit `e67fb63` (branche `main`, 26/11/2026).
> Tous les extraits sont copiés **sans modification** depuis les fichiers indiqués ;
> les numéros de lignes correspondent à ce commit.
> Aucune clé secrète, aucun mot de passe, aucun jeton réel ni aucune donnée
> personnelle n'est reproduit dans ce document.
>
> **Tests** : le projet ne contient **pas de suite de tests automatisés**
> (aucun script `test` dans `package.json`, aucun fichier `*.test.js`).
> Les résultats indiqués proviennent de **tests manuels** réalisés le 26/11/2026
> sur l'environnement Docker local (appels à l'API avec des comptes fictifs
> créés puis supprimés, au moyen de scripts temporaires non conservés dans le
> dépôt). Lorsqu'aucun test n'a été réalisé, c'est indiqué.

---

## Sommaire

1. [Gestion des inscriptions](#1-gestion-des-inscriptions)
2. [Authentification et autorisations](#2-authentification-et-autorisations)
3. [Suivi quotidien](#3-suivi-quotidien)
4. [Galerie et consentement parental](#4-galerie-et-consentement-parental)
5. [Protection des fichiers](#5-protection-des-fichiers)
6. [Vérifications complémentaires](#6-vérifications-complémentaires)
7. [Incohérences entre la documentation et le code](#7-incohérences-entre-la-documentation-et-le-code)

Architecture rappelée : **route** (chaîne de middlewares) → **validation**
(express-validator) → **contrôleur** (règles métier) → **modèle Sequelize** →
**MySQL / MariaDB**. Les réponses suivent le format `{ success, data, message }`.

---

## 1. Gestion des inscriptions

### 1.1 Chaîne de traitement d'une demande d'inscription

- **Fichier** : `backend/src/routes/inscription.routes.js`
- **Élément** : route `POST /api/inscriptions`
- **Lignes** : 28 à 33

```js
// POST /api/inscriptions — Créer une demande d'inscription
// Ordre : création de comptes ouverte (Admin → Paramètres) → fichiers reçus →
// contenu réel vérifié → champs validés → création
router.post('/',                   verifierToken, verifierCreationComptesOuverte, dossierJustificatifs, uploadDocument.array('fichiers', 20),
  verifierContenuFichiers, validerCreationInscription, inscriptionController.creer);
```

- **Explication** : la requête traverse une suite de contrôles avant d'atteindre
  le contrôleur : identité du parent, ouverture des inscriptions par le super
  admin, réception des pièces justificatives, vérification du **contenu réel**
  des fichiers, validation des champs.
- **Règle métier** : les demandes ne sont acceptées que si le super admin a
  ouvert la création de comptes (lancement en deux temps du projet).
- **Sécurité** : défense en profondeur ; chaque middleware peut interrompre la
  requête. Les fichiers refusés sont supprimés du disque.

### 1.2 Création d'une demande d'inscription — contrôles métier

- **Fichier** : `backend/src/controllers/inscriptionController.js`
- **Fonction** : `creer`
- **Lignes** : 101 à 129

```js
const creer = async (req, res) => {
  const fichiers = req.files || [];
  try {
    // Toutes les pièces justificatives sont obligatoires
    if (fichiers.length < NB_PIECES_OBLIGATOIRES) {
      supprimerFichiers(fichiers);
      return erreur(res, `Les ${NB_PIECES_OBLIGATOIRES} documents obligatoires doivent être fournis`, 400);
    }

    // Vérifier que l'enfant appartient bien au parent connecté
    const enfant = await Enfant.findOne({ where: { id: req.body.enfant_id, user_id: req.user.id } });
    if (!enfant) { supprimerFichiers(fichiers); return erreur(res, 'Enfant non trouvé', 404); }

    // La date de début ne peut pas précéder la naissance de l'enfant
    // (la date passée est déjà refusée par le validateur)
    const naissance = String(enfant.date_naissance).slice(0, 10);
    if (req.body.date_debut_souhaitee < naissance) {
      supprimerFichiers(fichiers);
      return erreur(res, 'La date de début souhaitée ne peut pas être antérieure à la naissance de l\'enfant', 400);
    }

    // Une seule demande active par enfant
    const demandeActive = await Inscription.findOne({
      where: { enfant_id: enfant.id, statut: STATUTS_ACTIFS }
    });
    if (demandeActive) {
      supprimerFichiers(fichiers);
      return erreur(res, `${enfant.prenom} ${enfant.nom} a déjà une demande d'inscription en cours ou acceptée`, 409);
    }
```

- **Explication** : avant d'enregistrer quoi que ce soit, le contrôleur vérifie
  le nombre de pièces, la propriété de l'enfant, la cohérence des dates et
  l'absence de demande en cours. À chaque refus, les fichiers déjà reçus sont
  supprimés.
- **Règles métier** :
  - `NB_PIECES_OBLIGATOIRES = 6` (ligne 60), dont le livret de famille ;
  - une demande ne peut porter que sur **un enfant du parent connecté** ;
  - date de début ≥ date de naissance ;
  - une seule demande active par enfant (statuts `en_attente`, `en_cours`,
    `incomplet`, `liste_attente`, `accepte` — ligne 69).
- **Sécurité** : contrôle de propriété (`user_id: req.user.id`) contre les accès
  à l'enfant d'une autre famille (IDOR) ; codes HTTP adaptés (400, 404, 409).

### 1.3 Création de la demande — enregistrement et pièces justificatives

- **Fichier** : `backend/src/controllers/inscriptionController.js`
- **Fonction** : `creer`
- **Lignes** : 138 à 157

```js
    // Champs autorisés uniquement (jamais statut, commentaire_admin... envoyés
    // par le parent). En multipart tout arrive en texte : '' → null, JSON parsé.
    const { enfant_id, date_debut_souhaitee, jours_souhaites, temps_accueil, commentaire_parent, preinscription } = req.body;
    const inscription = await Inscription.create({
      enfant_id,
      user_id:              req.user.id,
      date_debut_souhaitee: date_debut_souhaitee || null,
      jours_souhaites:      jours_souhaites || null,
      temps_accueil:        temps_accueil || null,
      commentaire_parent:   commentaire_parent || null,
      preinscription:       typeof preinscription === 'string' ? JSON.parse(preinscription) : preinscription
    });

    // Rattacher les pièces justificatives (labels[] dans le même ordre que les fichiers)
    await Promise.all(fichiers.map((f, i) => InscriptionDocument.create({
      inscription_id: inscription.id,
      label:          labelsEnvoyes[i] || f.originalname,
      fichier_path:   cheminPrive(f),                 // Stockage privé (hors dossier public)
      fichier_nom:    f.originalname
    })));
```

- **Explication** : seuls les champs prévus sont repris du formulaire ; le
  parent ne peut pas fixer lui-même le statut ni le commentaire de l'équipe.
  Les pièces sont rangées dans un **stockage privé**, hors du dossier servi
  publiquement.
- **Règle métier** : une demande créée est toujours `en_attente` (valeur par
  défaut du modèle) ; c'est l'équipe qui la fait évoluer.
- **Sécurité** : liste blanche des champs (protection contre l'affectation de
  masse) ; `user_id` imposé par le serveur ; justificatifs inaccessibles par URL.

### 1.4 Validation des données reçues

- **Fichier** : `backend/src/validators/inscription.validator.js`
- **Élément** : `reglesCreation` (règles express-validator)
- **Lignes** : 64 à 91

```js
const reglesCreation = [
  // Enfant concerné (l'appartenance au parent est vérifiée dans le contrôleur)
  body('enfant_id').isInt({ min: 1 }).withMessage('Enfant invalide'),

  // Date de début : obligatoire, valide, pas dans le passé
  // (la comparaison avec la date de naissance se fait dans le contrôleur)
  body('date_debut_souhaitee')
    .matches(RE_DATE).withMessage('Date de début souhaitée requise (AAAA-MM-JJ)')
    .bail()
    .custom(v => !isNaN(new Date(`${v}T00:00:00Z`))).withMessage('Date de début invalide')
    .bail()
    .custom(v => v >= aujourdhuiParis()).withMessage('La date de début souhaitée ne peut pas être dans le passé'),

  // Type d'accueil
  body('temps_accueil').isIn(TYPES_ACCUEIL).withMessage('Type d\'accueil invalide'),

  // Jours : liste "Lundi,Mardi" cohérente avec le type d'accueil
  body('jours_souhaites').custom((valeur, { req }) => {
    const jours = txt(valeur) ? txt(valeur).split(',') : [];                  // Liste des jours
    if (jours.some(j => !JOURS.includes(j))) throw new Error('Jour d\'accueil invalide');
    if (new Set(jours).size !== jours.length) throw new Error('Jour d\'accueil en double');
    if (req.body.temps_accueil === 'temps_plein' && jours.length !== 5)
      throw new Error('Temps plein : les 5 jours (lundi au vendredi) doivent être sélectionnés');
    if (req.body.temps_accueil === 'temps_partiel' && (jours.length < 2 || jours.length > 3))
      throw new Error('Temps partiel : choisissez 2 ou 3 jours');
    req.body.jours_souhaites = jours.join(',');                               // Valeur nettoyée
    return true;
  }),
```

- **Explication** : chaque champ est contrôlé côté serveur avec les mêmes règles
  que le formulaire React : le serveur ne fait jamais confiance au navigateur.
  La fiche de pré-inscription (JSON) est contrôlée aux lignes 97 à 124 :
  coordonnées des parents, place dans la fratrie, numéro de sécurité sociale
  (clé de contrôle modulo 97, fonction `nirValide` lignes 29 à 36) et numéro
  CAF (7 chiffres).
- **Règles métier** : date au format AAAA-MM-JJ et non passée (fuseau
  Europe/Paris) ; temps plein = 5 jours, temps partiel = 2 ou 3 jours.
- **Sécurité** : validation centralisée ; en cas d'erreur, `verifierResultat`
  (lignes 127 à 138, ci-dessous) répond 400 et **supprime les fichiers déjà
  reçus**.

```js
// Résultat de la validation : 400 + suppression des fichiers déjà reçus
const verifierResultat = (req, res, next) => {
  const erreurs = validationResult(req);
  if (erreurs.isEmpty()) return next();
  const fichiers = req.files || (req.file ? [req.file] : []);
  fichiers.forEach(f => fs.unlink(f.path, () => {}));                          // Rien ne reste sur le disque
  return res.status(400).json({
    success: false,
    message: erreurs.array()[0].msg,                                           // 1re erreur, lisible
    erreurs: erreurs.array()
  });
};
```

### 1.5 Modification du statut par le super administrateur

- **Fichiers** : `backend/src/routes/inscription.routes.js` (ligne 42) et
  `backend/src/controllers/inscriptionController.js`
- **Fonction** : `changerStatut`
- **Lignes** : 235 à 251

```js
router.patch('/:id/statut',        verifierToken, verifierRole('super_admin'), inscriptionController.changerStatut);
```

```js
// PATCH /api/inscriptions/:id/statut (admin)
const changerStatut = async (req, res) => {
  try {
    const { statut, commentaire_admin } = req.body;
    const inscription = await Inscription.findByPk(req.params.id);
    if (!inscription) return erreur(res, 'Inscription non trouvée', 404);

    await inscription.update({
      statut,
      commentaire_admin: commentaire_admin || inscription.commentaire_admin,
      traite_par:        req.user.id,
      date_traitement:   new Date()
    });

    // Notifier le parent du changement de statut (cloche + email)
    const enfant = await Enfant.findByPk(inscription.enfant_id);
    await notifierStatutInscription(inscription.user_id, statut, `${enfant.prenom} ${enfant.nom}`, inscription.id);
```

- **Explication** : seul le **super admin** peut changer le statut d'une demande
  (`verifierRole('super_admin')`). Le serveur enregistre qui a traité la demande
  et quand (`traite_par`, `date_traitement`), puis prévient le parent.
- **Règle métier** : statuts possibles (ENUM du modèle `Inscription`) :
  `en_attente`, `en_cours`, `incomplet`, `accepte`, `refuse`, `liste_attente`.
- **Sécurité** : contrôle de rôle ; traçabilité de l'auteur du traitement.
- ⚠️ **Point d'amélioration constaté** : la route n'a **pas de règle
  express-validator** sur `statut`. Test réalisé le 26/11/2026 :
  `Inscription.build({ statut: 'nimporte_quoi' }).validate()` → la valeur est
  **acceptée par le modèle**. Une valeur hors liste ne serait refusée que par la
  colonne `ENUM` de la base (mode strict), avec une erreur 500 au lieu d'une
  erreur 400 claire. Amélioration proposée : ajouter
  `body('statut').isIn([...])` sur la route.

### 1.6 Envoi d'une notification au parent

- **Fichier** : `backend/src/services/notification.service.js`
- **Fonction** : `notifierStatutInscription`
- **Lignes** : 28 à 40

```js
const notifierStatutInscription = async (userId, statut, prenomEnfant, inscriptionId) => {
  const messages = {
    accepte:       `La demande d'inscription de ${prenomEnfant} a été acceptée.`,
    refuse:        `La demande d'inscription de ${prenomEnfant} a été refusée.`,
    incomplet:     `Des documents manquent pour le dossier de ${prenomEnfant}.`,
    liste_attente: `${prenomEnfant} est en liste d'attente.`
  };

  const message = messages[statut] || `Statut de l'inscription de ${prenomEnfant} mis à jour.`;

  await creerNotification(userId, 'Mise à jour inscription', message, 'inscription', `/parent/mes-enfants?demande=${inscriptionId}`,
    { code: 'statutInscription', params: { statut, enfant: prenomEnfant } });
};
```

Complété par l'email envoyé dans `changerStatut`
(`inscriptionController.js`, lignes 253 à 268) :

```js
    // Email : un échec d'envoi (SMTP indisponible...) ne bloque pas le changement de statut
    try {
      const parent = await User.findByPk(inscription.user_id);
      if (parent?.email) {
        await envoyerStatutInscription({
          email:         parent.email,
          prenom:        parent.prenom,
          prenomEnfant:  `${enfant.prenom} ${enfant.nom}`,
          statut,
          commentaire:   inscription.commentaire_admin,
          inscriptionId: inscription.id
        });
      }
    } catch (errMail) {
      console.error('Erreur email statut inscription :', errMail.message);
    }
```

- **Explication** : le parent reçoit une notification dans l'application
  (cloche) et un email. La notification stocke un **code de traduction**
  (`statutInscription`) et des paramètres : le texte s'affiche en français ou
  en anglais selon la langue du parent.
- **Règle métier** : un échec d'envoi d'email **ne bloque pas** le changement
  de statut (l'action métier principale reste enregistrée).
- **Sécurité** : la notification est rattachée au seul `user_id` du parent
  propriétaire de la demande.

---

## 2. Authentification et autorisations

### 2.1 Middleware `verifierToken`

- **Fichier** : `backend/src/middlewares/auth.middleware.js`
- **Fonction** : `verifierToken`
- **Lignes** : 20 à 50 (début de la fonction ligne 7)

```js
  try {
    // Vérifier et décoder le token
    const decoded = verifierAccessToken(token);

    // Récupérer l'utilisateur en base de données
    const user = await User.findByPk(decoded.id, {
      attributes: { exclude: ['password', 'refresh_token', 'token_reset'] } // Exclure les données sensibles
    });

    if (!user || !user.actif) {
      // Utilisateur introuvable ou désactivé
      return res.status(401).json({
        success: false,
        message: 'Utilisateur non trouvé ou compte désactivé'
      });
    }

    if (user.role === 'parent' && !(await espaceParentsOuvert())) {
      // Espace parents fermé : un jeton parent encore valide est refusé
      return res.status(403).json({ success: false, message: MESSAGE_ESPACE_FERME });
    }

    req.user = user; // Attacher l'utilisateur à la requête pour les prochains middlewares
    next();          // Passer au middleware suivant
  } catch (err) {
    // Token invalide ou expiré
    return res.status(403).json({
      success: false,
      message: 'Token invalide ou expiré'
    });
  }
```

- **Explication** : le jeton d'accès JWT (en-tête `Authorization: Bearer …`,
  lignes 9 à 18) est vérifié, puis l'utilisateur est **relu en base** à chaque
  requête. Un compte désactivé est donc refusé immédiatement, même avec un
  jeton encore valide.
- **Règles métier** : jeton d'accès valable 15 minutes (`config/jwt.js`,
  ligne 9) ; quand le super admin ferme l'espace parents, les parents déjà
  connectés sont refusés.
- **Sécurité** : signature JWT ; données sensibles exclues de `req.user`
  (mot de passe, refresh token, jeton de réinitialisation).

### 2.2 Middleware `verifierRole`

- **Fichier** : `backend/src/middlewares/role.middleware.js`
- **Fonction** : `verifierRole`
- **Lignes** : 5 à 25

```js
const verifierRole = (...rolesAutorises) => {
  return (req, res, next) => {
    // verifierToken doit être appelé avant ce middleware
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentification requise'
      });
    }

    // Vérifier que le rôle de l'utilisateur est dans la liste autorisée
    if (!rolesAutorises.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Accès refusé : permissions insuffisantes'
      });
    }

    next(); // Rôle autorisé, continuer
  };
};
```

- **Explication** : fabrique de middleware qui reçoit la liste des rôles
  autorisés, par exemple `verifierRole('admin', 'super_admin')`.
- **Règle métier** : 3 rôles — `parent`, `admin` (partie « Quotidien »),
  `super_admin` (tout, dont la configuration).
- **Sécurité** : contrôle d'accès basé sur les rôles (RBAC) ; 401 si non
  authentifié, 403 si rôle insuffisant.

### 2.3 Vérification de la propriété des ressources

- **Fichier** : `backend/src/controllers/inscriptionController.js`
- **Fonction** : `getInscription`
- **Lignes** : 181 à 199

```js
const getInscription = async (req, res) => {
  try {
    const filtre = req.user.role === 'parent'
      ? { id: req.params.id, user_id: req.user.id }
      : { id: req.params.id };

    const inscription = await Inscription.findOne({
      where: filtre,
      include: [
        { model: Enfant, as: 'enfant' },
        { model: User,   as: 'parent', attributes: ['id', 'prenom', 'nom', 'email', 'telephone'] }
      ]
    });
    if (!inscription) return erreur(res, 'Inscription non trouvée', 404);
    return succes(res, inscription);
  } catch (err) {
    return erreur(res, 'Erreur lors de la récupération');
  }
};
```

- **Explication** : pour un parent, la recherche ajoute toujours la condition
  `user_id: req.user.id`. Une demande appartenant à une autre famille donne le
  même résultat qu'une demande inexistante (404).
- **Règle métier** : *un parent ne voit que les données de ses enfants*.
- **Sécurité** : protection contre l'IDOR (accès à une ressource en changeant
  l'identifiant dans l'URL) ; le 404 ne révèle pas l'existence de la ressource.

Même principe pour les fichiers de pièces justificatives (`lireDocument`,
lignes 390 à 401), complété par un contrôle du type réel du fichier et des
en-têtes `nosniff` et `Content-Security-Policy: sandbox` (lignes 406 à 412).

**Liste blanche des champs d'un enfant** — `backend/src/controllers/enfantController.js`,
lignes 5 à 11 (utilisée lignes 35 et 68) :

```js
// Champs qu'un formulaire peut modifier (liste blanche). Tout le reste est
// ignoré : user_id (déplacer l'enfant sur un autre compte), photo (chemin de
// fichier : la suppression de compte effacerait le fichier d'une autre
// famille), actif, jours_presence (route dédiée)...
const CHAMPS_MODIFIABLES = ['prenom', 'nom', 'date_naissance', 'sexe', 'allergies', 'medicaments', 'medecin_nom', 'medecin_tel'];
const champsAutorises = (corps) =>
  Object.fromEntries(CHAMPS_MODIFIABLES.filter(c => corps[c] !== undefined).map(c => [c, corps[c]]));
```

- **Contexte** : avant le commit `e67fb63`, `Enfant.create({ ...req.body })`
  et `enfant.update(req.body)` acceptaient n'importe quel champ ; un parent
  aurait pu envoyer un autre `user_id`. Faille détectée par une revue de
  sécurité automatisée, puis corrigée.
- **Tests (manuels, 26/11/2026, Docker local)** : création et modification
  d'un enfant en envoyant `photo`, `user_id` et `actif` → **201 / 200**,
  `photo` = `null`, `user_id` inchangé (le parent connecté), `actif` = `true` :
  les champs imposés sont **ignorés**.

### 2.4 Vérification du code 2FA

- **Fichier** : `backend/src/controllers/deuxFacteursController.js`
- **Fonction** : `verifier`
- **Lignes** : 44 à 59

```js
const verifier = async (req, res) => {
  try {
    const user = req.compte;

    // Transaction + ligne verrouillée : un code ne peut pas servir deux fois,
    // et des essais en parallèle ne contournent pas le compteur
    const statut = await sequelize.transaction(async (transaction) => {
      const ligne = await DeuxFacteurs.findByPk(user.id, { transaction, lock: transaction.LOCK.UPDATE });
      const maintenant = new Date();
      if (ligne?.bloque_jusqu && new Date(ligne.bloque_jusqu) > maintenant) return 'bloque';
      if (!ligne?.code_empreinte || new Date(ligne.expire_le) <= maintenant) return 'expire';

      if (memeEmpreinte(ligne.code_empreinte, empreinteCode(user.id, req.body.code))) {
        await ligne.update({ code_empreinte: null, expire_le: null, envoye_le: null, tentatives: 0 }, { transaction });
        return 'ok';
      }
```

Empreinte du code — `backend/src/services/deuxFacteurs.service.js`, lignes 27 à 33 :

```js
// ── Code de connexion ────────────────────────────────────────
// L'identifiant du compte entre dans l'empreinte : un code ne vaut que pour son compte
const empreinteCode = (userId, code) =>
  crypto.createHmac('sha256', cleDerivee('code-connexion')).update(`${userId}:${code}`).digest('hex');

// Compare deux empreintes en temps constant
const memeEmpreinte = (a, b) => crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
```

- **Explication** : après le mot de passe, aucune session n'est ouverte ; un
  code à 6 chiffres (`crypto.randomInt`) est envoyé par email. La base ne
  conserve que son **empreinte HMAC-SHA256**. La vérification se fait dans une
  transaction avec verrouillage de ligne ; un code juste est effacé
  (usage unique).
- **Règles métier** : code valable 10 minutes ; un nouveau code au maximum
  par minute (`DUREE_CODE_MS`, `DELAI_RENVOI_MS` du service).
- **Sécurité** : code jamais stocké en clair ; clé HMAC dérivée par HKDF ;
  comparaison en temps constant (pas d'attaque temporelle) ; verrou
  `LOCK.UPDATE` contre les essais simultanés ; jeton d'étape signé avec une
  clé dédiée (`verifierJetonEtape`), jamais accepté comme jeton de session.

### 2.5 Compteur de tentatives incorrectes

- **Fichier** : `backend/src/controllers/deuxFacteursController.js`
- **Fonction** : `verifier` (constantes lignes 10 à 13)
- **Lignes** : 10 à 13 et 61 à 72

```js
// Le compteur d'erreurs est propre au COMPTE (il n'est pas remis à zéro quand
// un nouveau code est envoyé) : au maximum 5 codes faux par tranche de 15 minutes.
const MAX_TENTATIVES   = 5;               // Codes faux (tous codes confondus) avant blocage
const DUREE_BLOCAGE_MS = 15 * 60 * 1000;  // 15 minutes sans nouveau code ensuite
```

```js
      // Code faux : au bout de 5 erreurs sur le compte, le code est annulé et
      // le compte bloqué 15 minutes (le compteur repart ensuite de zéro)
      const tentatives = ligne.tentatives + 1;
      if (tentatives >= MAX_TENTATIVES) {
        await ligne.update({
          code_empreinte: null, expire_le: null, envoye_le: null, tentatives: 0,
          bloque_jusqu: new Date(maintenant.getTime() + DUREE_BLOCAGE_MS)
        }, { transaction });
        return 'bloque';
      }
      await ligne.update({ tentatives }, { transaction });
      return 'faux';
```

- **Explication** : chaque code faux incrémente un compteur **attaché au
  compte**, pas au code. Le service le précise
  (`deuxFacteurs.service.js`, lignes 35 à 41) : demander un nouveau code ne
  remet pas le compteur à zéro, sinon on pourrait essayer des codes sans fin.
- **Règle métier** : 5 codes faux maximum.
- **Sécurité** : protection contre la force brute (10⁶ combinaisons possibles).
  En complément, la route est limitée à 30 requêtes / 15 min par adresse IP
  (`limite2fa`, `auth.routes.js`).

### 2.6 Blocage temporaire du compte

- **Fichier** : `backend/src/controllers/deuxFacteursController.js`
- **Fonction** : `verifier`
- **Lignes** : 53 (contrôle), 64 à 69 (pose du blocage), 75 (réponse)

```js
      if (ligne?.bloque_jusqu && new Date(ligne.bloque_jusqu) > maintenant) return 'bloque';
```

```js
    if (statut === 'bloque') return erreur(res, MESSAGE_BLOQUE, 429);
```

- **Explication** : à la 5ᵉ erreur, le code en cours est annulé et
  `bloque_jusqu` est fixé à maintenant + 15 minutes. Pendant ce délai, toute
  vérification répond **429 Too Many Requests**, et aucun nouveau code n'est
  envoyé (`envoyerNouveauCode` renvoie `'bloque'`).
- **Règle métier** : blocage de 15 minutes ; le compteur repart de zéro après.
- **Sécurité** : limitation de débit au niveau du compte, en plus de la
  limitation par IP.

### 2.7 Appareils de confiance (« Faire confiance à cet appareil »)

- **Fichier** : `backend/src/services/appareilsConfiance.service.js`
- **Fonctions** : `dureeHeures`, `estAppareilDeConfiance`, `ajouterAppareil`, `oublierAppareils`
- **Lignes** : 24 à 49

```js
// Durée de confiance selon le rôle (en heures)
const dureeHeures = (role) => (role === 'parent' ? 30 * 24 : 24);

// Clé dédiée à cet usage, dérivée de JWT_SECRET (comme le code 2FA)
const cleHmac = () => Buffer.from(
  crypto.hkdfSync('sha256', process.env.JWT_SECRET, 'les-coccinelles-2fa', 'appareil-confiance', 32)
);

// L'identifiant du compte entre dans l'empreinte : une clé ne vaut que pour son compte
const empreinte = (userId, cle) =>
  crypto.createHmac('sha256', cleHmac()).update(`${userId}:${cle}`).digest('hex');

// Forme attendue d'une clé : 64 caractères hexadécimaux (32 octets aléatoires)
const cleValide = (cle) => typeof cle === 'string' && /^[a-f0-9]{64}$/.test(cle);

// Vrai si ce navigateur est un appareil de confiance encore valable pour ce compte
const estAppareilDeConfiance = async (user, cle) => {
  if (!cleValide(cle)) return false;
  const appareil = await AppareilConfiance.findOne({
    where: { user_id: user.id, cle_empreinte: empreinte(user.id, cle), expire_le: { [Op.gt]: new Date() } }
  });
  if (!appareil) return false;
  // Durée recalculée avec le rôle actuel (ex : parent devenu admin → 24 h)
  const finSelonRole = new Date(appareil.created_at).getTime() + dureeHeures(user.role) * HEURE_MS;
  return finSelonRole > Date.now();
};
```

Utilisation à la connexion — `backend/src/controllers/authController.js`, lignes 48 à 59 :

```js
// Mot de passe ou compte Google valide : il reste à donner le code reçu par email,
// sauf si ce navigateur est un appareil de confiance encore valable
// (30 jours parents, 24 h équipe) : la session s'ouvre alors directement.
// cleAppareil : clé envoyée par le navigateur (champ « appareil », facultatif)
const demanderDeuxFacteurs = async (res, user, cleAppareil) => {
  if (await estAppareilDeConfiance(user, cleAppareil)) {
    return succes(res, await creerSession(user), 'Connexion réussie');
  }
  const etape = await etapeDeuxFacteurs(user);
  if (etape.bloque) return erreur(res, 'Trop de codes incorrects. Réessayez dans 15 minutes.', 429);
  return succes(res, etape, 'Code de vérification requis');
};
```

- **Explication** : après un code valide, la case (décochée par défaut) fait
  remettre au navigateur une clé aléatoire de 32 octets (`ajouterAppareil`,
  lignes 53 à 68). Aux connexions suivantes, **après vérification du mot de
  passe**, cette clé dispense du code email. La confiance est supprimée quand
  le mot de passe change (`oublierAppareils`, ligne 71, appelée dans
  `authController.js` ligne 382 et `userController.js` ligne 100).
- **Règles métier** : 30 jours pour un parent, 24 heures pour l'équipe ; la
  durée suit le **rôle actuel** ; 10 appareils au maximum par compte.
- **Sécurité** : seule l'empreinte HMAC est en base (table
  `appareils_confiance`, migration 009) ; clé liée au compte ; format validé
  par la route (`regleAppareil`, `auth.routes.js` ligne 50) ; le mot de passe
  et l'anti-robot restent toujours exigés.
- **Tests (manuels, 26/11/2026, Docker local, compte admin de démonstration)** :

| Cas | Résultat obtenu |
|---|---|
| Connexion sans clé | 200 — code demandé, durée proposée 24 h |
| Case envoyée avec la valeur « oui » | 400 — « Valeur invalide » |
| Code juste + case cochée | 200 — session ouverte + clé remise |
| Reconnexion avec la clé | 200 — session directe, pas de code |
| Clé inconnue (bon format) | 200 — code demandé |
| Clé mal formée | 400 — « Appareil de confiance invalide » |
| Bonne clé + mauvais mot de passe | 401 — refusé, aucune session |
| Compte parent | durée de 30 jours |
| Confiance de 2 jours, compte passé admin | non reconnue (limite 24 h) |
| Clé d'un compte utilisée sur un autre compte | non reconnue |
| Après changement de mot de passe | non reconnue |

- **Remarque** : un appareil de confiance ouvre la session **sans passer par le
  contrôle `bloque_jusqu`** du code email (le blocage porte sur les codes faux,
  et le mot de passe a été vérifié). Comportement voulu, à connaître.

---

## 3. Suivi quotidien

### 3.1 Enregistrement du suivi d'un enfant par l'équipe

- **Fichiers** : `backend/src/routes/suivi.routes.js` (lignes 17 et 20) et
  `backend/src/controllers/suiviController.js`
- **Fonction** : `creer`
- **Lignes** : 131 à 143

```js
router.post('/',                     verifierToken, verifierRole('admin', 'super_admin'), suiviController.creer);
```

```js
// POST /api/suivi — Créer un suivi (admin)
const creer = async (req, res) => {
  try {
    const donnees = { ...req.body, redige_par: req.user.id };
    const erreurListes = appliquerListes(donnees);
    if (erreurListes) return erreur(res, erreurListes, 400);
    const suivi = await SuiviQuotidien.create(donnees);
    return cree(res, suivi, 'Suivi créé');
  } catch (err) {
    if (err.name === 'SequelizeUniqueConstraintError') return erreur(res, 'Un suivi existe déjà pour cet enfant ce jour', 409);
    return erreur(res, 'Erreur lors de la création');
  }
};
```

- **Explication** : un membre de l'équipe enregistre la journée d'un enfant
  (repas, siestes, biberons, selles, humeur, activités…). L'auteur
  (`redige_par`) est imposé par le serveur ; les listes horodatées sont
  validées et normalisées avant l'enregistrement.
- **Règles métier** : un seul suivi par enfant et par jour (contrainte
  d'unicité en base → 409) ; seule l'équipe écrit, les parents lisent le suivi
  de **leurs** enfants (`verifierAccesEnfant`, lignes 96 à 100).

### 3.2 Normalisation des biberons

- **Fichier** : `backend/src/controllers/suiviController.js`
- **Fonctions** : `normaliserBiberons`, `appliquerBiberons`
- **Lignes** : 12 à 41

```js
const normaliserBiberons = (brut) => {
  if (brut === null) return { liste: [] };
  if (!Array.isArray(brut)) return { message: 'Format des biberons invalide' };
  if (brut.length > BIBERONS_MAX) return { message: `Maximum ${BIBERONS_MAX} biberons par jour` };
  const liste = [];
  for (const b of brut) {
    const heure = b?.heure ? String(b.heure).slice(0, 5) : null;  // "08:30:00" → "08:30"
    if (heure && !RE_HEURE.test(heure)) return { message: `Heure de biberon invalide : ${heure}` };
    const ml = Number(b?.ml);
    if (!Number.isInteger(ml) || ml < 0 || ml > BIBERON_ML_MAX) {
      return { message: `Quantité de biberon invalide : entre 0 et ${BIBERON_ML_MAX} ml` };
    }
    liste.push({ heure, ml });
  }
  // Tri chronologique (les biberons sans heure en fin de liste)
  liste.sort((a, b) => (a.heure || '99:99').localeCompare(b.heure || '99:99'));
  return { liste };
};

// Applique les biberons validés aux données à enregistrer :
// biberon_nb est recalculé, l'ancien champ biberon_ml n'est plus utilisé.
const appliquerBiberons = (donnees) => {
  if (donnees.biberons === undefined) return null;   // Champ non envoyé : rien à faire
  const { liste, message } = normaliserBiberons(donnees.biberons);
  if (message) return message;
  donnees.biberons   = liste;
  donnees.biberon_nb = liste.length;
  donnees.biberon_ml = null;
  return null;
};
```

- **Explication** : chaque biberon (heure, quantité en ml) est contrôlé, puis
  la liste est triée ; le nombre de biberons est **recalculé par le serveur**
  et n'est jamais fourni par le navigateur. Même principe pour les selles
  (lignes 46 à 71) et les siestes (lignes 75 à 89).
- **Règles métier** : heure au format HH:MM ; quantité entière entre 0 et
  `BIBERON_ML_MAX` ; nombre maximum par jour.
- **Sécurité** : validation des données JSON ; valeurs dérivées calculées côté
  serveur.
- ⚠️ **Point d'amélioration constaté** : les routes de suivi n'ont pas de règles
  express-validator et `creer` / `modifier` reprennent `req.body` en entier
  (seul `redige_par` est imposé ou retiré). Le risque est limité (routes
  réservées à l'équipe), mais une liste blanche des champs, comme pour les
  enfants (§ 2.3), serait plus sûre.
- **Tests** : aucun test réalisé spécifiquement sur ce composant pendant cette
  analyse.

---

## 4. Galerie et consentement parental

### 4.1 Règle de floutage

- **Fichier** : `backend/src/controllers/galerieController.js`
- **Fonctions** : `enfantsConsentisDuParent`, `estFloue`
- **Lignes** : 17 à 34

```js
// ── CONSENTEMENT : RÈGLE COMMUNE ────────────────────────────────────

// Ids des enfants du parent connecté dont le consentement photo est donné
const enfantsConsentisDuParent = async (userId) => {
  const enfants = await Enfant.findAll({
    where:   { user_id: userId },
    include: [{ model: Consentement, as: 'consentement' }]
  });
  return new Set(enfants.filter(e => e.consentement?.consenti).map(e => e.id));
};

// Une photo est floutée pour un parent si au moins un enfant tagué
// n'a pas de consentement photo
const estFloue = (photo, idsConsentis) => {
  const enfantsSurPhoto = photo.enfants || [];
  if (enfantsSurPhoto.length === 0) return false;
  return !enfantsSurPhoto.every(e => idsConsentis.has(e.id) || e.consentement?.consenti);
};
```

### 4.2 Remplacement par une image floutée

- **Fichier** : `backend/src/controllers/galerieController.js`
- **Fonction** : `getAlbum`
- **Lignes** : 105 à 131

```js
    // Pour les parents : masquer les photos sans consentement ou flouter
    if (req.user.role === 'parent') {
      // Album non visible par les parents : même réponse qu'un album inexistant
      if (!album.visible_parents) return erreur(res, 'Album non trouvé', 404);

      const idsEnfantsConsentis = await enfantsConsentisDuParent(req.user.id);

      // Marquer chaque photo : floue = au moins 1 enfant sans consentement
      const photosTraitees = album.photos.map(photo => {
        const floue = estFloue(photo, idsEnfantsConsentis);
        const { enfants, ...donneesPhoto } = photo.toJSON();   // eslint: enfants volontairement retiré

        return {
          ...donneesPhoto,
          // "enfants" n'est JAMAIS envoyé à un parent : il contenait la fiche
          // complète (santé, médecin...) des autres enfants tagués
          floue,
          // Remplacer les chemins si floue
          chemin_web:       floue ? '/images/photo-floue.jpg'  : photo.chemin_web,
          chemin_miniature: floue ? '/images/photo-floue-thumb.jpg' : photo.chemin_miniature,
          // Ne jamais exposer l'original aux parents
          chemin_original: undefined
        };
      });

      return succes(res, { ...album.toJSON(), photos: photosTraitees });
    }
```

- **Explication** : pour un parent, chaque photo est examinée. Si un seul enfant
  tagué n'a pas de consentement, les chemins de la photo sont **remplacés côté
  serveur** par une image floutée générique : le parent ne reçoit jamais
  l'adresse de la vraie photo. La liste des enfants tagués et l'original haute
  résolution ne sont jamais envoyés.
- **Règle métier** : consentement photo obligatoire pour chaque enfant visible
  (RGPD, droit à l'image des mineurs) ; albums masqués aux parents si
  `visible_parents` est faux.
- **Sécurité** : décision prise côté serveur (pas de floutage CSS
  contournable) ; minimisation des données (pas de fiche santé des autres
  enfants) ; les vraies photos sont de toute façon dans un dossier protégé par
  lien signé (§ 5).
- **Tests** : aucun test réalisé spécifiquement sur ce composant pendant cette
  analyse.
- ⚠️ **Point de vigilance constaté** : `telechargerPhoto` (lignes 274 à 303)
  vérifie le consentement et la propriété de chaque enfant tagué (lignes 286 à
  295), mais ne vérifie pas `album.visible_parents`. Une photo **sans enfant
  tagué** d'un album non visible pourrait être téléchargée par un parent qui en
  connaîtrait l'identifiant. Correction proposée : charger l'album et appliquer
  la même règle que `getAlbum`.

---

## 5. Protection des fichiers

### 5.1 Génération et vérification des liens signés

- **Fichier** : `backend/src/utils/fichiersSignes.js`
- **Fonctions** : `calculerSignature`, `signerChemin`, `verifierSignature`
- **Lignes** : 58 à 81

```js
// Validité d'un lien : entre 2 et 3 heures. L'expiration est arrondie à
// l'heure pleine pour que le même fichier garde la même adresse pendant
// une heure (le navigateur peut alors réutiliser l'image en cache).
const DUREE_MIN = 2 * 60 * 60;
const ARRONDI   = 60 * 60;

const calculerSignature = (chemin, exp) =>
  crypto.createHmac('sha256', SECRET).update(`${chemin}:${exp}`).digest('hex');

// Ajoute ?exp=...&sig=... à un chemin de fichier privé
const signerChemin = (chemin) => {
  const maintenant = Math.floor(Date.now() / 1000);
  const exp = Math.ceil((maintenant + DUREE_MIN) / ARRONDI) * ARRONDI;
  return `${chemin}?exp=${exp}&sig=${calculerSignature(chemin, exp)}`;
};

// Vérifie une signature (comparaison à temps constant, lien non expiré)
const verifierSignature = (chemin, exp, sig) => {
  if (!exp || !sig || typeof sig !== 'string') return false;
  if (Number(exp) < Math.floor(Date.now() / 1000)) return false;
  const attendu = Buffer.from(calculerSignature(chemin, exp));
  const recu    = Buffer.from(sig);
  return attendu.length === recu.length && crypto.timingSafeEqual(attendu, recu);
};
```

- **Explication** : une balise `<img>` ne peut pas envoyer de jeton JWT. Les
  fichiers privés sont donc servis par **liens signés** : le serveur ajoute
  une date d'expiration et une signature HMAC-SHA256 (le secret, lu dans les
  variables d'environnement ligne 18, ne quitte jamais le serveur).
- **Règle métier** : lien valable 2 à 3 heures, adresse stable pendant une
  heure (cache navigateur).

### 5.2 Signature automatique des réponses de l'API

- **Fichier** : `backend/src/utils/fichiersSignes.js`
- **Fonctions** : `signerDonnees`, `signerReponsesApi`
- **Lignes** : 85 à 113 — branché dans `backend/server.js`, ligne 139

```js
const signerDonnees = (valeur) => {
  if (Array.isArray(valeur)) return valeur.map(signerDonnees);
  if (valeur && typeof valeur === 'object') {
    const copie = {};
    for (const [cle, v] of Object.entries(valeur)) {
      copie[cle] = (CHAMPS_FICHIERS.has(cle) && typeof v === 'string' && RE_CHEMIN_PROTEGE.test(v))
        ? signerChemin(v)
        : signerDonnees(v);
    }
    return copie;
  }
  return valeur;
};

// Middleware API : signe automatiquement les chemins privés de toutes les
// réponses JSON. Seules les données que la route a déjà autorisées pour cet
// utilisateur passent par res.json : signer ici revient donc à autoriser.
const signerReponsesApi = (req, res, next) => {
  const jsonOriginal = res.json.bind(res);
  res.json = (corps) => {
    try {
      // JSON.parse(JSON.stringify()) : convertit les objets Sequelize en objets simples
      return jsonOriginal(signerDonnees(JSON.parse(JSON.stringify(corps))));
    } catch {
      return jsonOriginal(corps);
    }
  };
  next();
};
```

```js
app.use('/api', signerReponsesApi, routes); // Toutes les routes préfixées par /api
```

### 5.3 Contrôle à l'accès au fichier

- **Fichier** : `backend/src/utils/fichiersSignes.js`
- **Fonction** : `protegerUploads`
- **Lignes** : 118 à 135 — branché dans `backend/server.js`, lignes 107 à 110

```js
const protegerUploads = (req, res, next) => {
  const chemin = normaliserChemin(req.path);
  if (!chemin || chemin.startsWith('..')) {
    return res.status(400).json({ success: false, message: 'Chemin invalide' });
  }

  // toLowerCase : le volume Docker monté depuis Windows ignore la casse (/Photos = /photos)
  const dossier = chemin.split('/')[0].toLowerCase();
  if (DOSSIERS_PUBLICS.includes(dossier) && chemin.split('/')[0] === dossier) return next();

  // La signature porte sur le chemin canonique stocké en base
  if (!verifierSignature(`/uploads/${chemin}`, req.query.exp, req.query.sig)) {
    return res.status(403).json({ success: false, message: 'Lien de fichier invalide ou expiré' });
  }
  // Fichier personnel : cache navigateur privé uniquement, jamais par un proxy
  res.setHeader('Cache-Control', 'private, max-age=3600');
  next();
};
```

- **Explication** : tout fichier de `/uploads` passe par ce contrôle. Seuls les
  dossiers d'une **liste blanche** (`actualites`, `avatars`, `documentation`,
  `partenaires` — ligne 23) sont libres ; tous les autres (photos d'enfants,
  documents, justificatifs, messages, photos de l'équipe) exigent une signature
  valide. Le chemin est décodé et normalisé avant la décision, pour bloquer les
  contournements (`%70hotos`, `../`, majuscules).
- **Règle métier** : un fichier personnel n'est jamais accessible par une simple
  adresse ; les pièces d'inscription sont même hors du dossier public
  (stockage privé, § 1.3).
- **Sécurité** : refus par défaut ; HMAC + expiration ; comparaison en temps
  constant ; protection contre la traversée de répertoires ; pas de cache
  partagé.
- **Tests (manuels, 25/11/2026, Docker local)** : photo de l'équipe demandée sans
  signature → **403** ; avec le lien signé renvoyé par l'API à un parent
  connecté → **200**.

---

## 6. Vérifications complémentaires

### 6.1 Un parent peut-il recevoir ou consulter des notifications « Nouveau compte à valider » ?

**Réponse : non, d'après le code et la base de données locale.**

1. **Création** — `backend/src/controllers/authController.js`, fonction
   `notifierCompteAValider`, lignes 74 à 83 : les destinataires sont lus avec
   `role: ['admin', 'super_admin'], actif: true`.

```js
  try {
    const admins = await User.findAll({ where: { role: ['admin', 'super_admin'], actif: true } });
    await Promise.all(admins.map(admin => creerNotification(
      admin.id,
      'Nouveau compte à valider',
      `${user.prenom} ${user.nom} (${user.email}) a créé un compte et confirmé son email`,
      'info',
      '/admin/familles',
      { code: 'compteAValider', params: { parent: `${user.prenom} ${user.nom}`, email: user.email } }
    )));
```

2. **Consultation** — `backend/src/controllers/notificationController.js`,
   fonction `lister`, lignes 5 à 14 : chaque utilisateur ne lit que **ses**
   notifications (`where: { user_id: req.user.id }`). Même filtre pour marquer
   lue et supprimer (lignes 18, 27 et 34).

```js
const lister = async (req, res) => {
  try {
    const notifications = await Notification.findAll({
      where:  { user_id: req.user.id },
      order:  [['created_at', 'DESC']],
      limit:  50 // 50 dernières notifications
    });
    return succes(res, notifications);
  } catch (err) { return erreur(res, 'Erreur récupération notifications'); }
};
```

3. **Vérification en base (26/11/2026, base Docker locale, requête en lecture
   seule)** : notifications `compteAValider` regroupées par rôle du
   destinataire → `admin` : 10, `super_admin` : 14, **`parent` : 0**.

4. **Cas limite** : aucune route de l'application ne permet de **changer le
   rôle** d'un compte. Un compte ne peut donc pas devenir parent en gardant
   d'anciennes notifications d'équipe, sauf modification manuelle de la base.

### 6.2 État réel de la fonctionnalité « Supprimer mon compte »

**État : implémentée, commitée (`94ec0e5`, puis correctif `e67fb63`) et mise en
production le 26/11/2026** (migration 010 exécutée, serveur mis à jour ; la
route en ligne répond 401 à une requête non authentifiée).

- **Route** — `backend/src/routes/user.routes.js`, lignes 36 à 50 : réservée
  aux parents (`verifierRole('parent')`), mot « SUPPRIMER » obligatoire,
  limitée à 5 essais / 15 min.

```js
router.delete('/me', limiteSuppression, verifierToken, verifierRole('parent'),
  [body('confirmation').equals('SUPPRIMER').withMessage('Tapez SUPPRIMER pour confirmer'),
   body('password').optional().isString().isLength({ max: 200 })],
  validerDonnees, userController.supprimerMonCompte
);
```

- **Contrôleur** — `backend/src/controllers/userController.js`, fonction
  `supprimerMonCompte`, lignes 33 à 66 (extrait lignes 37 à 61) :

```js
    // Compte avec mot de passe : il est exigé (téléphone resté ouvert, etc.)
    if (user.password && !(await bcrypt.compare(req.body.password || '', user.password))) {
      return erreur(res, 'Mot de passe incorrect', 401);
    }

    if (await aUnEnfantAccepte(user.id)) {
      // Demande déjà envoyée : rien de plus (pas de nouvelle notification)
      if (!user.suppression_demandee_le) {
        await user.update({ suppression_demandee_le: new Date() });
        const superAdmins = await User.findAll({ where: { role: 'super_admin', actif: true }, attributes: ['id'] });
        await Promise.all(superAdmins.map(admin => creerNotification(
          admin.id,
          'Demande de suppression de compte',
          `${user.prenom} ${user.nom} demande la suppression de son compte et de ses données`,
          'alerte',
          '/admin/familles',
          { code: 'suppressionDemandee', params: { parent: `${user.prenom} ${user.nom}` } }
        )));
      }
      return succes(res, { statut: 'demande', suppression_demandee_le: user.suppression_demandee_le },
        'Votre demande a été transmise à la crèche');
    }

    await supprimerCompteEtDonnees(user);
    return succes(res, { statut: 'supprime' }, 'Votre compte et vos données ont été supprimés');
```

- **Service** — `backend/src/services/suppressionCompte.service.js`, fonction
  `supprimerCompteEtDonnees`, lignes 71 à 116 (extrait lignes 98 à 115) :

```js
  // 2. Suppression en base, tout ou rien (transaction)
  await sequelize.transaction(async (transaction) => {
    // Documents de l'équipe sur ses enfants : sinon gardés sans enfant (SET NULL)
    if (documents.length) {
      await Document.destroy({ where: { id: documents.map(d => d.id) }, transaction });
    }
    // Le reste suit par les suppressions en cascade de la base
    await User.destroy({ where: { id: user.id }, transaction });
  });

  // 3. Fichiers supprimés du disque une fois la base à jour, SAUF ceux
  //    encore utilisés par une autre famille ou par la galerie
  let supprimes = 0;
  for (const fichier of new Set(fichiers)) {
    if (await fichierEncoreUtilise(fichier)) continue;
    await fs.promises.unlink(fichier).then(() => { supprimes++; }).catch(() => {}); // Déjà absent : rien à faire
  }
  return supprimes;
```

- **Règles métier** : aucun enfant au statut `accepte` → suppression immédiate
  de toutes les données **et des fichiers** ; enfant accepté → demande
  enregistrée (`users.suppression_demandee_le`, migration 010), super admins
  notifiés, badge dans Admin → Familles, suppression finale par le super admin
  (même service). Les photos de groupe de la galerie restent (propriété de la
  crèche), l'enfant n'y est plus identifié.
- **Sécurité** : réauthentification par mot de passe ; confirmation explicite ;
  limitation de débit ; transaction ; chemins de fichiers reconstruits dans un
  dossier imposé (`cheminDisque`) ; un fichier encore référencé par une autre
  ligne n'est pas supprimé (`fichierEncoreUtilise`, lignes 52 à 62).
- **Tests (manuels, 26/11/2026, Docker local, comptes fictifs)** :

| Cas | Résultat obtenu |
|---|---|
| Sans le mot SUPPRIMER | 400 — « Tapez SUPPRIMER pour confirmer » |
| Mauvais mot de passe | 401 — « Mot de passe incorrect » |
| Aucun enfant accepté | 200 — compte, enfant, documents supprimés ; 4 fichiers sur 4 effacés du disque |
| Enfant accepté | 200 — compte conservé, date de demande enregistrée, 1 notification par super admin actif |
| Deuxième demande | 200 — aucune nouvelle notification |
| Compte de l'équipe | 403 — « Accès refusé : permissions insuffisantes » |
| 6ᵉ essai en 15 minutes | 429 — limitation de débit |
| Chemin malveillant pointant vers le fichier d'une autre famille | fichier de l'autre famille **conservé** ; seul l'avatar du compte supprimé effacé |

- **Limites restantes** : pas d'**export** des données en libre-service ; la
  limitation de débit est en mémoire (remise à zéro au redémarrage du
  serveur) ; la suppression d'une demande « enfant accepté » reste une action
  manuelle du super admin.

---

## 7. Incohérences entre la documentation et le code

Constatées le 26/11/2026 (aucune modification apportée, conformément à la demande) :

| Document | Ce qui est écrit | Ce que montre le code | Correction suggérée |
|---|---|---|---|
| `05-SECURITE-RGPD.md`, ligne 178 | Limite : « Pas de suppression de compte ni d'export de données en libre-service » | La **suppression** existe (§ 6.2) ; l'export n'existe pas | Ne garder que l'export comme limite |
| `05-SECURITE-RGPD.md`, ligne 202 | Case non cochée « Suppression de compte et export des données » | Suppression faite, export non | Séparer les deux éléments ; cocher la suppression |
| `05-SECURITE-RGPD.md`, ligne 201 | Case non cochée « Vraies clés Cloudflare Turnstile en production » | Le site en ligne contient une clé de site de production (préfixe `0x4AAAA…`, et non la clé de test `1x0000…`) ; clé secrète ajoutée sur l'hébergeur | Cocher la case |
| `02-BACKEND-API.md`, lignes 145 à 158 (parcours d'authentification) | Le code email est toujours envoyé | « Faire confiance à cet appareil » permet d'ouvrir la session sans code (§ 2.7) | Ajouter l'étape et le champ `faire_confiance` |
| `02-BACKEND-API.md`, ligne 132 (`rateLimit`) | Liste des limites de débit | Il manque la limite de `DELETE /api/users/me` (5 / 15 min) | Ajouter la ligne |
| `02-BACKEND-API.md`, liste des routes et ligne 349 | « Total : 102 routes » | **119** appels `router.get/post/put/patch/delete` dans `backend/src/routes/` ; absentes de la liste : `DELETE /api/users/me`, `GET /api/equipe/avec-photos`, `/api/documentation` (4), `/api/fermetures` (5), `/api/partenaires` (4) | Mettre à jour la liste et le total |
| `09-SYNTHESE-SOUTENANCE.md`, ligne 233 ; `README.md`, ligne 14 ; `02-BACKEND-API.md`, ligne 4 | « 102 routes API » | 119 routes déclarées | Mettre à jour les chiffres |
| `09-SYNTHESE-SOUTENANCE.md`, lignes 119 et 233 | « 44 pages » | 51 éléments `<Route path>` dans `frontend-web/src/router/index.jsx` (dont 3 nouvelles pages admin) | Recompter et mettre à jour |
| `01-BASE-DE-DONNEES.md`, ligne 66 | Suppression d'un compte parent : `CASCADE` vers enfants, messages… | En plus des cascades, le service supprime les documents déposés par l'équipe sur ses enfants (sinon `SET NULL`) et **les fichiers sur le disque** | Compléter la ligne |
| `01-BASE-DE-DONNEES.md`, ligne 530 (commentaire SQL de la table `deux_facteurs`) | « TABLE 18 » | La table est la n° 19 dans la liste du même document (numérotation des commentaires du schéma non mise à jour) | Harmoniser la numérotation |

Points relevés dans le code (sans incohérence documentaire, à signaler au jury
comme pistes d'amélioration) :

- `PATCH /api/inscriptions/:id/statut` : pas de validation explicite de
  `statut` (§ 1.5).
- Routes du suivi quotidien : pas de liste blanche des champs (§ 3.2).
- `telechargerPhoto` : pas de contrôle de `visible_parents` (§ 4.2).
- `POST /api/auth/forgot-password` : protégé par Turnstile mais sans
  `rateLimit` — **cohérent** avec la limite déjà listée dans
  `05-SECURITE-RGPD.md`.

// Contrôleur utilisateurs — Les Coccinelles
const bcrypt  = require('bcryptjs');
const crypto  = require('crypto');
const path    = require('path');
const fs      = require('fs');
const { Op } = require('sequelize');
const { User, Message, Document } = require('../models');
const { succes, erreur, cree } = require('../utils/response');
const { envoyerCompteActive, envoyerInvitationEquipe } = require('../services/mail.service');
const { oublierAppareils } = require('../services/appareilsConfiance.service');
const { aUnEnfantAccepte, supprimerCompteEtDonnees } = require('../services/suppressionCompte.service');
const { creerNotification } = require('../services/notification.service');

const DUREE_INVITATION_MS = 72 * 60 * 60 * 1000; // Lien d'invitation valable 72 heures

// GET /api/users/me — Retourner le profil de l'utilisateur connecté
// a_mot_de_passe : le compte a-t-il un mot de passe (sinon compte Google) ?
// Sert à « Supprimer mon compte » ; le mot de passe lui-même n'est jamais renvoyé.
const monProfil = async (req, res) => {
  try {
    const avecMdp = await User.findByPk(req.user.id, { attributes: ['password'] });
    return succes(res, { ...req.user.toJSON(), a_mot_de_passe: Boolean(avecMdp?.password) });
  } catch (err) {
    return erreur(res, 'Erreur lors de la récupération du profil');
  }
};

// DELETE /api/users/me — « Supprimer mon compte » (parent, RGPD)
//  - aucun enfant accepté : suppression immédiate du compte et de toutes
//    ses données, fichiers compris → { statut: 'supprime' }
//  - enfant accepté (inscrit ou accueilli) : demande enregistrée, les
//    super admins sont prévenus et suppriment le compte depuis
//    Admin → Familles → { statut: 'demande' }
const supprimerMonCompte = async (req, res) => {
  try {
    const user = await User.findByPk(req.user.id);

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
  } catch (err) {
    console.error('Erreur suppression de compte :', err);
    return erreur(res, 'Erreur lors de la suppression du compte');
  }
};

// PUT /api/users/me — Modifier le profil
const modifierProfil = async (req, res) => {
  try {
    const { prenom, nom, telephone, adresse } = req.body;
    await req.user.update({ prenom, nom, telephone, adresse });
    return succes(res, req.user, 'Profil mis à jour');
  } catch (err) {
    return erreur(res, 'Erreur lors de la mise à jour du profil');
  }
};

// PUT /api/users/me/password — Changer le mot de passe
const changerMotDePasse = async (req, res) => {
  try {
    const { ancienPassword, nouveauPassword } = req.body;

    // Récupérer le user avec le mot de passe (excluded par défaut)
    const userAvecPassword = await User.findByPk(req.user.id);

    // Compte créé via Google : aucun ancien mot de passe à vérifier
    if (!userAvecPassword.password) {
      return erreur(res, 'Votre compte utilise la connexion Google. Utilisez « Mot de passe oublié » pour définir un mot de passe.', 400);
    }

    const valide = await bcrypt.compare(ancienPassword, userAvecPassword.password);

    if (!valide) {
      return erreur(res, 'Ancien mot de passe incorrect', 400);
    }

    const hash = await bcrypt.hash(nouveauPassword, 12);
    await userAvecPassword.update({ password: hash, refresh_token: null }); // Déconnecter les autres sessions
    await oublierAppareils(userAvecPassword.id); // Plus d'appareil de confiance : code email redemandé partout

    return succes(res, null, 'Mot de passe modifié avec succès');
  } catch (err) {
    return erreur(res, 'Erreur lors du changement de mot de passe');
  }
};

// PUT /api/users/me/avatar — Changer la photo de profil
const changerAvatar = async (req, res) => {
  try {
    if (!req.file) return erreur(res, 'Aucun fichier reçu', 400);

    // Supprimer l'ancien avatar s'il existe
    if (req.user.avatar) {
      const ancienChemin = path.join(__dirname, '../../uploads/avatars', path.basename(req.user.avatar));
      if (fs.existsSync(ancienChemin)) fs.unlinkSync(ancienChemin);
    }

    const cheminAvatar = `/uploads/avatars/${req.file.filename}`; // Chemin public
    await req.user.update({ avatar: cheminAvatar });

    return succes(res, { avatar: cheminAvatar }, 'Photo de profil mise à jour');
  } catch (err) {
    return erreur(res, 'Erreur lors du changement d\'avatar');
  }
};

// GET /api/users/admins — Liste des admins (accessible aux parents pour la messagerie)
const listerAdmins = async (req, res) => {
  try {
    const admins = await User.findAll({
      where: { role: ['admin', 'super_admin'], actif: true },
      attributes: ['id', 'prenom', 'nom', 'role'],
      order: [['prenom', 'ASC']]
    });
    return succes(res, admins);
  } catch (err) {
    return erreur(res, 'Erreur lors de la récupération des admins');
  }
};

// GET /api/users — Liste tous les utilisateurs (admin)
const listerUsers = async (req, res) => {
  try {
    const users = await User.findAll({
      attributes: { exclude: ['password', 'refresh_token', 'token_reset'] },
      order: [['created_at', 'DESC']]
    });
    return succes(res, users);
  } catch (err) {
    return erreur(res, 'Erreur lors de la récupération des utilisateurs');
  }
};

// GET /api/users/:id — Détail d'un utilisateur (admin)
const getUser = async (req, res) => {
  try {
    const user = await User.findByPk(req.params.id, {
      attributes: { exclude: ['password', 'refresh_token', 'token_reset'] }
    });
    if (!user) return erreur(res, 'Utilisateur non trouvé', 404);
    return succes(res, user);
  } catch (err) {
    return erreur(res, 'Erreur lors de la récupération');
  }
};

// PUT /api/users/:id/activer — Activer ou désactiver un compte
const toggleActif = async (req, res) => {
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) return erreur(res, 'Utilisateur non trouvé', 404);

    // Se désactiver soi-même couperait l'accès du seul super admin connecté
    if (user.id === req.user.id) return erreur(res, 'Impossible de désactiver votre propre compte', 400);

    const activation = !user.actif;

    // Un compte parent ne peut être activé qu'une fois l'email confirmé
    // (évite d'ouvrir un compte avec une adresse fausse ou mal saisie)
    if (activation && user.role === 'parent' && !user.email_verifie) {
      return erreur(res, 'Impossible d\'activer ce compte : le parent n\'a pas encore confirmé son adresse email', 400);
    }

    await user.update({ actif: activation });

    // Activation : le parent est prévenu par email qu'il peut se connecter.
    // Un échec d'envoi (SMTP indisponible) n'annule pas l'activation.
    if (activation) {
      try {
        await envoyerCompteActive(user.email, user.prenom);
      } catch (errMail) {
        console.error('Erreur email compte activé :', errMail.message);
      }
    }

    return succes(res, null, `Compte ${user.actif ? 'activé' : 'désactivé'}`);
  } catch (err) {
    return erreur(res, 'Erreur lors de la modification');
  }
};

// Historique d'un compte de l'équipe qui disparaîtrait avec lui (ON DELETE
// CASCADE) : messages échangés avec les familles et documents déposés.
// Les contenus dont il est seulement l'AUTEUR (suivis, émargements,
// actualités, menus, albums, photos) sont conservés en base (SET NULL,
// migration 011) : ils ne bloquent pas la suppression.
const historiqueEquipe = async (userId) => {
  const [messages, documents] = await Promise.all([
    Message.count({ where: { [Op.or]: [{ expediteur_id: userId }, { destinataire_id: userId }] } }),
    Document.count({ where: { user_id: userId } })
  ]);
  return { messages, documents };
};

// DELETE /api/users/:id — Supprimer un compte (route réservée au super admin)
//  - parent : compte, données et fichiers (RGPD), comme « Supprimer mon compte »
//  - équipe : le compte seul. Ses contenus d'auteur restent (auteur = NULL).
//    S'il a échangé des messages ou déposé des documents, la suppression les
//    effacerait : elle est refusée (409) et il faut DÉSACTIVER le compte
//    (PUT /api/users/:id/activer), ce qui coupe l'accès sans rien perdre.
const supprimerUser = async (req, res) => {
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) return erreur(res, 'Utilisateur non trouvé', 404);

    if (user.id === req.user.id)
      return erreur(res, 'Impossible de supprimer votre propre compte', 400);

    if (user.role === 'parent') {
      await supprimerCompteEtDonnees(user); // Toutes ses données ET ses fichiers (RGPD)
      return succes(res, null, 'Compte supprimé');
    }

    // Compte de l'équipe : jamais de perte silencieuse de l'historique
    const historique = await historiqueEquipe(user.id);
    if (historique.messages > 0 || historique.documents > 0) {
      return res.status(409).json({
        success: false,
        code:    'HISTORIQUE_A_CONSERVER',
        message: `Ce compte a un historique (${historique.messages} message(s), ${historique.documents} document(s)) qui serait effacé. Désactivez-le plutôt : il ne pourra plus se connecter et l'historique sera conservé.`,
        data:    historique
      });
    }

    await user.destroy(); // Contenus rédigés conservés (auteur remis à NULL par la base)
    return succes(res, null, 'Compte supprimé');
  } catch (err) {
    console.error('Erreur suppression compte :', err.message);
    return erreur(res, 'Erreur lors de la suppression');
  }
};

// ── COMPTES DE L'ÉQUIPE (super admin uniquement) ─────────────────────

// GET /api/users/equipe — Liste des comptes admin et super admin
const listerEquipe = async (req, res) => {
  try {
    const membres = await User.findAll({
      where: { role: ['admin', 'super_admin'] },
      attributes: ['id', 'prenom', 'nom', 'email', 'role', 'actif', 'password', 'created_at'],
      order: [['created_at', 'DESC']],
      raw:   true // Objets simples (pas d'instances Sequelize)
    });

    // Le mot de passe sert seulement à savoir si l'invitation a été acceptée :
    // il est retiré de chaque ligne et n'est jamais renvoyé au navigateur
    const liste = membres.map(({ password, ...membre }) => ({
      ...membre,
      invitation_en_attente: !password // Pas encore de mot de passe choisi
    }));
    return succes(res, liste);
  } catch (err) {
    return erreur(res, 'Erreur lors de la récupération des comptes de l\'équipe');
  }
};

// POST /api/users/equipe — Créer un compte admin ou super admin.
// Aucun mot de passe n'est choisi ici : la personne reçoit un lien par
// email et choisit le sien. Le super admin ne le connaît donc jamais.
const creerCompteEquipe = async (req, res) => {
  try {
    const { email, prenom, nom, role } = req.body;

    // Une adresse = un seul compte
    const existant = await User.findOne({ where: { email } });
    if (existant) return erreur(res, 'Cette adresse email est déjà utilisée', 409);

    // Jeton du lien "choisir mon mot de passe" (même mécanisme que le mot de passe oublié)
    const token = crypto.randomBytes(32).toString('hex');

    const membre = await User.create({
      email,
      prenom,
      nom,
      role,                    // 'admin' ou 'super_admin' (vérifié par la route)
      password:      null,     // Choisi par la personne via le lien reçu
      actif:         true,     // Créé par le super admin : pas de validation à attendre
      email_verifie: false,    // Passe à vrai quand la personne utilise le lien
      token_reset:   token,
      token_expire:  new Date(Date.now() + DUREE_INVITATION_MS)
    });

    // Sans email, la personne ne pourrait jamais choisir son mot de passe :
    // en cas d'échec, on annule la création pour que le super admin réessaie
    try {
      await envoyerInvitationEquipe(email, prenom, role, token);
    } catch (errMail) {
      console.error('Erreur email invitation équipe :', errMail.message);
      await membre.destroy();
      return erreur(res, 'L\'email d\'invitation n\'a pas pu être envoyé. Le compte n\'a pas été créé, réessayez.', 502);
    }

    return cree(res, {
      id:     membre.id,
      email:  membre.email,
      prenom: membre.prenom,
      nom:    membre.nom,
      role:   membre.role
    }, `Compte créé. Une invitation a été envoyée à ${email}.`);
  } catch (err) {
    console.error('Erreur création compte équipe :', err);
    return erreur(res, 'Erreur lors de la création du compte');
  }
};

module.exports = { monProfil, modifierProfil, changerMotDePasse, changerAvatar, listerAdmins, listerUsers, getUser, toggleActif, supprimerUser, supprimerMonCompte, listerEquipe, creerCompteEquipe };

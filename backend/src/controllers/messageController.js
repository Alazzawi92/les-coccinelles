// Contrôleur messagerie — Les Coccinelles
const { Message, User } = require('../models');
const { creerNotification } = require('../services/notification.service');
const { succes, erreur, cree } = require('../utils/response');
const { Op } = require('sequelize');
const { supprimerFichiersRecus } = require('../utils/fichiersRecus'); // Suppression d'une pièce jointe refusée

const lister = async (req, res) => {
  try {
    // Récupérer les messages envoyés et reçus
    const messages = await Message.findAll({
      where: {
        [Op.or]: [
          { expediteur_id: req.user.id },
          { destinataire_id: req.user.id }
        ],
        parent_id: null // Seulement les messages racines (pas les réponses)
      },
      include: [
        { model: User, as: 'expediteur',   attributes: ['id', 'prenom', 'nom', 'avatar'] },
        { model: User, as: 'destinataire', attributes: ['id', 'prenom', 'nom', 'avatar'] }
      ],
      order: [['created_at', 'DESC']]
    });
    return succes(res, messages);
  } catch (err) { return erreur(res, 'Erreur récupération messages'); }
};

// Rôles de l'équipe de la crèche
const ROLES_EQUIPE = ['admin', 'super_admin'];

// Refus d'un envoi : la pièce jointe déjà reçue par multer est supprimée
const refuser = async (req, res, message, status) => {
  await supprimerFichiersRecus(req.file); // Suppression terminée AVANT la réponse
  return erreur(res, message, status);
};

// POST /api/messages — Règles appliquées CÔTÉ SERVEUR (anomalie AN-04),
// même si la requête HTTP est fabriquée à la main :
//  - le destinataire existe, est actif et n'est pas l'expéditeur ;
//  - un parent n'écrit QU'À l'équipe (jamais à une autre famille) ;
//  - une réponse (parent_id) se rattache à un message RACINE d'une
//    conversation dont l'expéditeur fait partie, et va à l'autre participant.
// Les champs sont validés par la route (express-validator).
const envoyer = async (req, res) => {
  try {
    const { sujet, contenu } = req.body;
    const destinataireId = Number(req.body.destinataire_id);
    const parentId       = req.body.parent_id ? Number(req.body.parent_id) : null;

    if (destinataireId === req.user.id) return refuser(req, res, 'Vous ne pouvez pas vous écrire à vous-même', 400);

    // Même réponse pour un compte inexistant ou inaccessible : pas d'énumération des comptes
    const destinataire = await User.findByPk(destinataireId, { attributes: ['id', 'role', 'actif'] });
    if (!destinataire || !destinataire.actif) return refuser(req, res, 'Destinataire non autorisé', 403);
    if (req.user.role === 'parent' && !ROLES_EQUIPE.includes(destinataire.role)) {
      return refuser(req, res, 'Destinataire non autorisé', 403); // Parent → parent : interdit
    }

    if (parentId) {
      const racine = await Message.findOne({
        where: {
          id:        parentId,
          parent_id: null,                                                     // Uniquement un message racine
          [Op.or]:   [{ expediteur_id: req.user.id }, { destinataire_id: req.user.id }] // Conversation de l'expéditeur
        },
        attributes: ['id', 'expediteur_id', 'destinataire_id']
      });
      if (!racine) return refuser(req, res, 'Conversation non trouvée', 404);
      const autre = racine.expediteur_id === req.user.id ? racine.destinataire_id : racine.expediteur_id;
      if (autre !== destinataireId) return refuser(req, res, 'Le destinataire ne fait pas partie de cette conversation', 403);
    }

    const message = await Message.create({
      expediteur_id:    req.user.id,
      destinataire_id:  destinataireId,
      sujet,
      contenu,
      parent_id:        parentId,
      piece_jointe:     req.file ? `/uploads/messages/${req.file.filename}` : null,
      piece_jointe_nom: req.file ? req.file.originalname : null
    });

    // Notifier le destinataire — mentionne la pièce jointe si le message en contient une
    const texteNotif = req.file
      ? `${req.user.prenom} ${req.user.nom} a envoyé une pièce jointe (${req.file.originalname})`
      : `Message de ${req.user.prenom} ${req.user.nom}`;
    const lienNotif = req.user.role === 'parent' ? '/admin/messagerie' : '/parent/messages';
    await creerNotification(destinataireId, 'Nouveau message', texteNotif, 'message', lienNotif,
      req.file
        ? { code: 'nouvellePieceJointe', params: { auteur: `${req.user.prenom} ${req.user.nom}`, fichier: req.file.originalname } }
        : { code: 'nouveauMessage', params: { auteur: `${req.user.prenom} ${req.user.nom}` } });

    return cree(res, message, 'Message envoyé');
  } catch (err) {
    await supprimerFichiersRecus(req.file); // Pas de pièce jointe orpheline
    console.error('Erreur envoi message :', err.message);
    return erreur(res, 'Erreur lors de l\'envoi');
  }
};

const getConversation = async (req, res) => {
  try {
    // Récupérer le message principal et ses réponses
    const message = await Message.findOne({
      where: {
        id: req.params.id,
        [Op.or]: [{ expediteur_id: req.user.id }, { destinataire_id: req.user.id }]
      },
      include: [
        { model: Message, as: 'reponses', include: [{ model: User, as: 'expediteur', attributes: ['id', 'prenom', 'nom'] }] },
        { model: User, as: 'expediteur',   attributes: ['id', 'prenom', 'nom'] },
        { model: User, as: 'destinataire', attributes: ['id', 'prenom', 'nom'] }
      ]
    });
    if (!message) return erreur(res, 'Message non trouvé', 404);

    // Défense en profondeur : seules les réponses échangées entre les DEUX
    // participants sont renvoyées (une réponse insérée par un tiers avant le
    // correctif AN-04 n'est jamais affichée)
    const participants = [message.expediteur_id, message.destinataire_id];
    message.setDataValue('reponses', (message.reponses || []).filter(r =>
      participants.includes(r.expediteur_id) && participants.includes(r.destinataire_id)));
    return succes(res, message);
  } catch (err) { return erreur(res, 'Erreur lors de la récupération'); }
};

const marquerLu = async (req, res) => {
  try {
    const message = await Message.findOne({ where: { id: req.params.id, destinataire_id: req.user.id } });
    if (!message) return erreur(res, 'Message non trouvé', 404);
    await message.update({ lu: true, date_lecture: new Date() });
    return succes(res, null, 'Message marqué comme lu');
  } catch (err) { return erreur(res, 'Erreur'); }
};

const supprimer = async (req, res) => {
  try {
    const message = await Message.findOne({
      where: { id: req.params.id, expediteur_id: req.user.id }
    });
    if (!message) return erreur(res, 'Message non trouvé', 404);
    await message.destroy();
    return succes(res, null, 'Message supprimé');
  } catch (err) { return erreur(res, 'Erreur lors de la suppression'); }
};

module.exports = { lister, envoyer, getConversation, marquerLu, supprimer };

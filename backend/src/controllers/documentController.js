// Contrôleur documents — Les Coccinelles
const path = require('path');
const fs   = require('fs');
const { Document, User, Enfant, Inscription } = require('../models');
const { supprimerFichiersRecus } = require('../utils/fichiersRecus'); // Fichier refusé supprimé avant la réponse

// Valeurs de documents.categorie (ENUM)
const CATEGORIES = ['identite', 'medical', 'caf', 'autre'];
const { creerNotification } = require('../services/notification.service');
const { succes, erreur, cree } = require('../utils/response');

const lister = async (req, res) => {
  try {
    const filtre = req.user.role === 'parent'
      ? { user_id: req.user.id, visible_parent: true }
      : {};
    const documents = await Document.findAll({ where: filtre, order: [['created_at', 'DESC']] });
    return succes(res, documents);
  } catch (err) { return erreur(res, 'Erreur récupération documents'); }
};

const uploader = async (req, res) => {
  try {
    if (!req.file) return erreur(res, 'Aucun fichier reçu', 400);

    // Un parent ne rattache un document qu'à SON enfant ou SA demande
    // (sinon le document apparaîtrait dans le dossier d'une autre famille)
    const refuser = async (message, status) => { await supprimerFichiersRecus(req.file); return erreur(res, message, status); };
    const enfantId      = req.body.enfant_id ? Number(req.body.enfant_id) : null;
    const inscriptionId = req.body.inscription_id ? Number(req.body.inscription_id) : null;
    if ([enfantId, inscriptionId].some(v => v !== null && !(Number.isInteger(v) && v > 0))) return refuser('Identifiant invalide', 400);
    const categorie = req.body.categorie || 'autre';
    if (!CATEGORIES.includes(categorie)) return refuser('Catégorie invalide', 400);
    if (req.user.role === 'parent') {
      if (enfantId && !(await Enfant.count({ where: { id: enfantId, user_id: req.user.id } }))) return refuser('Enfant non trouvé', 404);
      if (inscriptionId && !(await Inscription.count({ where: { id: inscriptionId, user_id: req.user.id } }))) return refuser('Inscription non trouvée', 404);
    }

    const document = await Document.create({
      user_id:        req.user.id,
      enfant_id:      enfantId,
      inscription_id: inscriptionId,
      nom_fichier:    req.file.originalname,
      chemin_fichier: `/uploads/documents/${req.file.filename}`,
      type_mime:      req.file.mimetype,
      taille:         req.file.size,
      categorie,
      description:    req.body.description || null
    });

    // Notifier l'équipe quand c'est un parent qui dépose un document
    if (req.user.role === 'parent') {
      const admins = await User.findAll({ where: { role: ['admin', 'super_admin'], actif: true } });
      await Promise.all(admins.map(admin => creerNotification(
        admin.id,
        'Nouveau document',
        `${req.user.prenom} ${req.user.nom} a déposé un document (${req.file.originalname})`,
        'document',
        '/admin/documents',
        { code: 'nouveauDocument', params: { parent: `${req.user.prenom} ${req.user.nom}`, fichier: req.file.originalname } }
      )));
    }

    return cree(res, document, 'Document uploadé');
  } catch (err) { return erreur(res, 'Erreur lors de l\'upload'); }
};

const telecharger = async (req, res) => {
  try {
    const filtre = req.user.role === 'parent'
      ? { id: req.params.id, user_id: req.user.id }
      : { id: req.params.id };
    const document = await Document.findOne({ where: filtre });
    if (!document) return erreur(res, 'Document non trouvé', 404);

    const cheminFichier = path.join(__dirname, '../../', document.chemin_fichier);
    if (!fs.existsSync(cheminFichier)) return erreur(res, 'Fichier introuvable sur le serveur', 404);

    res.download(cheminFichier, document.nom_fichier); // Déclencher le téléchargement
  } catch (err) { return erreur(res, 'Erreur lors du téléchargement'); }
};

const supprimer = async (req, res) => {
  try {
    const filtre = req.user.role === 'parent' ? { id: req.params.id, user_id: req.user.id } : { id: req.params.id };
    const document = await Document.findOne({ where: filtre });
    if (!document) return erreur(res, 'Document non trouvé', 404);

    // Supprimer le fichier physique
    const cheminFichier = path.join(__dirname, '../../', document.chemin_fichier);
    if (fs.existsSync(cheminFichier)) fs.unlinkSync(cheminFichier);

    await document.destroy();
    return succes(res, null, 'Document supprimé');
  } catch (err) { return erreur(res, 'Erreur lors de la suppression'); }
};

module.exports = { lister, uploader, telecharger, supprimer };

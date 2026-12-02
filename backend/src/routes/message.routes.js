// Routes messagerie — /api/messages
const express = require('express');
const router  = express.Router();
const { body, param } = require('express-validator');

const { verifierToken }     = require('../middlewares/auth.middleware');
const { validerDonnees }    = require('../middlewares/validate.middleware');
const messageController     = require('../controllers/messageController');
const { uploadPieceJointe } = require('../middlewares/upload.middleware');

// Règles d'un envoi (JSON ou multipart : tout arrive en texte) — anomalie AN-04.
// Les droits (rôle et état du destinataire, conversation) sont vérifiés par le contrôleur.
const reglesEnvoi = [
  body('destinataire_id').isInt({ min: 1 }).withMessage('Destinataire invalide').toInt(),
  body('parent_id').optional({ values: 'falsy' }).isInt({ min: 1 }).withMessage('Conversation invalide').toInt(),
  body('sujet').isString().withMessage('Sujet requis').bail().trim()
    .notEmpty().withMessage('Sujet requis')
    .isLength({ max: 255 }).withMessage('Sujet trop long (255 caractères maximum)'),
  body('contenu').isString().withMessage('Message requis').bail().trim()
    .notEmpty().withMessage('Message requis')
    .isLength({ max: 10000 }).withMessage('Message trop long (10 000 caractères maximum)')
];

// Identifiant de message dans l'URL : entier positif (sinon 400, jamais 500)
const idValide = [param('id').isInt({ min: 1 }).withMessage('Identifiant invalide'), validerDonnees];

router.get('/',           verifierToken, messageController.lister);
router.post('/',          verifierToken, uploadPieceJointe.single('fichier'), reglesEnvoi, validerDonnees, messageController.envoyer);
router.get('/:id',        verifierToken, idValide, messageController.getConversation); // Lire une conversation
router.patch('/:id/lu',   verifierToken, idValide, messageController.marquerLu);       // Marquer comme lu
router.delete('/:id',     verifierToken, idValide, messageController.supprimer);       // Supprimer

module.exports = router;

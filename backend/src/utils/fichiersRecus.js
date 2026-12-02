// Suppression des fichiers reçus par multer pour une requête REFUSÉE
//
// Avant : fs.unlink(..., () => {}) sans attendre. La réponse 400 partait
// avant la fin de la suppression ; un client (ou un test) qui regardait le
// disque juste après pouvait encore voir les fichiers (campagne DP-10).
// Ici, la suppression est ATTENDUE avant de répondre : quand le client
// reçoit le refus, plus aucun fichier de sa requête n'est sur le disque.
const fs = require('fs');

// Accepte req.files (tableau ou objet de tableaux), req.file, ou un tableau
const listerFichiers = (fichiers) => {
  if (!fichiers) return [];
  if (Array.isArray(fichiers)) return fichiers;
  if (fichiers.path) return [fichiers];                   // Un seul fichier (req.file)
  return [].concat(...Object.values(fichiers));           // multer .fields() : { champ: [fichiers] }
};

// Supprime chaque fichier ; un fichier déjà absent n'est pas une erreur
const supprimerFichiersRecus = (fichiers) => Promise.all(
  listerFichiers(fichiers)
    .filter(f => f?.path)
    .map(f => fs.promises.unlink(f.path).catch(() => {}))
);

// Fichiers d'une requête Express (req.files ou req.file)
const fichiersDeLaRequete = (req) => req.files || (req.file ? [req.file] : []);

module.exports = { supprimerFichiersRecus, fichiersDeLaRequete };

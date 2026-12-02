// Liste blanche des champs modifiables (protection contre l'affectation de masse)
//
// Copier req.body tel quel dans create() / update() permettrait d'écrire
// n'importe quelle colonne : identifiant, auteur, dates techniques...
// (anomalie historique AN-10, corrigée pour les fiches enfants dans e67fb63).
// choisirChamps ne garde QUE les champs listés et réellement envoyés.
const choisirChamps = (source = {}, champs = []) =>
  Object.fromEntries(champs
    .filter(c => Object.prototype.hasOwnProperty.call(source, c) && source[c] !== undefined) // Champ envoyé
    .map(c => [c, source[c]]));

module.exports = { choisirChamps };

// Instance Axios configurée pour le projet Les Coccinelles
import axios from 'axios';
import i18n from '../i18n';

// URL de base de l'API (ex: http://localhost:3002/api ou :3001 sous Docker)
// Si l'URL pointe sur "localhost" mais que le site est ouvert depuis un
// autre poste du réseau (ex: http://192.168.1.234:3000), "localhost"
// désignerait CE poste-là : on remplace donc par l'adresse du site.
const API_URL = (() => {
  const url  = process.env.REACT_APP_API_URL || 'http://localhost:3002/api';
  const hote = window.location.hostname;
  if (hote !== 'localhost' && hote !== '127.0.0.1' && /\/\/(localhost|127\.0\.0\.1)[:/]/.test(url)) {
    return url.replace(/\/\/(localhost|127\.0\.0\.1)/, `//${hote}`);
  }
  return url;
})();

// URL racine du backend (sans /api) — utile pour les fichiers statiques
// servis par /uploads (documents, photos, avatars...). Toujours dérivée
// de API_URL pour rester correcte quel que soit l'environnement (local
// ou Docker, où le port du backend n'est pas le même).
export const BACKEND_URL = API_URL.replace(/\/api\/?$/, '');

// Téléchargement du guide d'inscription (page publique et Paramètres admin)
export const URL_GUIDE_INSCRIPTION = `${API_URL}/parametres/guide-inscription`;

// Adresse complète d'un fichier servi par le backend (/uploads/...).
// Les chemins privés arrivent déjà signés par l'API (?exp=...&sig=...).
// Les autres chemins (ex : /images/photo-floue.jpg, fichiers du frontend)
// sont renvoyés tels quels.
export const urlFichier = (chemin) =>
  chemin && chemin.startsWith('/uploads/') ? `${BACKEND_URL}${chemin}` : chemin;

// Teste l'extension d'un chemin en ignorant la signature (?exp=...&sig=...)
export const estCheminImage = (chemin) =>
  /\.(jpg|jpeg|png|webp)$/i.test((chemin || '').split('?')[0]);

// Créer l'instance avec l'URL de base du backend
const api = axios.create({
  baseURL: API_URL,
  headers: { 'Content-Type': 'application/json' }
});

// Intercepteur : ajouter le token JWT à chaque requête automatiquement
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('accessToken'); // Récupérer le token stocké
  if (token) {
    config.headers.Authorization = `Bearer ${token}`; // Ajouter le token au header
  }
  // Indiquer au backend la langue choisie par l'utilisateur (fr / en)
  config.headers['Accept-Language'] = i18n.resolvedLanguage || 'fr';
  // Pour les FormData (uploads), supprimer le Content-Type JSON par défaut
  // afin qu'Axios le génère automatiquement avec le bon boundary multipart
  if (config.data instanceof FormData) {
    delete config.headers['Content-Type'];
  }
  return config;
});

// Le jeton d'accès est-il expiré ou invalide ? (anomalie AN-11)
//  - API corrigée : 401 + code JETON_INVALIDE ;
//  - ancienne API (le backend AlwaysData peut être mis à jour après le site
//    Vercel) : 403 + message « Token invalide ou expiré ».
// Un 401 de connexion (mauvais mot de passe, code 2FA faux) ou un 403 de
// droits (rôle, espace parents fermé, inscription requise) ne déclenche
// donc PLUS de renouvellement inutile.
const jetonExpire = (reponse) =>
  (reponse?.status === 401 && reponse.data?.code === 'JETON_INVALIDE')
  || (reponse?.status === 403 && reponse.data?.message === 'Token invalide ou expiré');

// Un seul renouvellement à la fois : si plusieurs requêtes échouent en même
// temps (tableau de bord), elles attendent toutes le MÊME appel au serveur
let renouvellementEnCours = null;
const renouvelerSession = () => {
  if (!renouvellementEnCours) {
    const refreshToken = localStorage.getItem('refreshToken');
    renouvellementEnCours = (refreshToken
      ? axios.post(`${API_URL}/auth/refresh-token`, { refreshToken }) // axios brut : jamais intercepté (pas de boucle)
          .then(r => { localStorage.setItem('accessToken', r.data.data.accessToken); return r.data.data.accessToken; })
      : Promise.reject(new Error('Aucun refresh token')))
      .finally(() => { renouvellementEnCours = null; });
  }
  return renouvellementEnCours;
};

// Intercepteur : gérer les erreurs et le token expiré
api.interceptors.response.use(
  (response) => response, // Réponse OK → retourner directement
  async (error) => {
    const requeteOrigine = error.config;

    // Jeton expiré et requête pas encore retentée (_retry : 1 seul essai, pas de boucle)
    if (requeteOrigine && jetonExpire(error.response) && !requeteOrigine._retry) {
      requeteOrigine._retry = true;
      try {
        const accessToken = await renouvelerSession();
        requeteOrigine.headers.Authorization = `Bearer ${accessToken}`;
        return api(requeteOrigine); // Relancer la requête originale
      } catch (refreshErr) {
        // Refresh token absent, invalide ou révoqué → déconnecter l'utilisateur
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        window.location.href = '/connexion';
      }
    }

    return Promise.reject(error); // Propager l'erreur pour le catch dans les composants
  }
);

export default api;

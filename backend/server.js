// Point d'entrée du serveur Express — Les Coccinelles
const express = require('express');   // Framework web
const cors    = require('cors');      // Permettre les requêtes cross-origin
const helmet  = require('helmet');    // Sécurité HTTP headers
const morgan  = require('morgan');    // Logs des requêtes
const path    = require('path');      // Gestion des chemins fichiers
const fs      = require('fs');        // Création des dossiers d'upload
require('dotenv').config();           // Charger les variables d'environnement

const sequelize = require('./src/config/database'); // Connexion BDD
const routes    = require('./src/routes');           // Toutes les routes
const { signerReponsesApi, protegerUploads } = require('./src/utils/fichiersSignes'); // Liens signés
const { demarrerNettoyageAutomatique } = require('./src/services/nettoyage.service');  // Comptes non confirmés

const app = express(); // Créer l'application Express

// ── PRÉFIXE D'HÉBERGEMENT (AlwaysData) ──────────────────────────────
// Sur AlwaysData, le site est joignable via un chemin (ex: /api-coccinelles)
// plutôt qu'un sous-domaine dédié. AlwaysData transmet l'URL complète telle
// quelle (sans retirer ce préfixe), donc on le retire nous-mêmes avant que
// les routes ne voient la requête. MOUNT_PREFIX est vide en local/Docker.
const MOUNT_PREFIX = process.env.MOUNT_PREFIX || '';
if (MOUNT_PREFIX) {
  app.use((req, res, next) => {
    if (req.url.startsWith(MOUNT_PREFIX)) {
      req.url = req.url.slice(MOUNT_PREFIX.length) || '/';
    }
    next();
  });
}

// ── PROXY DE L'HÉBERGEUR ────────────────────────────────────────────
// Derrière le proxy d'AlwaysData, Express voit l'IP du proxy : tous les
// visiteurs partageraient alors le même compteur anti-force brute
// (express-rate-limit). TRUST_PROXY=1 fait confiance au 1er proxy
// (X-Forwarded-For). À NE PAS activer sans proxy : l'en-tête serait
// falsifiable par le client. Vide par défaut (local, Docker, tests).
if (process.env.TRUST_PROXY) {
  const valeur = process.env.TRUST_PROXY;
  app.set('trust proxy', /^\d+$/.test(valeur) ? Number(valeur) : valeur); // Nombre de proxys ou liste d'adresses
}

// ── MIDDLEWARES GLOBAUX ─────────────────────────────────────────────

// Sécurité des headers HTTP (corrections rapport ZAP) :
// - hidePoweredBy (inclus par défaut) : retire "X-Powered-By: Express"
//   pour ne pas révéler la techno du serveur (Information Disclosure).
// - noSniff (inclus par défaut) : X-Content-Type-Options: nosniff,
//   empêche le navigateur de deviner un type MIME différent de celui
//   déclaré (protection contre certaines attaques XSS/MIME sniffing).
// - hsts : force le navigateur à toujours utiliser HTTPS pour ce domaine
//   pendant 1 an, y compris les sous-domaines.
// - contentSecurityPolicy : ce serveur ne sert que du JSON (API pure,
//   le frontend React est servi séparément), donc une CSP très stricte
//   ("self" partout, aucun script/style externe) est possible sans
//   casser quoi que ce soit ici.
app.use(helmet({
  hsts: {
    maxAge:            31536000, // 1 an, en secondes
    includeSubDomains: true,
    preload:           true
  },
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc:  ["'self'"],
      styleSrc:   ["'self'"],
      imgSrc:     ["'self'", 'data:'], // data: pour les miniatures/base64 éventuelles
      objectSrc:  ["'none'"],          // Bloque <object>/<embed> (vecteur XSS classique)
      frameAncestors: ["'none'"]       // Interdit d'intégrer l'API dans une <iframe> (clickjacking)
    }
  }
}));

// Permissions-Policy : l'API n'utilise ni caméra, ni micro, ni géolocalisation
// (même politique que le frontend dans vercel.json ; alerte ZAP 10063)
app.use((req, res, next) => {
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

// Cache-Control restrictif sur toute l'API : les réponses contiennent
// des données personnelles (parents, enfants, messages...), donc on
// interdit leur mise en cache par le navigateur ou un proxy intermédiaire.
app.use('/api', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  next();
});

// Origines autorisées : la config FRONTEND_URL habituelle + l'IP locale
// du poste de dev (permet de tester l'app depuis un téléphone connecté
// au même réseau Wi-Fi, ex: http://192.168.1.234:3003).
const ORIGINES_AUTORISEES = [
  process.env.FRONTEND_URL || 'http://localhost:3000',
  'http://localhost:3003',
  'http://192.168.1.234:3003'
];

// En développement uniquement : accepte aussi tout poste du réseau local
// (192.168.x.x, 10.x.x.x, 172.16-31.x.x) sur les ports 3000 à 3009, pour
// tester l'app depuis un autre ordinateur ou téléphone du même réseau.
const RESEAU_LOCAL = /^http:\/\/(192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+):300\d$/;
const estOrigineLocale = (origin) =>
  process.env.NODE_ENV !== 'production' && RESEAU_LOCAL.test(origin);

app.use(cors({
  origin: (origin, callback) => {
    // origin est undefined pour les requêtes sans navigateur (ex: Postman, curl)
    if (!origin || ORIGINES_AUTORISEES.includes(origin) || estOrigineLocale(origin)) return callback(null, true);
    callback(new Error('Origine non autorisée par CORS'));
  },
  credentials: true                   // Autoriser les cookies et headers d'auth
}));
app.use(express.json());              // Parser le corps des requêtes JSON
app.use(express.urlencoded({ extended: true })); // Parser les formulaires
app.use(morgan('dev'));               // Afficher les logs de requêtes

// ── DOSSIER STATIQUE POUR LES FICHIERS UPLOADÉS ─────────────────────
// Cross-Origin-Resource-Policy est mis à "cross-origin" pour permettre
// au frontend (localhost:3003) d'afficher les images du backend (localhost:3002).
// Helmet le force à "same-origin" par défaut, ce middleware l'écrase.
// protegerUploads : les dossiers privés (photos, justificatifs, documents,
// messages) exigent un lien signé — voir src/utils/fichiersSignes.js.
app.use('/uploads', (req, res, next) => {
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  next();
}, protegerUploads, express.static(path.join(__dirname, 'uploads')));

// Fichier demandé mais absent du disque (supprimé, jamais généré...) :
// toujours une réponse 404 claire, et une trace dans les logs du serveur
app.use('/uploads', (req, res) => {
  console.warn(`⚠️  Fichier introuvable : /uploads${req.path}`);
  res.status(404).json({ success: false, message: 'Fichier introuvable' });
});

// Erreur de lecture d'un fichier (droits, disque...) : jamais une page HTML
// 500 sans explication — un fichier absent reste un 404, le reste un 500 JSON,
// et l'erreur exacte est écrite dans les logs du serveur
app.use('/uploads', (err, req, res, next) => {
  const absent = err.code === 'ENOENT' || err.status === 404;
  console.error(`❌ Erreur fichier /uploads${req.path} : ${err.code || err.status || ''} ${err.message}`);
  res.status(absent ? 404 : 500).json({ success: false, message: absent ? 'Fichier introuvable' : 'Erreur de lecture du fichier' });
});

// Crée les sous-dossiers d'upload manquants au démarrage (multer ne les crée pas)
['avatars', 'actualites', 'documentation', 'documents', 'equipe', 'justificatifs', 'messages', 'partenaires', 'photos'].forEach(d =>
  fs.mkdirSync(path.join(__dirname, 'uploads', d), { recursive: true })
);
// Stockage privé des pièces justificatives (jamais servi en statique)
fs.mkdirSync(path.join(__dirname, 'stockage', 'justificatifs'), { recursive: true });
fs.mkdirSync(path.join(__dirname, 'stockage', 'guide'), { recursive: true }); // Guide d'inscription envoyé par le super admin

// ── ROUTES API ───────────────────────────────────────────────────────
// signerReponsesApi : ajoute une signature temporaire aux chemins de
// fichiers privés présents dans les réponses JSON
app.use('/api', signerReponsesApi, routes); // Toutes les routes préfixées par /api

// ── ROUTE DE SANTÉ (vérifier que le serveur fonctionne) ─────────────
app.get('/health', (req, res) => {
  res.json({ status: 'ok', message: 'Serveur Les Coccinelles opérationnel' });
});

// ── ROUTE INCONNUE ───────────────────────────────────────────────────
// Sans ce gestionnaire, Express renvoie une page HTML 404 avec sa propre
// CSP minimale (alerte ZAP 10055 du scan local DP-10). Ici : JSON, avec les
// en-têtes de sécurité de Helmet comme pour toute autre réponse.
app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Route introuvable' });
});

// ── GESTION DES ERREURS CORS ─────────────────────────────────────────
// Une origine non autorisée déclenche une erreur dans le middleware cors.
// Sans ce gestionnaire, Express renverrait une page HTML "500 Internal
// Server Error" : on répond plutôt un 403 JSON propre, sans détail interne.
app.use((err, req, res, next) => {
  if (err.message === 'Origine non autorisée par CORS') {
    return res.status(403).json({ success: false, message: 'Origine non autorisée' });
  }
  next(err);
});

// ── ERREURS D'UPLOAD (multer) ────────────────────────────────────────
// Fichier trop lourd ou type refusé : réponse 400 JSON lisible (au lieu
// d'une page HTML 500), et suppression des fichiers déjà enregistrés.
app.use((err, req, res, next) => {
  const estErreurUpload = err.name === 'MulterError' || err.message?.startsWith('Type de fichier non autorisé');
  if (!estErreurUpload) return next(err);
  const fichiers = req.files || (req.file ? [req.file] : []);
  (Array.isArray(fichiers) ? fichiers : Object.values(fichiers).flat()).forEach(f => fs.unlink(f.path, () => {}));
  const message = err.code === 'LIMIT_FILE_SIZE'
    ? `Fichier trop lourd : ${require('./src/config/limites').TAILLE_MAX_DOCUMENT_MO} Mo maximum par document`
    : err.message;
  return res.status(400).json({ success: false, message });
});

// ── ERREURS NON GÉRÉES (dernier recours) ─────────────────────────────
// Sans ce gestionnaire, Express renvoie une page HTML, avec la pile
// d'appels (chemins du serveur) hors production. Ici : toujours du JSON,
// jamais de détail technique ; le détail reste dans les logs du serveur.
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  // Corps JSON mal formé ou trop gros (body-parser) : erreur du client
  if (err.type === 'entity.parse.failed') return res.status(400).json({ success: false, message: 'Corps de requête JSON invalide' });
  if (err.type === 'entity.too.large')    return res.status(413).json({ success: false, message: 'Requête trop volumineuse' });
  console.error(`❌ Erreur non gérée ${req.method} ${req.path} :`, err.message);
  return res.status(500).json({ success: false, message: 'Erreur serveur' });
});

// ── DÉMARRAGE DU SERVEUR ─────────────────────────────────────────────
const PORT = process.env.PORT || 3001;
// Hébergeurs mutualisés type AlwaysData imposent d'écouter sur une IP
// précise (fournie via la variable IP, en IPv6) plutôt que sur toutes
// les interfaces. En local, IP n'existe pas : on écoute alors partout.
const IP = process.env.IP;

sequelize.authenticate() // Vérifier la connexion à la BDD
  .then(() => {
    console.log('✅ Base de données connectée');
    app.listen(PORT, IP, () => {
      console.log(`🚀 Serveur démarré sur http://localhost:${PORT}`);
    });
    // Suppression des comptes non confirmés sous 24 h (au démarrage puis chaque heure)
    demarrerNettoyageAutomatique();
  })
  .catch(err => {
    console.error('❌ Erreur connexion BDD :', err.message);
    console.log('⚠️  Démarrage sans BDD (mode dégradé)');
    app.listen(PORT, IP, () => {
      console.log(`🚀 Serveur démarré sur http://localhost:${PORT}`);
    });
  });

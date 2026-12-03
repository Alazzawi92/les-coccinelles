# Gestion des versions et des mises à jour de la PWA

**Commit analysé :** `e67fb63` · **Date de l'analyse :** 26/11/2026

> Les extraits sont copiés depuis `git show e67fb63:<fichier>`. **Aucun fichier de version n'a
> été modifié.** Le § 6 décrit un **test réel** réalisé en local le 26/11/2026, sans toucher au
> code : deux builds du même code, publiés l'un après l'autre.

## 1. Numéro de version de l'application

### 1.1 Constante `VERSION_APPLICATION`

````javascript
 1 │ // ============================================================
 2 │ // FICHIER  : version.js
 3 │ // RÔLE     : Numéro de version de l'application, affiché en bas
 4 │ //            du site. Permet de vérifier sur un téléphone (PWA
 5 │ //            installée) quelle version tourne réellement.
 6 │ //            À augmenter à chaque mise en ligne importante,
 7 │ //            en même temps que "version" dans package.json.
 8 │ // ============================================================
 9 │
10 │ export const VERSION_APPLICATION = '1.3.0';
````
*Source : `frontend-web/src/config/version.js`, lignes 1 à 10 (commit e67fb63).*

La règle est écrite en commentaire (lignes 6-7) : augmenter le numéro « à chaque mise en
ligne importante, en même temps que `version` dans `package.json` ».

### 1.2 Version npm du frontend

````json
1 │ {
2 │   "name": "les-coccinelles-frontend",
3 │   "version": "1.3.0",
4 │   "private": true,
````
*Source : `frontend-web/package.json`, lignes 1 à 4 (commit e67fb63).*

Le backend a sa propre version, `1.0.0` (`backend/package.json`, ligne 3), jamais modifiée.
Elle n'est ni affichée ni exposée par l'API.

### 1.3 Affichage

````jsx
18 │ import { VERSION_APPLICATION } from '../../config/version';
````
*Source : `frontend-web/src/layouts/PublicLayout/PublicLayout.jsx`, ligne 18 (commit e67fb63).*

````jsx
205 │             <p>© {new Date().getFullYear()} Les Coccinelles · v{VERSION_APPLICATION}</p>
````
*Source : `frontend-web/src/layouts/PublicLayout/PublicLayout.jsx`, ligne 205 (commit e67fb63).*

Le numéro est affiché dans le pied de page du site public : `© 2026 Les Coccinelles · v1.3.0`,
constaté dans le build de test (`a_version: "v1.3.0"`, § 6).

### 1.4 Historique réel des versions [vérifié : `git log -- frontend-web/src/config/version.js`]

| Commit | Date | `VERSION_APPLICATION` | `package.json` |
|---|---|---|---|
| `73daf57` | 11/11/2026 | (fichier absent) | 1.0.0 |
| `3e949da` | 11/11/2026 | 1.1.0 | 1.1.0 |
| `dbe6cfb` | 12/11/2026 | 1.2.0 | 1.2.0 |
| `37e9602` | 12/11/2026 | **1.3.0** | **1.3.0** |
| … 12 commits … | 20/11 → 26/11/2026 | 1.3.0 | 1.3.0 |
| `e67fb63` | 26/11/2026 | 1.3.0 | 1.3.0 |

## 2. Pourquoi la version est restée à 1.3.0

**Constat vérifié** : depuis `37e9602`, **12 commits** ont été poussés sur `main`, donc publiés
par Vercel. Ils comprennent de nouvelles fonctionnalités visibles (menus et allergènes,
documentation, fermetures et partenaires, comptes de l'équipe, appareils de confiance,
suppression de compte) et **4 migrations** (007, 008, 009, 010). Le numéro n'a pas changé.

**Causes identifiées** (analyse) :
1. **Mise à jour manuelle**, dans deux fichiers : rien ne la rappelle ni ne la vérifie (pas
   de CI, pas de checklist appliquée).
2. Règle **floue** : « mise en ligne importante » n'est pas définie. Les versions 1.1.0 à
   1.3.0 ont été augmentées pour des changements **de la PWA elle-même**, et non pour les
   fonctionnalités métier.
3. Le **Service Worker** se met à jour **sans** dépendre de ce numéro : chaque build produit
   des fichiers à empreinte différente, donc le bandeau « Nouvelle version disponible »
   apparaît **même si le numéro ne change pas** (vérifié au § 6). Le besoin de changer le
   numéro ne se fait donc pas sentir à l'usage.
4. **Aucun tag Git** ne relie un numéro à un commit.

**Conséquence** : le pied de page ne permet pas de savoir quelle version tourne, ni sur un
téléphone, ni sur le site. Lors d'un incident, on ne peut pas dire si un utilisateur a la
version corrigée.

## 3. Service Worker (Workbox)

### 3.1 Enregistrement — uniquement en production

````javascript
6 │ import { enregistrer as enregistrerServiceWorker } from './serviceWorkerRegistration';
````
*Source : `frontend-web/src/index.js`, ligne 6 (commit e67fb63).*

````javascript
17 │ enregistrerServiceWorker();
````
*Source : `frontend-web/src/index.js`, ligne 17 (commit e67fb63).*

````javascript
 92 │ export const enregistrer = () => {
 93 │   // Pas de service worker en développement ni sur un vieux navigateur
 94 │   if (process.env.NODE_ENV !== 'production' || !estCompatible()) return;
 95 │
 96 │   // Attendre la fin du chargement pour ne pas ralentir l'affichage
 97 │   window.addEventListener('load', () => {
 98 │     const adresse = `${process.env.PUBLIC_URL}/service-worker.js`;
 99 │
100 │     navigator.serviceWorker
101 │       .register(adresse)
102 │       .then(surveillerMisesAJour)
103 │       .catch((erreur) => {
104 │         // Le site fonctionne normalement même sans service worker
105 │         console.error('Service worker non enregistré :', erreur);
106 │       });
107 │   });
108 │ };
````
*Source : `frontend-web/src/serviceWorkerRegistration.js`, lignes 92 à 108 (commit e67fb63).*

### 3.2 Pré-cache versionné et nettoyage des anciennes ressources

````javascript
30 │ // Le nouveau service worker prend le contrôle des onglets dès son activation
31 │ clientsClaim();
32 │
33 │ // Supprime les caches laissés par les anciennes versions de Workbox
34 │ cleanupOutdatedCaches();
35 │
36 │ // Pré-cache des fichiers générés par le build (JS, CSS, index.html...).
37 │ // self.__WB_MANIFEST est remplacé au build par la liste des fichiers
38 │ // avec leur empreinte : une nouvelle version = un nouveau cache.
39 │ precacheAndRoute(self.__WB_MANIFEST);
````
*Source : `frontend-web/src/service-worker.js`, lignes 30 à 39 (commit e67fb63).*

- `self.__WB_MANIFEST` est remplacé au build par la liste des fichiers **avec leur
  empreinte** (ex. `main.1c5ed416.js`) ou leur révision (`index.html?__WB_REVISION__=…`).
- À l'activation d'une nouvelle version, Workbox **supprime les entrées du pré-cache qui ne
  font plus partie du manifeste** (vérifié au § 6 : `main.1c5ed416.js` disparaît du cache).
- `cleanupOutdatedCaches()` supprime les caches laissés par d'anciennes versions **de
  Workbox** (format de cache).

### 3.3 Activation sur demande

````javascript
79 │ // ------------------------------------------------------------
80 │ // Mise à jour : la page peut demander au nouveau service worker
81 │ // de s'activer tout de suite (utilisé par le bandeau
82 │ // « Nouvelle version disponible »).
83 │ // ------------------------------------------------------------
84 │ self.addEventListener('message', (event) => {
85 │   if (event.data && event.data.type === 'SKIP_WAITING') {
86 │     self.skipWaiting(); // Remplace l'ancienne version sans attendre
87 │   }
88 │ });
````
*Source : `frontend-web/src/service-worker.js`, lignes 79 à 88 (commit e67fb63).*

### 3.4 `service-worker.js` jamais en cache HTTP

````json
20 │     {
21 │       "source": "/service-worker.js",
22 │       "headers": [
23 │         { "key": "Cache-Control", "value": "no-cache, no-store, must-revalidate" }
24 │       ]
25 │     },
````
*Source : `frontend-web/vercel.json`, lignes 20 à 25 (commit e67fb63).*

Sans cette règle, le navigateur pourrait garder l'ancien `service-worker.js` et ne jamais
détecter la nouvelle version.

## 4. Détection d'une nouvelle version

````javascript
17 │ // Nom de l'événement envoyé à la page quand une mise à jour attend
18 │ export const EVENEMENT_MISE_A_JOUR = 'coccinelles:mise-a-jour';
19 │
20 │ // Vérifier s'il existe une nouvelle version toutes les heures
21 │ // (l'application installée peut rester ouverte longtemps)
22 │ const INTERVALLE_VERIFICATION = 60 * 60 * 1000;
23 │
24 │ // Service worker installé qui attend d'être activé (ou null)
25 │ let serviceWorkerEnAttente = null;
26 │
27 │ // Vrai si le navigateur sait gérer les service workers
28 │ const estCompatible = () => 'serviceWorker' in navigator;
29 │
30 │ // Mémorise la version en attente et prévient la page
31 │ const signalerMiseAJour = (worker) => {
32 │   serviceWorkerEnAttente = worker;
33 │   window.dispatchEvent(new CustomEvent(EVENEMENT_MISE_A_JOUR));
34 │ };
````
*Source : `frontend-web/src/serviceWorkerRegistration.js`, lignes 17 à 34 (commit e67fb63).*

````javascript
60 │ // Surveille l'installation d'une nouvelle version
61 │ const surveillerMisesAJour = (registration) => {
62 │   // Cas 1 : une version attendait déjà à l'ouverture du site
63 │   if (registration.waiting && navigator.serviceWorker.controller) {
64 │     signalerMiseAJour(registration.waiting);
65 │   }
66 │
67 │   // Cas 2 : une nouvelle version est trouvée pendant l'utilisation
68 │   registration.addEventListener('updatefound', () => {
69 │     const nouveau = registration.installing;
70 │     if (!nouveau) return;
71 │
72 │     nouveau.addEventListener('statechange', () => {
73 │       // "installed" + un ancien service worker actif = vraie mise à jour
74 │       // (sans ancien service worker, c'est la toute première visite :
75 │       // rien à signaler, le site est déjà à jour)
76 │       if (nouveau.state === 'installed' && navigator.serviceWorker.controller) {
77 │         signalerMiseAJour(nouveau);
78 │       }
79 │     });
80 │   });
81 │
82 │   // Vérification régulière + à chaque retour sur l'application
83 │   setInterval(() => registration.update().catch(() => {}), INTERVALLE_VERIFICATION);
84 │   document.addEventListener('visibilitychange', () => {
85 │     if (document.visibilityState === 'visible') {
86 │       registration.update().catch(() => {}); // Hors ligne : on réessaiera plus tard
87 │     }
88 │   });
89 │ };
````
*Source : `frontend-web/src/serviceWorkerRegistration.js`, lignes 60 à 89 (commit e67fb63).*

Trois déclencheurs : au chargement (une version attendait déjà), pendant l'utilisation
(`updatefound` → `installed`), et **toutes les heures** ou **au retour sur l'application**
(`visibilitychange`). La toute première visite n'affiche pas de bandeau (ligne 76 : il faut
un `controller` existant).

## 5. Bandeau et actualisation

````jsx
22 │ const BandeauMiseAJour = () => {
23 │   const { t } = useTranslation();
24 │
25 │   // Visible si une mise à jour attendait déjà avant l'affichage du composant
26 │   const [visible, setVisible] = useState(miseAJourDisponible());
27 │
28 │   // Vrai pendant l'activation (évite les doubles clics)
29 │   const [enCours, setEnCours] = useState(false);
30 │
31 │   useEffect(() => {
32 │     // Affiche le bandeau dès qu'une nouvelle version est prête
33 │     const afficher = () => setVisible(true);
34 │     window.addEventListener(EVENEMENT_MISE_A_JOUR, afficher);
35 │     return () => window.removeEventListener(EVENEMENT_MISE_A_JOUR, afficher);
36 │   }, []);
37 │
38 │   // Clic sur « Mettre à jour »
39 │   const mettreAJour = () => {
40 │     setEnCours(true);
41 │     appliquerMiseAJour(); // La page se recharge toute seule ensuite
42 │   };
43 │
44 │   if (!visible) return null;
````
*Source : `frontend-web/src/components/ui/BandeauMiseAJour/BandeauMiseAJour.jsx`, lignes 22 à 44 (commit e67fb63).*

````javascript
40 │ // Active la nouvelle version puis recharge la page une seule fois
41 │ export const appliquerMiseAJour = () => {
42 │   // Aucune version en attente : simple rechargement
43 │   if (!serviceWorkerEnAttente) {
44 │     window.location.reload();
45 │     return;
46 │   }
47 │
48 │   // Rechargement dès que la nouvelle version a pris le contrôle
49 │   let dejaRecharge = false;
50 │   navigator.serviceWorker.addEventListener('controllerchange', () => {
51 │     if (dejaRecharge) return; // Évite une boucle de rechargements
52 │     dejaRecharge = true;
53 │     window.location.reload();
54 │   });
55 │
56 │   // Demande au service worker en attente de s'activer tout de suite
57 │   serviceWorkerEnAttente.postMessage({ type: 'SKIP_WAITING' });
58 │ };
````
*Source : `frontend-web/src/serviceWorkerRegistration.js`, lignes 40 à 58 (commit e67fb63).*

````jsx
54 │       <BandeauMiseAJour />
````
*Source : `frontend-web/src/App.jsx`, ligne 54 (commit e67fb63).*

- « Plus tard » masque le bandeau ; la nouvelle version s'appliquera à la prochaine ouverture.
- « Mettre à jour » envoie `SKIP_WAITING`, attend `controllerchange`, puis recharge **une
  seule fois** (garde `dejaRecharge`, pour éviter une boucle).

## 6. Test réel de la mise à jour (local, 26/11/2026 22:57, heure de Paris)

**Objectif** : vérifier que la publication d'un nouveau build est détectée, que le bandeau
s'affiche, que la mise à jour s'applique et que les anciennes ressources quittent le cache.

**Méthode** (aucun fichier du projet modifié, aucun service de production) :
- **Build A** : build de production de la campagne DP-07 (commit `e67fb63`,
  `REACT_APP_API_URL=http://localhost:3101/api`) → `main.1c5ed416.js`.
- **Build B** : **même code**, seule `REACT_APP_API_URL` change (`…:3102/api`) → empreinte
  différente `main.41134449.js` (compilation : code 0, « Compiled successfully »).
- Un serveur local (port 3106) sert A, puis B ; Chrome sans interface est piloté par le
  protocole DevTools. Script : `journaux/test-maj-pwa.mjs` ; résultat brut :
  `journaux/resultat-maj-pwa.json`.

| Étape | Attendu | Obtenu |
|---|---|---|
| 1. Visite de A | Service Worker actif et page contrôlée ; pré-cache avec `main.1c5ed416.js` ; pas de bandeau | actif = `true`, contrôle = `true` ; pré-cache : `index.html?__WB_REVISION__=961f8db8…`, `main.f7332c61.css`, `main.1c5ed416.js` ; bandeau = `false` ; pied de page `v1.3.0` |
| 2. Publication de B + `registration.update()` | Nouvelle version téléchargée **en attente** ; bandeau affiché ; page encore sur A | `waiting: true`, `active: true` ; bandeau : « ✨ Une nouvelle version de l'application est disponible. Plus tard / Mettre à jour » ; script de la page : `main.1c5ed416.js` |
| 3. Clic sur « Mettre à jour » | Activation, rechargement, page sur B, bandeau disparu, ancienne ressource retirée | Script : **`main.41134449.js`** ; bandeau = `false` ; `waiting: false` ; pré-cache : `main.41134449.js`, `index.html?__WB_REVISION__=77889d85…`, `main.f7332c61.css` (CSS identique, conservé) ; **`main.1c5ed416.js` absent** |

**Verdict : OK.** Captures réelles : `captures/pwa-bandeau-nouvelle-version.png`,
`captures/pwa-apres-mise-a-jour.png`.

**Ce test démontre aussi le problème du § 2** : A et B sont deux versions **différentes**
pour le navigateur, mais elles affichent le **même** numéro (même code source, donc même
`VERSION_APPLICATION`).

**Limites** : navigateur de bureau, sans interface, en local ; non testé sur un téléphone
avec la PWA installée, ni sur la production.

## 7. Gestion des versions améliorée (proposée — non appliquée)

| Élément | Proposition |
|---|---|
| **Versionnement sémantique** | `MAJEUR.MINEUR.CORRECTIF` : **MINEUR** pour toute fonctionnalité publiée (ex. 26/11 → `1.4.0`), **CORRECTIF** pour une correction (`e67fb63` → `1.4.1`), **MAJEUR** pour un changement incompatible (ex. une migration qui exige une nouvelle API) |
| **Une seule source** | Lire la version depuis `package.json` au build (`REACT_APP_VERSION=$npm_package_version`), au lieu de deux fichiers à synchroniser |
| **Tags Git** | `git tag -a v1.4.0 -m "…"` sur le commit livré, puis `git push --tags`. Le retour arrière vise alors un tag, et non un hash |
| **Changelog** | `CHANGELOG.md` (format « Keep a Changelog ») : Ajouté / Modifié / Corrigé / Sécurité / **Migrations à exécuter** |
| **Lien version ↔ commit** | Injecter le hash au build : `REACT_APP_COMMIT=$VERCEL_GIT_COMMIT_SHA` (variable fournie par Vercel, **à confirmer** dans son interface), affiché en petit (`v1.4.0 · e67fb63`) |
| **Version de l'API** | `GET /health` renverrait aussi `{ version, commit }` (lecture de `package.json` et de `git rev-parse` au démarrage) : on saurait quel code tourne sur AlwaysData sans se connecter en SSH |
| **Contrôle** | Étape de CI qui refuse une fusion vers `main` si `package.json` n'a pas changé depuis le dernier tag (`PROPOSITION-CI-CD.md`) |
| **Compatibilité** | Inscrire dans le changelog la version minimale de l'API et la dernière migration requise par chaque version du frontend |

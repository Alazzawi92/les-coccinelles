# Étude de cas — Mise en production du 26 novembre 2026

**Commits étudiés :** `98b8226`, `94ec0e5`, `e67fb63` · **Date de l'analyse :** 26/11/2026

> **Avertissement sur les preuves.** Les commits, les fichiers et les tests locaux sont
> **vérifiés**. Les opérations de production (push, migrations, `git pull`, redémarrage)
> sont connues par l'**historique de la session de travail** et par les **captures
> déclarées** par la candidate. Les horodatages disponibles sont ceux des **commits**, et
> non ceux des opérations de production. L'**ordre exact** des opérations en production ne
> peut donc **pas être établi** avec certitude ; il n'est pas reconstitué ici.

## 1. Besoins initiaux

| Commit | Besoin exprimé | Règle retenue |
|---|---|---|
| `98b8226` | Ne pas redemander le code email à **chaque** connexion | Case « Faire confiance à cet appareil » : **30 jours** pour un parent, **24 h** pour l'équipe ; le mot de passe et l'anti-robot restent demandés |
| `94ec0e5` | Permettre à un parent de **supprimer son compte** (droit à l'effacement, RGPD) | **Selon la situation** : suppression immédiate si aucun enfant n'est accepté ; sinon, **demande** transmise à la crèche |
| `e67fb63` | Corriger 2 failles relevées par une **revue de sécurité** après `94ec0e5` | Liste blanche des champs « enfant » ; un fichier n'est effacé que s'il n'est utilisé par aucune autre ligne |

## 2. Modifications (vérifiées : `git show --stat`)

### 2.1 `98b8226` — 26/11/2026 11:23 — 27 fichiers (+400 / −55)

| Couche | Fichiers | Changement |
|---|---|---|
| Frontend | `pages/auth/DeuxFacteurs/DeuxFacteurs.jsx` (+ `.css`), `hooks/useSuiteConnexion.js`, `utils/appareilConfiance.js`, `services/auth.service.js`, `Login.jsx`, `Register.jsx`, `i18n/…/auth.json` | Case à cocher ; clé conservée par le navigateur et renvoyée à la connexion |
| Backend | `services/appareilsConfiance.service.js` (nouveau, 73 lignes), `controllers/authController.js`, `deuxFacteursController.js`, `userController.js`, `routes/auth.routes.js`, `models/AppareilConfiance.js`, `services/deuxFacteurs.service.js` | Empreinte HMAC de la clé, durée selon le rôle, oubli des appareils au changement de mot de passe, validation du format |
| Base | `database/migrations/009_appareils_confiance.sql` + `schema.sql` + `schema.alwaysdata.sql` | Table `appareils_confiance` (FK `ON DELETE CASCADE`, empreinte `UNIQUE`) |
| Données | `database/donnees/fermetures_2026_2027.sql` | Calendrier des fermetures (relançable sans doublon) |

### 2.2 `94ec0e5` — 26/11/2026 12:27 — 19 fichiers (+423 / −12)

| Couche | Fichiers | Changement |
|---|---|---|
| Frontend | `pages/parent/MonProfil/SuppressionCompte.jsx` (nouveau), `MonProfil.jsx` (+ `.css`), `context/AuthContext.jsx`, `pages/admin/Familles/Familles.jsx`, traductions | Onglet « Supprimer mon compte » (mot de passe + mot SUPPRIMER) ; badge de demande dans Admin → Familles |
| Backend | `services/suppressionCompte.service.js` (nouveau), `controllers/userController.js`, `routes/user.routes.js`, `models/User.js` | Route `DELETE /api/users/me` réservée aux parents, 5 essais / 15 min ; suppression en transaction, puis des fichiers |
| Base | `database/migrations/010_suppression_compte.sql` + schémas | Colonne `users.suppression_demandee_le` |

### 2.3 `e67fb63` — 26/11/2026 12:32 — 2 fichiers (+41 / −5)

| Fichier | Changement |
|---|---|
| `backend/src/controllers/enfantController.js` | `CHAMPS_MODIFIABLES` (8 champs) : `user_id`, `photo` et `actif` envoyés par le navigateur sont ignorés |
| `backend/src/services/suppressionCompte.service.js` | `fichierEncoreUtilise` : un fichier encore référencé par une **autre** ligne de la base n'est pas effacé |

**Lien entre les deux failles** : avant `e67fb63`, un parent pouvait écrire un chemin de
fichier arbitraire dans `enfants.photo` (affectation de masse). Avec la suppression de
compte de `94ec0e5`, ce chemin aurait été **effacé du disque**, même s'il appartenait à une
autre famille. Le correctif a été commité **4 min 16 s** après `94ec0e5` (horodatages des
commits). Rien ne permet d'affirmer si la version intermédiaire a été exécutée ou non par le
backend de production.

## 3. Migrations SQL 009 et 010 (fichiers vérifiés)

| Migration | Contenu | Rejouable ? | Effet sur les données |
|---|---|---|---|
| `009_appareils_confiance.sql` | `CREATE TABLE IF NOT EXISTS appareils_confiance (…)` | Oui | Aucun (nouvelle table) |
| `010_suppression_compte.sql` | `ALTER TABLE users ADD COLUMN suppression_demandee_le DATETIME NULL AFTER actif` | **Non** (erreur si la colonne existe) | Aucun (colonne vide) |

Ce sont des migrations **SQL** manuelles, et non des migrations Sequelize : aucun outil ne
trace leur application.

## 4. Tests réalisés — **tous en local**, aucun sur la production

| Test | Date et lieu | Résultat | Source |
|---|---|---|---|
| Appareils de confiance : création (clé de 64 caractères hexadécimaux, 24 h pour l'équipe, empreinte seule en base), reconnexion directe, clé avec mauvais mot de passe (401), clé mal formée (400) | 26/11, environnement isolé DP-07 | OK | DP-07, T-AUTH-09 |
| Appareils de confiance : compte parent (30 j), compte devenu admin, clé d'un autre compte, après changement de mot de passe | 26/11, Docker local (avant DP-07) | OK | DP-03, § 2.7 (repris) |
| Suppression : sans SUPPRIMER (400), mauvais mot de passe (401), sans enfant accepté (200, cascades à 0), enfant accepté (demande, super admin notifié), compte équipe (403) | 26/11, environnement isolé | OK | DP-07, T-MET-10 |
| Suppression : chemin malveillant vers le fichier d'une autre famille → conservé ; 6ᵉ essai → 429 | 26/11, Docker local | OK | DP-03, § 6.2 (repris) |
| Liste blanche enfant (`user_id`, `photo`, `actif` ignorés) | 26/11, Docker local | OK | DP-03, § 2.3 (repris) |
| Compilation de production du frontend au commit `e67fb63` | 26/11, poste local (Node 24.14) | Code 0 | DP-07, T-FE-01 |
| Concordance de 24 modèles et 249 colonnes | 26/11, base de test | OK | DP-07, T-BD-06 |

**Limites** :
- ces tests ont été faits **après** ou **pendant** la livraison (même journée), et non dans
  une étape préalable obligatoire ;
- ils sont **locaux** ;
- la migration 010 n'a **pas** été rejouée sur une copie de la production avant son
  application.

## 5. Préparation du déploiement

| Élément | Constat |
|---|---|
| Messages de commit | Décrivent les migrations à exécuter et le comportement attendu [Vérifié] |
| Schémas complets mis à jour | `schema.sql` et `schema.alwaysdata.sql` modifiés **dans le même commit** que chaque migration [Vérifié] |
| Version de l'application | **Non incrémentée** : reste `1.3.0` [Vérifié] |
| Sauvegarde avant migration | **Aucune preuve** |
| Préproduction | **Aucune** |

## 6. Publication automatique du frontend (Vercel)

- `origin/main` pointe sur `e67fb63` : les trois commits ont bien été **poussés** [Vérifié].
- Déploiement de `e67fb63` à l'état **« Ready »**, durée affichée **34 s**, build sous
  **Node 24.x**, application **Create React App**, racine `frontend-web`, sortie `build`
  [Capture candidate].
- **Aucun contrôle de déploiement** (« Deployment Checks ») et **« Rolling Releases »
  désactivé** : la publication est immédiate et totale [Capture candidate].
- Le commit `e67fb63` ne modifie **que le backend**, mais Vercel a quand même reconstruit et
  republié le frontend : tout push sur `main` déclenche une publication.

## 7. Opérations manuelles sur AlwaysData [Historique — non horodatées]

| Opération | Ce qui est connu |
|---|---|
| Migrations 009 et 010 | Exécutées dans phpMyAdmin le 26/11/2026. Erreur `#1046 No database selected` rencontrée lors d'une requête de contrôle, corrigée en sélectionnant la base |
| Données | Fermetures 2026-2027 injectées ; partenaires importés par le script en SSH, après plusieurs essais (variables non chargées en SSH, puis dossier de travail incorrect) |
| Code backend | `cd ~/les-coccinelles/backend && git pull` réussi |
| Redémarrage | Site Node.js redémarré depuis l'interface (Web → Sites) |
| Configuration | Clé Turnstile de production ajoutée (formulaires auparavant bloqués en 503), variables SMTP ajoutées (codes 2FA non envoyés auparavant), adresse email du super admin corrigée |

**Configuration de production déclarée** [Capture candidate] : site Node.js, commande
`npm start`, répertoire `les-coccinelles/backend`, `NODE_ENV=production`, Node.js « version
par défaut » (exacte **non confirmée**), MariaDB **11.4.13**, **24 tables** visibles dans
phpMyAdmin.

Les 24 tables correspondent au nombre attendu après les migrations 001 à 010 (DP-06) :
c'est **compatible** avec l'application de la migration 009. La présence de la colonne
`suppression_demandee_le` (migration 010) n'est **pas** prouvée par une capture.

## 8. Vérifications après publication [Historique]

- `/api-coccinelles/health` en bonne santé ; routes publiques fonctionnelles ;
  11 partenaires et 9 fermetures visibles sur la page Présentation.
- Connexion avec code 2FA fonctionnelle après l'ajout des variables SMTP.
- **Non vérifiés en production** : appareil de confiance de bout en bout, suppression de
  compte (pour ne pas supprimer de données réelles), refus d'un fichier sans signature,
  en-têtes HTTP réels.

## 9. Risques et limites révélés par ce cas

| # | Constat | Conséquence | Réponse proposée |
|---|---|---|---|
| R1 | Frontend publié automatiquement à chaque push, avant la migration et le backend | Fenêtre où l'interface propose « Faire confiance » ou « Supprimer mon compte » alors que l'API ou la base ne sont pas prêtes | Branche de livraison et publication en dernier (`DP-08/CHECKLIST`, § 4) |
| R2 | Version intermédiaire `94ec0e5` vulnérable, corrigée 4 minutes plus tard | Si elle avait été déployée sur l'API, une faille aurait été en production | Revue de sécurité et tests **avant** le push (CI proposée) |
| R3 | Migration 010 non rejouable et sans sauvegarde prouvée | En cas d'erreur, aucun retour arrière sûr | Sauvegarde obligatoire et essai sur une copie |
| R4 | Incidents de configuration découverts en production (Turnstile, SMTP) | Formulaires et 2FA indisponibles pendant un temps | Checklist des variables avant le déploiement (`DP-08`) |
| R5 | Version `1.3.0` inchangée | Impossible de savoir quelle version tourne sur un téléphone | Version incrémentée et tag (`GESTION-VERSIONS-PWA.md`) |
| R6 | Aucune preuve horodatée des opérations de production | Traçabilité faible | Journal de mise en production (date, commit, migrations, contrôles) |

## 10. Preuves disponibles pour le jury

| Preuve | Nature | Statut |
|---|---|---|
| `git show --stat 98b8226 94ec0e5 e67fb63` | Contenu exact des livraisons | Vérifié |
| `database/migrations/009_*.sql`, `010_*.sql` | Scripts appliqués | Vérifié (fichiers) |
| `DP-07-TESTS/RESULTATS-TESTS.md` (T-AUTH-09, T-MET-10), `DP-03` §§ 2.3, 2.7, 6.2 | Tests locaux datés | Vérifié (local) |
| Capture Vercel « Ready » de `e67fb63`, 34 s | Publication du frontend | Capture candidate |
| Captures AlwaysData (site, commande, répertoire, `NODE_ENV`) | Configuration de l'API | Capture candidate |
| Capture phpMyAdmin (24 tables, MariaDB 11.4.13) | État de la base | Capture candidate |
| **Manquantes** : `SHOW COLUMNS FROM users` en production, journal de démarrage AlwaysData, commit présent sur le serveur (`git log -1`) | Preuves de la mise à jour du backend et de la migration 010 | **À capturer** |

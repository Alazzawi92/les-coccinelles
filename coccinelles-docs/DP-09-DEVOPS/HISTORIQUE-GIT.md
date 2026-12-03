# Historique Git — analyse

**Commit analysé :** `e67fb63` · **Date de l'analyse :** 26/11/2026 · **Périmètre :** toutes les références du dépôt local (`git rev-list --all`)

## 1. Statistiques vérifiées

| Indicateur | Valeur | Commande |
|---|---|---|
| Nombre de commits | **58** (identique sur `HEAD` et sur `--all`) | `git rev-list --count HEAD` / `--all` |
| Premier commit | `f8fcc5f` — **21/06/2026** 11:37 (+02:00) — « Initial commit - Les Coccinelles » | `git log --reverse` |
| Dernier commit | `e67fb63` — **26/11/2026** 12:32 (+01:00) — « fix(securite): champs enfant en liste blanche, fichiers d'autrui protégés » | `git log -1` |
| Branches | `main` (locale) ; `origin/main`, `origin/HEAD → origin/main` (distantes) | `git branch -a` |
| Synchronisation | 0 commit en avance, 0 en retard sur `origin/main` | `git rev-list --count origin/main..HEAD` |
| Tags | **Aucun** (0) | `git tag` |
| Commits de fusion | **0** (historique linéaire) | `git log --merges` |
| Auteurs | 1 (`alazzawi92`) | `git log --format=%an` |
| Commits mentionnant un co-auteur IA (`Co-Authored-By`) | 45 / 58 | `git log --format=%B` |

### Répartition par mois

| 2026-06 | 2026-07 | 2026-08 | 2026-09 | 2026-10 | 2026-11 |
|---|---|---|---|---|---|
| 2 | 1 | 1 | 12 | 17 | 25 |

L'activité s'intensifie à partir de septembre, avec la préparation de l'hébergement
(18/09) puis les fonctionnalités de sécurité, d'inscription et de PWA.

### Types de commits (préfixe du message)

| Type | Nombre | Usage |
|---|---|---|
| `feat` | 32 | Nouvelle fonctionnalité |
| `fix` | 6 | Correction (dont 2 de sécurité) |
| `docs` | 4 | Documentation |
| `style` | 2 | Présentation |
| *sans préfixe* | 14 | Messages libres, tous antérieurs au 13/10/2026 |

**Portées les plus fréquentes** : `pwa` (5), `securite` (4), `inscription` (3), `comptes` (2),
`admin` (2), puis une fois chacune : `suivi`, `site`, `roadmap`, `rgpd`, `presentation`,
`parametres`, `menus`, `galerie`, `connexion`, `accueil`, `2fa`.

## 2. Conventions de nommage

- **Documentée** : `type(portée): description` en français (`06-OUTILS-DEVOPS.md`,
  lignes 106-108 ; `coccinelles-docs/CLAUDE.md`).
- **Appliquée** de façon constante depuis le 13/10/2026 (`dfe9245`) : les 41 commits de
  cette période la respectent tous (`git log dfe9245^..HEAD`). Au total, 44 commits sur 58
  la suivent, dont 3 commits `feat:` de juin à août.
- Les messages longs détaillent le **pourquoi** et les **effets** (ex. `c4cd879`, `e67fb63`),
  ainsi que les **migrations** à exécuter (ex. `98b8226` : « à exécuter dans phpMyAdmin »).
- **Absent** : numéro de version dans le message, sauf pour la PWA (`v1.1.0`, `v1.2.0`,
  `v1.3.0`) ; référence à un ticket.

## 3. Principales étapes du développement

| Période | Étape | Commits jalons |
|---|---|---|
| 21-22/06 | Socle : API, modèles, schéma, Docker, premières pages | `f8fcc5f`, `d95e47d` |
| 16/07 - 10/08 | Émargement, inscriptions, rapports de présence, rôles | `745dc47`, `3b4b3b7` |
| 18/09 | **Préparation de l'hébergement** (AlwaysData / Vercel) | `f218d83`, `2e29038` |
| 22/09 - 09/10 | Interface admin, mentions légales et RGPD, cookies, pré-inscription | `4ac924c`, `de196c2` |
| 13/10 - 15/10 | **Audit ZAP corrigé**, connexion Google, anglais, mode sombre | `dfe9245`, `dc2e2e1`, `594cad1`, `397aac4` |
| 25/10 - 05/11 | Parcours d'inscription, **fichiers privés**, suivi détaillé, Turnstile, paramètres | `ed481f4`, `a065514`, `ebcac11`, `2dc64b6` |
| 11/11 - 20/11 | **PWA** (installable, version, mises à jour), **2FA**, documentation de soutenance | `73daf57`, `3e949da`, `b41f2bf`, `c4cd879`, `37e9602`, `a3e22a1` |
| 23/11 - 26/11 | Menus et allergènes, Présentation, **appareils de confiance**, **suppression de compte**, correctif de sécurité | `e5ed4b8`, `aa6ced8`, `98b8226`, `94ec0e5`, `e67fb63` |

## 4. Modifications par thème

| Thème | Commits |
|---|---|
| **Sécurité** | `dfe9245` (en-têtes, CORS), `ed481f4` (fichiers privés signés), `cb372d6` (données des enfants protégées dans la galerie), `57ebbca` (documents sécurisés), `ebcac11` (Turnstile), `b41f2bf` (2FA), `c4cd879` (compteur 2FA), `98b8226` (appareils de confiance), `94ec0e5` (suppression RGPD), `e67fb63` (liste blanche, fichiers d'autrui) |
| **Déploiement** | `f218d83` (IP d'écoute, schéma phpMyAdmin, `vercel.json`), `2e29038` (`MOUNT_PREFIX`), `dfe9245` (en-têtes `vercel.json`, build sans script en ligne), `ed481f4` / `ebcac11` / `73daf57` (évolutions de `vercel.json`) |
| **PWA** | `73daf57` (installable, hors ligne, mises à jour), `3e949da` (v1.1.0), `dbe6cfb` (v1.2.0), `37e9602` (v1.3.0), `aa92a14` (iPhone, Instagram / Facebook), `7275650` (doc : PWA au lieu d'Expo) |
| **Base de données** | `f8fcc5f`, `745dc47`, `3b4b3b7` (schéma, avant les migrations) ; puis migrations : `dc2e2e1` (001), `a065514` (002, 003), `eed83f8` (004 — et introduction de l'**AN-01** dans `schema.sql`), `2dc64b6` (005), `b41f2bf` (006), `c4cd879` (006 : **commentaire seulement** modifié), `e5ed4b8` (007), `aa6ced8` (008), `98b8226` (009), `94ec0e5` (010) |

## 5. Vingt commits représentatifs

Fichiers : `git show --stat <hash>`. Les fichiers listés sont ceux qui comptent pour le
déploiement.

| # | Hash | Date | Message exact | Fichiers concernés | Explication |
|---|---|---|---|---|---|
| 1 | `f8fcc5f` | 21/06/2026 | Initial commit - Les Coccinelles | 195 fichiers (+44 638) : `docker-compose.yml`, `backend/Dockerfile`, `backend/server.js`, `database/schema.sql`… | Socle complet versionné d'un seul coup |
| 2 | `745dc47` | 16/07/2026 | feat: émargement, calendrier admin, refonte inscriptions, table équipe manquante | 33 fichiers : `database/schema.sql`, `docker-compose.yml`… | Évolution du schéma **sans migration** (avant la création du dossier `migrations/`) |
| 3 | `3b4b3b7` | 10/08/2026 | feat: rapports présence, jours de garde, permissions admin/super_admin, responsive complet | 86 fichiers : `server.js`, `schema.sql` | Séparation des rôles admin / super admin |
| 4 | `f218d83` | 18/09/2026 | Prépare le déploiement AlwaysData/Vercel | `backend/server.js`, `database/schema.alwaysdata.sql`, `frontend-web/vercel.json` | **Première adaptation à la production** : écoute sur l'IP de l'hébergeur, schéma pour phpMyAdmin, routage SPA |
| 5 | `2e29038` | 18/09/2026 | Ajoute un préfixe de montage configurable pour l'hébergement AlwaysData | `backend/server.js` (+15) | API servie sous `/api-coccinelles` (`MOUNT_PREFIX`) |
| 6 | `4ac924c` | 22/09/2026 | Refonte complète et renforcée des mentions légales / RGPD | 2 fichiers | Conformité RGPD de la partie publique |
| 7 | `dfe9245` | 13/10/2026 | fix: ajoute les en-têtes de sécurité (CSP, CORS) suite à l'audit ZAP | `server.js`, `frontend-web/package.json`, `vercel.json` | **Correction issue d'un audit** ; build compatible CSP |
| 8 | `dc2e2e1` | 13/10/2026 | feat: ajoute la connexion avec Google pour les parents | 18 fichiers : `migrations/001_connexion_google.sql`, `schema.sql`, `schema.alwaysdata.sql`, `docker-compose.yml` | **Première migration SQL** numérotée |
| 9 | `594cad1` | 14/10/2026 | feat: ajoute l'anglais (i18n) sur tout le site | 71 fichiers (+6 191 / −1 868) | Internationalisation FR / EN |
| 10 | `ed481f4` | 25/10/2026 | feat(securite): pages réservées aux familles inscrites et fichiers privés protégés | 26 fichiers : `server.js`, `vercel.json`… | Liens signés et accès réservé |
| 11 | `eed83f8` | 29/10/2026 | feat: absences, dates locales, notifications traduites, accessibilité | 41 fichiers : `migrations/004_notifications_code.sql`, `schema.sql`, `schema.alwaysdata.sql` | Migration correcte, mais **erreur dans la copie du schéma complet** (origine de l'AN-01, détectée le 26/11) |
| 12 | `ebcac11` | 05/11/2026 | feat(securite): anti-robot Cloudflare Turnstile sur les formulaires publics | 21 fichiers : `docker-compose.yml`, `vercel.json` | Nouvelle variable secrète en production (`TURNSTILE_SECRET_KEY`) |
| 13 | `2dc64b6` | 05/11/2026 | feat(parametres): espace parents et création de comptes pilotés par le super admin | 31 fichiers : `migrations/005_parametres.sql` | **Interrupteurs de mise en service sans redéploiement** |
| 14 | `73daf57` | 11/11/2026 | feat(pwa): application installable, bandeau hors ligne et mises à jour | 19 fichiers : `src/service-worker.js`, `vercel.json`, `package.json` | Service Worker Workbox, bandeau de mise à jour |
| 15 | `b41f2bf` | 11/11/2026 | feat: double authentification par email, PDF des menus, accueil allégé | 45 fichiers : `migrations/006_deux_facteurs.sql`, `server.js` | 2FA obligatoire ; la migration ferme toutes les sessions |
| 16 | `c4cd879` | 12/11/2026 | fix(securite): compteur d'erreurs du code 2FA conservé entre deux codes | 5 fichiers : `deuxFacteurs.service.js`, `deuxFacteursController.js`, migration 006 (commentaire) | **Correction d'une faille** ; non-régression vérifiée (DP-07, T-AUTH-08) |
| 17 | `37e9602` | 12/11/2026 | feat(pwa): fenêtre « Installez l'application » à l'ouverture du site (v1.3.0) | 9 fichiers : `src/config/version.js`, `package.json` | **Dernière augmentation du numéro de version** |
| 18 | `98b8226` | 26/11/2026 | feat(2fa): « Faire confiance à cet appareil » (30 jours parents, 24 h équipe) | 27 fichiers : `migrations/009_appareils_confiance.sql`, `appareilsConfiance.service.js`… | Étude de cas |
| 19 | `94ec0e5` | 26/11/2026 | feat(rgpd): « Supprimer mon compte » dans l'espace parents | 19 fichiers : `migrations/010_suppression_compte.sql`, `suppressionCompte.service.js`… | Étude de cas |
| 20 | `e67fb63` | 26/11/2026 | fix(securite): champs enfant en liste blanche, fichiers d'autrui protégés | `enfantController.js`, `suppressionCompte.service.js` | Correction issue d'une **revue de sécurité**, 4 min 16 s après `94ec0e5` (horodatages des commits) |

## 6. GitHub Projects et suivi des tâches

| Information | Statut |
|---|---|
| Utilisation de GitHub Projects (ou d'un autre outil) | **Non confirmée.** `06-OUTILS-DEVOPS.md` (lignes 133-134) indique « À compléter par Sabah ». Aucune information n'a été donnée par la candidate pendant cette analyse |
| Tableau, colonnes, tickets, lien avec les commits | **Capture nécessaire** (page Projects du dépôt) |
| Lien commits ↔ tickets | **Absent** de l'historique : aucun message ne cite un numéro `#…` (vérifiable avec `git log --grep='#[0-9]'`) |
| Pull requests | **Aucune** : aucun commit de fusion, travail direct sur `main` |

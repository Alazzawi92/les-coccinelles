# Sauvegarde, restauration et retour arrière

**Commit analysé :** `e67fb63` · **Date :** 26/11/2026

> **Rien n'a été sauvegardé ni restauré pour produire ce document.** Aucune commande n'a été
> lancée sur la production ni sur la base Docker existante. Les procédures des §§ 3 à 7 sont
> des **propositions**. Les durées de conservation indiquées sont des **recommandations**.

## 1. État réellement vérifiable (26/11/2026)

| Élément | Constat | Source |
|---|---|---|
| Script de sauvegarde (base ou fichiers) dans le dépôt | **Aucun** : pas de `mysqldump`, de tâche planifiée, de `rsync` ni de script `backup` | Recherche dans tout le dépôt |
| Sauvegarde automatique de la base | **Non mise en place côté projet** : la case « Backup automatique de la BDD » est **non cochée** | `coccinelles-docs/08-ROADMAP-PHASES.md`, ligne 308 |
| Sauvegardes de l'hébergeur | Existence, fréquence et durée de conservation **inconnues** | **À confirmer depuis l'interface d'administration** AlwaysData (rubrique sauvegardes / restauration) |
| Procédure de restauration documentée | **Aucune** | Dépôt |
| Restauration déjà testée | **Aucune trace** | — |
| Code source | Conservé sur GitHub (`origin/main`), avec l'historique complet des commits | `git remote -v` |
| Fichiers envoyés (photos, pièces, documents) | **Non versionnés** (`.gitignore`, lignes 15-24) ; stockés sur le disque AlwaysData, dans le dossier du dépôt cloné | Dépôt + [Historique] |
| Outil de contrôle des fichiers | `backend/scripts/verifier-photos.js` liste les photos dont les fichiers ont disparu (mode lecture par défaut ; `--supprimer` efface les fiches) | Dépôt |
| **Incohérence à corriger** | La politique de confidentialité publiée affirme des « **Sauvegardes régulières** et hébergement sur des infrastructures professionnelles sécurisées » | `frontend-web/src/i18n/locales/fr/public.json`, ligne 588 (et EN) |

**Conclusion** : à ce jour, **aucune sauvegarde des données de la crèche n'est prouvée**. La
phrase de la politique de confidentialité doit être soit **justifiée**, par la preuve des
sauvegardes AlwaysData, soit **corrigée** avant l'ouverture aux familles.

## 2. Ce qu'il faut protéger

| Actif | Emplacement en production | Sensibilité | Reconstructible ? |
|---|---|---|---|
| Base MariaDB (comptes, enfants, santé, inscriptions, suivis, messages, consentements) | AlwaysData | **Très élevée** (mineurs, santé) | **Non** |
| `backend/stockage/` (pièces justificatives, guide) | Disque AlwaysData | **Très élevée** | Non |
| `backend/uploads/photos`, `documents`, `messages`, `equipe` | Disque AlwaysData | Élevée | Non |
| `backend/uploads/actualites`, `avatars`, `documentation`, `partenaires` | Disque AlwaysData | Faible à moyenne | En partie (`assets/partenaires`) |
| Configuration (variables AlwaysData et Vercel) | Interfaces des hébergeurs | **Secrets** | Oui, si les valeurs sont conservées dans un coffre |
| Code source | GitHub | Publique ou privée selon le dépôt | Oui |

## 3. Procédure de sauvegarde proposée

### 3.1 Base MariaDB
- **Avant chaque migration** (obligatoire) et **chaque jour** (recommandation).
- En SSH (les variables du site ne sont pas chargées, d'où la saisie masquée du mot de passe) :
  ```bash
  read -s MDP_BASE
  MYSQL_PWD="$MDP_BASE" mysqldump -h <hôte_base> -u <utilisateur> \
    --single-transaction --routines --triggers --default-character-set=utf8mb4 <base> \
    | gzip > ~/sauvegardes/base-$(date +%Y%m%d-%H%M).sql.gz
  unset MDP_BASE
  ```
  `--single-transaction` produit une copie cohérente des tables InnoDB sans bloquer le site.
- Alternative sans SSH : phpMyAdmin → **Exporter** → méthode personnalisée → SQL, compression
  gzip.
- **Chiffrer** le fichier avant de le sortir du serveur (ex. `gpg --symmetric`) : il contient
  des données de santé de mineurs.

### 3.2 Fichiers privés et photos
```bash
cd ~/les-coccinelles/backend
tar czf ~/sauvegardes/fichiers-$(date +%Y%m%d-%H%M).tar.gz uploads stockage
```
Faire la sauvegarde de la base et celle des fichiers **au même moment** : les chemins
enregistrés en base doivent correspondre aux fichiers présents.

### 3.3 Configuration
- Conserver les variables de production (AlwaysData et Vercel) dans un **gestionnaire de
  mots de passe** ou un coffre, **jamais** dans le dépôt ni dans un document partagé.
- Après toute exposition d'un secret, le **changer** (voir `VARIABLES-ENVIRONNEMENT.md`, § 6,
  pour les effets d'un changement de `JWT_SECRET`).

### 3.4 Code source
- GitHub fait référence ; noter le **hash du commit** déployé à chaque mise en ligne.
- Recommandation : poser une étiquette à chaque version (`git tag v1.4.0`), ce qui facilite
  le retour arrière.

### 3.5 Conservation (recommandations, et non valeurs constatées)

| Type | Rétention recommandée |
|---|---|
| Sauvegarde quotidienne | 7 jours |
| Sauvegarde hebdomadaire | 4 semaines |
| Sauvegarde avant migration | Jusqu'à la migration suivante validée |
| Copie hors site (chiffrée) | Au moins 1 copie hebdomadaire hors d'AlwaysData |

Ces durées doivent être validées par le **responsable de traitement** (la direction de la
crèche) et inscrites dans le registre RGPD : conserver des sauvegardes revient à conserver
des données personnelles.

## 4. Restauration dans un environnement isolé (proposée)

Ne **jamais** restaurer directement sur la production pour « voir ». Tester d'abord dans un
environnement jetable, sur le modèle de la campagne DP-07 :

```bash
docker run -d --rm --name restauration-test --tmpfs /var/lib/mysql:rw \
  -e MYSQL_ROOT_PASSWORD=<temporaire> -e MYSQL_DATABASE=restauration mysql:8.0
gunzip -c base-AAAAMMJJ-HHMM.sql.gz | docker exec -i -e MYSQL_PWD=<temporaire> restauration-test mysql -uroot restauration
```
- La production est sous MariaDB : pour une fidélité parfaite, utiliser une image
  `mariadb:<version de production>`, version **à confirmer**.
- Les données restaurées sont **réelles** : poste chiffré, aucun partage, conteneur détruit
  après le contrôle.

## 5. Vérification de l'intégrité (proposée)

| Contrôle | Commande ou méthode | Attendu |
|---|---|---|
| Nombre de tables | `SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE();` | 24 |
| Clés étrangères | Requête sur `REFERENTIAL_CONSTRAINTS` (voir le guide de production, C.2) | 32 (25 CASCADE, 7 SET NULL) |
| Volumétrie | `SELECT COUNT(*)` sur `users`, `enfants`, `inscriptions`, `inscription_documents`, `galerie_photos` | Identique à la production au moment de la sauvegarde (relevé noté) |
| Cohérence ORM | `DP-07-TESTS/scripts/compare-modeles.js`, sur l'environnement restauré | « AUCUN ECART » |
| Fichiers des photos | `node scripts/verifier-photos.js` (**sans** `--supprimer`) | 0 photo orpheline |
| Pièces justificatives | Comparer `inscription_documents.fichier_path` avec le contenu de `stockage/justificatifs` (méthode de DP-07, contrôle de T-BD-08) | 0 référence sans fichier |
| Archive | `gzip -t` et `tar tzf` | Aucune erreur |

## 6. Retour arrière (rollback) — proposé

### 6.1 Frontend (Vercel)
- Vercel conserve les déploiements précédents. Il permet de **promouvoir** un ancien
  déploiement en production, ou d'utiliser le retour arrière instantané, sans nouveau build.
  Libellé exact et disponibilité selon l'offre : **à confirmer depuis l'interface
  d'administration**.
- Sinon : `git revert <commit>` puis push sur `main` (nouveau build automatique).
- Effet PWA : le Service Worker de l'ancienne version est redéployé. Les utilisateurs voient
  le bandeau de mise à jour, et le pré-cache est remplacé.

### 6.2 Backend (AlwaysData)
```bash
cd ~/les-coccinelles/backend
git log --oneline -5                  # retrouver le commit noté avant la mise à jour
git checkout <commit_precedent>       # positionner le code sur la version précédente
npm ci --omit=dev                     # si les dépendances diffèrent
# puis redémarrer le site dans l'interface AlwaysData
```
Revenir ensuite sur `main` (`git checkout main`) après la correction. **Ne pas** utiliser
`git reset --hard` ni `git clean`, qui risquent de toucher aux fichiers envoyés.

### 6.3 Compatibilité de la base après un retour arrière
- Les migrations 001 à 010 sont **additives** : ajouts de colonnes et de tables. Un
  **backend plus ancien** fonctionne en général avec une **base plus récente**, car les
  modèles Sequelize ne lisent que leurs colonnes déclarées.
- L'inverse est **faux** : un backend récent sur une base non migrée échoue (colonnes ou
  tables absentes).
- Il n'existe **aucun script de « descente »**. Annuler une migration signifie **restaurer la
  sauvegarde** prise juste avant, ce qui fait **perdre** les données saisies depuis.
- Cas particuliers :
  - 006 a fermé toutes les sessions ;
  - 002 et 003 ont transformé des données (les anciens champs sont conservés, donc réversibles
    en pratique) ;
  - 001 a rendu `password` nullable (un retour en `NOT NULL` échouerait si des comptes Google
    existent).

### 6.4 Gestion d'un incident (proposée)

| Étape | Action |
|---|---|
| 1. Détecter | `/health` en erreur, connexion impossible, erreurs dans les logs AlwaysData, alerte d'un utilisateur |
| 2. Qualifier | Frontend seul ? API ? Base ? Fuite de données ? |
| 3. Contenir | Si les données des familles sont en jeu : **fermer l'espace parents** (Admin → Paramètres, sans redéploiement) |
| 4. Revenir en arrière | Frontend (6.1) et/ou backend (6.2) ; restauration de la base seulement si les données sont corrompues |
| 5. Vérifier | `CHECKLIST-DEPLOIEMENT.md`, § 3 |
| 6. Notifier | En cas de violation de données personnelles : la direction (responsable de traitement), puis la **CNIL sous 72 h** si un risque existe (RGPD, art. 33) |
| 7. Documenter | Date, cause, actions, test de non-régression ajouté |

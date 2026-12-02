# Guide de mise à jour de la production — corrections DP-10

**Projet :** Les Coccinelles · **Branche :** `fix/stabilisation-securite-cda` · **Rédigé le :** 27/11/2026

> ⚠️ **Procédure documentaire. Elle n'a PAS été exécutée.** Aucune action n'a été menée sur
> Vercel, AlwaysData ou la base de production pendant la mission DP-10. Chaque étape ci-dessous
> demande une **validation humaine** (Sabah AL-AZZAWI) avant d'être lancée.
> Les valeurs marquées **[À confirmer]** n'ont pas pu être vérifiées sans accès à la production.

## 0. Ce qui change en production

| Élément | Changement | Impact si oublié |
|---|---|---|
| Base MariaDB | Migrations **011** (intégrité, `CHECK`) et **012** (collation), table technique `schema_migrations` | Suppression d'un compte de l'équipe = perte de données des enfants (AN-02) |
| Backend (AlwaysData) | Code corrigé + dépendances : `nodemailer` 6 → 10, `sharp` 0.32 → 0.35, `express` 4.22.3… | — |
| Backend : version de Node | **Node ≥ 20.9 obligatoire** — production : **v24.22.3**, compatible (relevé du 02/12/2026) (`engines` du `package.json` ; exigé par `nodemailer` 10 et `sharp` 0.35) | Le serveur ne démarre pas ou les e-mails / images échouent |
| Backend : nouvelle variable | `TRUST_PROXY=1` **[À confirmer]** : seulement si l'API est derrière le proxy d'AlwaysData | Limitation de débit partagée par tous les visiteurs (ou IP falsifiable si activée sans proxy) |
| Frontend (Vercel) | Intercepteur Axios (401 `JETON_INVALIDE`), HSTS dans `vercel.json`, plus de source maps | — |

**Ordre imposé : base → backend → frontend.** Le nouveau frontend reconnaît l'ancien code 403 *et*
le nouveau code 401 : il peut être publié après le backend sans casser les sessions. Entre la
mise à jour du backend et celle du frontend, l'ancien frontend (qui ne renouvelle la session que
sur un 403) verrait ses appels refusés en 401 dès l'expiration du jeton d'accès (15 min), jusqu'à
une nouvelle connexion : sans perte de données, mais à limiter en publiant le frontend aussitôt
après le backend (analyse du code, non testée avec l'ancien frontend).

## 1. Critères d'arrêt (valables à chaque étape)

On **arrête** et on applique le retour arrière (§ 8) si :

- une sauvegarde n'est pas complète ou ne peut pas être relue ;
- une requête de contrôle de l'étape 2 renvoie autre chose que 0 ;
- `migrer.js` affiche « Migration arrêtée » ;
- le backend ne répond pas `200` sur `/health` dans les 2 minutes suivant le redémarrage ;
- une vérification de l'étape 7 échoue.

## 2. Vérifications préalables (lecture seule)

Dans phpMyAdmin (AlwaysData), sur la base de production :

```sql
SELECT VERSION();                                                         -- [À confirmer] attendu : MariaDB >= 10.2 (CHECK)
SELECT DEFAULT_COLLATION_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = DATABASE();
SELECT TABLE_NAME, TABLE_COLLATION FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE();
SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE();   -- attendu : 24
-- Changements des migrations 001 à 010 bien présents (doivent renvoyer 1 ligne chacune) :
SHOW COLUMNS FROM users         LIKE 'google_id';                 -- 001
SHOW COLUMNS FROM notifications LIKE 'params';                    -- 004
SHOW TABLES LIKE 'appareils_confiance';                           -- 009
SHOW COLUMNS FROM users         LIKE 'suppression_demandee_le';   -- 010
-- Données incompatibles avec les nouvelles contraintes (doivent renvoyer 0) :
SELECT COUNT(*) FROM absences   WHERE date_fin < date_debut;
SELECT COUNT(*) FROM fermetures WHERE date_fin < date_debut;
SELECT COUNT(*) FROM (SELECT LOWER(email) e FROM users GROUP BY e HAVING COUNT(*) > 1) d;
```

Si l'une des colonnes 001 à 010 manque, **ne pas** utiliser `reference 010` : appliquer d'abord
la migration manquante à la main, comme avant.

Côté AlwaysData : version de Node.js du site. **Relevée le 02/12/2026 : v24.22.3** (version par défaut
du compte, commande `node -v` en SSH ; le site n'a pas de version propre). Elle est **compatible**
(minimum 20.9). Remarque : la campagne DP-10 a testé l'API sous Node 20.20.2, et non sous Node 24 ;
les vérifications n° 2 (e-mail, `nodemailer`) et n° 4 (photo, `sharp`) de l'étape 7 valident ce point.
**Recommandé** : fixer la version dans la configuration du site (Web → Sites → Modifier →
Version de Node.js = 24), pour qu'un changement du réglage par défaut du compte ne modifie pas
la version de l'API sans prévenir. Après ce réglage, redémarrer le site avec l'ancien code
et contrôler `/health` avant toute mise à jour.

## 3. Sauvegardes

1. **Base** : export complet (structure + données) depuis phpMyAdmin, ou
   `mysqldump --single-transaction --routines --triggers <base> > avant-dp10-AAAAMMJJ.sql`.
   Vérifier que le fichier se termine par `-- Dump completed` et le conserver hors du serveur.
2. **Fichiers** : archive des dossiers `uploads/` et `stockage/` du backend (photos, justificatifs).
3. **Code** : noter le commit actuellement déployé sur AlwaysData et sur Vercel
   (`git log -1` côté serveur ; onglet *Deployments* de Vercel).
4. Faire un **essai de restauration** de l'export dans un conteneur jetable local
   (`docker run --rm --tmpfs /var/lib/mysql mariadb:<version de prod>`), puis compter les tables.

## 4. Migrations de la base

1. Prévenir l'équipe : 10 minutes sans saisie (suivis, émargements).
2. Avec l'outil (depuis le serveur AlwaysData, dans le dossier du backend, avec les variables `DB_*` de production) :

   ```bash
   node scripts/migrer.js etat                                   # Tout doit être « à appliquer » (aucun suivi encore)
   node scripts/migrer.js reference 010 --base=<nom de la base>  # Après la vérification de l'étape 2 seulement
   node scripts/migrer.js appliquer --base=<nom de la base> --simulation
   node scripts/migrer.js appliquer --base=<nom de la base> --jusqu-a=011
   node scripts/migrer.js appliquer --base=<nom de la base>      # 012 : collation (opération lourde)
   node scripts/migrer.js etat                                   # 001 à 012 « terminee »
   ```

   Sans accès en ligne de commande : exécuter `011_integrite_donnees_equipe.sql`, puis
   `012_collation_unicode.sql`, dans l'onglet SQL de phpMyAdmin. Les deux fichiers remplissent
   eux-mêmes `schema_migrations` ; il faut ensuite enregistrer 001 à 010 :
   `INSERT IGNORE INTO schema_migrations (version, statut, fin_le) VALUES ('001_connexion_google.sql','terminee',NOW()), …`
   (liste complète dans `database/schema.sql`, fin du fichier).
3. Contrôle :

   ```sql
   SELECT TABLE_NAME, COLUMN_NAME, DELETE_RULE FROM information_schema.REFERENTIAL_CONSTRAINTS r
     JOIN information_schema.KEY_COLUMN_USAGE k USING (CONSTRAINT_SCHEMA, CONSTRAINT_NAME, TABLE_NAME)
     WHERE r.CONSTRAINT_SCHEMA = DATABASE() AND k.REFERENCED_TABLE_NAME = 'users' ORDER BY 1;
   -- attendu : les 6 colonnes d'auteur en SET NULL (voir MIGRATIONS-ET-INTEGRITE.md, § 3)
   SELECT CONSTRAINT_NAME FROM information_schema.CHECK_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE();
   -- attendu : chk_absences_dates, chk_fermetures_dates
   ```

La migration 012 peut être reportée (elle est indépendante des correctifs AN-02 / AN-05) si la
fenêtre de maintenance est courte : l'application fonctionne avec les deux collations.

## 5. Mise à jour du backend (AlwaysData)

1. Récupérer la branche validée (après fusion dans `main` par la développeuse) sur le serveur.
2. `npm ci --omit=dev` dans `backend/` (installe `nodemailer` 10, `sharp` 0.35 compilé pour le serveur).
3. Variables : ajouter `TRUST_PROXY=1` **uniquement** après avoir vérifié dans les journaux que
   l'IP vue par Express est celle du proxy **[À confirmer]**. Ne rien changer d'autre.
4. Redémarrer le site Node.js (interface AlwaysData → Web → Sites).
5. `GET https://<api>/health` → 200 ; journal : « ✅ Base de données connectée ».

## 6. Publication du frontend (Vercel)

1. Le déploiement Vercel se déclenche au **push sur `main`** : ne pousser qu'après les étapes 4 et 5.
2. Vérifier dans Vercel que la commande de build est bien `npm run build` (elle porte désormais
   `GENERATE_SOURCEMAP=false`).
3. Après publication : aucun fichier `.map` servi (`/static/js/main.<hash>.js.map` → page d'accueil, pas de JSON).

## 7. Vérifications finales (sans scan actif)

| # | Vérification | Attendu |
|---|---|---|
| 1 | Page d'accueil, Présentation, Actualités | Affichage normal, aucune erreur console |
| 2 | Connexion d'un compte de test de l'équipe (code 2FA reçu par e-mail) | Session ouverte → `nodemailer` 10 fonctionne |
| 3 | Attendre 15 min puis naviguer | Session renouvelée sans déconnexion (intercepteur 401) |
| 4 | Envoi d'une photo dans un album de test, puis suppression de l'album | Miniatures générées → `sharp` 0.35 fonctionne |
| 5 | En-têtes de `https://les-coccinelles.vercel.app` (outils de développement) | CSP, `Strict-Transport-Security`, `X-Frame-Options: DENY` présents |
| 6 | En-têtes de l'API (`/api/parametres/public`) | CSP, HSTS, `Cache-Control: no-store`, pas de `X-Powered-By` |
| 7 | Formulaire de connexion avec Google et Turnstile | Fonctionnels (non testables en local : T-AUTH-11, T-SEC-13) |
| 8 | `SELECT * FROM schema_migrations` | 12 lignes `terminee` |

## 8. Retour arrière

| Situation | Action |
|---|---|
| Échec pendant 011 | Relancer `appliquer` (011 est relançable). Si l'échec persiste : restaurer l'export de l'étape 3 |
| Échec pendant 012 | La table en échec garde son ancienne collation ; relancer après correction, ou restaurer |
| Backend qui ne démarre pas | Revenir au commit noté à l'étape 3, `npm ci`, redémarrer. Les migrations 011 / 012 sont **compatibles avec l'ancien code** (colonnes plus permissives) : pas besoin de restaurer la base |
| Frontend défaillant | Vercel → *Deployments* → *Promote to Production* sur le déploiement précédent |
| Perte de données constatée | Restaurer l'export de l'étape 3 (base) et l'archive des fichiers |

L'ancien code ne lit jamais `schema_migrations` et accepte des colonnes d'auteur nullables : un
retour arrière du code seul est donc sans risque pour la base migrée.

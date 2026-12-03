# Checklists de déploiement

**Commit analysé :** `e67fb63` · **Date :** 26/11/2026

**Colonne « État réel connu » :**
- ✅ = vérifié, avec la date et la source ;
- ❌ = vérifié non conforme ;
- ⏳ = jamais vérifié, ou à refaire à chaque déploiement ;
- 🔎 = à confirmer depuis l'interface d'administration.

Les résultats DP-07 ont été obtenus le **26/11/2026** sur l'environnement **local isolé**, et
non sur la production.

## 1. Avant le déploiement

| # | Point | Procédure | Résultat attendu | État réel connu |
|---|---|---|---|---|
| A1 | Commit à déployer | `git status` (arbre propre) ; `git log -1 --format='%h %s'` ; noter le hash | Aucun fichier modifié non commité ; hash noté dans le journal de mise en production | ⏳ (au 26/11 : arbre propre côté code, `e67fb63`) |
| A2 | Commit actuellement en production | En SSH : `git -C ~/les-coccinelles log -1 --format=%h` ; dans Vercel, commit du déploiement actif | Hash noté : c'est la cible d'un retour arrière | 🔎 |
| A3 | Dépendances | `npm ci` puis `npm audit --omit=dev` (backend et frontend) | Aucune vulnérabilité **critical** ; pas de `--force` | ❌ 26/11 : backend 1 critical / 3 high, frontend 3 high (DP-07, T-SEC-12, AN-07) |
| A4 | Anomalies bloquantes | Relire `DP-07-TESTS/RAPPORT-ANOMALIES.md` | Aucune anomalie critique ouverte qui touche la livraison | ❌ AN-01, AN-02 critiques ouvertes ; AN-03, AN-04 majeures |
| A5 | Tests | Rejouer la campagne DP-07 (`DP-07-TESTS/scripts`) sur l'environnement isolé, au minimum les phases concernées | Pas de nouveau KO | ✅ 26/11 : 43 OK / 7 KO connus sur 50 (aucune suite automatisée) |
| A6 | Compilation du frontend | `cd frontend-web && npm run build` | Code 0, « Compiled successfully » | ✅ 26/11 (DP-07, T-FE-01, 23 s) |
| A7 | Version | Incrémenter `version.js` (ligne 10) **et** `package.json` (ligne 3) | Nouveau numéro, différent de la production | ❌ Toujours `1.3.0` depuis le 12/11/2026 malgré plusieurs livraisons |
| A8 | Variables | Comparer avec `VARIABLES-ENVIRONNEMENT.md` : nouvelles variables saisies dans AlwaysData et Vercel **avant** le déploiement | Aucune variable manquante ; `NODE_ENV=production` | 🔎 (au 26/11 : Turnstile et SMTP ajoutés après des incidents, [Historique]) |
| A9 | Sauvegardes | Sauvegarder la base et les fichiers (`SAUVEGARDE-RESTAURATION-ROLLBACK.md`, § 3) ; vérifier l'archive | Archives datées et lisibles, hors serveur | ❌ Aucune procédure existante ; aucune preuve de sauvegarde |
| A10 | Migrations | Lister les fichiers `database/migrations/` ajoutés depuis le dernier déploiement ; relire leurs effets (rejouables ? transformation de données ? sessions fermées ?) | Liste et ordre connus | ⏳ |
| A11 | Migration répétée | Exécuter la migration sur une **copie** (environnement isolé) | Succès, structure conforme | ⏳ (jamais fait ; la base de test DP-07 peut servir) |
| A12 | Compatibilité | Pour chaque nouvelle route ou colonne utilisée par le frontend, vérifier qu'elle existe dans le backend et la base qui seront déployés **avant** lui | Matrice de compatibilité remplie | ⏳ |

## 2. Pendant le déploiement

**Ordre des opérations** : la base d'abord, l'API ensuite, l'interface en dernier.

| # | Point | Procédure | Résultat attendu | État réel connu |
|---|---|---|---|---|
| P1 | Fenêtre de maintenance | Prévenir l'équipe ; si nécessaire, fermer l'espace parents (Admin → Paramètres) | Utilisateurs informés | ⏳ |
| P2 | Migrations SQL | phpMyAdmin → **sélectionner la base** → SQL → un fichier à la fois, dans l'ordre | Aucune erreur ; sinon arrêt et restauration | ✅ [Historique] 009 et 010 appliquées le 26/11 ; `#1046 No database selected` rencontrée puis résolue |
| P3 | Contrôle de structure | Requêtes du guide de production, § C.2, étape 5 | Colonnes et tables présentes | ⏳ |
| P4 | Backend | SSH → `cd ~/les-coccinelles/backend` → `git pull` (→ `npm ci --omit=dev` si le lockfile a changé) | « Fast-forward », aucun conflit | ✅ [Historique] `git pull` réussi le 26/11 |
| P5 | Redémarrage | AlwaysData → Web → Sites → redémarrer le site Node.js | Site relancé | ✅ [Historique] 26/11 |
| P6 | Contrôle de l'API | `GET …/api-coccinelles/health` | `{"status":"ok"}` | ✅ [Historique] 26/11, après mise à jour |
| P7 | Frontend | Publication Vercel (voir le § 4 pour l'organisation proposée) | Déploiement « Ready » | ✅ [Historique] déploiements automatiques après push ; ⏳ ordre non garanti |
| P8 | Erreurs | Journaux AlwaysData (logs du site) et journal de build Vercel | Aucune erreur au démarrage (« Base de données connectée », « Serveur email connecté ») | 🔎 |

## 3. Après le déploiement

| # | Point | Procédure | Résultat attendu | État réel connu |
|---|---|---|---|---|
| V1 | Disponibilité | Ouvrir `https://les-coccinelles.vercel.app` | Page d'accueil affichée | ⏳ à chaque déploiement |
| V2 | Santé de l'API | `curl -s https://alazzawi.alwaysdata.net/api-coccinelles/health` | HTTP 200, `{"status":"ok",…}` | ✅ [Historique] 26/11 |
| V3 | HTTPS | `curl -I` sur les deux domaines ; cadenas du navigateur | Certificat valide ; HSTS sur l'API (`max-age=31536000`) | ✅ en local (T-SEC-09) ; 🔎 en production |
| V4 | Connexion | Se connecter avec un compte de test dédié | Étape 2FA proposée | ⏳ |
| V5 | Double authentification | Saisir le code reçu par email | Session ouverte ; email reçu en moins d'une minute | ✅ [Historique] 26/11, après l'ajout des variables SMTP ; ✅ en local (T-AUTH-05) |
| V6 | Routes publiques | Accueil, Présentation (fermetures, partenaires), Menus, Contact | Contenus affichés | ✅ [Historique] 26/11 : 11 partenaires, 9 fermetures visibles |
| V7 | Autorisations | Avec un compte **parent de test** : appeler une route de l'équipe (ex. `GET /api/users`) | 403 | ✅ en local (T-SEC-02 / 03) ; ⏳ en production |
| V8 | Fichiers privés | Ouvrir une URL `/uploads/photos/...` **sans** `?exp&sig` | 403 « Lien de fichier invalide ou expiré » | ✅ en local (T-SEC-04) ; ⏳ en production |
| V9 | Version | Pied de page : `v<numéro>` | Numéro attendu (A7) | ❌ non discriminant tant que la version n'est pas incrémentée |
| V10 | Service Worker | DevTools → Application → Service Workers ; sur un téléphone, attendre le bandeau « Nouvelle version disponible » | Nouveau SW activé ; aucun `/api` dans Cache Storage | ✅ en local (T-PWA-02, T-PWA-04) |
| V11 | CORS | Console du navigateur, aucune erreur CORS ou CSP | Aucune erreur | ⏳ |
| V12 | Logs | Logs AlwaysData pendant 15 min ; vérifier aussi l'avertissement de `express-rate-limit` sur `X-Forwarded-For` (`trust proxy`) | Aucune erreur 500 répétée | 🔎 |

### Critères de déclenchement d'un retour arrière
Revenir en arrière (`SAUVEGARDE-RESTAURATION-ROLLBACK.md`, § 6) si **l'un** des cas suivants
se produit :
- `/health` est en échec pendant plus de 5 minutes après le redémarrage ;
- la connexion ou la 2FA est impossible pour les comptes de test ;
- des erreurs 500 se répètent sur une route utilisée ;
- **toute** fuite d'accès : V7 ou V8 non conforme ;
- une erreur CSP ou CORS bloque l'interface ;
- une migration a échoué en cours d'exécution.

Dans ce dernier cas, **restaurer la sauvegarde A9** plutôt que de corriger à la main.

## 4. Éviter de publier un frontend incompatible (organisation proposée)

**Constat** : Vercel publie la production **dès le push sur `main`**, alors que la migration
et le backend sont déployés **à la main, après**. Entre les deux, le nouveau frontend peut
appeler des routes ou des colonnes qui n'existent pas encore. Cela s'est déjà produit en
pratique : le site affichait les fermetures, mais pas les partenaires, tant que le script
d'import n'avait pas été lancé sur le serveur (26/11/2026).

**Proposition retenue** : une branche de livraison, avec promotion du frontend en dernier.

```
1. git switch -c livraison/1.4.0 ; push de la branche    → Vercel crée un déploiement de PRÉVISUALISATION (pas la production)
2. Sauvegarde (A9) puis migrations (P2)                  → la base accepte l'ancien et le nouveau code
3. Serveur : git fetch && git checkout livraison/1.4.0   → backend mis à jour, puis redémarrage (P5) et /health (P6)
4. Test du déploiement de prévisualisation contre l'API de production (compte de test)
5. Fusion de livraison/1.4.0 dans main, puis push        → Vercel publie la production
6. Serveur : git checkout main && git pull               → le backend revient sur main (même code)
7. Vérifications V1 à V12
```

**Variantes** :
- **(b)** désactiver la publication automatique de la production dans Vercel et utiliser la
  promotion manuelle d'un déploiement : réglage **à confirmer depuis l'interface
  d'administration** ;
- **(c)** développer des frontends **tolérants** : masquer une fonctionnalité si l'API répond
  404 ;
- **(d)** à terme, GitHub Actions (**non configuré** aujourd'hui) qui exécute les tests et le
  build avant d'autoriser la publication.

Points d'attention de la variante (a) :
- les variables Vercel de l'environnement « Preview » doivent viser une API valide. Leur
  réglage est **à confirmer** ;
- tester une prévisualisation contre la **production** impose un compte de test dédié et
  aucune donnée réelle de famille.

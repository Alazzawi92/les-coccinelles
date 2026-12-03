# DP-07 — Préparer et exécuter les plans de tests d'une application

| | |
|---|---|
| **Titre visé** | Concepteur Développeur d'Applications (CDA — RNCP37873) |
| **Candidate** | Sabah AL-AZZAWI |
| **Projet** | Les Coccinelles — plateforme web de crèche (site public, espace parents, back office, PWA) |
| **Activité-type 3** | Préparer le déploiement d'une application sécurisée |
| **Exemple professionnel n°7** | Préparer et exécuter les plans de tests d'une application |
| **Commit testé** | `e67fb63` (branche `main`, 26/11/2026 12:32) |
| **Date de la campagne** | 26 novembre 2026, de 21 h 56 à 22 h 12 (heure de Paris) |
| **Soutenance** | 15 décembre 2026 |

## Fichiers du dossier

| Fichier | Contenu |
|---|---|
| `DP-07-TESTS.md` | Ce document : stratégie, périmètre, environnements, outils, critères, bilan, limites |
| `PLAN-DE-TESTS.md` | 55 cas de test détaillés, avec le résultat réellement obtenu |
| `RESULTATS-TESTS.md` | 71 vérifications : commande, attendu, obtenu, code HTTP, extrait anonymisé |
| `RAPPORT-ANOMALIES.md` | 11 anomalies (8 ouvertes, dont 1 à confirmer ; 2 historiques corrigées ; 1 écart de convention) |
| `AUDIT-SECURITE.md` | Preuves de l'audit OWASP ZAP, en-têtes, CORS, contrôles d'accès, risques résiduels |
| `PREUVES-TECHNIQUES.md` | Build, JSON, codes HTTP, SQL, correctifs, commandes de reproduction |
| `AUTOMATISATION-FUTURE.md` | Proposition Jest, Supertest, Playwright, GitHub Actions |
| `captures/` | 14 captures d'écran réelles de l'environnement de test local |
| `journaux/` | Journaux bruts masqués (résultats, API, build, Mailpit, npm audit) |
| `scripts/` | Scripts de la campagne, réexécutables |

---

## 1. Bilan en une ligne

**55 cas prévus — 50 exécutés — 43 OK — 7 KO — 4 non exécutés — 1 résultat repris.
Taux de réussite sur les tests exécutés : 86,0 %** (90,1 % sur les 71 vérifications
élémentaires). Les 7 KO correspondent à des anomalies réelles, documentées et reproductibles.

## 2. Trois natures de tests, à ne pas confondre

| Nature | Définition | Dans ce projet |
|---|---|---|
| **Test manuel** | Une personne exécute les étapes et observe le résultat | Tests de parcours réalisés pendant le développement (`09-SYNTHESE-SOUTENANCE.md`, § 7). Les résultats datés de DP-03 (26/11/2026) sont repris et signalés comme tels |
| **Script ponctuel de vérification** | Programme écrit pour **une** campagne, lancé à la main, qui exécute les étapes et compare automatiquement le résultat à l'attendu | **La campagne DP-07** : 8 scripts Node.js (`scripts/`), qui appellent l'API, interrogent la base jetable, lisent les emails dans Mailpit et pilotent Chrome. Ils sont reproductibles, mais **ne font pas partie du projet** : pas de commande `npm test`, aucun lancement automatique |
| **Suite de tests automatisés** | Tests intégrés au dépôt (Jest, Supertest, Playwright), lancés à chaque modification (CI) | **N'existe pas** au 26/11/2026 : aucun fichier de test, aucun script `test`, aucune CI. Proposition dans `AUTOMATISATION-FUTURE.md` |

## 3. Stratégie de tests

1. **Partir des risques.** Les données concernent des **mineurs** : données de santé, photos,
   présences. La campagne vise d'abord les contrôles d'accès, le second facteur
   d'authentification, l'intégrité de la base et la protection des données dans la PWA.
   Les priorités « Critique » et « Haute » représentent 41 des 55 cas.
2. **Tester l'application réelle, et non le code lu.** Chaque cas est exécuté contre le code
   du commit `e67fb63`, démarré tel quel. Une simple lecture du code n'est jamais comptée
   comme un test réussi : les constats issus de la lecture sont étiquetés « analyse » ou
   « à confirmer » (ex. AN-08).
3. **Isoler totalement.** Base jetable, emails captés, secrets aléatoires, `.env` masqué,
   aucune requête vers la production (§ 5).
4. **Comparer automatiquement à un attendu écrit avant l'exécution.** Le verdict OK / KO est
   calculé par le script. Lorsqu'un verdict a été requalifié après analyse, la note
   l'explique et conserve le verdict initial (T-AUTH-04, T-SEC-06 « nir-invalide »,
   T-SEC-08 « contenu-falsifie »).
5. **Garder des preuves.** Journal JSON horodaté, journal serveur, captures d'écran, SQL.
6. **Non-régression.** Les correctifs historiques (2FA `c4cd879`, en-têtes post-ZAP
   `dfe9245`, liste blanche enfant `e67fb63`) sont retestés.

## 4. Périmètre

| Domaine | Inclus | Cas |
|---|---|---|
| Authentification, JWT, 2FA, appareils de confiance, révocation | ✅ | T-AUTH-01 à 11 |
| Autorisations (rôles, propriété des données), fichiers signés, consentement photo | ✅ | T-SEC-01 à 05 |
| Validation, limitation de débit, fichiers, en-têtes, CORS, injection, dépendances | ✅ | T-SEC-06 à 14 |
| Fonctions métier (compte, inscription, absences, suivi, émargement, messagerie, notifications, suppression RGPD, paramètres) | ✅ | T-MET-01 à 11 |
| Base de données (contraintes, transactions, installation, cohérence ORM, cascades) | ✅ | T-BD-01 à 09 |
| Frontend (build, formulaires, responsive, langue, thème) et PWA | ✅ | T-FE-01 à 05, T-PWA-01 à 05 |
| **Hors périmètre** | Production (Vercel, AlwaysData), envoi réel d'emails, Google OAuth réel, Cloudflare Turnstile, tests de charge, accessibilité outillée (RGAA), lecteurs d'écran | — |

## 5. Environnements utilisés

| Environnement | Usage dans DP-07 | Détails |
|---|---|---|
| **Local isolé « dp07 »** (créé puis détruit pour la campagne) | **Tous les tests exécutés** | Réseau Docker `dp07-net` ; MySQL 8.0.46 sur `tmpfs` (base `dp07_test`, structure issue de `MPD.sql`) ; API Node 20 (image `code-backend`, code du commit monté en lecture seule, `backend/.env` masqué par un fichier vide, `NODE_ENV=development`, secrets JWT aléatoires jamais affichés) ; SMTP de test **Mailpit** ; build React de production servi sur `localhost:3105` ; Chrome sans interface |
| Développement Docker (`coccinelles-*`, volume `code_mysql_data`) | **Non utilisé** | Ni lu, ni modifié, ni redémarré pendant la campagne |
| Production (Vercel + AlwaysData) | **Non utilisée** | Aucune requête, aucun scan |

## 6. Outils utilisés

| Outil | Rôle | Statut |
|---|---|---|
| Docker 4.x / images `mysql:8.0`, `code-backend`, `axllent/mailpit` | Infrastructure jetable | Mailpit téléchargé pour la campagne puis supprimé |
| Node.js 24 (`fetch`, `FormData`, `child_process`) | Scripts de test | Déjà présent |
| Client `mysql` (dans le conteneur) | Contrôles SQL | — |
| Google Chrome sans interface + protocole DevTools (paquet `ws`, déjà présent dans `frontend-web/node_modules`) | Tests navigateur et captures | Aucun paquet installé |
| `react-scripts build` | Compilation de production | — |
| `npm audit` | Vulnérabilités des dépendances | Lecture seule |
| OWASP ZAP 2.17.0 | Audit du 09/10/2026 | **Non relancé** (voir `AUDIT-SECURITE.md`) |

## 7. Préconditions générales

- Code au commit `e67fb63` ; aucune modification locale dans `backend/` ni `database/`
  (vérifié par `git diff --stat e67fb63`).
- Base jetable créée depuis `DP-06-BASE-DE-DONNEES/MPD.sql`, car `schema.sql` échoue (AN-01).
- Paramètres `espace_parents_ouvert` et `creation_comptes_ouverte` à `'1'`.
- Limitation de débit remise à zéro (redémarrage de l'API de test) avant chaque phase.

## 8. Jeux de données fictifs

| Donnée | Valeur fictive |
|---|---|
| Comptes | `super@`, `admin@`, `admin2@`, `parent.a@`, `parent.b@`, `parent.c@`, `parent.d@`, `parent.e@`, `parent.f@test.invalid`. Le domaine `.invalid` est réservé (RFC 2606) et ne peut recevoir aucun email |
| Mot de passe | Chaîne aléatoire générée pour la campagne, hachée en bcrypt (coût 12), **jamais écrite** dans les documents |
| Enfants | EnfantA1, EnfantA2, EnfantB « Fictif », nés le 15/01/2026 ; allergies « Aucune » ; médecin « Dr Fictif », 05 00 00 00 00 |
| Pré-inscription | Parent seul, téléphone 06 00 00 00 01, « 1 rue Fictive, 00000 Testville », profession « Testeur » |
| Pièces | 6 PDF minimaux générés (« document fictif de test n° N »), un faux PDF commençant par « MZ », un PDF de 6 Mo |
| Photo | JPEG uni de 64 × 64 pixels généré par Sharp |
| Jetons forgés | Jetons expiré, signé par une autre clé, `alg=none` et falsifié, générés dans le conteneur de test |

## 9. Critères d'acceptation

| Critère | Seuil | Résultat |
|---|---|---|
| Aucun accès aux données d'une autre famille ou d'un rôle supérieur | 100 % des tests d'autorisation | **Non atteint** : AN-04 (message parent → parent) ; tous les autres refus sont conformes |
| Second facteur non contournable | 100 % | **Atteint** (T-AUTH-05 à 09, T-BD-09) |
| Aucune donnée privée dans les caches du navigateur | 0 entrée | **Atteint** (T-PWA-04 : 0 sur 12) |
| Intégrité de la base (contraintes, transactions) | 100 % | **Non atteint** : AN-02, AN-03 |
| Installation sur une base neuve | 24 tables | **Non atteint** : AN-01 (11 tables sur 24) |
| Entrées invalides refusées en 400, sans erreur 500 | 100 % | **Non atteint** : AN-05, AN-06 |
| Build de production sans erreur | Code 0 | **Atteint** |
| Aucune vulnérabilité critical en production | 0 | **Non atteint** : AN-07 |
| Taux de réussite global | ≥ 85 % des cas exécutés | **Atteint** : 86,0 % |

**Conclusion** : l'application **n'est pas prête** pour l'ouverture des inscriptions aux
familles (mars 2027) tant que l'AN-01 et l'AN-02 (critiques) et l'AN-04 ne sont pas corrigées
et retestées. Le site vitrine actuel n'est pas concerné par ces trois anomalies.

## 10. Tests réalisés par catégorie

| Catégorie | Cas | Exécutés | OK | KO | Commentaire |
|---|---|---|---|---|---|
| Fonctionnels (authentification, métier) | T-AUTH-01, 05, 09 ; T-MET-01 à 11 | 14 | 13 | 1 | KO : T-MET-05 (AN-05) |
| Intégration (API + base + emails) | T-MET-01, 02, 04 ; T-BD-08 | 4 | 3 | 1 | Chaîne complète : HTTP → contrôleur → MySQL → Mailpit |
| Sécurité | T-AUTH-02 à 04, 06 à 08, 10 ; T-SEC-01 à 12 | 19 | 16 | 3 | KO : T-SEC-01 (AN-04), T-SEC-06 (AN-06), T-SEC-12 (AN-07) |
| Validation | T-SEC-06, T-MET-05, T-FE-02 | 3 | 1 | 2 | Côté serveur et côté client |
| Base de données | T-BD-01 à 09 | 8 (+1 repris) | 5 | 3 | KO : T-BD-04, 07, 08 ; T-BD-05 repris (KO) |
| Responsive / IHM | T-FE-03 à 05 | 3 | 3 | 0 | 9 affichages, 0 px de débordement |
| PWA | T-PWA-01 à 04 | 4 | 4 | 0 | T-PWA-05 non exécuté (pas d'appareil réel) |
| Non-régression | T-AUTH-08, T-SEC-09, T-SEC-10 (+ AN-10, test repris) | 3 | 3 | 0 | Correctifs `c4cd879`, `dfe9245` |

Un cas peut appartenir à plusieurs catégories. Ce tableau ne s'additionne donc pas au total.

## 11. Tests de la base de données

Contraintes UNIQUE (ERROR 1062 ×3), clés étrangères (ERROR 1452) et cascades d'album (0
photo restante), transaction annulée (`ROLLBACK` restaure les lignes), verrou de ligne sous
10 requêtes simultanées, concordance de 24 modèles et 249 colonnes : **conformes**.
Installation sur une base neuve, cascade sur les comptes de l'équipe et inscription
partielle : **non conformes** (AN-01, AN-02, AN-03).

## 12. Tests responsive et PWA

- 3 pages × 3 tailles (375, 768 et 1440 px) : **aucun débordement horizontal** (écart mesuré
  `scrollWidth − innerWidth` ≤ 0) ; 9 captures.
- Manifest valide, avec 3 icônes chargées à la taille annoncée, dont une `maskable`.
- Service Worker actif sur `/`, pré-cache Workbox de 7 fichiers.
- Hors ligne : 3 pages publiques s'affichent avec le bandeau « Vous êtes hors ligne », et
  l'API est inaccessible (aucune donnée servie depuis un cache).
- Après la visite de 6 pages de l'espace parents (114 appels à l'API), **aucune** des
  12 entrées de cache ne contient `/api`, `/uploads`, l'adresse de l'API ou un jeton :
  la règle RGPD du Service Worker est respectée.

## 13. Traçabilité avec le plan T1 à T12 de `09-SYNTHESE-SOUTENANCE.md`

| Plan initial | Cas DP-07 | Statut |
|---|---|---|
| T1 Connexion valide | T-AUTH-01, T-AUTH-05 | OK |
| T2 5 codes faux, même avec un nouveau code | T-AUTH-07, T-AUTH-08 | OK |
| T3 Données d'une autre famille | T-SEC-01 | **KO** (volet messagerie, AN-04) ; IDOR conforme |
| T4 Admin simple sur `/admin/familles` | T-SEC-03 (routes API super admin) | OK pour l'API ; **la redirection de l'interface n'a pas été testée** |
| T5 Photo privée sans signature | T-SEC-04 | OK |
| T6 Photo sans consentement | T-SEC-05 | OK |
| T7 Fichier `.exe` ou de 20 Mo | T-SEC-08 (faux PDF « MZ », texte, 6 Mo) | OK |
| T8 11 tentatives de connexion | T-SEC-07 | OK |
| T9 Compte non confirmé supprimé après 24 h | — | **NON EXÉCUTÉ** (nécessite d'attendre ou de simuler 24 h) |
| T10 Espace parents fermé | T-MET-11 | OK |
| T11 FR → EN | T-FE-04 | OK pour l'interface ; traduction des messages de l'API non testée |
| T12 Mode avion, aucune donnée en cache | T-PWA-03, T-PWA-04 | OK (hors ligne émulé dans Chrome, pas sur un téléphone) |

## 14. Tests de non-régression

| Correctif | Test | Résultat |
|---|---|---|
| `c4cd879` — compteur 2FA conservé | T-AUTH-08 (+ T-AUTH-07, T-BD-09) | OK |
| `dfe9245` — en-têtes et CORS post-ZAP | T-SEC-09, T-SEC-10 | OK (API locale) |
| `e67fb63` — liste blanche enfant | DP-03, § 2.3 (test antérieur) | OK, repris et non réexécuté |

## 15. Limites actuelles

- **Pas de suite automatisée** : la campagne repose sur des scripts ponctuels, lancés à la main.
- `NODE_ENV=development` dans l'environnement de test : **Turnstile désactivé** ; CORS
  accepte aussi le réseau local. Les comportements propres à la production n'ont pas été
  rejoués.
- Base de test créée depuis `MPD.sql` (structure identique à la base Docker), et non depuis
  `schema.sql`, qui échoue.
- MariaDB : seule l'installation a été testée, dans une campagne antérieure (T-BD-05 repris).
  L'API n'a pas tourné sur MariaDB.
- Hors ligne **émulé** dans Chrome, et non sur un téléphone ; installation de la PWA non testée.
- Non testés : connexion Google, Turnstile, suppression automatique après 24 h, accessibilité
  outillée, charge et performance, nouveau scan ZAP, en-têtes réels de production.
- Les tests de l'API ont été exécutés dans un ordre précis : certains dépendent des données
  créées par les précédents (ex. l'inscription acceptée de A1).
- La limitation de débit est en mémoire : il a fallu redémarrer l'API de test entre les
  phases. En production, elle pourrait se comporter autrement derrière le proxy
  (`trust proxy` non réglé ; voir `AUDIT-SECURITE.md`, § 6).

## 16. Perspectives d'automatisation

Voir `AUTOMATISATION-FUTURE.md`, en résumé :
1. corriger l'AN-01 et faire du chargement de `schema.sql` le premier test de la CI ;
2. porter les scripts DP-07 en tests **Jest + Supertest** sur une base MySQL jetable ;
3. écrire un test de non-régression pour chaque anomalie avant son correctif ;
4. ajouter des parcours **Playwright** pour l'interface et la PWA ;
5. créer un workflow **GitHub Actions** qui conditionne le déploiement Vercel.

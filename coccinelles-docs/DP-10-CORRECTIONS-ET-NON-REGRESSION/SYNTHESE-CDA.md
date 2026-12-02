# Synthèse — Correction des anomalies et tests de non-régression

**Projet :** Les Coccinelles, plateforme web et PWA d'une crèche
**Candidate :** Sabah AL-AZZAWI · Concepteur Développeur d'Applications (RNCP37873)
**Période :** 26 et 27 novembre 2026 · **Branche de travail :** `fix/stabilisation-securite-cda`

---

## 1. Contexte

Avant d'ouvrir les inscriptions aux familles, j'ai voulu vérifier que l'application était
fiable. Le 26 novembre 2026, j'ai mené une campagne de 55 cas de test (DP-07). Sur les 50 cas
exécutés, 43 étaient réussis et 7 échouaient (86 %). Plusieurs écarts étaient graves :
l'installation de la base sur un serveur neuf échouait, et la suppression du compte d'une
auxiliaire effaçait les journaux et les présences des enfants.

Le lendemain, j'ai corrigé ces anomalies sur une branche dédiée, sans toucher à la production,
puis j'ai rejoué toute la campagne pour vérifier les corrections et l'absence de régression.

## 2. Comment j'ai identifié les anomalies

Je les ai identifiées de trois façons :

- **par les tests** : chaque échec de la campagne DP-07 correspondait à une règle vérifiable,
  par exemple « un parent ne peut écrire qu'à l'équipe » ou « une inscription est enregistrée
  en entier ou pas du tout » ;
- **par la lecture du code** : l'analyse de la base (DP-06) m'avait signalé un statut d'absence
  jamais contrôlé (AN-08). Avant de le corriger, je l'ai **reproduit** sur le code d'origine :
  une valeur inconnue provoquait une erreur 500, et une requête sans statut envoyait au parent
  la notification « Absence undefined » ;
- **par les nouveaux tests** : en écrivant un test pour chaque correctif, j'ai trouvé trois
  défauts qui n'étaient pas connus. Une date inexistante, le 30 février, provoquait une erreur
  500. Les fichiers refusés étaient encore sur le disque au moment de la réponse. Certaines
  erreurs étaient renvoyées sous forme de page HTML. Le scan OWASP ZAP que j'ai lancé en local
  a confirmé ce dernier point.

Pendant la reproduction, j'ai aussi trouvé un défaut de plus dans la messagerie : un parent
pouvait insérer un message dans la conversation d'une autre famille en indiquant un autre
`parent_id`.

## 3. Comment j'ai analysé les causes

Pour chaque anomalie, j'ai cherché la cause technique plutôt que de corriger le symptôme :

| Anomalie | Cause trouvée |
|---|---|
| Installation impossible | Deux colonnes collées par erreur dans une liste `ENUM` lors du report d'une migration dans le schéma complet. J'ai retrouvé le commit en cause dans l'historique Git |
| Perte des données des enfants | Six clés étrangères « auteur » en `ON DELETE CASCADE`. J'ai classé les 20 clés qui pointent vers `users` en relations de **propriété** (qui doivent suivre le compte pour le RGPD) et en relations d'**auteur** (qui ne doivent pas faire disparaître la donnée) |
| Inscription partielle | Plusieurs écritures sans transaction, et aucune limite de longueur sur les libellés des pièces |
| Messages entre familles | Une règle métier appliquée seulement dans l'interface, et non sur le serveur |
| Erreurs 500 sur des valeurs invalides | Un `ENUM` Sequelize n'est pas contrôlé par `validate()`. Le contrôle de date de JavaScript accepte le 30 février et le transforme en 2 mars |

## 4. Comment j'ai réalisé les corrections

- **Base de données** : j'ai réparé les deux scripts d'installation et écrit deux nouvelles
  migrations relançables. La migration 011 passe les auteurs en `SET NULL` et ajoute des
  contraintes `CHECK` sur les dates. La migration 012 harmonise la collation entre MySQL et
  MariaDB. J'ai aussi créé un outil de suivi des migrations (`migrer.js` et la table
  `schema_migrations`). Il ne rejoue jamais une migration terminée, reprend une migration
  interrompue seulement si elle est relançable, et s'arrête si un fichier déjà exécuté a été
  modifié. Je n'ai réécrit aucune migration historique.
- **Règles métier côté serveur** : j'ai ajouté des transactions Sequelize, avec un verrou de
  ligne contre les doubles envois simultanés. J'ai contrôlé le rôle et l'état actif du
  destinataire d'un message, et vérifié le fil de discussion. Les statuts sont validés, ainsi
  que les modifications partielles d'une absence.
- **Choix de conception** : un compte de l'équipe qui a échangé des messages avec des familles
  n'est plus supprimé. L'API propose de le **désactiver**, ce qui conserve l'historique. Les
  autres comptes peuvent être supprimés sans perte, grâce au `SET NULL`.
- **Sécurité** : j'ai mis en place des listes blanches de champs dans cinq contrôleurs. Un
  jeton expiré renvoie maintenant un code 401, et l'intercepteur Axios ne renouvelle la session
  que dans ce cas. Les erreurs sont toujours renvoyées en JSON, sans détail technique. J'ai
  ajouté l'en-tête HSTS côté Vercel, désactivé les *source maps* et exclu le `.env` de l'image
  Docker.
- **Dépendances** : j'ai d'abord lancé `npm audit fix` **sans** `--force`, puis deux montées de
  version ciblées (`nodemailer` 10, `sharp` 0.35). J'ai refusé la « correction » qui ramenait
  Sequelize en version 3. J'ai analysé une à une les vulnérabilités restantes. Le 2 décembre,
  avant le push, une nouvelle alerte élevée est apparue sur React Router 6, sans correctif en
  version 6. J'ai migré vers React Router 7 : le projet activait déjà ses options de
  compatibilité, donc seuls les imports ont changé. J'ai ajouté un test de routage dans le
  navigateur (60 adresses visitées avec 4 profils : visiteur, parent, admin, super admin) avant de valider.

## 5. Comment j'ai exécuté les tests de non-régression

J'ai construit un environnement **entièrement isolé**, détruit après usage. Il comprend une base
MySQL en mémoire créée à partir du nouveau `schema.sql`, des bases MariaDB 11.4 et 10.11, une API
dont le code est monté en lecture seule, Mailpit pour les e-mails, des comptes en `@test.invalid`
et un mot de passe aléatoire jamais écrit. La base de développement et la production n'ont pas
été utilisées.

J'ai rejoué les scripts de DP-07 **sans changer leurs critères**. J'ai documenté les seules
adaptations : le comptage des tables métier, et un test dont la condition ne pouvait jamais être
vraie. J'ai aussi écrit 18 nouveaux tests. Pour vérifier le « tout ou rien » de l'inscription,
j'ai **injecté une panne** : un déclencheur SQL de test fait échouer la 4ᵉ pièce justificative.
J'ai ensuite vérifié qu'il ne restait rien, ni en base ni sur le disque.

Quand un test échouait, j'ai analysé la cause, corrigé, puis **relancé toute la campagne**. Le
document `TESTS-NON-REGRESSION.md` garde la trace de ces passages successifs.

## 6. Résultats réellement obtenus

| Indicateur | 26/11 | 27/11 |
|---|---|---|
| Cas exécutés / réussis (plan de 55 cas) | 50 / 43 (86 %) | 52 / 52 (100 %) |
| Échecs | 7 | 0 |
| Nouveaux tests | — | 19 / 19 réussis (41 sous-tests, contrôle du 2 décembre) |
| Installation sur base neuve | 11 tables sur 24 | 24 tables sur MySQL 8.0, MariaDB 11.4 et 10.11 |
| Vulnérabilités critiques ou élevées (production) | 7 | 0 |
| Scan ZAP passif local | non réalisé | 0 alerte élevée |

Trois cas restent non exécutés, car ils demandent un vrai compte Google, la vérification
Cloudflare ou un téléphone physique. La mise en production n'a **pas** été réalisée. J'ai rédigé
une procédure complète (sauvegardes, contrôles, ordre des migrations, retour arrière), qui sera
appliquée après validation.

## 7. Compétences mises en œuvre (référentiel CDA, RNCP37873)

| Activité type | Compétence | Ce que j'ai fait |
|---|---|---|
| Développer une application sécurisée | Installer et configurer son environnement de travail | Environnement de test isolé sous Docker (réseau, bases jetables, Mailpit, image dédiée) |
| | Développer des composants métier | Transactions, verrous, règles d'accès de la messagerie, validation côté serveur |
| | Développer des interfaces utilisateur | Intercepteur Axios (401, renouvellement unique), build de production vérifié |
| | Contribuer à la gestion d'un projet informatique | Branche dédiée, priorités par gravité, traçabilité des anomalies |
| Concevoir et développer une application sécurisée organisée en couches | Concevoir et mettre en place une base de données relationnelle | Analyse des 20 clés étrangères, choix `CASCADE` / `SET NULL`, contraintes `CHECK`, collation |
| | Développer des composants d'accès aux données SQL | Modèles Sequelize, requêtes paramétrées, migrations relançables, outil de suivi |
| | Définir l'architecture logicielle | Répartition des contrôles entre route (validation), contrôleur (règles), modèle et base (défense en profondeur) |
| Préparer le déploiement d'une application sécurisée | Préparer et exécuter les plans de tests | 55 cas rejoués, 18 nouveaux, injection de panne, tests de concurrence, 109 vérifications |
| | Préparer et documenter le déploiement | Guide de mise à jour de la production, critères d'arrêt, retour arrière |
| | Contribuer à la mise en production dans une démarche DevOps | Tests d'installation sur trois moteurs, audit des dépendances, scan de sécurité, image Docker vérifiée |

## 8. Ce que je retiens

Un test qui échoue ne dit pas toujours que le code est faux. Dans deux cas, c'est le **test**
qui était mal écrit : je l'ai corrigé en le signalant, sans assouplir son critère. Inversement,
un test qui réussit ne prouve rien s'il ne vérifie pas l'état réel. C'est pourquoi mes tests
contrôlent la base et le disque, et pas seulement le code HTTP. Enfin, une règle métier
appliquée seulement dans l'interface n'est pas une règle : elle doit être vérifiée par le
serveur.

# Résultats avant / après — campagnes du 26/11/2026 (DP-07) et du 27/11/2026 (DP-10)

**Projet :** Les Coccinelles · **Avant :** commit `e67fb63` · **Après :** branche `fix/stabilisation-securite-cda`

> Chiffres « après » : passage final du 27/11/2026 (12:04 → 12:11), calculés par
> `scripts/resume.mjs` à partir de `journaux/resultats.json`. Chiffres « avant » : recalculés par
> le même script à partir de `DP-07-TESTS/journaux/resultats.json` ; ils correspondent exactement
> à ceux publiés en DP-07.

## 1. Plan de tests historique (55 cas, mêmes critères d'acceptation)

| Indicateur | 26/11/2026 (DP-07) | 27/11/2026 (DP-10) |
|---|---|---|
| Tests prévus | 55 | 55 |
| Tests exécutés | 50 | **52** |
| Tests réussis | 43 | **52** |
| Tests échoués | 7 | **0** |
| Tests bloqués | 0 | 0 |
| Tests non exécutés | 4 | **3** (T-AUTH-11 Google, T-SEC-13 Turnstile, T-PWA-05 téléphone réel) |
| Résultat repris d'une campagne antérieure | 1 (T-BD-05) | **0** (T-BD-05 exécuté sur MariaDB 11.4 et 10.11) |
| Taux de réussite réel (réussis / exécutés) | 86,0 % | **100 %** |
| Vérifications élémentaires (sous-tests) du plan | — | 74 / 74 OK |

Cas passés de « non exécuté » ou « repris » à « exécuté » : **T-BD-05** (installation MariaDB),
**T-SEC-14** (scan ZAP, en mode passif et en local uniquement).

## 2. Les 7 échecs historiques

| Cas | 26/11 | 27/11 | Anomalie | Ce qui a changé |
|---|---|---|---|---|
| T-SEC-01 | KO | **OK** | AN-04 | Message parent → parent : 201 → **403** |
| T-SEC-06 | KO | **OK** | AN-06 | Statut inconnu : 500 → **400** |
| T-SEC-12 | KO | **OK** | AN-07 | 1 critical + 6 high → **0** |
| T-MET-05 | KO | **OK** | AN-05 | Dates inversées en modification : 200 → **400** |
| T-BD-04 | KO | **OK** | AN-01 | 11 tables → **24** (+1 technique) |
| T-BD-07 | KO | **OK** | AN-02 | Suivis / émargements de l'enfant : 1, 1 → 0, 0 devient 1, 1 → **1, 1** |
| T-BD-08 | KO | **OK** | AN-03 | 500 + demande partielle → **400**, aucune demande |

Les 43 cas réussis le 26/11 sont tous **toujours réussis** (aucune régression).

## 3. Anomalies

| | 26/11 | 27/11 |
|---|---|---|
| Anomalies ouvertes | 8 (AN-01 à AN-08, dont AN-08 à confirmer) + AN-11 « à documenter » | **0** |
| Anomalies corrigées dans DP-10 | — | **9** (AN-01 à AN-08, AN-11) |
| Anomalies historiques vérifiées (non-régression) | 2 (AN-09, AN-10) | 2 (AN-09, AN-10 ; AN-10 étendue à 5 contrôleurs) |
| Nouvelles anomalies trouvées **et** corrigées pendant DP-10 | — | **3** (AN-12 date inexistante, AN-13 suppression non attendue, AN-14 pages d'erreur HTML) |
| Anomalies restantes | — | **0 anomalie fonctionnelle ouverte** ; 8 vulnérabilités *moderate* de dépendances sans correctif compatible et risques résiduels listés dans `AUDIT-SECURITE-AVANT-APRES.md`, § 5 |

## 4. Nouveaux tests

| | Nombre | Réussis |
|---|---|---|
| Nouveaux cas (T-NR-01 à T-NR-18) | 18 | **18** |
| Sous-tests de ces cas | 35 | **35** |
| Moteurs de base de données testés | MySQL 8.0.46, MariaDB 11.4.13, MariaDB 10.11.19 | Installation OK sur les 3 ; mise à niveau OK sur MySQL 8.0 et MariaDB 11.4 |

Au total, le passage final compte **109 vérifications élémentaires, toutes réussies**
(74 du plan historique + 35 des nouveaux tests).

## 5. Dépendances (npm audit, production)

| Projet | 26/11 | 27/11 |
|---|---|---|
| Backend | 11 (1 critical, 3 high, 7 moderate) | 3 moderate |
| Frontend | 9 (3 high, 6 moderate) | 5 moderate |

## 6. Contrôle avant push du 02/12/2026

La campagne complète a été relancée le 02/12/2026 (12:33 → 12:40) sur le même code. Résultat :
**108 vérifications OK sur 109**. Le plan de 55 cas compte 52 cas exécutés, 51 OK et 1 KO
(98,1 %) ; les 18 nouveaux tests restent tous réussis.

Le seul KO est **T-SEC-12** : une alerte *high* a été publiée après le 27/11 pour React Router
6.30.6 (ReDoS côté navigateur), et aucune version 6 n'est corrigée. Ce n'est pas une régression
du code. Analyse : `AUDIT-SECURITE-AVANT-APRES.md`, § 6. Journaux : `journaux/campagne-02-12.log`,
`journaux/resultats-02-12.json`.

**Résolution le même jour : passage à React Router 7.18.7**, puis nouvelle campagne complète
(12:49 → 13:01) :

| Indicateur | 02/12, React Router 6 | 02/12, React Router 7 |
|---|---|---|
| Plan de 55 cas : exécutés / réussis | 52 / 51 | **52 / 52 (100 %)** |
| Nouveaux tests | 18 / 18 | **19 / 19** (T-NR-19 routage ajouté, 6 sous-tests) |
| Vérifications élémentaires | 108 / 109 | **115 / 115** |
| Vulnérabilités frontend (production) | 1 high, 4 moderate | **3 moderate** |

Journaux : `journaux/campagne-02-12-v7.log`, `journaux/resultats-02-12-v7.json`.

## 7. Ce que ces chiffres ne disent pas

- Les tests restent **manuels-scriptés** (scripts Node lancés à la main), pas une intégration
  continue : une régression future ne serait détectée qu'en relançant la campagne.
- Trois cas restent impossibles sans service externe réel (Google, Turnstile) ou appareil physique.
- Aucun test n'a été réalisé sur la production ; ses versions (Node, MariaDB) et ses en-têtes sont
  **à vérifier** pendant la mise à jour (`GUIDE-MISE-A-JOUR-PRODUCTION.md`).
- Le scan ZAP est passif et local : il ne remplace pas un test d'intrusion.

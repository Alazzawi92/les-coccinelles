# Diagrammes DevOps

**Commit analysé :** `e67fb63` · **Date :** 26/11/2026

Chaque diagramme est marqué :
- **[EXISTANT]** : pratique constatée (dépôt, historique du 26/11, captures de la candidate) ;
- **[PROPOSITION]** : recommandation, non mise en œuvre.

---

## 1. Cycle DevOps actuel [EXISTANT]

```mermaid
flowchart LR
  P["Planifier<br/>08-ROADMAP-PHASES.md<br/>(outil de suivi à confirmer)"] --> D["Développer<br/>Docker Compose :<br/>MySQL 8 · Node 20 · React"]
  D --> T["Tester<br/>manuel + scripts ponctuels<br/>(DP-07 : 43 OK / 7 KO)"]
  T --> V["Versionner<br/>commit sur main<br/>(pas de PR, pas de tag)"]
  V --> L["Livrer<br/>git push origin main"]
  L --> F["Frontend : Vercel<br/>build + publication AUTOMATIQUES"]
  L --> M["Base + API : AlwaysData<br/>opérations MANUELLES"]
  F --> C["Contrôler<br/>/health, connexion 2FA, pages"]
  M --> C
  C --> E["Exploiter<br/>logs, scripts de secours,<br/>paramètres sans redéploiement"]
  E --> P
```

## 2. Chaîne de livraison du frontend (Vercel) [EXISTANT]

```mermaid
flowchart LR
  A["git push origin main"] --> B["GitHub<br/>Alazzawi92/les-coccinelles"]
  B -- "webhook" --> C["Vercel<br/>Root Directory : frontend-web<br/>Create React App · Node 24.x"]
  C --> D["Installation et build<br/>react-scripts build<br/>INLINE_RUNTIME_CHUNK=false"]
  D --> E{"Build OK ?"}
  E -- "non" --> X["Déploiement en erreur<br/>(production inchangée)"]
  E -- "oui" --> G["Aucun Deployment Check configuré<br/>Rolling Releases désactivé"]
  G --> H["Production : les-coccinelles.vercel.app<br/>« Ready » (e67fb63 : 34 s)<br/>vercel.json : SPA, CSP, cache SW"]
  H --> I["Navigateurs / PWA :<br/>nouveau Service Worker détecté"]
```

## 3. Déploiement manuel du backend (AlwaysData) [EXISTANT]

```mermaid
flowchart TD
  A["Commit poussé sur main"] --> B{"Nouvelle migration ?"}
  B -- "oui" --> C["phpMyAdmin<br/>1. sélectionner la base<br/>2. exécuter 0XX_*.sql"]
  C --> C2{"Erreur ?"}
  C2 -- "#1046 No database selected" --> C
  C2 -- "non" --> D
  B -- "non" --> D["SSH<br/>cd ~/les-coccinelles/backend<br/>git pull"]
  D --> E["Interface AlwaysData<br/>Web → Sites → redémarrer<br/>(site Node.js · npm start · NODE_ENV=production)"]
  E --> F["Contrôle manuel<br/>/api-coccinelles/health · connexion"]
  F --> G{"Variables manquantes ?<br/>(Turnstile, SMTP…)"}
  G -- "oui" --> H["Ajout dans la configuration<br/>du site puis redémarrage"]
  H --> F
  G -- "non" --> I["En service"]
```

## 4. Coordination frontend, backend et migrations

### 4a. Situation actuelle [EXISTANT]

```mermaid
sequenceDiagram
  participant Dev as Candidate
  participant GH as GitHub (main)
  participant V as Vercel
  participant DB as MariaDB (phpMyAdmin)
  participant API as API AlwaysData
  Dev->>GH: git push (frontend + backend + migration)
  GH->>V: déclenchement automatique
  V-->>V: build et publication (≈ 34 s)
  Note over V,API: Fenêtre de risque : le nouveau frontend est en ligne,<br/>la base et l'API ne sont pas encore à jour
  Dev->>DB: exécution manuelle de la migration
  Dev->>API: git pull puis redémarrage manuel
  Dev->>API: GET /health
```

### 4b. Ordre cible [PROPOSITION]

```mermaid
sequenceDiagram
  participant Dev as Candidate
  participant CI as CI (proposée)
  participant DB as MariaDB
  participant API as API AlwaysData
  participant V as Vercel
  Dev->>CI: PR develop vers main (tests, build, audit)
  CI-->>Dev: contrôles au vert + approbation
  Dev->>DB: sauvegarde puis migration (manuelles)
  CI->>API: mise à jour du code (après approbation)
  Dev->>API: redémarrage
  CI->>API: GET /health (version + commit attendus)
  CI->>V: publication du frontend EN DERNIER
```

## 5. Mises à jour de la PWA [EXISTANT — vérifié en local le 26/11/2026]

```mermaid
sequenceDiagram
  participant U as Utilisateur
  participant P as Page (React)
  participant SW as Service Worker
  participant S as Serveur (Vercel)
  Note over S: Nouveau build publié (nouvelles empreintes)
  P->>SW: registration.update() — toutes les heures ou au retour sur l'onglet
  SW->>S: GET /service-worker.js (jamais en cache HTTP)
  S-->>SW: nouveau fichier : installation et pré-cache de la version B
  SW-->>P: état « installed » + controller existant
  P->>U: bandeau « Nouvelle version disponible »
  U->>P: « Mettre à jour »
  P->>SW: postMessage SKIP_WAITING
  SW-->>P: controllerchange
  P->>P: rechargement unique (version B)
  Note over SW: Anciennes entrées du pré-cache supprimées<br/>(main.1c5ed416.js retiré pendant le test)
```

## 6. Versions et commits

### 6a. Situation actuelle [EXISTANT]

```mermaid
flowchart LR
  A["37e9602 · 12/11<br/>VERSION_APPLICATION = 1.3.0<br/>package.json 1.3.0"] --> B["12 commits<br/>(dont migrations 007 à 010)<br/>20/11 → 26/11"]
  B --> C["e67fb63 · 26/11<br/>toujours 1.3.0"]
  C --> D["Pied de page : v1.3.0<br/>aucun tag · aucun changelog<br/>commit déployé non affiché"]
```

### 6b. Gestion proposée [PROPOSITION]

```mermaid
flowchart LR
  A["PR de livraison"] --> B["Version sémantique<br/>package.json (source unique)"]
  B --> C["CHANGELOG.md<br/>(migrations à exécuter incluses)"]
  C --> D["Fusion dans main"]
  D --> E["git tag -a vX.Y.Z"]
  E --> F["Build : REACT_APP_VERSION<br/>+ REACT_APP_COMMIT"]
  F --> G["Pied de page vX.Y.Z · hash<br/>/health : version + commit"]
```

## 7. Chaîne CI/CD future [PROPOSITION — non installée]

```mermaid
flowchart TD
  A["feature/*"] -- "PR" --> B["develop"]
  B --> CI{"Contrôles CI<br/>npm ci · ESLint · build (Node 24)<br/>schéma MySQL + MariaDB · migrations<br/>Jest + Supertest (Node 20/24) · Playwright<br/>npm audit · secrets"}
  CI -- "échec" --> X["Fusion bloquée"]
  CI -- "succès" --> S["Staging<br/>Vercel Preview + API et base de staging<br/>(données fictives)"]
  S --> R["PR de livraison develop → main<br/>+ validation humaine"]
  R --> T["Tag vX.Y.Z"]
  T --> M["Sauvegarde + migration<br/>(manuelles)"]
  M --> API["Mise à jour de l'API (approbation)<br/>+ redémarrage"]
  API --> H{"/health OK<br/>+ bon commit ?"}
  H -- "non" --> RB["Retour de l'API au tag précédent"]
  H -- "oui" --> F["Publication du frontend Vercel"]
  F --> V["Vérifications après déploiement<br/>+ supervision"]
```

## 8. Gestion d'un incident et retour arrière [PROPOSITION]

```mermaid
flowchart TD
  A["Alerte : supervision (proposée),<br/>utilisateur ou contrôle après déploiement"] --> B{"Données personnelles<br/>exposées ?"}
  B -- "oui" --> C["Fermer l'espace parents<br/>(paramètre, sans redéploiement)"]
  B -- "non" --> D
  C --> D{"Composant en cause"}
  D -- "Frontend" --> E["Vercel : promouvoir le déploiement<br/>précédent (conservé 30 jours)"]
  D -- "API" --> F["SSH : git checkout &lt;tag ou commit précédent&gt;<br/>npm ci → redémarrage"]
  D -- "Base" --> G["Restaurer la sauvegarde d'avant la migration<br/>(aucune sauvegarde prouvée aujourd'hui)"]
  E --> H["Contrôles V1 à V12 (DP-08)"]
  F --> H
  G --> F
  H --> I{"Violation de données ?"}
  I -- "oui" --> J["Responsable de traitement<br/>+ CNIL sous 72 h si risque"]
  I -- "non" --> K["Retour d'expérience +<br/>test de non-régression en CI"]
  J --> K
```

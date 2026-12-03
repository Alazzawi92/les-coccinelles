# Diagrammes de la base de données (Mermaid)

**Projet :** Les Coccinelles · **Commit analysé :** `e67fb63` · **Date de l'analyse :** 26/11/2026

> Ces diagrammes sont **reconstitués à partir du schéma réel** (base Docker : 24 tables,
> 32 clés étrangères). Ils documentent l'architecture actuelle. Chaque relation correspond
> à une clé étrangère existante. GitHub affiche ces blocs `mermaid` directement.

**Lecture des cardinalités (notation « patte de corbeau ») :**
`||` = exactement un · `|o` = zéro ou un · `o{` = zéro ou plusieurs.
Exemple : `users ||--o{ enfants` se lit « un utilisateur a zéro ou plusieurs enfants ; un
enfant a exactement un utilisateur ».
Le libellé de chaque relation indique la colonne de clé étrangère et la règle `ON DELETE`.

---

## 1. Diagramme global (24 tables, 32 relations)

Pour rester lisible, le diagramme global ne montre que les clés. Les attributs complets
figurent dans les diagrammes par domaine.

```mermaid
erDiagram
  users ||--o{ enfants : "user_id CASCADE"
  users ||--o| deux_facteurs : "user_id CASCADE"
  users ||--o{ appareils_confiance : "user_id CASCADE"
  users |o--o{ parametres : "modifie_par SET NULL"

  users ||--o{ inscriptions : "user_id CASCADE"
  users |o--o{ inscriptions : "traite_par SET NULL"
  enfants ||--o{ inscriptions : "enfant_id CASCADE"
  inscriptions ||--o{ inscription_documents : "inscription_id CASCADE"

  enfants ||--o{ absences : "enfant_id CASCADE"
  users ||--o{ absences : "user_id CASCADE"
  users |o--o{ absences : "valide_par SET NULL"
  enfants ||--o{ suivi_quotidien : "enfant_id CASCADE"
  users ||--o{ suivi_quotidien : "redige_par CASCADE"
  enfants ||--o{ emargements : "enfant_id CASCADE"
  users ||--o{ emargements : "signe_par CASCADE"

  users ||--o{ documents : "user_id CASCADE"
  enfants |o--o{ documents : "enfant_id SET NULL"
  inscriptions |o--o{ documents : "inscription_id SET NULL"

  users ||--o{ messages : "expediteur_id CASCADE"
  users ||--o{ messages : "destinataire_id CASCADE"
  messages |o--o{ messages : "parent_id SET NULL"
  users ||--o{ notifications : "user_id CASCADE"

  users ||--o{ galerie_albums : "cree_par CASCADE"
  galerie_albums ||--o{ galerie_photos : "album_id CASCADE"
  users ||--o{ galerie_photos : "cree_par CASCADE"
  galerie_photos ||--o{ photo_enfants : "photo_id CASCADE"
  enfants ||--o{ photo_enfants : "enfant_id CASCADE"
  enfants ||--o| consentements_photo : "enfant_id UNIQUE CASCADE"
  users ||--o{ consentements_photo : "user_id CASCADE"

  users ||--o{ actualites : "auteur_id CASCADE"
  users ||--o{ menus : "redige_par CASCADE"
  users |o--o{ cms_pages : "modifie_par SET NULL"

  equipe_membres {
    int id PK
  }
  documents_publics {
    int id PK
  }
  fermetures {
    int id PK
  }
  partenaires {
    int id PK
  }
```

Les quatre tables `equipe_membres`, `documents_publics`, `fermetures` et `partenaires`
n'ont aucune relation : ce sont des contenus éditoriaux autonomes.

---

## 2. Utilisateurs et authentification

```mermaid
erDiagram
  users ||--o| deux_facteurs : "user_id CASCADE"
  users ||--o{ appareils_confiance : "user_id CASCADE"

  users {
    int id PK
    varchar email UK "NOT NULL"
    varchar password "NULL si compte Google, hash bcrypt"
    varchar google_id UK "NULL autorise"
    enum role "parent, admin, super_admin"
    varchar prenom "NOT NULL"
    varchar nom "NOT NULL"
    varchar telephone
    text adresse
    varchar avatar
    tinyint actif "defaut 1"
    datetime suppression_demandee_le "NULL = aucune demande"
    tinyint email_verifie "defaut 0"
    varchar token_reset
    datetime token_expire
    varchar refresh_token
    datetime created_at
    datetime updated_at
  }
  deux_facteurs {
    int user_id PK, FK
    char code_empreinte "HMAC, jamais le code"
    datetime expire_le
    datetime envoye_le
    int tentatives "NOT NULL defaut 0"
    datetime bloque_jusqu
    datetime created_at
    datetime updated_at
  }
  appareils_confiance {
    int id PK
    int user_id FK "NOT NULL"
    char cle_empreinte UK "HMAC de la cle"
    datetime expire_le "NOT NULL"
    datetime created_at
  }
```

---

## 3. Enfants et inscriptions

```mermaid
erDiagram
  users ||--o{ enfants : "user_id CASCADE"
  enfants ||--o{ inscriptions : "enfant_id CASCADE"
  users ||--o{ inscriptions : "user_id CASCADE"
  users |o--o{ inscriptions : "traite_par SET NULL"
  inscriptions ||--o{ inscription_documents : "inscription_id CASCADE"

  users {
    int id PK
    enum role
  }
  enfants {
    int id PK
    int user_id FK "NOT NULL"
    varchar prenom "NOT NULL"
    varchar nom "NOT NULL"
    date date_naissance "NOT NULL"
    enum sexe "M, F"
    varchar groupe
    text allergies "donnee de sante"
    text medicaments "donnee de sante"
    varchar medecin_nom
    varchar medecin_tel
    varchar photo
    tinyint actif "defaut 1"
    json jours_presence "NULL = lundi a vendredi"
  }
  inscriptions {
    int id PK
    int enfant_id FK "NOT NULL"
    int user_id FK "NOT NULL"
    enum statut "6 valeurs, defaut en_attente"
    date date_debut_souhaitee
    varchar jours_souhaites
    enum temps_accueil
    text commentaire_parent
    json preinscription "fiche complete"
    text commentaire_admin
    int traite_par FK "NULL autorise"
    datetime date_traitement
  }
  inscription_documents {
    int id PK
    int inscription_id FK "NOT NULL"
    varchar label
    varchar fichier_path "stockage prive"
    varchar fichier_nom
    datetime created_at "NOT NULL"
  }
```

---

## 4. Suivi quotidien, absences et présences

```mermaid
erDiagram
  enfants ||--o{ suivi_quotidien : "enfant_id CASCADE"
  users ||--o{ suivi_quotidien : "redige_par CASCADE"
  enfants ||--o{ absences : "enfant_id CASCADE"
  users ||--o{ absences : "user_id CASCADE"
  users |o--o{ absences : "valide_par SET NULL"
  enfants ||--o{ emargements : "enfant_id CASCADE"
  users ||--o{ emargements : "signe_par CASCADE"

  enfants {
    int id PK
    int user_id FK
  }
  users {
    int id PK
    enum role
  }
  suivi_quotidien {
    int id PK
    int enfant_id FK "UK avec date_suivi"
    date date_suivi "UK avec enfant_id"
    enum repas_matin
    enum repas_midi
    enum repas_gouter
    json siestes "liste debut et fin"
    json biberons "liste heure et ml"
    json selles_details "liste heure et type"
    enum humeur
    decimal temperature
    text note_generale
    int redige_par FK "NOT NULL"
  }
  absences {
    int id PK
    int enfant_id FK "NOT NULL"
    int user_id FK "NOT NULL"
    date date_debut "NOT NULL"
    date date_fin "NOT NULL"
    enum motif "maladie, vacances, rendez_vous, autre"
    varchar justificatif "chemin du fichier"
    enum statut "en_attente, validee, refusee"
    int valide_par FK "NULL autorise"
    datetime date_validation
  }
  emargements {
    int id PK
    int enfant_id FK "UK avec date_presence"
    date date_presence "UK avec enfant_id"
    time heure_arrivee
    time heure_depart
    int signe_par FK "NOT NULL"
    text note
  }
```

Le diagramme ne montre que les principales colonnes de `suivi_quotidien` ; la liste
complète (24 colonnes) figure dans le dictionnaire des données.

---

## 5. Messagerie et notifications

```mermaid
erDiagram
  users ||--o{ messages : "expediteur_id CASCADE"
  users ||--o{ messages : "destinataire_id CASCADE"
  messages |o--o{ messages : "parent_id SET NULL"
  users ||--o{ notifications : "user_id CASCADE"

  users {
    int id PK
    enum role
  }
  messages {
    int id PK
    int expediteur_id FK "NOT NULL"
    int destinataire_id FK "NOT NULL"
    varchar sujet "NOT NULL"
    text contenu "NOT NULL"
    tinyint lu "defaut 0"
    datetime date_lecture
    int parent_id FK "message d'origine, NULL autorise"
    varchar piece_jointe
    varchar piece_jointe_nom
    datetime created_at
  }
  notifications {
    int id PK
    int user_id FK "NOT NULL"
    varchar titre "NOT NULL"
    text message "NOT NULL"
    enum type "6 valeurs"
    varchar code "cle de traduction"
    json params "valeurs du texte traduit"
    tinyint lue "defaut 0"
    varchar lien
    datetime created_at
  }
```

---

## 6. Documents et justificatifs

```mermaid
erDiagram
  users ||--o{ documents : "user_id CASCADE"
  enfants |o--o{ documents : "enfant_id SET NULL"
  inscriptions |o--o{ documents : "inscription_id SET NULL"
  inscriptions ||--o{ inscription_documents : "inscription_id CASCADE"
  enfants ||--o{ absences : "enfant_id CASCADE"

  users {
    int id PK
  }
  enfants {
    int id PK
  }
  inscriptions {
    int id PK
  }
  documents {
    int id PK
    int user_id FK "NOT NULL"
    int enfant_id FK "NULL autorise"
    int inscription_id FK "NULL autorise"
    varchar nom_fichier "NOT NULL"
    varchar chemin_fichier "NOT NULL"
    varchar type_mime "NOT NULL"
    int taille "NOT NULL"
    enum categorie "identite, medical, caf, autre"
    varchar description
    tinyint visible_parent "defaut 1"
    datetime created_at
  }
  inscription_documents {
    int id PK
    int inscription_id FK "NOT NULL"
    varchar label
    varchar fichier_path
    varchar fichier_nom
  }
  absences {
    int id PK
    varchar justificatif "chemin du justificatif"
  }
```

---

## 7. Galerie et consentement parental

```mermaid
erDiagram
  users ||--o{ galerie_albums : "cree_par CASCADE"
  galerie_albums ||--o{ galerie_photos : "album_id CASCADE"
  users ||--o{ galerie_photos : "cree_par CASCADE"
  galerie_photos ||--o{ photo_enfants : "photo_id CASCADE"
  enfants ||--o{ photo_enfants : "enfant_id CASCADE"
  enfants ||--o| consentements_photo : "enfant_id UNIQUE CASCADE"
  users ||--o{ consentements_photo : "user_id CASCADE"

  users {
    int id PK
  }
  enfants {
    int id PK
    int user_id FK
  }
  galerie_albums {
    int id PK
    varchar titre "NOT NULL"
    text description
    varchar couverture
    tinyint visible_parents "defaut 1"
    tinyint visible_public "defaut 0"
    int cree_par FK "NOT NULL"
  }
  galerie_photos {
    int id PK
    int album_id FK "NOT NULL"
    varchar chemin_original "jamais envoye aux parents"
    varchar chemin_web "NOT NULL"
    varchar chemin_miniature "NOT NULL"
    text legende
    int cree_par FK "NOT NULL"
  }
  photo_enfants {
    int photo_id PK, FK
    int enfant_id PK, FK
  }
  consentements_photo {
    int id PK
    int enfant_id FK, UK "un consentement par enfant"
    int user_id FK "parent qui consent"
    tinyint consenti "defaut 0"
    datetime date_consentement "preuve RGPD"
    varchar ip_adresse "preuve RGPD"
  }
```

---

## 8. Contenus du site public

```mermaid
erDiagram
  users ||--o{ actualites : "auteur_id CASCADE"
  users ||--o{ menus : "redige_par CASCADE"
  users |o--o{ cms_pages : "modifie_par SET NULL"

  users {
    int id PK
  }
  actualites {
    int id PK
    varchar titre "NOT NULL"
    text contenu "NOT NULL"
    text extrait
    varchar image
    tinyint publie "defaut 0"
    datetime date_publication
    int auteur_id FK "NOT NULL"
  }
  menus {
    int id PK
    date semaine_debut UK "un menu par semaine"
    text lundi_midi "idem mardi a vendredi"
    text lundi_gouter "idem mardi a vendredi"
    varchar lundi_allergenes "cles separees par virgules"
    tinyint publie "defaut 0"
    int redige_par FK "NOT NULL"
  }
  cms_pages {
    int id PK
    varchar slug UK "NOT NULL"
    varchar titre "NOT NULL"
    longtext contenu
    varchar meta_description
    tinyint publie "defaut 1"
    int modifie_par FK "NULL autorise"
  }
  equipe_membres {
    int id PK
    varchar prenom "NOT NULL"
    varchar nom "NOT NULL"
    varchar titre "fonction, NOT NULL"
    varchar photo "JSON texte web et miniature"
    int ordre "defaut 0"
    tinyint actif "defaut 1"
  }
  documents_publics {
    int id PK
    varchar titre "NOT NULL"
    varchar description
    varchar fichier "NOT NULL"
    varchar nom_original
    int taille
    int ordre "NOT NULL defaut 0"
  }
  fermetures {
    int id PK
    date date_debut "NOT NULL"
    date date_fin "NOT NULL, index"
    varchar motif "NOT NULL"
  }
  partenaires {
    int id PK
    varchar nom "NOT NULL"
    varchar categorie
    varchar logo
    varchar lien
    int ordre "NOT NULL defaut 0"
  }
```

Dans `menus`, les colonnes `*_midi`, `*_gouter` et `*_allergenes` existent pour chacun
des cinq jours, de lundi à vendredi (20 colonnes de contenu au total).

---

## 9. Paramètres de l'application

```mermaid
erDiagram
  users |o--o{ parametres : "modifie_par SET NULL"

  users {
    int id PK
    enum role "seul un super_admin modifie"
  }
  parametres {
    varchar cle PK "ex espace_parents_ouvert"
    varchar valeur "NOT NULL, 1 ou 0"
    int modifie_par FK "NULL autorise"
    datetime updated_at
  }
```

Les deux réglages créés par la migration 005 sont `espace_parents_ouvert` et
`creation_comptes_ouverte`. Ils valent `'0'` (fermé) à l'installation.

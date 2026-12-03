# MCD — Modèle conceptuel de données (méthode Merise)

**Projet :** Les Coccinelles · **Commit analysé :** `e67fb63` · **Date de l'analyse :** 26/11/2026

> **Statut du document.** Ce MCD a été **reconstitué à partir de l'existant**. Il a été déduit
> du schéma physique réel (base Docker, `database/schema.sql`), des modèles Sequelize et des
> règles codées dans les contrôleurs. Il documente l'architecture actuelle de la base.
> Conformément à Merise, les clés étrangères n'apparaissent pas au niveau conceptuel : elles
> sont remplacées par des associations. Les colonnes techniques `created_at` et `updated_at`
> sont omises.

## Conventions

- **ENTITÉ** en majuscules ; l'identifiant est **souligné** (noté `#`).
- Cardinalités notées `(min,max)` du côté de chaque entité. Exemple :
  `UTILISATEUR (0,n) —— POSSÉDER —— (1,1) ENFANT` se lit : un utilisateur possède de 0 à
  n enfants ; un enfant est possédé par 1 et 1 seul utilisateur.
- Une association de cardinalité maximale `n` des deux côtés devient une **table
  associative** dans le MLD.

---

## 1. Entités et attributs

### Utilisateurs et authentification

**UTILISATEUR** (`users`)
`#id_utilisateur`, email, mot_de_passe_hash, identifiant_google, role {parent, admin, super_admin},
prenom, nom, telephone, adresse, avatar, actif, suppression_demandee_le, email_verifie,
jeton_reinitialisation, expiration_jeton, jeton_rafraichissement

**ÉTAT_DOUBLE_AUTHENTIFICATION** (`deux_facteurs`) — entité faible, identifiée par son utilisateur
`#(id_utilisateur)`, empreinte_code, expire_le, envoye_le, tentatives, bloque_jusqu

**APPAREIL_CONFIANCE** (`appareils_confiance`)
`#id_appareil`, empreinte_cle, expire_le, date_confiance

### Enfants et inscriptions

**ENFANT** (`enfants`)
`#id_enfant`, prenom, nom, date_naissance, sexe {M, F}, groupe, allergies, medicaments,
medecin_nom, medecin_tel, photo, actif, jours_presence

**INSCRIPTION** (`inscriptions`)
`#id_inscription`, statut {en_attente, en_cours, incomplet, accepte, refuse, liste_attente},
date_debut_souhaitee, jours_souhaites, temps_accueil {temps_plein, temps_partiel, occasionnel},
commentaire_parent, fiche_preinscription, commentaire_admin, date_traitement

**PIÈCE_JUSTIFICATIVE** (`inscription_documents`)
`#id_piece`, libelle, chemin_fichier, nom_fichier

### Suivi quotidien, absences et présences

**SUIVI_QUOTIDIEN** (`suivi_quotidien`)
`#id_suivi`, date_suivi, repas_matin, repas_midi, repas_gouter, repas_note, sieste_debut,
sieste_fin, sieste_note, siestes, activites, humeur, biberon_nb, biberon_ml, biberons,
selles, selles_nb, selles_details, temperature, note_generale

**ABSENCE** (`absences`)
`#id_absence`, date_debut, date_fin, motif {maladie, vacances, rendez_vous, autre},
description, justificatif, statut {en_attente, validee, refusee}, date_validation

**ÉMARGEMENT** (`emargements`)
`#id_emargement`, date_presence, heure_arrivee, heure_depart, note

### Documents

**DOCUMENT** (`documents`)
`#id_document`, nom_fichier, chemin_fichier, type_mime, taille,
categorie {identite, medical, caf, autre}, description, visible_parent

### Messagerie et notifications

**MESSAGE** (`messages`)
`#id_message`, sujet, contenu, lu, date_lecture, piece_jointe, nom_piece_jointe, date_envoi

**NOTIFICATION** (`notifications`)
`#id_notification`, titre, message, type {info, inscription, message, absence, document, alerte},
code, parametres_traduction, lue, lien

### Galerie et consentement parental

**ALBUM** (`galerie_albums`)
`#id_album`, titre, description, couverture, visible_parents, visible_public

**PHOTO** (`galerie_photos`)
`#id_photo`, chemin_original, chemin_web, chemin_miniature, legende

**CONSENTEMENT_PHOTO** (`consentements_photo`)
`#id_consentement`, consenti, date_consentement, adresse_ip

### Contenus du site public

**ACTUALITÉ** (`actualites`) — `#id_actualite`, titre, contenu, extrait, image, publie, date_publication

**MENU** (`menus`) — `#id_menu`, semaine_debut, {lundi…vendredi}_midi, {lundi…vendredi}_gouter,
{lundi…vendredi}_allergenes, publie

**PAGE_CMS** (`cms_pages`) — `#id_page`, slug, titre, contenu, meta_description, publie

**MEMBRE_ÉQUIPE** (`equipe_membres`) — `#id_membre`, prenom, nom, fonction, photo, ordre, actif

**DOCUMENT_PUBLIC** (`documents_publics`) — `#id_document_public`, titre, description, fichier,
nom_original, taille, ordre

**FERMETURE** (`fermetures`) — `#id_fermeture`, date_debut, date_fin, motif

**PARTENAIRE** (`partenaires`) — `#id_partenaire`, nom, categorie, logo, lien, ordre

### Paramètres de l'application

**PARAMÈTRE** (`parametres`) — `#cle`, valeur, date_modification

---

## 2. Associations nommées et cardinalités

| # | Association | Entité A | Card. A | Card. B | Entité B | Lecture |
|---|---|---|---|---|---|---|
| A01 | POSSÉDER | UTILISATEUR | (0,n) | (1,1) | ENFANT | Un parent possède 0 à n enfants ; un enfant a un seul parent titulaire du compte |
| A02 | CONCERNER | ENFANT | (0,n) | (1,1) | INSCRIPTION | Un enfant peut avoir plusieurs demandes dans le temps (une seule active) |
| A03 | DÉPOSER | UTILISATEUR | (0,n) | (1,1) | INSCRIPTION | Une demande est déposée par un parent |
| A04 | TRAITER | UTILISATEUR | (0,n) | (0,1) | INSCRIPTION | Une demande est traitée par 0 ou 1 membre de l'équipe |
| A05 | JOINDRE | INSCRIPTION | (0,n) | (1,1) | PIÈCE_JUSTIFICATIVE | Une pièce appartient à une seule demande (6 pièces exigées par le code) |
| A06 | ÊTRE_ABSENT | ENFANT | (0,n) | (1,1) | ABSENCE | Une absence concerne un enfant |
| A07 | DÉCLARER | UTILISATEUR | (0,n) | (1,1) | ABSENCE | Une absence est déclarée par un parent |
| A08 | VALIDER | UTILISATEUR | (0,n) | (0,1) | ABSENCE | Une absence est validée ou refusée par 0 ou 1 membre de l'équipe |
| A09 | SUIVRE | ENFANT | (0,n) | (1,1) | SUIVI_QUOTIDIEN | Un suivi concerne un enfant (au plus un par jour) |
| A10 | RÉDIGER_SUIVI | UTILISATEUR | (0,n) | (1,1) | SUIVI_QUOTIDIEN | Un suivi est rédigé par un membre de l'équipe |
| A11 | ÉMARGER | ENFANT | (0,n) | (1,1) | ÉMARGEMENT | Un pointage concerne un enfant (au plus un par jour) |
| A12 | SIGNER | UTILISATEUR | (0,n) | (1,1) | ÉMARGEMENT | Un pointage est saisi par un membre de l'équipe |
| A13 | DÉPOSER_DOCUMENT | UTILISATEUR | (0,n) | (1,1) | DOCUMENT | Un document a un auteur |
| A14 | CONCERNER_ENFANT | ENFANT | (0,n) | (0,1) | DOCUMENT | Un document peut concerner un enfant |
| A15 | RATTACHER | INSCRIPTION | (0,n) | (0,1) | DOCUMENT | Un document peut être rattaché à une demande |
| A16 | ENVOYER | UTILISATEUR | (0,n) | (1,1) | MESSAGE | Un message a un expéditeur |
| A17 | RECEVOIR | UTILISATEUR | (0,n) | (1,1) | MESSAGE | Un message a un destinataire |
| A18 | RÉPONDRE_À | MESSAGE (réponse) | (0,1) | (0,n) | MESSAGE (origine) | Association réflexive : un message répond à 0 ou 1 message ; un message reçoit 0 à n réponses |
| A19 | NOTIFIER | UTILISATEUR | (0,n) | (1,1) | NOTIFICATION | Une notification a un destinataire |
| A20 | CONTENIR | ALBUM | (0,n) | (1,1) | PHOTO | Une photo appartient à un album |
| A21 | CRÉER_ALBUM | UTILISATEUR | (0,n) | (1,1) | ALBUM | Un album a un créateur |
| A22 | PUBLIER_PHOTO | UTILISATEUR | (0,n) | (1,1) | PHOTO | Une photo a un auteur |
| A23 | **APPARAÎTRE** | PHOTO | (0,n) | (0,n) | ENFANT | Une photo montre 0 à n enfants ; un enfant figure sur 0 à n photos → **table associative** `photo_enfants` |
| A24 | AUTORISER | ENFANT | (0,1) | (1,1) | CONSENTEMENT_PHOTO | Un enfant a au plus un consentement |
| A25 | DONNER | UTILISATEUR | (0,n) | (1,1) | CONSENTEMENT_PHOTO | Le consentement est donné par un parent |
| A26 | RÉDIGER_ACTUALITÉ | UTILISATEUR | (0,n) | (1,1) | ACTUALITÉ | |
| A27 | RÉDIGER_MENU | UTILISATEUR | (0,n) | (1,1) | MENU | |
| A28 | MODIFIER_PAGE | UTILISATEUR | (0,n) | (0,1) | PAGE_CMS | Dernier modificateur, facultatif |
| A29 | MODIFIER_PARAMÈTRE | UTILISATEUR | (0,n) | (0,1) | PARAMÈTRE | Dernier super admin à l'avoir changé |
| A30 | SÉCURISER | UTILISATEUR | (0,1) | (1,1) | ÉTAT_DOUBLE_AUTHENTIFICATION | Au plus un état 2FA par compte (identifiant relatif) |
| A31 | FAIRE_CONFIANCE | UTILISATEUR | (0,n) | (1,1) | APPAREIL_CONFIANCE | Un compte peut avoir plusieurs navigateurs de confiance |

Les entités **MEMBRE_ÉQUIPE**, **DOCUMENT_PUBLIC**, **FERMETURE** et **PARTENAIRE** ne
participent à aucune association : ce sont des contenus éditoriaux autonomes. Les membres
de l'équipe affichés sur le site ne sont pas des comptes `users`.

**Choix de modélisation.** SUIVI_QUOTIDIEN et ÉMARGEMENT pourraient être vus comme des
associations porteuses entre ENFANT et une entité JOUR. Ils sont représentés ici comme des
entités, conformément à l'implémentation : clé technique `id`, avec une contrainte d'unicité
`(enfant, date)` qui traduit la règle « un par jour ».

---

## 3. Règles de gestion

Chaque règle indique **où elle est garantie** : dans la base (contrainte SQL) ou dans le
code (contrôle applicatif).

| Code | Règle de gestion | Garantie |
|---|---|---|
| RG01 | Un compte a une adresse email unique. | Base : `UNIQUE users.email` |
| RG02 | Un compte a un seul rôle : parent, admin ou super_admin (par défaut : parent). | Base : `ENUM` + `DEFAULT 'parent'` |
| RG03 | Un compte peut être relié à un compte Google ; dans ce cas, le mot de passe local est facultatif. | Base : `UNIQUE google_id`, `password NULL` (migration 001) |
| RG04 | Un enfant est rattaché à un et un seul compte parent. | Base : `enfants.user_id NOT NULL` + FK |
| RG05 | Un parent n'accède qu'aux données de ses propres enfants. | Code : filtre `user_id: req.user.id` (ex. `enfantController.js`, lignes 16-18 et 45-47) |
| RG06 | Une demande d'inscription concerne un enfant du parent connecté. | Code : `inscriptionController.creer`, ligne 111 |
| RG07 | Un enfant ne peut avoir qu'une demande active (en attente, en cours, incomplète, en liste d'attente ou acceptée). Seul un refus permet d'en déposer une nouvelle. | Code : `STATUTS_ACTIFS`, `inscriptionController.js`, lignes 69 et 123-129 |
| RG08 | Une demande d'inscription exige 6 pièces justificatives, dont le livret de famille. | Code : `NB_PIECES_OBLIGATOIRES = 6`, ligne 60 |
| RG09 | La date de début souhaitée ne peut pas précéder la naissance de l'enfant. | Code : `inscriptionController.js`, lignes 116-120 |
| RG10 | Supprimer une demande supprime ses pièces justificatives. | Base : `ON DELETE CASCADE` |
| RG11 | Une absence a une date de fin postérieure ou égale à sa date de début et un motif parmi 4 valeurs. | Code (création) : `absence.routes.js`, lignes 13-20 ; Base : `ENUM motif` |
| RG12 | Un enfant a au plus un suivi quotidien par jour. | Base : `UNIQUE (enfant_id, date_suivi)` |
| RG13 | Un enfant a au plus un émargement (arrivée / départ) par jour. | Base : `UNIQUE (enfant_id, date_presence)` |
| RG14 | Un enfant a au plus un consentement photo ; la date et l'adresse IP sont conservées comme preuve. | Base : `UNIQUE consentements_photo.enfant_id` |
| RG15 | Une photo sur laquelle figure un enfant sans consentement est servie floutée aux parents, et l'original ne leur est jamais transmis. | Code : `galerieController.getAlbum`, lignes 106-128 |
| RG16 | Un album masqué aux parents est traité comme inexistant pour eux. | Code : `galerieController.js`, ligne 108 |
| RG17 | Un seul menu est publié par semaine. | Base : `UNIQUE menus.semaine_debut` |
| RG18 | Un compte a au plus un code de connexion en cours ; seule son empreinte est stockée. Au bout de 5 codes faux, le compte est bloqué 15 minutes. | Base : PK `deux_facteurs.user_id` ; Code : `deuxFacteursController.verifier` |
| RG19 | Un appareil de confiance dispense du code email pendant 30 jours (parent) ou 24 heures (équipe). | Code : `appareilsConfiance.service.js`, ligne 25 ; Base : `UNIQUE cle_empreinte` |
| RG20 | Un parent sans enfant accepté peut supprimer son compte immédiatement, avec toutes ses données et ses fichiers. Sinon, sa demande est enregistrée et traitée par la crèche. | Code : `userController.supprimerMonCompte` ; Base : `users.suppression_demandee_le` + cascades |
| RG21 | Un compte parent non confirmé et inactif est supprimé 24 heures après sa création. | Code : `nettoyage.service.js`, lignes 21-30 |
| RG22 | La suppression d'un membre de l'équipe qui a validé une absence ou traité une inscription ne supprime pas cette absence ni cette inscription. | Base : `ON DELETE SET NULL` sur `valide_par` et `traite_par` |
| RG23 | Une réponse à un message reste lisible si le message d'origine est supprimé. | Base : `messages.parent_id ON DELETE SET NULL` |
| RG24 | Un réglage du site est identifié par un nom unique ; les deux interrupteurs démarrent fermés (`'0'`). | Base : PK `parametres.cle` + `INSERT IGNORE` (migration 005) |
| RG25 | Une fermeture d'un seul jour a une date de fin égale à sa date de début. | Code : `fermetureController.js`, lignes 41 et 55 |

---

## 4. Version simplifiée (cœur métier)

Cette vue se limite aux **utilisateurs, enfants, inscriptions, absences, suivi quotidien et
galerie**, c'est-à-dire au cœur des échanges entre la crèche et les familles.

Notation : rectangles = entités (identifiant souligné), losanges = associations.

```mermaid
flowchart LR
  U["UTILISATEUR<br/><u>id_utilisateur</u><br/>email · role<br/>prenom · nom"]
  E["ENFANT<br/><u>id_enfant</u><br/>prenom · nom<br/>date_naissance · allergies"]
  I["INSCRIPTION<br/><u>id_inscription</u><br/>statut · date_debut_souhaitee"]
  A["ABSENCE<br/><u>id_absence</u><br/>date_debut · date_fin · motif"]
  S["SUIVI_QUOTIDIEN<br/><u>id_suivi</u><br/>date_suivi · repas · siestes"]
  P["PHOTO<br/><u>id_photo</u><br/>chemin_web · chemin_miniature"]
  AL["ALBUM<br/><u>id_album</u><br/>titre · visible_parents"]
  C["CONSENTEMENT_PHOTO<br/><u>id_consentement</u><br/>consenti · date · ip"]

  POS{POSSÉDER}
  DEP{DÉPOSER}
  TRA{TRAITER}
  CON{CONCERNER}
  DEC{DÉCLARER}
  ABS{ÊTRE_ABSENT}
  RED{RÉDIGER_SUIVI}
  SUI{SUIVRE}
  APP{APPARAÎTRE}
  CTN{CONTENIR}
  AUT{AUTORISER}

  U ---|"0,n"| POS ---|"1,1"| E
  U ---|"0,n"| DEP ---|"1,1"| I
  U ---|"0,n"| TRA ---|"0,1"| I
  E ---|"0,n"| CON ---|"1,1"| I
  U ---|"0,n"| DEC ---|"1,1"| A
  E ---|"0,n"| ABS ---|"1,1"| A
  U ---|"0,n"| RED ---|"1,1"| S
  E ---|"0,n"| SUI ---|"1,1"| S
  P ---|"0,n"| APP ---|"0,n"| E
  AL ---|"0,n"| CTN ---|"1,1"| P
  E ---|"0,1"| AUT ---|"1,1"| C
```

Dans ce diagramme, la cardinalité est écrite **sur le trait qui part de l'entité** : par
exemple `U ---|"0,n"| POSSÉDER` signifie qu'un utilisateur possède de 0 à n enfants.

**À retenir pour le jury :**
- L'association **APPARAÎTRE** (0,n)–(0,n) est la seule association N–N du modèle. Elle
  devient la table associative `photo_enfants`.
- Le lien **ENFANT → CONSENTEMENT_PHOTO** (0,1)–(1,1) est utilisé à l'affichage de chaque
  photo : il décide si elle est floutée.
- L'**UTILISATEUR** intervient selon son rôle : il dépose (parent), traite ou rédige
  (équipe). C'est la même entité, avec des associations différentes.

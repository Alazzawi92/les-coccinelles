# MLD — Modèle logique de données (relationnel)

**Projet :** Les Coccinelles · **Commit analysé :** `e67fb63` · **Date de l'analyse :** 26/11/2026

> **Statut du document.** Ce MLD a été **reconstitué à partir du schéma physique réel** (base
> Docker MySQL 8.0.46, 24 tables). Il documente l'architecture actuelle. Les types ne sont
> pas indiqués ici : ils figurent dans `MPD.sql` et dans le dictionnaire des données
> (`DP-06-BASE-DE-DONNEES.md`, § 7).

## Notation

```
NOM_TABLE ( clé_primaire, attribut, #clé_étrangère, … )
```

- **Clé primaire** en gras (et soulignée dans un rendu Merise classique).
- `#colonne` = **clé étrangère**, suivie de `→ table_référencée` et de la règle
  `ON DELETE` (CASCADE / SET NULL).
- `?` après un attribut = valeur facultative (`NULL` autorisé). Sans `?`, la colonne est
  `NOT NULL` dans la base, ou elle a une valeur par défaut.
- `U(…)` = contrainte d'unicité.

## Passage MCD → MLD : règles appliquées

1. Chaque **entité** devient une table, et son identifiant devient la clé primaire.
2. Une association **(0,n)–(1,1)** devient une clé étrangère `NOT NULL` du côté (1,1).
3. Une association **(0,n)–(0,1)** devient une clé étrangère **nullable** du côté (0,1).
   Exemples : `traite_par`, `valide_par`, `modifie_par`, `documents.enfant_id`.
4. L'association **(0,n)–(0,n) APPARAÎTRE** devient la **table associative**
   `photo_enfants`, dont la clé primaire composite est formée des deux clés étrangères.
5. L'association **(0,1)–(1,1) AUTORISER** devient une clé étrangère `enfant_id`
   **unique** dans `consentements_photo`.
6. L'association **(0,1)–(1,1) SÉCURISER** devient `deux_facteurs`, dont la **clé
   primaire est aussi la clé étrangère** `user_id` (identifiant relatif).
7. L'association réflexive **RÉPONDRE_À** devient `messages.parent_id → messages.id`.

---

## 1. Utilisateurs et authentification

**users** ( **id**, email, password?, google_id?, role, prenom, nom, telephone?, adresse?,
avatar?, actif, suppression_demandee_le?, email_verifie, token_reset?, token_expire?,
refresh_token?, created_at, updated_at )
- U(email) · U(google_id)

**deux_facteurs** ( **#user_id** → users [CASCADE], code_empreinte?, expire_le?, envoye_le?,
tentatives, bloque_jusqu?, created_at, updated_at )
- Clé primaire = clé étrangère (relation 1–0..1)

**appareils_confiance** ( **id**, #user_id → users [CASCADE], cle_empreinte, expire_le,
created_at )
- U(cle_empreinte)

## 2. Enfants et inscriptions

**enfants** ( **id**, #user_id → users [CASCADE], prenom, nom, date_naissance, sexe,
groupe?, allergies?, medicaments?, medecin_nom?, medecin_tel?, photo?, actif,
jours_presence?, created_at, updated_at )

**inscriptions** ( **id**, #enfant_id → enfants [CASCADE], #user_id → users [CASCADE],
statut, date_debut_souhaitee?, jours_souhaites?, temps_accueil?, commentaire_parent?,
preinscription?, commentaire_admin?, #traite_par? → users [SET NULL], date_traitement?,
created_at, updated_at )

**inscription_documents** ( **id**, #inscription_id → inscriptions [CASCADE], label?,
fichier_path?, fichier_nom?, created_at )

## 3. Suivi quotidien, absences et présences

**suivi_quotidien** ( **id**, #enfant_id → enfants [CASCADE], date_suivi, repas_matin,
repas_midi, repas_gouter, repas_note?, sieste_debut?, sieste_fin?, sieste_note?, siestes?,
activites?, humeur?, biberon_nb, biberon_ml?, biberons?, selles, selles_nb,
selles_details?, temperature?, note_generale?, #redige_par → users [CASCADE],
created_at, updated_at )
- U(enfant_id, date_suivi) — **contrainte d'unicité composite**

**absences** ( **id**, #enfant_id → enfants [CASCADE], #user_id → users [CASCADE],
date_debut, date_fin, motif, description?, justificatif?, statut,
#valide_par? → users [SET NULL], date_validation?, created_at, updated_at )

**emargements** ( **id**, #enfant_id → enfants [CASCADE], date_presence, heure_arrivee?,
heure_depart?, #signe_par → users [CASCADE], note?, created_at, updated_at )
- U(enfant_id, date_presence) — **contrainte d'unicité composite**

## 4. Documents et justificatifs

**documents** ( **id**, #user_id → users [CASCADE], #enfant_id? → enfants [SET NULL],
#inscription_id? → inscriptions [SET NULL], nom_fichier, chemin_fichier, type_mime,
taille, categorie, description?, visible_parent, created_at )

(Les pièces d'inscription sont dans `inscription_documents`, § 2 ; le justificatif d'une
absence est la colonne `absences.justificatif`, § 3.)

## 5. Messagerie et notifications

**messages** ( **id**, #expediteur_id → users [CASCADE], #destinataire_id → users [CASCADE],
sujet, contenu, lu, date_lecture?, #parent_id? → messages [SET NULL], created_at,
piece_jointe?, piece_jointe_nom? )
- Clé étrangère **réflexive** : `parent_id → messages.id`

**notifications** ( **id**, #user_id → users [CASCADE], titre, message, type, code?,
params?, lue, lien?, created_at )

## 6. Galerie et consentement parental

**galerie_albums** ( **id**, titre, description?, couverture?, visible_parents,
visible_public, #cree_par → users [CASCADE], created_at, updated_at )

**galerie_photos** ( **id**, #album_id → galerie_albums [CASCADE], chemin_original,
chemin_web, chemin_miniature, legende?, #cree_par → users [CASCADE], created_at )

**photo_enfants** ( **#photo_id → galerie_photos [CASCADE], #enfant_id → enfants [CASCADE]** )
- **Table associative**, **clé primaire composite** (photo_id, enfant_id)

**consentements_photo** ( **id**, #enfant_id → enfants [CASCADE], #user_id → users [CASCADE],
consenti, date_consentement?, ip_adresse?, created_at, updated_at )
- U(enfant_id) — au plus un consentement par enfant

## 7. Contenus du site public

**actualites** ( **id**, titre, contenu, extrait?, image?, publie, date_publication?,
#auteur_id → users [CASCADE], created_at, updated_at )

**menus** ( **id**, semaine_debut, lundi_midi?, lundi_gouter?, mardi_midi?, mardi_gouter?,
mercredi_midi?, mercredi_gouter?, jeudi_midi?, jeudi_gouter?, vendredi_midi?,
vendredi_gouter?, lundi_allergenes?, mardi_allergenes?, mercredi_allergenes?,
jeudi_allergenes?, vendredi_allergenes?, publie, #redige_par → users [CASCADE],
created_at, updated_at )
- U(semaine_debut)

**cms_pages** ( **id**, slug, titre, contenu?, meta_description?, publie,
#modifie_par? → users [SET NULL], created_at, updated_at )
- U(slug)

**equipe_membres** ( **id**, prenom, nom, titre, photo?, ordre, actif, created_at, updated_at )

**documents_publics** ( **id**, titre, description?, fichier, nom_original?, taille?,
ordre, created_at, updated_at )

**fermetures** ( **id**, date_debut, date_fin, motif, created_at, updated_at )

**partenaires** ( **id**, nom, categorie?, logo?, lien?, ordre, created_at, updated_at )

## 8. Paramètres de l'application

**parametres** ( **cle**, valeur, #modifie_par? → users [SET NULL], updated_at )
- Clé primaire **naturelle** (nom du réglage)

---

## Synthèse

| Élément | Nombre | Détail |
|---|---|---|
| Relations (tables) | 24 | |
| Tables associatives | 1 | `photo_enfants` (N–N PHOTO ↔ ENFANT) |
| Clés primaires composites | 1 | `photo_enfants (photo_id, enfant_id)` |
| Clés primaires qui sont aussi des clés étrangères | 1 | `deux_facteurs.user_id` |
| Clés primaires naturelles | 1 | `parametres.cle` |
| Clés étrangères | 32 | 25 CASCADE, 7 SET NULL |
| Clés étrangères réflexives | 1 | `messages.parent_id` |
| Contraintes d'unicité composites | 2 | `suivi_quotidien (enfant_id, date_suivi)`, `emargements (enfant_id, date_presence)` |
| Contraintes d'unicité simples | 6 | `users.email`, `users.google_id`, `cms_pages.slug`, `consentements_photo.enfant_id`, `menus.semaine_debut`, `appareils_confiance.cle_empreinte` |
| Tables sans clé étrangère | 4 | `equipe_membres`, `documents_publics`, `fermetures`, `partenaires` |

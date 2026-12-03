# Preuves techniques — Campagne de tests DP-07

**Commit testé :** `e67fb63` · **Date :** 26/11/2026 · **Environnement :** local isolé (voir `RESULTATS-TESTS.md`, § 2)

> Toutes les preuves ci-dessous proviennent de **cette campagne** ou de fichiers existants du
> dépôt. Les jetons JWT, les signatures de liens, les empreintes, les clés d'appareil et le mot
> de passe fictif sont **masqués**. Les seules données personnelles visibles sont **fictives**
> (`ParentA Fictif`, `@test.invalid`).

## 1. Inventaire des preuves

| Preuve | Emplacement | Nature |
|---|---|---|
| Journal structuré des 71 vérifications (commande, attendu, obtenu, HTTP, date, extrait) | `journaux/resultats.json` | Généré par les scripts, masqué |
| Journal de l'API de test (format morgan : méthode, route, code, durée) | `journaux/api-test-extrait.log` (270 lignes) | Sortie `docker logs dp07-api`, masquée |
| Sortie de la compilation React | `journaux/build-production.log` | Sortie de `npm run build` |
| Synthèse des emails captés par Mailpit | `journaux/mailpit-synthese.txt` | 18 emails, tous vers `@test.invalid` |
| Audits des dépendances | `journaux/npm-audit-backend.json`, `journaux/npm-audit-frontend-web.json` | Sortie de `npm audit --json` |
| 14 captures d'écran réelles | `captures/` | Chrome sans interface, build de production local |
| Scripts de test (réexécutables) | `scripts/` | Node.js 24, sans dépendance à installer |

## 2. Compilation de production (T-FE-01)

```
> les-coccinelles-frontend@1.3.0 build
> cross-env NODE_OPTIONS=--no-deprecation INLINE_RUNTIME_CHUNK=false react-scripts build

Creating an optimized production build...
Browserslist: browsers data (caniuse-lite) is 6 months old. Please run:
  npx update-browserslist-db@latest
Compiled successfully.

File sizes after gzip:

  287.03 kB  build\static\js\main.1c5ed416.js
  127.8 kB   build\static\js\795.74d19514.chunk.js
  46.31 kB   build\static\js\52.6cc6a9ba.chunk.js
  43.29 kB   build\static\js\239.20368178.chunk.js
  35.67 kB   build\static\css\main.f7332c61.css
  11.7 kB    build\static\js\82.82bcf5cf.chunk.js

real	0m23.202s
```
Code de sortie : **0**. Le build est écrit dans le scratchpad (`BUILD_PATH`), et non dans
`frontend-web/build`. `service-worker.js` (27 796 octets) et `manifest.json` sont bien
générés.

## 3. Réponses JSON anonymisées

**Connexion, étape 1 (T-AUTH-01)** — pas encore de session, seulement un jeton d'étape :
```json
{"success":true,"message":"Code de vérification requis","data":{"jeton_2fa":"<JWT masqué>","email_masque":"p***@test.invalid","email_envoye":true,"confiance_heures":720}}
```
**Code 2FA valide (T-AUTH-05)** — aucun champ `password` ni `refresh_token` dans `user` :
```json
{"success":true,"message":"Connexion réussie","data":{"accessToken":"<JWT masqué>","refreshToken":"<JWT masqué>","user":{"id":3,"email":"parent.a@test.invalid","prenom":"ParentA","nom":"Fictif","role":"parent","avatar":null,"email_verifie":true}}}
```
**Blocage 2FA (T-AUTH-07)** — HTTP 429 :
```json
{"success":false,"message":"Trop de codes incorrects. Réessayez dans 15 minutes."}
```
**Fichier privé sans signature (T-SEC-04)** — HTTP 403 :
```json
{"success":false,"message":"Lien de fichier invalide ou expiré"}
```
**Photo sans consentement (T-SEC-05)** — extrait de la réponse de l'album et du téléchargement :
```json
{"avant":{"floue":true,"chemin_web":"/images/photo-floue.jpg"},"telechargement_avant":{"success":false,"message":"Téléchargement non autorisé : consentement RGPD requis"}}
```
**Suppression de compte (T-MET-10)** — HTTP 200 :
```json
{"success":true,"message":"Votre compte et vos données ont été supprimés","data":{"statut":"supprime"}}
```
**Anomalie AN-04 (T-SEC-01)** — un parent écrit à un autre parent, HTTP **201** :
```json
{"success":true,"message":"Message envoyé","data":{"lu":false,"id":2,"expediteur_id":3,"destinataire_id":"4","sujet":"Test","contenu":"Parent vers parent","parent_id":null}}
```
**Anomalie AN-06 (T-SEC-06)** — statut inconnu, HTTP **500** :
```json
{"success":false,"message":"Erreur lors du changement de statut"}
```

## 4. Codes HTTP observés par famille de tests

| Test | Séquence de codes réellement obtenue |
|---|---|
| T-AUTH-07 (5 codes faux) | `401, 401, 401, 401, 429` |
| T-BD-09 (10 codes faux simultanés) | `401 × 4`, `429 × 6` |
| T-AUTH-08 (compteur conservé) | `401, 401, 429 (renvoi trop tôt), 200 (renvoi à +61 s), 401, 401, 429` |
| T-AUTH-10 (révocation) | `200 (refresh), 200 (logout), 403 (refresh après logout)` |
| T-SEC-02 (parent → routes équipe) | `403 × 6` |
| T-SEC-03 (admin → routes super admin) | `403 × 6` |
| T-SEC-04 (fichiers) | `200 (signé), 403, 403, 403, 403, 403` |
| T-SEC-07 (anti-force brute) | `401 × 10`, puis `429, 429` |
| T-MET-01 (création de compte) | `201, 200, 403, 200, 200` |
| T-MET-11 (espace parents) | `200, 403, 403, 403, 200, 200, 200, 400` |

Extrait du journal de l'API (`journaux/api-test-extrait.log`) :
```
✅ Serveur email connecté
✅ Base de données connectée
🚀 Serveur démarré sur http://localhost:3001
POST /api/auth/login 200 400.135 ms - 296
POST /api/auth/2fa/verifier 200 21.904 ms - 520
POST /api/auth/2fa/verifier 400 11.568 ms - 74
POST /api/auth/login 401 318.273 ms - 61
GET /api/users/me 200 7.668 ms - 384
GET /api/users/me 401 0.818 ms - 63
GET /api/users/me 403 1.467 ms - 55
```
La ligne « Serveur email connecté » désigne **Mailpit**, le serveur SMTP de test.

## 5. Résultats des tests SQL (base jetable `dp07_test`)

```
-- T-BD-01 (UNIQUE)
ERROR 1062 (23000) at line 1: Duplicate entry 'super@test.invalid' for key 'users.email'
ERROR 1062 (23000) at line 1: Duplicate entry '1' for key 'consentements_photo.enfant_id'
ERROR 1062 (23000) at line 1: Duplicate entry '1-2027-01-04' for key 'suivi_quotidien.unique_suivi'

-- T-BD-02 (clé étrangère)
ERROR 1452 (23000) at line 1: Cannot add or update a child row: a foreign key constraint fails
(`dp07_test`.`enfants`, CONSTRAINT `enfants_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE)

-- T-BD-03 (transaction) : COUNT dans la transaction, puis après ROLLBACK
0
1
1

-- T-BD-04 (installation sur base neuve)
ERROR 1064 (42000) at line 271: You have an error in your SQL syntax; ... near
'code           VARCHAR(60),
  params         JSON, ' at line 7
→ 11 tables créées sur 24

-- T-BD-06 (modèles ↔ tables)
modeles 24 | attributs 249 | tables sans modele : aucune
AUCUN ECART
```

## 6. Captures d'écran réelles (`captures/`)

Elles ont été produites par Chrome sans interface, piloté par le protocole DevTools, sur le
**build de production local** relié à l'**API de test**. Ce ne sont **pas** des captures du
site en ligne.

| Fichier | Test | Contenu |
|---|---|---|
| `responsive-accueil-mobile-375px.png`, `-tablette-768px.png`, `-ordinateur-1440px.png` | T-FE-03 | Accueil sur 3 tailles d'écran |
| `responsive-presentation-*.png` (×3), `responsive-connexion-*.png` (×3) | T-FE-03 | Présentation et connexion sur 3 tailles |
| `langue-anglais-accueil.png` | T-FE-04 | Accueil en anglais |
| `theme-sombre-accueil.png` | T-FE-05 | Thème sombre |
| `formulaire-creer-compte-erreurs.png` | T-FE-02 | 4 messages de validation, aucun appel à l'API |
| `hors-ligne-horaires.png` | T-PWA-03 | Page servie hors ligne, avec le bandeau « Vous êtes hors ligne » |
| `espace-parent-fictif-profil.png` | T-PWA-04 | Espace parents d'un compte fictif (`ParentA Fictif`) |

## 7. Extraits pertinents des correctifs

**Correctif historique AN-09 — compteur 2FA** (`c4cd879`, 12/11/2026),
`backend/src/services/deuxFacteurs.service.js` :
```diff
-  await DeuxFacteurs.upsert({
-    user_id:        userId,
-    code_empreinte: empreinteCode(userId, code),
-    ...
-    tentatives:     0,
-    bloque_jusqu:   null
-  });
+  const ligne = await DeuxFacteurs.findByPk(userId);
+  if (ligne) {
+    await ligne.update(nouveauCode);                            // Compteur conservé
+  } else {
+    await DeuxFacteurs.create({ user_id: userId, ...nouveauCode }); // Première connexion : compteur à 0
+  }
```
Non-régression : T-AUTH-08 **OK**.

**Correctif historique AN-10 — liste blanche enfant** (`e67fb63`),
`backend/src/controllers/enfantController.js`, lignes 9-11 :
```javascript
const CHAMPS_MODIFIABLES = ['prenom', 'nom', 'date_naissance', 'sexe', 'allergies', 'medicaments', 'medecin_nom', 'medecin_tel'];
const champsAutorises = (corps) =>
  Object.fromEntries(CHAMPS_MODIFIABLES.filter(c => corps[c] !== undefined).map(c => [c, corps[c]]));
```

**Correctif post-ZAP — CORS** (`dfe9245`, 13/10/2026), `backend/server.js`, lignes 150-155 :
```javascript
app.use((err, req, res, next) => {
  if (err.message === 'Origine non autorisée par CORS') {
    return res.status(403).json({ success: false, message: 'Origine non autorisée' });
  }
  next(err);
});
```
Non-régression : T-SEC-10 **OK** (403 JSON).

## 8. Fichiers et lignes cités par les anomalies

| Anomalie | Fichier : lignes |
|---|---|
| AN-01 | `database/schema.sql` : 276-279 |
| AN-02 | `database/schema.sql` : 139, 157, 236, 264, 306, 321 ; `backend/src/controllers/userController.js` : 217 |
| AN-03 | `backend/src/controllers/inscriptionController.js` : 141-157, 172-177 |
| AN-04 | `backend/src/controllers/messageController.js` : 28-53 |
| AN-05 | `backend/src/routes/absence.routes.js` : 45 |
| AN-06 | `backend/src/routes/inscription.routes.js` : 42 |
| AN-11 | `backend/src/middlewares/auth.middleware.js` : 44-49 ; `frontend-web/src/services/api.js` : 68 |

## 9. Reproduire la campagne

Prérequis : Docker Desktop, Node.js ≥ 20, Google Chrome, l'image `code-backend` (déjà
construite par `docker compose`). Les commandes sont à lancer dans Git Bash, depuis un dossier
de travail **hors du dépôt** (noté `$W`) contenant une copie de `scripts/`.

```bash
# 1. Infrastructure jetable (aucun volume nommé, données MySQL en mémoire)
docker network create dp07-net
docker run -d --rm --name dp07-mysql --network dp07-net --tmpfs /var/lib/mysql:rw \
  -e MYSQL_ROOT_PASSWORD=<choisir> -e MYSQL_DATABASE=dp07_test \
  -e MYSQL_USER=dp07 -e MYSQL_PASSWORD=<choisir> mysql:8.0
docker run -d --rm --name dp07-mail --network dp07-net -p 127.0.0.1:18025:8025 \
  axllent/mailpit --smtp-auth-accept-any --smtp-auth-allow-insecure

# 2. Structure de la base (schema.sql échoue : AN-01) + espace parents ouvert
sed 's/coccinelles_db/dp07_test/g' coccinelles-docs/DP-06-BASE-DE-DONNEES/MPD.sql > $W/schema-test.sql
echo "INSERT INTO parametres (cle,valeur) VALUES ('espace_parents_ouvert','1'),('creation_comptes_ouverte','1');" >> $W/schema-test.sql
docker exec -i -e MYSQL_PWD=<root> dp07-mysql mysql -uroot < $W/schema-test.sql

# 3. API du commit, code en lecture seule, .env masqué par un fichier vide, secrets aléatoires
: > $W/vide.env; mkdir -p $W/uploads $W/stockage
MSYS_NO_PATHCONV=1 docker run -d --rm --name dp07-api --network dp07-net -p 127.0.0.1:3101:3001 \
  -v "$PWD/backend:/app:ro" -v /app/node_modules -v "$W/uploads:/app/uploads" \
  -v "$W/stockage:/app/stockage" -v "$W/vide.env:/app/.env:ro" -w /app \
  -e NODE_ENV=development -e FRONTEND_URL=http://localhost:3105 -e DB_HOST=dp07-mysql \
  -e DB_NAME=dp07_test -e DB_USER=dp07 -e DB_PASSWORD=<choisir> \
  -e JWT_SECRET=$(openssl rand -hex 48) -e JWT_REFRESH_SECRET=$(openssl rand -hex 48) \
  -e MAIL_HOST=dp07-mail -e MAIL_PORT=1025 -e MAIL_USER=test -e MAIL_PASS=test \
  -e MAIL_FROM=noreply@test.invalid -e TURNSTILE_SECRET_KEY= -e GOOGLE_CLIENT_ID= \
  code-backend node server.js

# 4. Comptes fictifs : écrire un mot de passe fictif dans $W/mdp.txt, le hacher dans le
#    conteneur, puis insérer les comptes id 1 à 8 (super@, admin@, parent.a@ … admin2@,
#    parent.c@, parent.d@, parent.e@test.invalid)
docker exec -e P="$(cat $W/mdp.txt)" dp07-api node -e "console.log(require('bcryptjs').hashSync(process.env.P,12))"

# 5. Phases (redémarrer l'API entre deux phases remet la limitation de débit à zéro)
node phase1-auth.mjs;        docker restart dp07-api
node phase1b-compteur.mjs;   docker restart dp07-api
node phase2-metier.mjs && node phase2b-bd.mjs;  docker restart dp07-api
node phase3-compte.mjs;      docker restart dp07-api
node phase4-limite.mjs;      docker restart dp07-api
node phase5-entetes.mjs
# Frontend : build vers $W/build, serveur statique, puis tests navigateur
(cd frontend-web && BUILD_PATH=$W/build REACT_APP_API_URL=http://localhost:3101/api npm run build)
node serveur-statique.mjs &  ;  docker restart dp07-api ;  node phase6-navigateur.mjs
node generer.mjs             # Régénère PLAN-DE-TESTS.md, RESULTATS-TESTS.md, journaux/

# 6. Nettoyage
docker stop dp07-api dp07-mail dp07-mysql && docker network rm dp07-net
```

Les scripts lisent le mot de passe fictif depuis `mdp.txt`. Ce fichier n'est **pas** fourni.

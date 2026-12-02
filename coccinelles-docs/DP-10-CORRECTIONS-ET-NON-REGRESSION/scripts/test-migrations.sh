#!/bin/bash
# Mise à niveau d'une base EXISTANTE (état « après 010 ») avec migrer.js : MySQL 8.0 et MariaDB 11.4
# Conteneurs jetables, réseau dédié, aucune base réelle.
W=<dossier-de-test>
DEPOT=/d/projets/lescoccinelles/code
J=$W/journaux; mkdir -p $J
IMAGE=${IMAGE:-code-backend}
docker network inspect dp10-mig >/dev/null 2>&1 || docker network create dp10-mig >/dev/null

# Base « avant 011 » pour MariaDB : schéma du commit e67fb63 avec la seule réparation AN-01
git -C $DEPOT show e67fb63:database/schema.alwaysdata.sql | node -e "
let s=require('fs').readFileSync(0,'utf8');
s=s.replace(/  code           VARCHAR\(60\),[^\n]*\n  params         JSON,[^\n]*\n/, '').replace(\") DEFAULT 'info',\", \") DEFAULT 'info',\n  code VARCHAR(60),\n  params JSON,\");
process.stdout.write(s)" > $W/avant-011-mariadb.sql
sed 's/coccinelles_db/coccinelles_db/' $DEPOT/coccinelles-docs/DP-06-BASE-DE-DONNEES/MPD.sql > $W/avant-011-mysql.sql

cli() { docker exec -i -e MYSQL_PWD=r $1 sh -c 'if command -v mysql >/dev/null; then mysql -uroot "$@"; else mariadb -uroot "$@"; fi' -- "${@:2}" 2>&1 | grep -v Warning; }
migrer() { # conteneur-bd args...
  MSYS_NO_PATHCONV=1 docker run --rm --network dp10-mig -v "$DEPOT/backend:/app:ro" -v /app/node_modules -v "$DEPOT/database/migrations:/migrations:ro" \
    -v "$W/vide.env:/app/.env:ro" -w /app -e MIGRATIONS_DIR=/migrations -e DB_HOST=$1 -e DB_NAME=coccinelles_db -e DB_USER=root -e DB_PASSWORD=r \
    $IMAGE node scripts/migrer.js "${@:2}" 2>&1
}

for moteur in "mysql:8.0" "mariadb:11.4"; do
  n=dp10-mig-$(echo $moteur | tr ':.' '--'); log=$J/sql-migration-$(echo $moteur | tr ':.' '--').log
  docker rm -f $n >/dev/null 2>&1
  docker run -d --rm --name $n --network dp10-mig --tmpfs /var/lib/mysql:rw -e MYSQL_ROOT_PASSWORD=r -e MARIADB_ROOT_PASSWORD=r $moteur >/dev/null
  for i in $(seq 1 90); do docker exec -e MYSQL_PWD=r $n sh -c 'if command -v mysql >/dev/null; then mysql -h127.0.0.1 -uroot -e "SELECT 1"; else mariadb -h127.0.0.1 -uroot -e "SELECT 1"; fi' >/dev/null 2>&1 && break; sleep 2; done
  {
    echo "### $moteur — $(cli $n -N -e 'SELECT VERSION()')"
    if [ "$moteur" = "mysql:8.0" ]; then
      echo "## 0. Base existante = structure réelle de la base Docker (MPD.sql, collation utf8mb4_0900_ai_ci)"
      cli $n < $W/avant-011-mysql.sql
    else
      echo "## 0. Base existante = schéma AlwaysData du commit e67fb63 (réparé AN-01 seulement), base créée par l'hébergeur"
      cli $n -e "CREATE DATABASE coccinelles_db"
      cli $n coccinelles_db < $W/avant-011-mariadb.sql
    fi
    echo "Collations avant : $(cli $n -N -e "SELECT GROUP_CONCAT(DISTINCT TABLE_COLLATION) FROM information_schema.TABLES WHERE TABLE_SCHEMA='coccinelles_db'")"
    echo "## 1. Données fictives : admin 5 auteur d'un suivi, d'un émargement, d'une actualité, d'un menu, d'un album + photo"
    cli $n coccinelles_db -e "
      INSERT INTO users (id,email,role,prenom,nom) VALUES (1,'super@test.invalid','super_admin','S','F'),(3,'parent@test.invalid','parent','P','F'),(5,'admin2@test.invalid','admin','A','F');
      INSERT INTO enfants (id,user_id,prenom,nom,date_naissance,sexe) VALUES (1,3,'E','F','2026-01-15','F');
      INSERT INTO suivi_quotidien (enfant_id,date_suivi,redige_par) VALUES (1,'2027-01-04',5);
      INSERT INTO emargements (enfant_id,date_presence,heure_arrivee,signe_par) VALUES (1,'2027-01-04','08:30',5);
      INSERT INTO actualites (titre,contenu,auteur_id) VALUES ('T','C',5);
      INSERT INTO menus (semaine_debut,redige_par) VALUES ('2027-01-04',5);
      INSERT INTO galerie_albums (id,titre,cree_par) VALUES (1,'A',5);
      INSERT INTO galerie_photos (album_id,chemin_original,chemin_web,chemin_miniature,cree_par) VALUES (1,'o','w','m',5);
      INSERT INTO absences (enfant_id,user_id,date_debut,date_fin,motif) VALUES (1,3,'2027-03-10','2027-03-11','maladie');"
    echo "## 2. Contrôles préalables (doivent renvoyer 0)"
    cli $n coccinelles_db -N -e "SELECT 'absences incohérentes', COUNT(*) FROM absences WHERE date_fin < date_debut; SELECT 'fermetures incohérentes', COUNT(*) FROM fermetures WHERE date_fin < date_debut; SELECT 'emails en double', COUNT(*) FROM (SELECT LOWER(email) e FROM users GROUP BY e HAVING COUNT(*)>1) d;"
    echo "## 3. migrer.js sans --base (doit être refusé)"; migrer $n appliquer; echo "code retour : $?"
    echo "## 4. migrer.js etat (avant)"; migrer $n etat
    echo "## 5. migrer.js reference 010"; migrer $n reference 010 --base=coccinelles_db
    echo "## 6. migrer.js appliquer --simulation"; migrer $n appliquer --base=coccinelles_db --simulation
    echo "## 7. migrer.js appliquer"; migrer $n appliquer --base=coccinelles_db; echo "code retour : $?"
    echo "## 8. migrer.js etat (après)"; migrer $n etat
    echo "## 9. Relance (aucune migration ne doit être rejouée)"; migrer $n appliquer --base=coccinelles_db
    echo "## 10. Interruption simulée de 011 (statut remis à en_cours) puis reprise"
    cli $n coccinelles_db -e "UPDATE schema_migrations SET statut='en_cours', fin_le=NULL WHERE version='011_integrite_donnees_equipe.sql'"
    migrer $n appliquer --base=coccinelles_db
    echo "## 11. Interruption simulée d'une migration NON idempotente (004) : doit s'arrêter"
    cli $n coccinelles_db -e "UPDATE schema_migrations SET statut='en_cours' WHERE version='004_notifications_code.sql'"
    migrer $n appliquer --base=coccinelles_db; echo "code retour : $?"
    cli $n coccinelles_db -e "UPDATE schema_migrations SET statut='terminee' WHERE version='004_notifications_code.sql'"
    echo "## 12. Fichier d'une migration terminée modifié : doit s'arrêter"
    cli $n coccinelles_db -e "UPDATE schema_migrations SET empreinte=REPEAT('0',64) WHERE version='012_collation_unicode.sql'"
    migrer $n appliquer --base=coccinelles_db; echo "code retour : $?"
    echo "Collations après : $(cli $n -N -e "SELECT GROUP_CONCAT(DISTINCT TABLE_COLLATION) FROM information_schema.TABLES WHERE TABLE_SCHEMA='coccinelles_db'") ; base : $(cli $n -N -e "SELECT DEFAULT_COLLATION_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME='coccinelles_db'")"
    echo "## 13. Suppression du compte admin 5 (DELETE SQL direct) : données conservées ?"
    cli $n coccinelles_db -N -e "DELETE FROM users WHERE id=5;
      SELECT 'suivi', COUNT(*), MAX(redige_par IS NULL) FROM suivi_quotidien; SELECT 'emargement', COUNT(*), MAX(signe_par IS NULL) FROM emargements;
      SELECT 'actualite', COUNT(*), MAX(auteur_id IS NULL) FROM actualites; SELECT 'menu', COUNT(*), MAX(redige_par IS NULL) FROM menus;
      SELECT 'album', COUNT(*), MAX(cree_par IS NULL) FROM galerie_albums; SELECT 'photo', COUNT(*), MAX(cree_par IS NULL) FROM galerie_photos;"
    echo "## 14. CHECK actif après migration"
    cli $n coccinelles_db -e "UPDATE absences SET date_fin='2027-03-01' WHERE enfant_id=1"
    echo "## 15. Comparaison de structure : base migrée ↔ installation neuve (schema.sql)"
  } > $log 2>&1
  docker exec -e MYSQL_PWD=r $n sh -c 'if command -v mysql >/dev/null; then C=mysql; else C=mariadb; fi; $C -uroot -N -B -e "SELECT CONCAT_WS(\"|\",TABLE_NAME,COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=\"coccinelles_db\" AND TABLE_NAME<>\"schema_migrations\" ORDER BY TABLE_NAME, COLUMN_NAME; SELECT CONCAT_WS(\"|\",\"FK\",k.TABLE_NAME,k.COLUMN_NAME,k.REFERENCED_TABLE_NAME,r.DELETE_RULE) FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.TABLE_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME WHERE k.TABLE_SCHEMA=\"coccinelles_db\" ORDER BY 1; SELECT CONCAT_WS(\"|\",\"UNIQUE\",TABLE_NAME,GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX)) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=\"coccinelles_db\" AND NON_UNIQUE=0 AND TABLE_NAME<>\"schema_migrations\" GROUP BY TABLE_NAME, INDEX_NAME ORDER BY 1;"' 2>/dev/null > $J/structure-migree-$(echo $moteur | tr ':.' '--').txt
  { diff $J/structure-schema-$(echo $moteur | tr ':.' '--').txt $J/structure-migree-$(echo $moteur | tr ':.' '--').txt && echo "STRUCTURES IDENTIQUES (colonnes, types, NULL, FK + règles ON DELETE, index uniques)"; } >> $log
  docker stop $n >/dev/null
  echo "== $moteur"; cat $log
done
docker network rm dp10-mig >/dev/null

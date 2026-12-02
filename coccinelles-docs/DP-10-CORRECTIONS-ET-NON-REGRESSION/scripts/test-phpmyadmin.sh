#!/bin/bash
# Test des versions « phpMyAdmin » des migrations, base nommée comme en production,
# exécutées depuis information_schema (piège rencontré dans phpMyAdmin). Conteneurs jetables.
W=<dossier-de-test>
P=/d/projets/lescoccinelles/code/coccinelles-docs/DP-10-CORRECTIONS-ET-NON-REGRESSION/production
J=$W/journaux
for moteur in mariadb:11.4 mariadb:10.11; do
  n=dp10-pma-$(echo $moteur | tr ':.' '--'); log=$J/phpmyadmin-$(echo $moteur | tr ':.' '--').log
  docker rm -f $n >/dev/null 2>&1
  docker run -d --rm --name $n --tmpfs /var/lib/mysql:rw -e MARIADB_ROOT_PASSWORD=r $moteur >/dev/null
  for i in $(seq 1 90); do docker exec -e MYSQL_PWD=r $n mariadb -h127.0.0.1 -uroot -e "SELECT 1" >/dev/null 2>&1 && break; sleep 2; done
  db() { docker exec -i -e MYSQL_PWD=r $n mariadb -uroot "$@" 2>&1; }
  {
    echo "### $moteur — $(db -N -e 'SELECT VERSION()')"
    echo "## 0. Base « alazzawi_coccinelles » = schéma AlwaysData e67fb63 (réparé AN-01) + données fictives"
    db -e "CREATE DATABASE alazzawi_coccinelles"
    db alazzawi_coccinelles < $W/avant-011-mariadb.sql
    db alazzawi_coccinelles -e "
      INSERT INTO users (id,email,role,prenom,nom) VALUES (1,'super@test.invalid','super_admin','S','F'),(3,'parent@test.invalid','parent','P','F'),(5,'admin2@test.invalid','admin','A','F');
      INSERT INTO enfants (id,user_id,prenom,nom,date_naissance,sexe) VALUES (1,3,'E','F','2026-01-15','F');
      INSERT INTO suivi_quotidien (enfant_id,date_suivi,redige_par) VALUES (1,'2027-01-04',5);
      INSERT INTO emargements (enfant_id,date_presence,heure_arrivee,signe_par) VALUES (1,'2027-01-04','08:30',5);
      INSERT INTO actualites (titre,contenu,auteur_id) VALUES ('T','C',5);
      INSERT INTO menus (semaine_debut,redige_par) VALUES ('2027-01-04',5);
      INSERT INTO galerie_albums (id,titre,cree_par) VALUES (1,'A',5);
      INSERT INTO galerie_photos (album_id,chemin_original,chemin_web,chemin_miniature,cree_par) VALUES (1,'o','w','m',5);
      INSERT INTO absences (enfant_id,user_id,date_debut,date_fin,motif) VALUES (1,3,'2027-03-10','2027-03-11','maladie');"
    echo "Lignes avant : $(db -N alazzawi_coccinelles -e "SELECT CONCAT_WS(',',(SELECT COUNT(*) FROM users),(SELECT COUNT(*) FROM suivi_quotidien),(SELECT COUNT(*) FROM emargements),(SELECT COUNT(*) FROM actualites),(SELECT COUNT(*) FROM menus),(SELECT COUNT(*) FROM galerie_photos),(SELECT COUNT(*) FROM absences))")"
    echo "## 1. 011 (version phpMyAdmin) exécutée depuis information_schema"
    db information_schema < $P/011_integrite_donnees_equipe.phpmyadmin.sql; echo "code retour : $?"
    echo "## 2. 011 relancée (relance sans danger ?)"
    db information_schema < $P/011_integrite_donnees_equipe.phpmyadmin.sql; echo "code retour : $?"
    echo "## 3. Enregistrement 001 à 010"
    db information_schema < $P/enregistrer-001-010.phpmyadmin.sql; echo "code retour : $?"
    echo "## 4. 012 (version phpMyAdmin) depuis information_schema"
    db information_schema < $P/012_collation_unicode.phpmyadmin.sql; echo "code retour : $?"
    echo "## 5. Contrôles du guide"
    db -N information_schema -e "SELECT version, statut FROM alazzawi_coccinelles.schema_migrations ORDER BY version;
      SELECT CONSTRAINT_NAME FROM information_schema.CHECK_CONSTRAINTS WHERE CONSTRAINT_SCHEMA='alazzawi_coccinelles';
      SELECT GROUP_CONCAT(DISTINCT TABLE_COLLATION) FROM information_schema.TABLES WHERE TABLE_SCHEMA='alazzawi_coccinelles';
      SELECT DEFAULT_COLLATION_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME='alazzawi_coccinelles';"
    echo "Règles des 6 colonnes d'auteur :"
    db -N information_schema -e "SELECT CONCAT(k.TABLE_NAME,'.',k.COLUMN_NAME,' ',r.DELETE_RULE) FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.TABLE_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME WHERE k.TABLE_SCHEMA='alazzawi_coccinelles' AND k.COLUMN_NAME IN ('redige_par','signe_par','auteur_id','cree_par') ORDER BY 1"
    echo "Lignes après : $(db -N alazzawi_coccinelles -e "SELECT CONCAT_WS(',',(SELECT COUNT(*) FROM users),(SELECT COUNT(*) FROM suivi_quotidien),(SELECT COUNT(*) FROM emargements),(SELECT COUNT(*) FROM actualites),(SELECT COUNT(*) FROM menus),(SELECT COUNT(*) FROM galerie_photos),(SELECT COUNT(*) FROM absences))")"
    echo "## 6. Suppression du compte 5 (auteur) : contenus conservés ?"
    db -N alazzawi_coccinelles -e "DELETE FROM users WHERE id=5; SELECT CONCAT_WS(',',(SELECT COUNT(*) FROM suivi_quotidien),(SELECT COUNT(*) FROM emargements),(SELECT COUNT(*) FROM actualites),(SELECT COUNT(*) FROM menus),(SELECT COUNT(*) FROM galerie_albums),(SELECT COUNT(*) FROM galerie_photos));"
    echo "## 7. Comparaison avec une installation neuve"
  } > $log 2>&1
  docker exec -e MYSQL_PWD=r $n mariadb -uroot -N -B -e "SELECT CONCAT_WS('|',TABLE_NAME,COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA='alazzawi_coccinelles' AND TABLE_NAME<>'schema_migrations' ORDER BY TABLE_NAME, COLUMN_NAME; SELECT CONCAT_WS('|','FK',k.TABLE_NAME,k.COLUMN_NAME,k.REFERENCED_TABLE_NAME,r.DELETE_RULE) FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.TABLE_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME WHERE k.TABLE_SCHEMA='alazzawi_coccinelles' ORDER BY 1; SELECT CONCAT_WS('|','UNIQUE',TABLE_NAME,GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX)) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA='alazzawi_coccinelles' AND NON_UNIQUE=0 AND TABLE_NAME<>'schema_migrations' GROUP BY TABLE_NAME, INDEX_NAME ORDER BY 1;" > $J/structure-pma-$(echo $moteur | tr ':.' '--').txt 2>/dev/null
  { diff $J/structure-schema-$(echo $moteur | tr ':.' '--').txt $J/structure-pma-$(echo $moteur | tr ':.' '--').txt && echo "STRUCTURE IDENTIQUE à une installation neuve"; } >> $log
  docker stop $n >/dev/null
  echo "== $moteur"; cat $log
done

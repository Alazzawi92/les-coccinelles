#!/bin/bash
# Tests d'installation et de migration SQL dans des conteneurs JETABLES (tmpfs, --rm)
# Usage : bash test-sql.sh  → écrit journaux/sql-*.log
W=<dossier-de-test>
DEPOT=/d/projets/lescoccinelles/code
J=$W/journaux; mkdir -p $J

demarrer() { # nom image
  docker rm -f $1 >/dev/null 2>&1
  docker run -d --rm --name $1 --tmpfs /var/lib/mysql:rw -e MYSQL_ROOT_PASSWORD=r -e MARIADB_ROOT_PASSWORD=r $2 >/dev/null
  for i in $(seq 1 60); do docker exec -e MYSQL_PWD=r $1 sh -c 'if command -v mysql >/dev/null; then mysql -h127.0.0.1 -uroot -e "SELECT 1"; else mariadb -h127.0.0.1 -uroot -e "SELECT 1"; fi' >/dev/null 2>&1 && return; sleep 2; done
  echo "ÉCHEC démarrage $1"
}
cli() { docker exec -i -e MYSQL_PWD=r $1 sh -c 'if command -v mysql >/dev/null; then mysql -uroot "$@"; else mariadb -uroot "$@"; fi' -- "${@:2}"; }

inventaire() { # conteneur base → structure normalisée
  cli $1 -N -B -e "
   SELECT 'TABLES', COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA='$2';
   SELECT 'METIER', COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA='$2' AND TABLE_NAME<>'schema_migrations';
   SELECT 'COLONNES', COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA='$2' AND TABLE_NAME<>'schema_migrations';
   SELECT 'FK', COUNT(*) FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA='$2';
   SELECT 'FK_CASCADE', COUNT(*) FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA='$2' AND DELETE_RULE='CASCADE';
   SELECT 'FK_SET_NULL', COUNT(*) FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA='$2' AND DELETE_RULE='SET NULL';
   SELECT 'CHECK', COUNT(*) FROM information_schema.CHECK_CONSTRAINTS WHERE CONSTRAINT_SCHEMA='$2' AND CONSTRAINT_NAME LIKE 'chk_%';
   SELECT 'INDEX', COUNT(DISTINCT TABLE_NAME, INDEX_NAME) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA='$2' AND TABLE_NAME<>'schema_migrations';
   SELECT 'COLLATIONS', GROUP_CONCAT(DISTINCT TABLE_COLLATION) FROM information_schema.TABLES WHERE TABLE_SCHEMA='$2';
   SELECT 'MIGRATIONS_TERMINEES', COUNT(*) FROM $2.schema_migrations WHERE statut='terminee';"
}
regles_users() { # Règles ON DELETE de toutes les FK vers users (triées)
  cli $1 -N -B -e "SELECT CONCAT(k.TABLE_NAME,'.',k.COLUMN_NAME,' ',r.DELETE_RULE,' ',c.IS_NULLABLE) FROM information_schema.KEY_COLUMN_USAGE k
    JOIN information_schema.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.TABLE_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME
    JOIN information_schema.COLUMNS c ON c.TABLE_SCHEMA=k.TABLE_SCHEMA AND c.TABLE_NAME=k.TABLE_NAME AND c.COLUMN_NAME=k.COLUMN_NAME
    WHERE k.TABLE_SCHEMA='$2' AND k.REFERENCED_TABLE_NAME='users' ORDER BY 1"
}
structure() { # colonnes (nom, type, null, défaut) triées : sert à comparer 2 bases
  cli $1 -N -B -e "SELECT CONCAT_WS('|',TABLE_NAME,COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA='$2' AND TABLE_NAME<>'schema_migrations' ORDER BY TABLE_NAME, COLUMN_NAME;
    SELECT CONCAT_WS('|','FK',k.TABLE_NAME,k.COLUMN_NAME,k.REFERENCED_TABLE_NAME,r.DELETE_RULE) FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.TABLE_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME WHERE k.TABLE_SCHEMA='$2' ORDER BY 1;
    SELECT CONCAT_WS('|','UNIQUE',TABLE_NAME,GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX)) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA='$2' AND NON_UNIQUE=0 AND TABLE_NAME<>'schema_migrations' GROUP BY TABLE_NAME, INDEX_NAME ORDER BY 1;"
}

for moteur in "mysql:8.0" "mariadb:11.4" "mariadb:10.11"; do
  n=dp10-sql-$(echo $moteur | tr ':.' '--')
  log=$J/sql-installation-$(echo $moteur | tr ':.' '--').log
  demarrer $n $moteur
  {
    echo "### $moteur — $(cli $n -N -e 'SELECT VERSION()')"
    echo "## 1. schema.sql (installation initiale, base neuve)"
    cli $n < $DEPOT/database/schema.sql 2>&1 | grep -v "Warning" ; echo "code retour mysql : ${PIPESTATUS[0]}"
    inventaire $n coccinelles_db
    echo "## 2. schema.alwaysdata.sql (base créée à vide puis import, comme phpMyAdmin)"
    cli $n -e "CREATE DATABASE ad CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
    cli $n ad < $DEPOT/database/schema.alwaysdata.sql 2>&1 | grep -v "Warning"; echo "code retour mysql : ${PIPESTATUS[0]}"
    inventaire $n ad
    echo "## 3. Seconde exécution de schema.sql (relançable ?)"
    cli $n < $DEPOT/database/schema.sql 2>&1 | grep -v "Warning"; echo "code retour mysql : ${PIPESTATUS[0]}"
    echo "## 4. Règles ON DELETE des clés vers users"
    regles_users $n coccinelles_db
    echo "## 5. Contraintes CHECK"
    cli $n -e "INSERT INTO coccinelles_db.fermetures (date_debut,date_fin,motif) VALUES ('2027-01-02','2027-01-01','test')" 2>&1 | grep -v Warning
  } > $log 2>&1
  structure $n coccinelles_db > $J/structure-schema-$(echo $moteur | tr ':.' '--').txt
  docker stop $n >/dev/null
  echo "== $moteur"; cat $log
done

#!/bin/bash
# Environnement de test ISOLÉ dp10 (campagne DP-10) — aucun lien avec les conteneurs coccinelles-*
# Usage : source env.sh ; bd <schema.sql> ; api <image> <dossier backend> ; comptes
W=<dossier-de-test>
DEPOT=/d/projets/lescoccinelles/code
DBP=$(cat $W/dbpass.txt)

reseau() { docker network inspect dp10-net >/dev/null 2>&1 || docker network create dp10-net >/dev/null; }

# Base MySQL 8.0 jetable (données en mémoire : tmpfs) + Mailpit
bd() {
  reseau
  docker rm -f dp10-mysql >/dev/null 2>&1
  docker run -d --rm --name dp10-mysql --network dp10-net --tmpfs /var/lib/mysql:rw \
    -e MYSQL_ROOT_PASSWORD=dp10root -e MYSQL_DATABASE=dp10_test -e MYSQL_USER=dp10 -e MYSQL_PASSWORD=$DBP mysql:8.0 >/dev/null
  docker inspect dp10-mail >/dev/null 2>&1 || docker run -d --rm --name dp10-mail --network dp10-net -p 127.0.0.1:18025:8025 \
    axllent/mailpit --smtp-auth-accept-any --smtp-auth-allow-insecure >/dev/null
  until docker exec -e MYSQL_PWD=dp10root dp10-mysql mysql -uroot -e "SELECT 1" dp10_test >/dev/null 2>&1; do sleep 2; done
  # Le schéma fourni est chargé dans dp10_test (nom de base remplacé)
  sed 's/coccinelles_db/dp10_test/g' "$1" > $W/schema-test.sql
  echo "INSERT INTO parametres (cle,valeur) VALUES ('espace_parents_ouvert','1'),('creation_comptes_ouverte','1') ON DUPLICATE KEY UPDATE valeur='1';" >> $W/schema-test.sql
  docker exec -i -e MYSQL_PWD=dp10root dp10-mysql mysql -uroot dp10_test < $W/schema-test.sql 2>&1 | grep -v Warning
  docker exec -e MYSQL_PWD=dp10root dp10-mysql mysql -uroot -N -e "SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA='dp10_test'"
}

# API de test : code monté en LECTURE SEULE, .env masqué, secrets aléatoires, SMTP = Mailpit
api() {
  local image=$1 code=$2
  docker rm -f dp10-api >/dev/null 2>&1
  rm -rf $W/uploads/* $W/stockage/*
  MSYS_NO_PATHCONV=1 docker run -d --rm --name dp10-api --network dp10-net -p 127.0.0.1:3101:3001 \
    -v "$code:/app:ro" -v /app/node_modules -v "$W/uploads:/app/uploads" \
    -v "$W/stockage:/app/stockage" -v "$W/vide.env:/app/.env:ro" -w /app \
    -e NODE_ENV=development -e FRONTEND_URL=http://localhost:3105 -e DB_HOST=dp10-mysql \
    -e DB_NAME=dp10_test -e DB_USER=dp10 -e DB_PASSWORD=$DBP \
    -e JWT_SECRET=$(cat $W/jwt1.txt) -e JWT_REFRESH_SECRET=$(cat $W/jwt2.txt) \
    -e MAIL_HOST=dp10-mail -e MAIL_PORT=1025 -e MAIL_USER=test -e MAIL_PASS=test \
    -e MAIL_FROM=noreply@test.invalid -e TURNSTILE_SECRET_KEY= -e GOOGLE_CLIENT_ID= \
    $image node server.js >/dev/null
  for i in $(seq 1 40); do curl -s -o /dev/null http://localhost:3101/api/parametres/public && break; sleep 1; done
  docker logs dp10-api 2>&1 | tail -3
}

# Comptes fictifs id 1 à 8 (domaine réservé .invalid), mot de passe fictif haché DANS le conteneur
comptes() {
  local h
  h=$(docker exec -e P="$(cat $W/mdp.txt)" dp10-api node -e "console.log(require('bcryptjs').hashSync(process.env.P,12))")
  docker exec -e MYSQL_PWD=dp10root dp10-mysql mysql -uroot dp10_test -e "INSERT INTO users (id,email,password,role,prenom,nom,actif,email_verifie) VALUES
   (1,'super@test.invalid','$h','super_admin','Super','Fictif',1,1),
   (2,'admin@test.invalid','$h','admin','Admin','Fictif',1,1),
   (3,'parent.a@test.invalid','$h','parent','ParentA','Fictif',1,1),
   (4,'parent.b@test.invalid','$h','parent','ParentB','Fictif',1,1),
   (5,'admin2@test.invalid','$h','admin','Admin2','Fictif',1,1),
   (6,'parent.c@test.invalid','$h','parent','ParentC','Fictif',1,1),
   (7,'parent.d@test.invalid','$h','parent','ParentD','Fictif',1,1),
   (8,'parent.e@test.invalid','$h','parent','ParentE','Fictif',1,1);" 2>&1 | grep -v Warning
}

sqlt() { docker exec -e MYSQL_PWD=dp10root dp10-mysql mysql -uroot dp10_test -N -B -e "$1" 2>&1 | grep -v Warning; }
arreter() { docker stop dp10-api dp10-mail dp10-mysql >/dev/null 2>&1; docker network rm dp10-net >/dev/null 2>&1; }

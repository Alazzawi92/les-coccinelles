#!/bin/bash
# Passage FINAL : campagne complète sur la version finale du code
W=<dossier-de-test>
cd $W
cp journaux/campagne.log journaux/campagne-passage-2.log
cp resultats.json journaux/resultats-passage-2.json
bash campagne.sh > journaux/campagne.log 2>&1
docker restart dp10-api >/dev/null; for i in $(seq 1 40); do curl -s -o /dev/null http://localhost:3101/api/parametres/public && break; sleep 1; done
echo "===== phase6-navigateur.mjs ($(date -Iseconds))" >> journaux/campagne.log
node phase6-navigateur.mjs 2>&1 | grep -v "^Executing" >> journaux/campagne.log
echo "===== phase8-complements.mjs ($(date -Iseconds))" >> journaux/campagne.log
node phase8-complements.mjs >> journaux/campagne.log 2>&1
grep -c "^OK" journaux/campagne.log; grep "^KO" journaux/campagne.log; echo FIN

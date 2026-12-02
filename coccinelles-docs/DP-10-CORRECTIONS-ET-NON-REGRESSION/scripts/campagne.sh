#!/bin/bash
# Campagne DP-10 : phases historiques 1 à 5 (base neuve issue de schema.sql corrigé), puis phase 7 (correctifs)
W=<dossier-de-test>
cd $W; source env.sh
J=$W/journaux; mkdir -p $J
attendre() { for i in $(seq 1 40); do curl -s -o /dev/null http://localhost:3101/api/parametres/public && return; sleep 1; done; }
relancer() { docker restart dp10-api >/dev/null; attendre; }
phase() { echo "===== $1 ($(date -Iseconds))"; node $1 2>&1 | grep -v "^Executing"; }

if [ "$1" != "phase7" ]; then
  rm -f resultats.json etat.json
  arreter; bd $DEPOT/database/schema.sql; api dp10-backend $DEPOT/backend; comptes
  phase phase1-auth.mjs;      relancer
  phase phase1b-compteur.mjs; relancer
  phase phase2-metier.mjs; phase phase2b-bd.mjs; relancer
  phase phase3-compte.mjs;    relancer
  phase phase4-limite.mjs;    relancer
  phase phase5-entetes.mjs
  docker logs dp10-api > $J/api-phases-1-5.log 2>&1
fi
# Phase 7 : environnement RÉINITIALISÉ (base neuve, comptes 1 à 8)
bd $DEPOT/database/schema.sql >/dev/null; api dp10-backend $DEPOT/backend >/dev/null; comptes
phase phase7-correctifs.mjs
docker logs dp10-api > $J/api-phase-7.log 2>&1

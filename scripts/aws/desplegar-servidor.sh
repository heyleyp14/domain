#!/usr/bin/env bash
# Runs ON the EC2 server (invoked by GitHub Actions through AWS SSM).
# Pulls the given repository and rebuilds the given compose services.
# Usage: desplegar-servidor.sh <authcore|domain> <commit-sha>
set -euo pipefail

REPO="${1:?repositorio: authcore o domain}"
SHA="${2:?commit a desplegar}"
BASE="$HOME/ferreteria"
COMPOSE_DIR="$BASE/domain"

case "$REPO" in
  authcore) SERVICES=(authcore) ;;
  domain)   SERVICES=(domain frontend) ;;
  *) echo "Repositorio desconocido: $REPO" >&2; exit 2 ;;
esac

echo "==> Actualizando $REPO a $SHA"
cd "$BASE/$REPO"
git fetch --quiet origin main
git checkout --quiet main
git merge --ff-only --quiet "$SHA"

# The RDS overlay lives only on the server and is selected through COMPOSE_FILE in ~/.bashrc.
# Passing -f here would drop it and start empty local databases, so reuse that variable.
eval "$(grep -E '^export COMPOSE_FILE=' "$HOME/.bashrc" | tail -1)"
: "${COMPOSE_FILE:?COMPOSE_FILE no está definido en ~/.bashrc}"
export COMPOSE_FILE

echo "==> Reconstruyendo ${SERVICES[*]} (COMPOSE_FILE=$COMPOSE_FILE)"
cd "$COMPOSE_DIR"
docker compose up -d --build "${SERVICES[@]}"
# nginx caches upstream container IPs; restart it so it sees the new containers.
docker compose restart frontend
docker image prune -f >/dev/null

echo "==> Contenedores"
docker compose ps --format 'table {{.Service}}\t{{.Status}}'

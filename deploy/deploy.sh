#!/usr/bin/env bash
# UbatKu deploy script — runs ON THE SERVER (seb).
#
# Flow: GitHub (code hub) → server pulls latest main → Docker Compose rebuild → health check.
# GitHub Actions is intentionally NOT used: deployment is driven from the server.
#
# Usage:
#   ./deploy/deploy.sh                 # manual deploy
#   cron: */5 * * * * /DATA/Media/kunfayakun/cod/ubatku/deploy/deploy.sh >> /var/log/ubatku-deploy.log 2>&1
#
# Requirement: the server must have read access to git@github.com-faezbun:FaezBun/UbatKu.git
# (register the server's ~/.ssh/id_faezbun.pub on the GitHub account).
set -euo pipefail

REPO_DIR="${REPO_DIR:-/DATA/Media/kunfayakun/cod/ubatku}"
BRANCH="${BRANCH:-main}"
HEALTH_URL="${HEALTH_URL:-http://localhost:3100/api/health}"

cd "$REPO_DIR"

echo "==> Fetching latest '$BRANCH' from GitHub..."
git fetch origin "$BRANCH"
# Deploy-only checkout: force-sync to origin so local drift never blocks a deploy.
git reset --hard "origin/$BRANCH"

echo "==> Building container..."
docker compose build

echo "==> Starting container..."
docker compose up -d

echo "==> Waiting for health..."
sleep 3
curl -fsS "$HEALTH_URL"
echo
echo "==> Deploy OK ($(git rev-parse --short HEAD))"

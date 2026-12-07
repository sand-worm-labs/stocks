#!/usr/bin/env bash
# Pulls the newest images and restarts what changed, on a server without Coolify (/opt/stocks, see deployment/README.md).
# CI runs it over SSH with a key that can run nothing else: the key's line in root's authorized_keys starts with
# command="/opt/stocks/deploy.sh", so whatever the key asks for, this is what runs.
set -euo pipefail
cd /opt/stocks

compose() { docker compose -f docker-compose.yml -f down.yml -f traefik.yml "$@"; }

compose pull --quiet
compose up -d --remove-orphans
# Old images pile up with every deploy; the ones in use stay
docker image prune -f >/dev/null
compose ps --format '{{.Service}} {{.Status}}'

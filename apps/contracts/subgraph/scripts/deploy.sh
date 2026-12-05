#!/usr/bin/env bash
# Builds the subgraph and puts it on Subgraph Studio. Needs GRAPH_DEPLOY_KEY in apps/contracts/.env.
set -euo pipefail
cd "$(dirname "$0")/.."

# Only the two lines needed are read: the file holds a private key too
read_setting() { grep -E "^$1=" ../.env | head -1 | cut -d= -f2- | tr -d '"'; }
key="${GRAPH_DEPLOY_KEY:-$(read_setting GRAPH_DEPLOY_KEY || true)}"
slug="${GRAPH_SLUG:-$(read_setting GRAPH_SLUG || true)}"
slug="${slug:-sandworm-stocks}"
version="${1:-v0.0.1}"

if [ -z "$key" ]; then
  echo "Put GRAPH_DEPLOY_KEY in apps/contracts/.env (Subgraph Studio shows it on the subgraph's page)" >&2
  exit 1
fi

pnpm -s build
pnpm -s exec graph deploy "$slug" --deploy-key "$key" --version-label "$version" --node https://api.studio.thegraph.com/deploy/

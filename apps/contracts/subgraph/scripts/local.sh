#!/usr/bin/env bash
# Runs a graph node on this machine, reading Base Sepolia, and puts the subgraph on it.
set -euo pipefail
cd "$(dirname "$0")/.."
name=sandworm-stocks

docker compose -p stocks-graph up -d
until curl -s -o /dev/null http://127.0.0.1:8030/graphql; do sleep 2; done

pnpm -s build
pnpm -s exec graph create "$name" --node http://127.0.0.1:8020/ || true
pnpm -s exec graph deploy "$name" --node http://127.0.0.1:8020/ --ipfs http://127.0.0.1:5001 --version-label v0.0.1
echo "Ask it at http://localhost:8000/subgraphs/name/$name"

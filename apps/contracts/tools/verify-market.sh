#!/usr/bin/env bash
# Verifies every test stock and pool in a market.json on Sourcify (Base Sepolia), 6 at a time.
# Run from apps/contracts:  tools/verify-market.sh [market.json] [log]
# Safe to run again: a stock whose pool and token both matched is skipped, so it only retries the rest.
set -u
cd "$(dirname "$0")/.."
MARKET="${1:-../market-maker/deployments/base-sepolia/market.json}"
LOG="${2:-../market-maker/deployments/base-sepolia/verify-results.log}"
RPC="${TESTNET_RPC_URL:-https://sepolia.base.org}"
touch "$LOG"

verify_one() {
  local sym=$1 stock=$2 pool=$3 t0 t1 ts fee name symbol pool_args stock_args
  t0=$(cast call "$pool" "token0()(address)" --rpc-url "$RPC") || { echo "$sym pool  FAIL could not read the pool"; return; }
  t1=$(cast call "$pool" "token1()(address)" --rpc-url "$RPC")
  ts=$(cast call "$pool" "tickSpacing()(int24)" --rpc-url "$RPC" | awk '{print $1}')
  fee=$(cast call "$pool" "feeBps()(uint16)" --rpc-url "$RPC" | awk '{print $1}')
  name=$(cast call "$stock" "name()(string)" --rpc-url "$RPC" | sed 's/^"//; s/"$//')
  symbol=$(cast call "$stock" "symbol()(string)" --rpc-url "$RPC" | sed 's/^"//; s/"$//')
  pool_args=$(cast abi-encode "constructor(address,address,int24,uint16)" "$t0" "$t1" "$ts" "$fee")
  stock_args=$(cast abi-encode "constructor(string,string)" "$name" "$symbol")
  run() { forge verify-contract "$1" "$2" --chain 84532 --verifier sourcify --watch --constructor-args "$3" 2>&1 | grep -E "Status|rror|ailed" | head -1; }
  echo "$sym pool  $(run "$pool" src/testnet/market/StockPool.sol:StockPool "$pool_args")"
  echo "$sym stock $(run "$stock" src/testnet/market/TestStock.sol:TestStock "$stock_args")"
}
export -f verify_one
export RPC

done_list=$(awk '/exact_match/ {n[$1]++} END {for (s in n) if (n[s]==2) print s}' "$LOG")
echo "already verified: $(echo "$done_list" | grep -c .)"

jq -r 'to_entries[] | "\(.key) \(.value.stock) \(.value.pool)"' "$MARKET" \
  | awk 'NR==FNR {skip[$1]=1; next} !($1 in skip)' <(echo "$done_list") - \
  | xargs -P 6 -L 1 bash -c 'verify_one "$@"' _ >> "$LOG"

echo "finished: $(grep -c exact_match "$LOG") matches in $LOG"
echo "not matched:"; grep -v exact_match "$LOG" || echo "  none"

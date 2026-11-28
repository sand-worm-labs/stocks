#!/usr/bin/env bash
# What test-everything.sh and market-start.sh share: a local chain with Base Sepolia's id, the market's contracts deployed on it, and the addresses in
# USDC, FAUCET, FACTORY, ROUTER and RPC_LOCAL. Not run by itself: both scripts `source` it, and set RPC (the real chain whose Multicall3 is copied) first.

# Anvil's own first test account, which holds nothing anywhere but on the local chain
KEY=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
MULTICALL3=0xcA11bde05977b3631167028862bE2a173976CA11

# Every process below a process, for stopping all of what a script started
descendants() {
  local child
  for child in $(pgrep -P "$1" 2>/dev/null); do
    echo "$child"
    descendants "$child"
  done
}

# Waits for a command to succeed, for up to $1 seconds
wait_until() {
  local limit="$1"; shift
  local start=$SECONDS
  until "$@" >/dev/null 2>&1; do
    [ $((SECONDS - start)) -gt "$limit" ] && return 1
    sleep 2
  done
}

# Starts the chain on `port` and waits for it to answer. ANVIL_FLAGS can add flags, such as --state to keep the chain between runs.
start_local_chain() {
  local port="$1"
  RPC_LOCAL="http://127.0.0.1:$port"
  anvil --port "$port" --chain-id 84532 --silent ${ANVIL_FLAGS:-} &
  anvil_pid=$!
  wait_until 20 cast chain-id --rpc-url "$RPC_LOCAL" || { echo "FAIL: the local chain did not start"; return 1; }
  cast rpc anvil_setCode "$MULTICALL3" "$(cast code "$MULTICALL3" --rpc-url "$RPC")" --rpc-url "$RPC_LOCAL" >/dev/null || return 1
}

deploy_market_contracts() {
  local forge_out
  USDC="$(cd ../contracts && forge create src/testnet/market/TestUSDC.sol:TestUSDC --rpc-url "$RPC_LOCAL" --private-key "$KEY" --broadcast 2>&1 | grep "Deployed to" | awk '{print $3}')"
  FAUCET="$(cd ../contracts && forge script script/market/DeployStockFaucet.s.sol --rpc-url "$RPC_LOCAL" --private-key "$KEY" --broadcast 2>&1 | grep "StockFaucet:" | awk '{print $2}')"
  forge_out="$(cd ../contracts && forge script script/market/DeployStockMarket.s.sol --rpc-url "$RPC_LOCAL" --private-key "$KEY" --broadcast 2>&1)"
  FACTORY="$(echo "$forge_out" | grep "StockPoolFactory:" | awk '{print $2}')"
  ROUTER="$(echo "$forge_out" | grep "StockRouter:" | awk '{print $2}')"
  [ -n "$USDC" ] && [ -n "$FAUCET" ] && [ -n "$FACTORY" ] && [ -n "$ROUTER" ] || { echo "FAIL: the contracts were not deployed"; return 1; }
  echo "deployed: usdc $USDC, faucet $FAUCET, factory $FACTORY, router $ROUTER"
}

local_chain_with_contracts() {
  start_local_chain "${1:-$((20000 + RANDOM % 20000))}" && deploy_market_contracts
}

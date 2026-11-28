#!/usr/bin/env bash
# The whole market, from nothing, with one command:
#
#   scripts/market-start.sh --local                 a chain of its own on this machine (anvil), kept between runs
#   scripts/market-start.sh --sepolia               Base Sepolia, the public test network (it spends the wallet's test ETH; asks before the first deploy)
#
#   --stocks N     only the first N stocks get a pool (all of them by default; a small number first is cheaper on Sepolia)
#   --yes          do not ask before deploying to Sepolia
#
# It makes a wallet, deploys the contracts, makes a test token and a pool for every stock, funds the pools, and keeps them at their price, with every
# transaction printed as it lands. Everything it makes is in deployments/<local or base-sepolia>/:
#
#   wallet.json      the wallet's address and private key (never committed; testnet keys only)
#   addresses.json   the chain and the contracts: test USDC, faucet, pool factory, router
#   market.json      every stock's token and pool
#   report.json      how the market maker is doing, written every minute
#   chain-state.json (local) the chain itself, so stopping and starting again carries on from the same blocks
#
# Run again and it carries on with the same wallet, contracts and pools. Ctrl-C stops all of it. To leave it running when the terminal closes:
#   nohup scripts/market-start.sh --local >> deployments/local/market.log 2>&1 &
set -u
cd "$(dirname "$0")/.."

usage() { sed -n '2,22p' "$0" | sed 's/^# \{0,1\}//'; exit 1; }

NETWORK=""
STOCK_COUNT="${STOCKS:-1000}"
ASSUME_YES=0
while [ $# -gt 0 ]; do
  case "$1" in
    --) ;;
    --local) NETWORK=local ;;
    --sepolia) NETWORK=base-sepolia ;;
    --stocks) shift; STOCK_COUNT="${1:-}" ;;
    --yes) ASSUME_YES=1 ;;
    *) usage ;;
  esac
  shift
done
[ -n "$NETWORK" ] || usage

RPC="${TESTNET_RPC_URL:-https://sepolia.base.org}"
source scripts/local-chain.sh

FOLDER="${MARKET_HOME:-deployments/$NETWORK}"
mkdir -p "$FOLDER" && FOLDER="$(cd "$FOLDER" && pwd)"
WALLET="$FOLDER/wallet.json"
ADDRESSES="$FOLDER/addresses.json"
STATE="$FOLDER/chain-state.json"
MIN_ETH=0.02

anvil_pid=""
wrapper_pid=""
watcher_pid=""
explorer_started=0
cleanup() {
  [ "$explorer_started" -eq 1 ] && docker rm -f otterscan >/dev/null 2>&1
  [ -n "$watcher_pid" ] && kill -TERM "$watcher_pid" 2>/dev/null && kill -9 $(descendants "$watcher_pid") 2>/dev/null
  [ -n "$wrapper_pid" ] && kill -TERM "$wrapper_pid" 2>/dev/null && kill -9 $(descendants "$wrapper_pid") 2>/dev/null
  [ -n "$anvil_pid" ] && kill "$anvil_pid" 2>/dev/null
}
trap cleanup EXIT
trap 'exit 130' INT TERM

# ------------------------------------------------------------------------------------------------------------------------ the wallet
if [ ! -s "$WALLET" ]; then
  made="$(umask 077; cast wallet new --json)" || { echo "FAIL: cast could not make a wallet"; exit 1; }
  (umask 077; echo "$made" | jq '.[0] | {address, privateKey: .private_key}' > "$WALLET") || exit 1
  chmod 600 "$WALLET"
  echo "made a wallet: $(jq -r .address "$WALLET")  (its key is in $WALLET)"
fi
KEY="$(jq -r .privateKey "$WALLET")"
DEPLOYER="$(jq -r .address "$WALLET")"
[ -n "$KEY" ] && [ "$KEY" != null ] || { echo "FAIL: $WALLET has no key"; exit 1; }

# ------------------------------------------------------------------------------------------------------------------------ the chain
if [ "$NETWORK" = local ]; then
  PORT="${CHAIN_PORT:-8546}"
  # Anything already answering on the port could be a chain that is not ours, and the contracts would be deployed onto it
  if lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
    echo "something is already listening on port $PORT: stop it, or pick another with CHAIN_PORT"
    exit 1
  fi

  # A state without addresses (or addresses without a state) is half of a chain: it is not carried on from
  if [ -s "$STATE" ] && [ -s "$ADDRESSES" ]; then
    echo "starting the local chain on port $PORT, from where it was left"
  else
    echo "starting a new local chain on port $PORT"
    rm -f "$STATE" "$ADDRESSES"
  fi
  export ANVIL_FLAGS="--prune-history 1000 --transaction-block-keeper 5000 --state $STATE --state-interval 30"
  start_local_chain "$PORT" || exit 1
  cast rpc anvil_setBalance "$DEPLOYER" 0x21e19e0c9bab2400000 --rpc-url "$RPC_LOCAL" >/dev/null || exit 1
  CHAIN_RPC="$RPC_LOCAL"
else
  CHAIN_RPC="$RPC"
  [ "$(cast chain-id --rpc-url "$CHAIN_RPC" 2>/dev/null)" = 84532 ] || { echo "FAIL: $CHAIN_RPC is not Base Sepolia (chain id 84532)"; exit 1; }
  RPC_LOCAL="$CHAIN_RPC"

  if [ ! -s "$ADDRESSES" ] && [ "$ASSUME_YES" -eq 0 ]; then
    echo "this deploys the contracts to Base Sepolia, a public network, from $DEPLOYER, and spends that wallet's test ETH; the market maker keeps spending it (about 0.013 ETH a day)."
    read -r -p "type yes to go on: " answer
    [ "$answer" = yes ] || { echo "stopped"; exit 1; }
  fi

  until awk -v b="$(cast balance "$DEPLOYER" --ether --rpc-url "$CHAIN_RPC" 2>/dev/null || echo 0)" -v m="$MIN_ETH" 'BEGIN { exit !(b + 0 >= m + 0) }'; do
    echo "$(date -u +%H:%M:%S) waiting for test ETH: send at least $MIN_ETH Base Sepolia ETH to $DEPLOYER (a faucet such as https://www.alchemy.com/faucets/base-sepolia), checking again in 15 seconds"
    sleep 15
  done
fi

# ------------------------------------------------------------------------------------------------------------------------ the contracts
if [ -s "$ADDRESSES" ] && [ "$(cast code "$(jq -r .router "$ADDRESSES")" --rpc-url "$CHAIN_RPC" 2>/dev/null | wc -c)" -gt 10 ]; then
  USDC="$(jq -r .usdc "$ADDRESSES")"
  FAUCET="$(jq -r .faucet "$ADDRESSES")"
  FACTORY="$(jq -r .poolFactory "$ADDRESSES")"
  ROUTER="$(jq -r .router "$ADDRESSES")"
  echo "the contracts are already there: router $ROUTER"
else
  echo "deploying the contracts from $DEPLOYER"
  deploy_market_contracts || exit 1
  jq -n --arg network "$NETWORK" --arg rpc "$CHAIN_RPC" --arg deployer "$DEPLOYER" --arg usdc "$USDC" --arg faucet "$FAUCET" --arg factory "$FACTORY" --arg router "$ROUTER" \
    '{network: $network, chainId: 84532, rpc: $rpc, deployer: $deployer, usdc: $usdc, faucet: $faucet, poolFactory: $factory, router: $router, deployedAt: (now | todate)}' > "$ADDRESSES"
  # The addresses only count once a dump of the chain that has the contracts in it is on disk, so the two are never out of step
  if [ "$NETWORK" = local ]; then
    wait_until 90 test "$STATE" -nt "$ADDRESSES" || { echo "FAIL: the chain was not saved"; exit 1; }
  fi
fi

# ------------------------------------------------------------------------------------------------------------------------ the explorer
# Otterscan, a block explorer, in Docker: it reads the local chain from the browser, so it is only started for the chain on this machine
start_explorer() {
  if ! command -v docker >/dev/null 2>&1 || ! docker info >/dev/null 2>&1; then
    echo "explorer  not started: Docker is not running (open OrbStack, then run this again)"
    return
  fi
  docker rm -f otterscan >/dev/null 2>&1
  if docker run -d --rm -p 5100:80 --name otterscan -e ERIGON_URL="$CHAIN_RPC" otterscan/otterscan:latest >/dev/null 2>&1; then
    explorer_started=1
    echo "explorer  http://localhost:5100"
  else
    echo "explorer  could not be started (is port 5100 in use?)"
  fi
}

# ------------------------------------------------------------------------------------------------------------------------ the market
export TESTNET_RPC_URL="$CHAIN_RPC" MARKET_MAKER_PRIVATE_KEY="$KEY" DRY_RUN=false
export FAUCET_ADDRESS="$FAUCET" TEST_USDC_ADDRESS="$USDC" STOCK_POOL_FACTORY_ADDRESS="$FACTORY" STOCK_ROUTER_ADDRESS="$ROUTER"
export MARKET_FILE="$FOLDER/market.json" PRICE_OVERRIDES_FILE="$FOLDER/overrides.json" REPORT_FILE="$FOLDER/report.json"
export MAX_STOCKS="$STOCK_COUNT" REPORT_SECONDS=60 KEEP_POLL_SECONDS=5 RESTART_PAUSE_SECONDS=10

echo
echo "network   $NETWORK ($CHAIN_RPC)"
echo "wallet    $DEPLOYER"
echo "folder    $FOLDER   (addresses.json, market.json, report.json)"
if [ "$NETWORK" = local ]; then
  start_explorer
else
  echo "explorer  https://sepolia.basescan.org/address/$ROUTER"
fi
echo "Ctrl-C stops all of it"
echo

scripts/run-forever.sh &
wrapper_pid=$!

pnpm --silent market-watch &
watcher_pid=$!

# The market maker is started again by the wrapper when it stops; a local chain is not, so when it goes there is nothing left to keep up
while kill -0 "$wrapper_pid" 2>/dev/null && { [ -z "$anvil_pid" ] || kill -0 "$anvil_pid" 2>/dev/null; }; do
  sleep 10
done
echo "$(date -u +%H:%M:%S) the chain or the market maker is gone, so this stops too"

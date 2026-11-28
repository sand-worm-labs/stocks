#!/usr/bin/env bash
# The market on a local chain that stays up for as long as it can, to leave running and watch: anvil on a fixed port (8545), the contracts deployed on it, and the
# market maker kept running by run-forever.sh, so a crash only costs a pause. The chain keeps only its recent history, or a run of days would grow without end.
# Ctrl-C (or ending this script) stops all of it, and the chain is gone. Nothing here touches a real network except two reads (gas price and Multicall3).
#
#   scripts/market-chain.sh           (or: pnpm market-chain)
#   CHAIN_PORT=8546 STOCKS=100 scripts/market-chain.sh      STOCKS is how many stocks get a pool (all of them, over 400, takes about ten minutes)
#   nohup scripts/market-chain.sh >> market-chain.log 2>&1 &     to leave it running when the terminal closes; then: tail -f market-chain.log
#
# MARKET_HOME=some/folder keeps the chain between runs, like a server's disk: the chain's state, the contracts' addresses and what the market maker writes are
# kept there, so stopping this and starting it again (or the computer restarting, under scripts/market-service.sh) carries on with the same pools and blocks.
#
# How long a run has lasted, and how it is doing, is in the report line the market maker prints every REPORT_SECONDS (a minute here), and in $WORK/report.json.
set -u
cd "$(dirname "$0")/.."

RPC="${TESTNET_RPC_URL:-https://sepolia.base.org}"
PORT="${CHAIN_PORT:-8545}"
source scripts/local-chain.sh

# A day of activity is some tens of thousands of blocks; only the last of them are kept, whole, and only the last few thousand transactions
export ANVIL_FLAGS="--prune-history 1000 --transaction-block-keeper 5000"
MARKET_HOME="${MARKET_HOME:-}"
STATE="$MARKET_HOME/chain-state.json"
ADDRESSES="$MARKET_HOME/addresses.env"
# Dumped every half minute and when it is stopped, so a crash costs at most half a minute of blocks
[ -n "$MARKET_HOME" ] && mkdir -p "$MARKET_HOME" && ANVIL_FLAGS="$ANVIL_FLAGS --state $STATE --state-interval 30"

anvil_pid=""
wrapper_pid=""
watcher_pid=""
cleanup() {
  [ -n "$watcher_pid" ] && kill -TERM "$watcher_pid" 2>/dev/null && kill -9 $(descendants "$watcher_pid") 2>/dev/null
  [ -n "$wrapper_pid" ] && kill -TERM "$wrapper_pid" 2>/dev/null && kill -9 $(descendants "$wrapper_pid") 2>/dev/null
  [ -n "$anvil_pid" ] && kill "$anvil_pid" 2>/dev/null
}
trap cleanup EXIT
trap 'exit 130' INT TERM

# Anything already answering on the port could be a chain that is not ours, and the contracts would be deployed onto it
if lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "something is already listening on port $PORT: stop it, or pick another with CHAIN_PORT"
  exit 1
fi

if [ -n "$MARKET_HOME" ] && [ -s "$STATE" ] && [ -s "$ADDRESSES" ]; then
  echo "starting the chain on port $PORT, from where it was left in $MARKET_HOME"
  start_local_chain "$PORT" || exit 1
  source "$ADDRESSES"
else
  echo "starting a new chain on port $PORT, and deploying the contracts"
  # A state without addresses (or addresses without a state) is half of a chain: it is not carried on from
  [ -n "$MARKET_HOME" ] && rm -f "$STATE" "$ADDRESSES"
  start_local_chain "$PORT" || exit 1
  deploy_market_contracts || exit 1
  [ -n "$MARKET_HOME" ] && printf 'USDC=%s\nFAUCET=%s\nFACTORY=%s\nROUTER=%s\n' "$USDC" "$FAUCET" "$FACTORY" "$ROUTER" > "$ADDRESSES"
  # The addresses only count once a dump of the chain that has the contracts in it is on disk, so the two are never out of step
  [ -n "$MARKET_HOME" ] && { wait_until 90 test "$STATE" -nt "$ADDRESSES" || { echo "FAIL: the chain was not saved"; exit 1; }; }
fi

WORK="${MARKET_HOME:-$(mktemp -d "${TMPDIR:-/tmp}/market-chain.XXXXXX")}"
export TESTNET_RPC_URL="$RPC_LOCAL" MARKET_MAKER_PRIVATE_KEY="$KEY" DRY_RUN=false
export FAUCET_ADDRESS="$FAUCET" TEST_USDC_ADDRESS="$USDC" STOCK_POOL_FACTORY_ADDRESS="$FACTORY" STOCK_ROUTER_ADDRESS="$ROUTER"
export MARKET_FILE="$WORK/market.json" PRICE_OVERRIDES_FILE="$WORK/overrides.json" REPORT_FILE="$WORK/report.json"
export MAX_STOCKS="${STOCKS:-60}" REPORT_SECONDS=60 KEEP_POLL_SECONDS=5 RESTART_PAUSE_SECONDS=10

cat <<EOF

the chain is at $RPC_LOCAL (chain id 84532); what the market maker writes is in $WORK
to watch it in a block explorer, in another terminal (needs Docker running):

  docker run --rm -p 5100:80 --name otterscan -e ERIGON_URL=$RPC_LOCAL otterscan/otterscan:latest

and open http://localhost:5100. Ctrl-C here stops the market maker and the chain.

EOF

scripts/run-forever.sh &
wrapper_pid=$!

# Every transaction, as it is made, in the same terminal
pnpm --silent market-watch &
watcher_pid=$!

# The market maker is started again by the wrapper when it stops; the chain is not, so when the chain goes there is nothing left to keep up
while kill -0 "$anvil_pid" 2>/dev/null && kill -0 "$wrapper_pid" 2>/dev/null; do
  sleep 10
done
echo "$(date -u +%H:%M:%S) the chain or the market maker is gone, so this stops too"

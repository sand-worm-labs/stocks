#!/usr/bin/env bash
# Tests everything on this machine, with no real chain and no ETH, and says when it is done:
#
#   1. the types and the unit tests
#   2. the contracts' tests (forge)
#   3. the simulation: every contract deployed and every stock given a pool on a chain of its own, the prices checked, some pools moved away and traded back
#   4. the market kept running: a small market on a local chain, run by run-forever.sh, with prices moved on purpose until the keeper has traded the pools back, a
#      report written, the process killed and started again by the script, and then stopped for good
#
#   scripts/test-everything.sh        (or: pnpm market-test-everything)
#   TESTNET_RPC_URL=...               the chain whose gas price and Multicall3 the simulation copies (Base Sepolia by default)
#
# It exits 1 if any part failed, and shows a notification either way. What each part printed is kept in the folder it names at the end.
set -u
cd "$(dirname "$0")/.."

RPC="${TESTNET_RPC_URL:-https://sepolia.base.org}"
source scripts/local-chain.sh
STOCKS=40
WORK="$(mktemp -d "${TMPDIR:-/tmp}/market-test.XXXXXX")"
results=()
anvil_pid=""
wrapper_pid=""

cleanup() {
  [ -n "$wrapper_pid" ] && kill -TERM "$wrapper_pid" 2>/dev/null && kill -9 $(descendants "$wrapper_pid") 2>/dev/null
  [ -n "$anvil_pid" ] && kill "$anvil_pid" 2>/dev/null
}
trap cleanup EXIT

step() {
  local name="$1"; shift
  local start=$SECONDS
  echo; echo "== $name"
  # Shown as it happens and kept in the log; process substitution (not a pipe) so the step runs in this shell and can set anvil_pid and wrapper_pid
  if "$@" > >(tee "$WORK/${name// /-}.log") 2>&1; then
    results+=("PASS|$name|$((SECONDS - start))")
  else
    results+=("FAIL|$name|$((SECONDS - start))")
    echo "-- the end of what it said:"; tail -15 "$WORK/${name// /-}.log" | cut -c1-170
  fi
}

# ------------------------------------------------------------------------------------------------------------------------ 1 and 2
types_and_unit_tests() { pnpm --silent typecheck && pnpm --silent test; }

contract_tests() { (cd ../contracts && forge test); }

# ------------------------------------------------------------------------------------------------------------------------ 3
simulation() {
  TESTNET_RPC_URL="$RPC" pnpm --silent market-simulate | tee "$WORK/simulation.out"
  grep -qE "; 0 of them off their price when made; [0-9]+ moved away on purpose; 0 off their price after the keeper" "$WORK/simulation.out" || {
    echo "FAIL: some pools were off their price"; return 1
  }
}

# ------------------------------------------------------------------------------------------------------------------------ 4
report_value() { jq -r "$1" "$WORK/report.json"; }

keeps_running() {
  local_chain_with_contracts || return 1

  export TESTNET_RPC_URL="$RPC_LOCAL" MARKET_MAKER_PRIVATE_KEY="$KEY" DRY_RUN=false
  export FAUCET_ADDRESS="$FAUCET" TEST_USDC_ADDRESS="$USDC" STOCK_POOL_FACTORY_ADDRESS="$FACTORY" STOCK_ROUTER_ADDRESS="$ROUTER"
  export MARKET_FILE="$WORK/market.json" PRICE_OVERRIDES_FILE="$WORK/overrides.json" REPORT_FILE="$WORK/report.json"
  export MAX_STOCKS="$STOCKS" REPORT_SECONDS=15 KEEP_POLL_SECONDS=5 CREATE_AGAIN_SECONDS=99999 RESTART_PAUSE_SECONDS=2 ACTIVITY_SECONDS=20 ACTIVITY_POOLS=5

  scripts/run-forever.sh > "$WORK/run.log" 2>&1 &
  wrapper_pid=$!

  echo "making the pools, and the first report"
  wait_until 900 test -s "$WORK/report.json" || { echo "FAIL: no report"; return 1; }
  [ "$(report_value .pools)" = "$STOCKS" ] || { echo "FAIL: $(report_value .pools) pools, not $STOCKS"; return 1; }
  [ "$(report_value .apart)" = "0" ] || { echo "FAIL: $(report_value .apart) pools off their price at the start"; return 1; }
  echo "ok: $STOCKS pools, all at their price"

  echo "waiting for the market to move a little on its own"
  # The keeper has found nothing drifted: these trades are the activity, and they must leave every pool within the tolerance
  moved_on_its_own() { [ "$(report_value .trades)" -gt 0 ] && [ "$(report_value .drifted)" = "0" ] && [ "$(report_value .apart)" = "0" ]; }
  wait_until 120 moved_on_its_own || { echo "FAIL: no trades on its own, or they pushed pools off their price (trades $(report_value .trades), drifted $(report_value .drifted), off $(report_value .apart))"; return 1; }
  echo "ok: $(report_value .trades) trades on its own, $(report_value .apart) pools off their price"

  echo "moving 8 pools' prices by 18% on purpose"
  node -e 'const m = Object.keys(JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))).slice(0, 8); require("fs").writeFileSync(process.argv[2], JSON.stringify(Object.fromEntries(m.map((s) => [s, 1.18]))))' "$WORK/market.json" "$WORK/overrides.json"
  # `drifted` counts only what the keeper found beyond its threshold, so the activity's small moves cannot make this pass on their own
  traded_back() { [ "$(report_value .drifted)" -gt 0 ] && [ "$(report_value .apart)" = "0" ]; }
  wait_until 300 traded_back || { echo "FAIL: the keeper did not trade them back (drifted $(report_value .drifted), off $(report_value .apart))"; return 1; }
  echo "ok: $(report_value .drifted) drifted pools found and traded back, $(report_value .trades) trades, $(report_value .apart) pools off their price"

  echo "killing the market maker, to see it start again"
  local before; before="$(report_value .at)"
  kill -9 $(descendants "$wrapper_pid")
  wait_until 60 grep -q "starting it again" "$WORK/run.log" || { echo "FAIL: it was not started again"; return 1; }
  new_report() { [ "$(report_value .at)" != "$before" ]; }
  wait_until 300 new_report || { echo "FAIL: no report after it started again"; return 1; }
  echo "ok: started again, and reporting"

  echo "stopping it"
  kill -TERM "$wrapper_pid"; kill -9 $(descendants "$wrapper_pid") 2>/dev/null
  wait_until 30 grep -q "stopped for good" "$WORK/run.log" || { echo "FAIL: it did not stop"; return 1; }
  wrapper_pid=""
  echo "ok: stopped for good"
  echo; cat "$WORK/report.json"
}

# ------------------------------------------------------------------------------------------------------------------------ the run
step "types and unit tests" types_and_unit_tests
step "contract tests" contract_tests
step "simulation" simulation
step "kept running" keeps_running

echo; echo "================================ what the simulation said"
sed -n '/what it did/,$p' "$WORK/simulation.out" 2>/dev/null | cut -c1-170

echo; echo "================================ result"
failed=0
for result in "${results[@]}"; do
  IFS='|' read -r status name seconds <<< "$result"
  printf '%-6s %-28s %5ss\n' "$status" "$name" "$seconds"
  [ "$status" = FAIL ] && failed=1
done
echo "what each part printed is in $WORK"

if [ "$failed" -eq 0 ]; then message="everything passed"; else message="something failed"; fi
command -v osascript >/dev/null && osascript -e "display notification \"$message\" with title \"Market maker tests\"" >/dev/null 2>&1
printf '\a'
echo "$message"
exit "$failed"

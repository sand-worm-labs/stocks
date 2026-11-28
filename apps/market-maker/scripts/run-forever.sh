#!/usr/bin/env bash
# Keeps the market maker running: starts it, and starts it again, after a pause, whenever it stops for any reason (a crash, the machine waking from sleep,
# a lost connection that made it give up). Stop it for good with Ctrl-C, or by ending this script.
#
#   scripts/run-forever.sh            (or: pnpm market-forever)
#   nohup scripts/run-forever.sh >> market.log 2>&1 &     to leave it running when the terminal closes
set -u
cd "$(dirname "$0")/.."

PAUSE_SECONDS="${RESTART_PAUSE_SECONDS:-10}"
stopping=0
trap 'stopping=1' INT TERM

while [ "$stopping" -eq 0 ]; do
  pnpm --silent market-run
  code=$?
  [ "$stopping" -eq 1 ] && break
  echo "$(date -u +%H:%M:%S) the market maker stopped (exit $code); starting it again in ${PAUSE_SECONDS}s"
  sleep "$PAUSE_SECONDS" &
  wait $!
done
echo "$(date -u +%H:%M:%S) stopped for good"

#!/usr/bin/env bash
# Runs the local market like a server: started when you log in, started again if it stops, and kept (the chain, its pools and the market maker's files) in a
# folder of its own between runs. It is a macOS login service (launchd), so it needs no terminal open, and it uses nothing but this machine.
#
#   scripts/market-service.sh install      start it now, and at every login
#   scripts/market-service.sh status       is it running, and what the last report said
#   scripts/market-service.sh logs         follow its log
#   scripts/market-service.sh explorer     the block explorer (Otterscan, in Docker), which Docker starts again by itself
#   scripts/market-service.sh stop         stop it, until `start` (the chain and its pools are kept)
#   scripts/market-service.sh start
#   scripts/market-service.sh uninstall    stop it for good and remove the service; the kept chain stays in MARKET_HOME unless you delete that folder
#
#   MARKET_HOME (default $APP/deployments/local)   where it is kept     CHAIN_PORT (default 8546)     STOCKS (default 1000: every stock there is)
set -u

APP="$(cd "$(dirname "$0")/.." && pwd)"
LABEL="com.sandworm.market-chain"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
MARKET_HOME="${MARKET_HOME:-$APP/deployments/local}"
PORT="${CHAIN_PORT:-8546}"
STOCKS="${STOCKS:-1000}"
DOMAIN="gui/$(id -u)"

# launchd starts a program with almost no PATH: it is given the folders of the tools the scripts use (node, pnpm, anvil, forge, cast, docker)
tool_path() {
  local folders="" tool
  for tool in node pnpm anvil forge cast docker; do
    local found; found="$(command -v "$tool" 2>/dev/null)" || continue
    folders="$folders:$(dirname "$found")"
  done
  echo "/usr/bin:/bin:/usr/sbin:/sbin$folders"
}

write_plist() {
  mkdir -p "$HOME/Library/LaunchAgents" "$MARKET_HOME"
  cat > "$PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key><array><string>/bin/bash</string><string>$APP/scripts/market-start.sh</string><string>--local</string></array>
  <key>WorkingDirectory</key><string>$APP</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key><string>$(tool_path)</string>
    <key>MARKET_HOME</key><string>$MARKET_HOME</string>
    <key>CHAIN_PORT</key><string>$PORT</string>
    <key>STOCKS</key><string>$STOCKS</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>30</integer>
  <key>StandardOutPath</key><string>$MARKET_HOME/market-chain.log</string>
  <key>StandardErrorPath</key><string>$MARKET_HOME/market-chain.log</string>
</dict>
</plist>
PLIST
}

case "${1:-}" in
  install)
    write_plist
    launchctl bootout "$DOMAIN/$LABEL" 2>/dev/null
    launchctl bootstrap "$DOMAIN" "$PLIST" && echo "installed: it is running, and starts at every login. Its log: $MARKET_HOME/market-chain.log"
    ;;
  start) launchctl bootstrap "$DOMAIN" "$PLIST" 2>/dev/null; launchctl kickstart "$DOMAIN/$LABEL" && echo "started" ;;
  stop) launchctl bootout "$DOMAIN/$LABEL" && echo "stopped (scripts/market-service.sh start brings it back; the chain is kept)" ;;
  uninstall)
    launchctl bootout "$DOMAIN/$LABEL" 2>/dev/null
    rm -f "$PLIST" && echo "removed. The chain is still in $MARKET_HOME: delete that folder to start from nothing"
    ;;
  status)
    if launchctl print "$DOMAIN/$LABEL" >/dev/null 2>&1; then echo "service: installed"; else echo "service: not installed or stopped"; fi
    echo "chain: block $(cast block-number --rpc-url "http://127.0.0.1:$PORT" 2>/dev/null || echo "- (not answering)")  on port $PORT"
    [ -s "$MARKET_HOME/report.json" ] && { echo "last report:"; cat "$MARKET_HOME/report.json"; }
    docker ps --filter name=otterscan --format 'explorer: {{.Status}}, http://localhost:5100' 2>/dev/null | grep . || echo "explorer: not running (scripts/market-service.sh explorer)"
    ;;
  logs) tail -n 40 -f "$MARKET_HOME/market-chain.log" ;;
  explorer)
    docker rm -f otterscan >/dev/null 2>&1
    docker run -d --restart unless-stopped -p 5100:80 --name otterscan -e ERIGON_URL="http://127.0.0.1:$PORT" otterscan/otterscan:latest \
      && echo "explorer at http://localhost:5100 (reads the chain on port $PORT; Docker starts it again by itself)"
    ;;
  *) sed -n '2,14p' "$0" | sed 's/^# \{0,1\}//'; exit 1 ;;
esac

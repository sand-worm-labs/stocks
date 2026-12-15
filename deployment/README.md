# Deploying Sandworm Stocks on Coolify

One server, managed by Coolify, with Traefik in front. Images are built in CI
and only pulled on the server, so a 6 GB server is enough (Coolify ~1 GB,
Stocks ~1.5-2.5 GB). Adapted from sandworm-web's `deployment/coolify`.

```
deployment/
  server/bootstrap.sh        fresh Ubuntu → Coolify host (firewall, swap, fail2ban, Coolify)
  docker/app.Dockerfile      web, mcp, agent, gas-keeper (one recipe, APP_DIR build arg); the api has apps/api/Dockerfile
  stack/docker-compose.yml   the product: database, api, web, realtime, mcp, agent, gas-keeper, Traefik routing
  stack/.env.example         every setting the stack reads
  down/                      the maintenance page, its own resource: up while the stack is down
.github/workflows/images.yml build → GHCR → deploy on Coolify
```

| Host | Service |
| --- | --- |
| `DOMAIN`, `www.DOMAIN` | web |
| `api.DOMAIN` | api |
| `ws.DOMAIN` | realtime (market and chat sockets) |
| `mcp.DOMAIN` | mcp |
| (internal) | agent, gas-keeper, database |

The api runs its migrations when it starts. The testnet market maker
(`apps/market-maker`) runs in the stack too: its settings (`TESTNET_RPC_URL`,
`MAINNET_RPC_URL`, `MARKET_MAKER_PRIVATE_KEY`, the four contract addresses,
`DRY_RUN=false`, ...) go in `.env`, and its `market.json` in `./market-maker`
beside the compose file, owned by uid 1000.

## Setting up the server

1. **Server.** Fresh **Ubuntu 22.04/24.04** (not a cPanel image: cPanel holds
   ports 80/443 and Coolify needs them). 2 vCPU / 6 GB is enough. Add your SSH key.
2. **DNS.** A records to the server's IP: `DOMAIN`, `www.`, `api.`, `ws.`, `mcp.`.
3. **Bootstrap.** As root on the server:
   ```bash
   scp deployment/server/bootstrap.sh root@<server>: && ssh root@<server> ./bootstrap.sh
   ```
4. **Coolify dashboard** over an SSH tunnel (its ports are closed to the internet):
   ```bash
   ssh -L 8000:localhost:8000 -L 6001:localhost:6001 -L 6002:localhost:6002 root@<server>
   ```
   Open http://localhost:8000 and create the admin account straight away.
5. **GHCR access** on the server, if the images are private:
   `docker login ghcr.io` with a GitHub token that can read packages.
6. **Maintenance page.** New resource → Docker Compose → this repo,
   `deployment/down/docker-compose.yml`, setting `DOMAIN`. Deploy it.
7. **The stack.** New resource → Docker Compose → this repo,
   `deployment/stack/docker-compose.yml`. Enter every setting from
   `stack/.env.example`. Deploy.
8. **CI.** In GitHub, environment `production`: variables
   `NEXT_PUBLIC_DYNAMIC_ENVIRONMENT_ID`, `COOLIFY_URL`, `COOLIFY_RESOURCE_UUID`
   (the stack's resource) and secret `COOLIFY_TOKEN` (Coolify > Keys & Tokens).
   From then on, a push to `main` builds the apps that changed and deploys. Run the workflow by hand to build all of them.

## Without Coolify (a plain Docker host)

The server at 153.75.250.72 runs this way: AlmaLinux with Docker CE, no Coolify.
Everything lives in `/opt/stocks`, as one compose project:

```
docker-compose.yml   stack/docker-compose.yml
down.yml, down.html  down/
traefik.yml          traefik/docker-compose.yml (named as Coolify's proxy, so the labels work unchanged)
deploy.sh            server/deploy.sh: pull, up -d, prune
.env                 every setting from stack/.env.example (root only)
```

The server needs `docker login ghcr.io` with a token that can read packages.
CI deploys with the `production` environment's `DEPLOY_HOST`,
`DEPLOY_KNOWN_HOSTS` and secret `DEPLOY_SSH_KEY`. That key's line in root's
`authorized_keys` starts `command="/opt/stocks/deploy.sh"`, so it can run
nothing else. By hand: `ssh root@<server> /opt/stocks/deploy.sh`.

## Day to day

- **Deploy:** push to `main`, or run the `images` workflow by hand.
- **Roll back:** set `IMAGE_TAG` to `production-<sha>` of a good build and redeploy.
- **Logs and restarts:** in Coolify, per service.
- **Backups:** Coolify > the database > Backups, scheduled daily.

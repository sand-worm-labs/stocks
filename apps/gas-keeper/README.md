# Gas keeper

Keeps our testnet wallets holding at least 0.01 Base Sepolia ETH (`MIN_ETH`), so the market maker and the others never stop for want of gas. It looks at each wallet in
`WATCHED_ADDRESSES` every minute and, when one has less, asks Coinbase's faucet (CDP) for more until it has that much again.

```
cp .env.example .env     # the CDP key, and the wallets to keep
pnpm install
pnpm start               # pnpm dev from the repo root runs it with the other apps
```

- The faucet pays 0.0001 ETH a claim and allows about 1000 claims a day, so a wallet can be raised by 0.1 ETH a day at most. A refusal is logged and tried again on
  the next look.
- A wallet that has enough is never asked for, so running it all day costs nothing.
- The market maker's wallet is the `deployer` in `../market-maker/deployments/base-sepolia/addresses.json`.

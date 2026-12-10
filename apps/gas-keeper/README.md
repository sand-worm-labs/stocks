# Gas keeper

Claims Base Sepolia ETH from Coinbase's faucet (CDP) all day for our testnet wallets, so the market maker and the API's gas wallet don't stop for want of gas. By default
the market maker is claimed 0.07 ETH a day and the gas wallet 0.03, spread evenly over the day. `DAILY_SHARES` says otherwise.

```
cp .env.example .env     # the CDP key
pnpm install
pnpm start               # pnpm dev from the repo root runs it with the other apps
```

- The faucet pays 0.0001 ETH a claim and allows 1000 claims in 24 hours, so 0.1 ETH a day is the most the shares can add up to and still be met.
- A refused claim is logged, tried again a minute later and made up once the faucet gives again.
- The API's Coinbase fallback and any other keeper running with the same key draw on the same limit.
- The market maker's wallet is the `deployer` in `../market-maker/deployments/base-sepolia/addresses.json`.

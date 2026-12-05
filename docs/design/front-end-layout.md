# Front end layout

A guide for cleaning up `apps/web`: where front-end code goes, following Scaffold-ETH 2's layout. The back end is not part of this work.

## Layout

Only the layout is borrowed. Wallets stay on Dynamic, chain reads stay on viem, and the design does not change. A step moves files and fixes
imports, nothing else. All paths are under `apps/web/src`.

| Code | Goes to |
| --- | --- |
| Components one page uses | `app/<page>/_components/` |
| Components several pages use | `components/` |
| Wallet, faucet and network components | `components/scaffold-eth/` |
| Hooks that send to or read the chain | `hooks/scaffold-eth/` |
| Chains and token addresses | `scaffold.config.ts` |
| ABIs and contract addresses | `contracts/` |
| Chain helpers | `utils/scaffold-eth/` |
| Chain clients | `services/web3/` |

`lib/money` stays where it is.

Order: the onchain code first, then one page at a time starting with Markets, then what is shared.

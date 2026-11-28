import { parseAbi } from "viem"

// apps/contracts/src/testnet/StockFaucet.sol
export const faucetAbi = parseAbi([
  "function tokenCount() view returns (uint256)",
  "function tokens(uint256 index) view returns (address)",
  "function amountPerToken() view returns (uint256)",
  "function COOLDOWN() view returns (uint256)",
  "function lastClaim(address account, address token) view returns (uint256)",
  "function claim(address token)",
  "function claimMany(address[] list)",
])

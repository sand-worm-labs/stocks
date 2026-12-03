import { parseAbi } from "viem";

// apps/contracts/src/testnet/market/CashFaucet.sol
export const cashFaucetAbi = parseAbi([
  "function cash() view returns (address)",
  "function amountPerClaim() view returns (uint256)",
  "function COOLDOWN() view returns (uint256)",
  "function lastClaim(address account) view returns (uint256)",
  "function remaining() view returns (uint256)",
  "function claim()",
]);

import { parseAbi } from "viem";

export const registryAbi = parseAbi([
  "function all() view returns (address[])",
  "function list((address token, address pool, address router, int24 tickSpacing) setup)",
]);

export const basketFactoryAbi = parseAbi([
  "function count() view returns (uint256)",
  "function basketAt(uint256 position) view returns (address)",
]);

export const basketAbi = parseAbi([
  "function keeper() view returns (address)",
  "function phase() view returns (uint8)",
  "function pendingUsdc() view returns (uint256)",
  "function lastRoundAt() view returns (uint256)",
  "function roundInterval() view returns (uint256)",
  "function startRound()",
  "function step(uint256 count)",
]);

export const fundAbi = parseAbi([
  "function vault() view returns (address)",
  "event Invested(address indexed person, uint256 amount, uint256 shares)",
]);

export const vaultAbi = parseAbi([
  "function executor() view returns (address)",
  "function stockCount() view returns (uint256)",
  "function stockList(uint256 position) view returns (address)",
  "function rules() view returns (uint256 budget, uint16 maxWeightBps, uint256 minPoolDepth, uint16 maxSlippageBps, uint16 stopLossBps, uint16 takeProfitBps, uint16 portfolioStopBps, uint32 pauseSeconds, bool approvalRequired)",
  "function buy(address token, uint256 usdcIn, uint256 minOut)",
  "function exitStock(address token)",
  "function exitAll()",
]);

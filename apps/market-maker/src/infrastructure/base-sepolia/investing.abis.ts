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

export const fundAbi = parseAbi(["function vault() view returns (address)"]);

export const vaultAbi = parseAbi([
  "event Deposited(uint256 amount)",
  "function executor() view returns (address)",
  "function stockCount() view returns (uint256)",
  "function stockList(uint256 position) view returns (address)",
  "function rules() view returns (uint256 budget, uint16 maxWeightBps, uint256 minPoolDepth, uint16 maxSlippageBps, uint16 stopLossBps, uint16 takeProfitBps, uint16 portfolioStopBps, uint32 pauseSeconds, bool approvalRequired)",
  "function buy(address token, uint256 usdcIn, uint256 minOut)",
  "function exitStock(address token)",
  "function exitAll()",
  // Only a vault with every rule in it has these
  "function VERSION() view returns (uint256)",
  "function signalOf(address stock, uint8 code) view returns (uint64 asOf, uint64 soldAt, bool isYes, bool hasSold)",
  "function reactive() view returns (address)",
  "function buyNeedsSignal() view returns (bool)",
  "function sellsOnSignal() view returns (bool)",
  "function fallSellBps() view returns (uint16)",
  "function owed(address stock) view returns (uint256)",
  "function approvedToBuy() view returns (uint256)",
  "function maxInvested() view returns (uint256)",
  "function costBasis(address stock) view returns (uint256)",
  "function highWatermark() view returns (uint256)",
  "function totalValue() view returns (uint256)",
  "function trailingStopBps() view returns (uint16)",
  "function poke()",
]);

// The contract on the Reactive Network that a vault names, and that signals go to
export const vaultReactiveAbi = parseAbi([
  "function sendSignal(address stock, uint8 code, int256 value, uint64 asOf)",
]);

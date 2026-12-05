import { parseAbi } from "viem";

// apps/contracts/src/basket
export const basketFactoryAbi = parseAbi([
  "struct BasketSettings { string name; string symbol; address curator; address keeper; uint8 weighting; uint16 topN; address readings; uint16 cashBps; uint16 maxSlippageBps; uint256 minPoolDepth; uint16 driftBps; uint256 roundInterval; bool isPrivate; }",
  "function create(BasketSettings settings, address[] stocks, uint256[] customWeights) returns (address)",
  "event BasketCreated(address indexed basket, address indexed curator, address indexed keeper, string name, string symbol)",
]);

export const indexBasketAbi = parseAbi([
  "function totalSupply() view returns (uint256)",
  "function balanceOf(address) view returns (uint256)",
  "function pendingUsdc() view returns (uint256)",
  "function totalDeposited() view returns (uint256)",
  "function currentEpoch() view returns (uint256)",
  "function deposited(uint256 epoch, address person) view returns (uint256)",
  "function epochRate(uint256 epoch) view returns (uint256)",
  "function curator() view returns (address)",
  "function isPrivate() view returns (bool)",
  "function phase() view returns (uint8)",
  "function requestDeposit(uint256 amount)",
  "function cancelDeposit(uint256 epoch, uint256 amount)",
  "function claim(uint256 epoch)",
  "function redeem(uint256 shares, uint256 count)",
]);

// apps/contracts/src/fund/StrategyFund.sol and the vault it holds
export const strategyFundAbi = parseAbi([
  "struct Rules { uint256 budget; uint16 maxWeightBps; uint256 minPoolDepth; uint16 maxSlippageBps; uint16 stopLossBps; uint16 takeProfitBps; uint16 portfolioStopBps; uint32 pauseSeconds; bool approvalRequired; }",
  "struct StockSetup { address token; address pool; address router; int24 tickSpacing; }",
  "constructor(string name_, string symbol_, address callbackSender, address usdc_, address executor, Rules rules, StockSetup[] setups)",
  "function vault() view returns (address)",
  "function totalSupply() view returns (uint256)",
  "function balanceOf(address) view returns (uint256)",
  "function invest(uint256 amount, uint256 leastShares) returns (uint256)",
  "function leave(uint256 shares)",
]);

export const fundVaultAbi = parseAbi([
  "function totalValue() view returns (uint256)",
]);

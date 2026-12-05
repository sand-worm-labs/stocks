import { parseAbi } from "viem";

// apps/contracts/src/basket
export const basketFactoryAbi = parseAbi([
  "struct BasketSettings { string name; string symbol; address curator; address keeper; uint8 weighting; uint16 topN; address readings; uint16 cashBps; uint16 maxSlippageBps; uint256 minPoolDepth; uint16 driftBps; uint256 roundInterval; bool isPrivate; }",
  "function create(BasketSettings settings, address[] stocks, uint256[] customWeights, bytes32 ref) returns (address)",
  "event BasketCreated(address indexed basket, address indexed curator, address indexed keeper, string name, string symbol, bytes32 ref)",
]);

export const vaultMakerAbi = parseAbi([
  "function makeVault(bytes code, bytes args, string details) returns (address)",
  "function makeFund(bytes code, bytes args, string details) returns (address)",
  "event VaultMade(address indexed owner, address indexed vault, string details)",
  "event FundMade(address indexed manager, address indexed fund, address vault, string details)",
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
  "struct Schedule { uint8 every; uint8 interval; uint8 weekdays; uint8 day; uint8 month; uint32 from; }",
  "struct MoreRules { uint256 maxPerBuy; uint256 maxInvested; uint16 trailingStopBps; uint32 minHoldSeconds; uint64 sellAfter; bool buyNeedsSignal; bool sellsOnSignal; uint16 fallSellBps; Schedule schedule; uint256[] limitBuy; uint256[] limitSell; }",
  "constructor(address manager_, string name_, string symbol_, address callbackSender, address usdc_, address executor, Rules rules, StockSetup[] setups, MoreRules more)",
  "function vault() view returns (address)",
  "function totalSupply() view returns (uint256)",
  "function balanceOf(address) view returns (uint256)",
  "function invest(uint256 amount, uint256 leastShares) returns (uint256)",
  "function leave(uint256 shares)",
]);

// The vault a fund holds, and the same contract deployed on its own as a person's private vault
export const strategyVaultAbi = parseAbi([
  "struct Rules { uint256 budget; uint16 maxWeightBps; uint256 minPoolDepth; uint16 maxSlippageBps; uint16 stopLossBps; uint16 takeProfitBps; uint16 portfolioStopBps; uint32 pauseSeconds; bool approvalRequired; }",
  "struct StockSetup { address token; address pool; address router; int24 tickSpacing; }",
  "struct Schedule { uint8 every; uint8 interval; uint8 weekdays; uint8 day; uint8 month; uint32 from; }",
  "struct MoreRules { uint256 maxPerBuy; uint256 maxInvested; uint16 trailingStopBps; uint32 minHoldSeconds; uint64 sellAfter; bool buyNeedsSignal; bool sellsOnSignal; uint16 fallSellBps; Schedule schedule; uint256[] limitBuy; uint256[] limitSell; }",
  "constructor(address owner_, address callbackSender, address usdc_, address executor_, Rules rules_, StockSetup[] setups, MoreRules more)",
  "function owner() view returns (address)",
  "function rules() view returns (uint256 budget, uint16 maxWeightBps, uint256 minPoolDepth, uint16 maxSlippageBps, uint16 stopLossBps, uint16 takeProfitBps, uint16 portfolioStopBps, uint32 pauseSeconds, bool approvalRequired)",
  "function stockCount() view returns (uint256)",
  "function stockList(uint256 position) view returns (address)",
  "function totalValue() view returns (uint256)",
  "function deposit(uint256 amount)",
  "function VERSION() view returns (uint256)",
  "function maxPerBuy() view returns (uint256)",
  "function approvedToBuy() view returns (uint256)",
  "function owed(address stock) view returns (uint256)",
  "function approveBuying(uint256 amount)",
  "function withdrawPart(uint256 part, uint256 whole, address to)",
]);

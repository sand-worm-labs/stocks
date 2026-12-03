import { parseAbi } from "viem";

// apps/contracts/src/testnet/market: StockFaucet, StockPoolFactory, StockPool
export const stockFaucetAbi = parseAbi([
  "function tokenCount() view returns (uint256)",
  "function tokens(uint256 index) view returns (address)",
]);
export const poolFactoryAbi = parseAbi([
  "function getPool(address tokenA, address tokenB, int24 tickSpacing) view returns (address)",
]);
export const stockPoolAbi = parseAbi([
  "function reserves() view returns (uint256 reserve0, uint256 reserve1)",
  "function token0() view returns (address)",
  "function feeBps() view returns (uint16)",
]);

// apps/contracts/src/testnet/market/StockBasket.sol
export const basketAbi = parseAbi([
  "struct Leg { address stock; uint256 amountIn; uint256 minOut; }",
  "function buy(bytes32 ref, Leg[] legs, uint256 deadline)",
  "function sell(bytes32 ref, Leg[] legs, uint256 deadline)",
  "event Bought(address indexed trader, bytes32 indexed ref, address indexed stock, uint256 usdcIn, uint256 stockOut)",
  "event Sold(address indexed trader, bytes32 indexed ref, address indexed stock, uint256 stockIn, uint256 usdcOut)",
]);

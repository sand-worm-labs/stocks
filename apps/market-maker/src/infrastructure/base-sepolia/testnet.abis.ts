import { parseAbi } from "viem"

// apps/contracts/src/testnet/market/StockFaucet.sol
export const faucetAbi = parseAbi([
  "function stockBySymbol(bytes32 symbolHash) view returns (address)",
  "function createStock(string name, string symbol) returns (address)",
  "function ownerMint(address token, address to, uint256 amount)",
])

// TestUSDC and TestStock
export const tokenAbi = parseAbi([
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function mint(address to, uint256 amount)",
])

// apps/contracts/src/testnet/market/StockRouter.sol, shaped like Slipstream's SwapRouter
export const routerAbi = parseAbi([
  "function exactInputSingle((address tokenIn, address tokenOut, int24 tickSpacing, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96) params) payable returns (uint256 amountOut)",
])

// apps/contracts/src/testnet/market/StockPoolFactory.sol: the pools of our own market. The tokens may be given in either order.
export const stockPoolFactoryAbi = parseAbi([
  "function getPool(address tokenA, address tokenB, int24 tickSpacing) view returns (address)",
  "function createPool(address tokenA, address tokenB, int24 tickSpacing, uint16 feeBps) returns (address)",
])

// apps/contracts/src/testnet/market/StockPool.sol
export const stockPoolAbi = parseAbi([
  "function slot0() view returns (uint160 sqrtPriceX96, int24 tick, uint16, uint16, uint16, bool)",
  "function liquidity() view returns (uint128)",
  "function reserves() view returns (uint256 reserve0, uint256 reserve1)",
  "function token0() view returns (address)",
  "function token1() view returns (address)",
  "function sync()",
])

import { parseAbi } from "viem"

export const uniswapV3PoolAbi = parseAbi([
  "function slot0() view returns (uint160 sqrtPriceX96, int24 tick, uint16 observationIndex, uint16 observationCardinality, uint16 observationCardinalityNext, uint8 feeProtocol, bool unlocked)",
  "function liquidity() view returns (uint128)",
])

export const slipstreamPoolAbi = parseAbi([
  "function slot0() view returns (uint160 sqrtPriceX96, int24 tick, uint16 observationIndex, uint16 observationCardinality, uint16 observationCardinalityNext, bool unlocked)",
  "function liquidity() view returns (uint128)",
])

export const uniswapV4StateViewAbi = parseAbi([
  "function getSlot0(bytes32 poolId) view returns (uint160 sqrtPriceX96, int24 tick, uint24 protocolFee, uint24 lpFee)",
  "function getLiquidity(bytes32 poolId) view returns (uint128)",
])

// Both pool kinds answer these, and `fee()` is in hundredths of a basis point
export const mainnetShapeAbi = parseAbi([
  "function token0() view returns (address)",
  "function token1() view returns (address)",
  "function tickSpacing() view returns (int24)",
  "function fee() view returns (uint24)",
])

// Aerodrome's Slipstream factories keep a list of every pool they have made, so the pools can be read as they stand, with no history
export const slipstreamFactoryAbi = parseAbi([
  "function allPoolsLength() view returns (uint256)",
  "function allPools(uint256 index) view returns (address)",
])

export const erc20Abi = parseAbi(["function symbol() view returns (string)", "function decimals() view returns (uint8)"])

export const uniswapV3FactoryAbi = parseAbi(["function getPool(address tokenA, address tokenB, uint24 fee) view returns (address)"])

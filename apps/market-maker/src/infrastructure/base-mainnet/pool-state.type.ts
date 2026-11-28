// What is read of a pool: its price as a square root times 2^96, the tick that is, its depth, and the block it was read at
export type PoolState = {
  sqrtPriceX96: bigint
  tick: number
  mainnetBlock: bigint
  liquidity: bigint
}

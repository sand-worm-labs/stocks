// The faucet gives each account a claim once a cooldown: an account that never claimed (a last claim of 0) is ready at once
export function computeReadyAt(
  lastClaim: bigint,
  cooldownSeconds: bigint
): bigint {
  return lastClaim === 0n ? 0n : lastClaim + cooldownSeconds;
}

export function isReady(
  lastClaim: bigint,
  nowSeconds: bigint,
  cooldownSeconds: bigint
): boolean {
  return nowSeconds >= computeReadyAt(lastClaim, cooldownSeconds);
}

// "3h 20m", or "5m" when it is under an hour
export function waitText(seconds: bigint): string {
  const minutes = Number((seconds + 59n) / 60n);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours > 0 ? `${hours}h ${rest}m` : `${rest}m`;
}

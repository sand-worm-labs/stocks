// A pool's stock is called what the real token is. The faucet takes letters and digits only, so the dot of BRK.Bc goes; a stock is told apart from the real
// token by being on another chain.
export function testSymbolOf(symbol: string): string {
  return symbol.replace(/[^A-Za-z0-9]/g, "")
}

// The faucet refuses a name longer than this many bytes
const MAX_NAME_BYTES = 48

// The real token's name, cut to what the faucet takes; the symbol when the real name is not known
export function testNameOf(companyName: string | undefined, symbol: string): string {
  const name = companyName?.trim()
  if (!name) return symbol
  let fitted = name
  while (Buffer.byteLength(fitted) > MAX_NAME_BYTES) fitted = fitted.slice(0, -1)
  return fitted.trimEnd()
}

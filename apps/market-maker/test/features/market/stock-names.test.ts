import { describe, expect, it } from "vitest"
import { testNameOf, testSymbolOf } from "../../../src/features/market/stock-names.js"

describe("stock names", () => {
  it("calls a stock what the real token is, with only the letters and digits the faucet takes", () => {
    expect(testSymbolOf("NVDAc")).toBe("NVDAc")
    expect(testSymbolOf("BRK.Bc")).toBe("BRKBc")
    expect(testSymbolOf("Uc")).toBe("Uc")
  })

  it("names it what the real company is called, cut to what the faucet takes", () => {
    expect(testNameOf("NVIDIA Corporation", "NVDAc")).toBe("NVIDIA Corporation")
    expect(testNameOf(undefined, "NVDAc")).toBe("NVDAc")
    expect(testNameOf("  ", "NVDAc")).toBe("NVDAc")
    const long = testNameOf("Taiwan Semiconductor Manufacturing Company Limited", "TSMc")
    expect(Buffer.byteLength(long)).toBeLessThanOrEqual(48)
    expect(long.startsWith("Taiwan Semiconductor")).toBe(true)
  })
})

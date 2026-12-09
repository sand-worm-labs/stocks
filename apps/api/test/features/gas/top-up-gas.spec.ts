import { parseEther } from "viem";

import { type GasChain, topUpGas } from "@/features/gas/top-up-gas";

const WALLET = "0x1111111111111111111111111111111111111111";
const MIN = parseEther("0.00005");

const chainWith = (balance: string, ...gives: boolean[]) => {
  const sources = (gives.length ? gives : [true]).map(isGiven =>
    jest.fn().mockResolvedValue(isGiven)
  );
  const chain: GasChain = {
    balanceOf: async () => parseEther(balance),
    sources,
  };
  return { chain, sources };
};

describe("topUpGas", () => {
  it("gives a wallet with too little what it needs to pay for its transactions", async () => {
    const { chain, sources } = chainWith("0");
    await expect(topUpGas(chain, WALLET, MIN)).resolves.toBe("sent");
    expect(sources[0]).toHaveBeenCalledWith(WALLET);
  });

  it("leaves a wallet that has enough alone, so asking again gives nothing", async () => {
    const { chain, sources } = chainWith("0.0001");
    await expect(topUpGas(chain, WALLET, MIN)).resolves.toBe("enough");
    expect(sources[0]).not.toHaveBeenCalled();
  });

  it("asks Coinbase's faucet when the app wallet could not send it", async () => {
    const { chain, sources } = chainWith("0", false, true);
    await expect(topUpGas(chain, WALLET, MIN)).resolves.toBe("sent");
    expect(sources[1]).toHaveBeenCalledWith(WALLET);
  });

  it("doesn't ask the faucet when the app wallet has given", async () => {
    const { chain, sources } = chainWith("0", true, true);
    await topUpGas(chain, WALLET, MIN);
    expect(sources[1]).not.toHaveBeenCalled();
  });

  it("says so when nothing could send it", async () => {
    const { chain } = chainWith("0", false, false);
    await expect(topUpGas(chain, WALLET, MIN)).resolves.toBe("limited");
  });
});

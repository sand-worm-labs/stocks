import { parseEther } from "viem";

import { type GasChain, topUpGas } from "@/features/gas/top-up-gas";

const WALLET = "0x1111111111111111111111111111111111111111";
const MIN = parseEther("0.00005");

const chainWith = (balance: string, isGiven = true) => {
  const give = jest.fn().mockResolvedValue(isGiven);
  const chain: GasChain = { balanceOf: async () => parseEther(balance), give };
  return { chain, give };
};

describe("topUpGas", () => {
  it("gives a wallet with too little what it needs to pay for its transactions", async () => {
    const { chain, give } = chainWith("0");
    await expect(topUpGas(chain, WALLET, MIN)).resolves.toBe("sent");
    expect(give).toHaveBeenCalledWith(WALLET);
  });

  it("leaves a wallet that has enough alone, so asking again gives nothing", async () => {
    const { chain, give } = chainWith("0.0001");
    await expect(topUpGas(chain, WALLET, MIN)).resolves.toBe("enough");
    expect(give).not.toHaveBeenCalled();
  });

  it("says so when the app wallet could not send it", async () => {
    const { chain } = chainWith("0", false);
    await expect(topUpGas(chain, WALLET, MIN)).resolves.toBe("limited");
  });
});

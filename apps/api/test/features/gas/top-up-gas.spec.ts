import { parseEther } from "viem";

import { type GasChain, topUpGas } from "@/features/gas/top-up-gas";

const WALLET = "0x1111111111111111111111111111111111111111";
const limits = { min: parseEther("0.00005"), drip: parseEther("0.0002") };

const chainWith = (wallet: string, tank: string) => {
  const send = jest.fn().mockResolvedValue(undefined);
  const chain: GasChain = {
    balanceOf: async () => parseEther(wallet),
    tankBalance: async () => parseEther(tank),
    send,
  };
  return { chain, send };
};

describe("topUpGas", () => {
  it("gives a wallet with too little what it needs to pay for its transactions", async () => {
    const { chain, send } = chainWith("0", "1");
    await expect(topUpGas(chain, WALLET, limits)).resolves.toBe("sent");
    expect(send).toHaveBeenCalledWith(WALLET, limits.drip);
  });

  it("leaves a wallet that has enough alone, so asking again gives nothing", async () => {
    const { chain, send } = chainWith("0.0001", "1");
    await expect(topUpGas(chain, WALLET, limits)).resolves.toBe("enough");
    expect(send).not.toHaveBeenCalled();
  });

  it("says so when the tank has run out, and sends nothing", async () => {
    const { chain, send } = chainWith("0", "0.0001");
    await expect(topUpGas(chain, WALLET, limits)).resolves.toBe("empty");
    expect(send).not.toHaveBeenCalled();
  });
});

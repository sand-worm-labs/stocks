import type { AccountsService } from "@/features/accounts/accounts.service";
import { GasService } from "@/features/gas/gas.service";

const gas = {
  walletKey: undefined as string | undefined,
  coinbase: undefined as { keyId: string; keySecret: string } | undefined,
  minEth: "0.00005",
};
const verify = jest.fn();
jest.mock("@/config/settings", () => ({
  settings: () => ({ gas, auth: { dynamicEnvironmentId: "env" } }),
}));
// Coinbase's SDK is ESM that Jest can't load, and nothing here reaches it: whose wallet it is is decided first
jest.mock("@/infrastructure/coinbase-faucet/coinbase-faucet", () => ({
  createCoinbaseFaucet: jest.fn(),
}));
jest.mock("@/features/auth/dynamic/dynamic-token", () => ({
  verifyDynamicToken: (...args: unknown[]) => verify(...args),
}));

const MINE = "0x1111111111111111111111111111111111111111";
const THEIRS = "0x2222222222222222222222222222222222222222";
const service = new GasService({
  wallets: async () => [MINE],
} as unknown as AccountsService);

describe("GasService", () => {
  it("gives nothing when neither an app wallet nor a Coinbase key is set up", async () => {
    gas.walletKey = undefined;
    gas.coinbase = undefined;
    await expect(service.ensure("u1", MINE)).resolves.toEqual({
      status: "off",
    });
  });

  it("refuses a wallet that isn't the person's own, so nobody can have the app wallet give to addresses of their choosing", async () => {
    gas.walletKey = "0xkey";
    await expect(service.ensure("u1", THEIRS)).rejects.toThrow(
      /one of your wallets/
    );
  });

  it("still guards whose wallet it is when only Coinbase's faucet is set up", async () => {
    gas.walletKey = undefined;
    gas.coinbase = { keyId: "id", keySecret: "secret" };
    await expect(service.ensure("u1", THEIRS)).rejects.toThrow(
      /one of your wallets/
    );
    gas.coinbase = undefined;
  });

  describe("a wallet made after the person signed in", () => {
    const NEW = "0x3333333333333333333333333333333333333333";

    beforeEach(() => {
      gas.walletKey = "0xkey";
      verify.mockReset();
      // The app wallet itself does not send: what is under test is whose wallet it is
      jest
        .spyOn(service as unknown as { run: () => Promise<string> }, "run")
        .mockResolvedValue("sent");
    });

    it("is given gas when the token Dynamic has now names it, as a new email or Google sign-in's wallet is made just after it", async () => {
      verify.mockResolvedValue({ id: "d1", wallets: [NEW] });
      await expect(service.ensure("u1", NEW, "jwt")).resolves.toEqual({
        status: "sent",
      });
    });

    it("is refused when the token doesn't name it, or isn't one Dynamic made", async () => {
      verify.mockResolvedValue({ id: "d1", wallets: [MINE] });
      await expect(service.ensure("u1", NEW, "jwt")).rejects.toThrow(
        /one of your wallets/
      );
      verify.mockRejectedValue(new Error("bad token"));
      await expect(service.ensure("u1", NEW, "forged")).rejects.toThrow(
        /one of your wallets/
      );
    });
  });
});

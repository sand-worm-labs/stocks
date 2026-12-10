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
const keep = jest.fn();
const everyWallet = jest.fn();
const service = new GasService({
  wallets: async () => [MINE],
  everyWallet,
  ensure: keep,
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

  describe("at sign-in", () => {
    let run: jest.SpyInstance;

    beforeEach(() => {
      run = jest
        .spyOn(service as unknown as { run: () => Promise<string> }, "run")
        .mockResolvedValue("sent");
    });
    afterEach(() => run.mockRestore());

    it("starts a top-up for every wallet the person signed in with", () => {
      gas.walletKey = "0xkey";
      service.afterSignIn([MINE.toUpperCase().replace("0X", "0x"), THEIRS]);
      expect(run.mock.calls).toEqual([[MINE], [THEIRS]]);
    });

    it("starts nothing when neither an app wallet nor a Coinbase key is set up", () => {
      gas.walletKey = undefined;
      gas.coinbase = undefined;
      service.afterSignIn([MINE]);
      expect(run).not.toHaveBeenCalled();
    });

    it("is one top-up when the first transaction asks while sign-in's is still going", async () => {
      gas.walletKey = "0xkey";
      // Sign-in's top-up is still waiting for its transaction to land when the first one asks
      let land = (_status: string) => undefined as void;
      run.mockReturnValue(new Promise<string>(resolve => (land = resolve)));
      service.afterSignIn([MINE]);
      const asked = service.ensure("u1", MINE);
      await new Promise(resolve => setImmediate(resolve));
      land("sent");
      await expect(asked).resolves.toEqual({ status: "sent" });
      expect(run).toHaveBeenCalledTimes(1);
    });
  });

  describe("the sweep", () => {
    let run: jest.SpyInstance;

    beforeEach(() => {
      gas.walletKey = "0xkey";
      everyWallet.mockReset().mockResolvedValue([MINE, THEIRS]);
      run = jest
        .spyOn(service as unknown as { run: () => Promise<string> }, "run")
        .mockResolvedValue("sent");
    });
    afterEach(() => run.mockRestore());

    it("tops up every kept wallet, and one that fails doesn't hold up the rest", async () => {
      run.mockRejectedValueOnce(new Error("no answer"));
      await service.topUpEveryone();
      expect(run.mock.calls).toEqual([[MINE], [THEIRS]]);
    });

    it("is one sweep when the next is due while it is still going", async () => {
      await Promise.all([service.topUpEveryone(), service.topUpEveryone()]);
      expect(everyWallet).toHaveBeenCalledTimes(1);
    });

    it("reads no wallets when neither an app wallet nor a Coinbase key is set up", async () => {
      gas.walletKey = undefined;
      gas.coinbase = undefined;
      await service.topUpEveryone();
      expect(everyWallet).not.toHaveBeenCalled();
    });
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
      expect(keep).toHaveBeenCalledWith("u1", [NEW], expect.any(Number));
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

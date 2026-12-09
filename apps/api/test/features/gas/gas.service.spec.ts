import type { AccountsService } from "@/features/accounts/accounts.service";
import { GasService } from "@/features/gas/gas.service";

const gas = {
  cdpKeyId: undefined as string | undefined,
  cdpKeySecret: undefined as string | undefined,
  minEth: "0.00005",
};
jest.mock("@/config/settings", () => ({ settings: () => ({ gas }) }));

const MINE = "0x1111111111111111111111111111111111111111";
const THEIRS = "0x2222222222222222222222222222222222222222";
const service = new GasService({
  wallets: async () => [MINE],
} as unknown as AccountsService);

describe("GasService", () => {
  it("gives nothing when no faucet key is set up", async () => {
    gas.cdpKeyId = undefined;
    await expect(service.ensure("u1", MINE)).resolves.toEqual({
      status: "off",
    });
  });

  it("refuses a wallet that isn't the person's own, so nobody can have the faucet give to addresses of their choosing", async () => {
    gas.cdpKeyId = "id";
    gas.cdpKeySecret = "secret";
    await expect(service.ensure("u1", THEIRS)).rejects.toThrow(
      /one of your wallets/
    );
  });
});

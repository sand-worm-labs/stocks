import type { FastifyReply, FastifyRequest } from "fastify";

import type { AccountsService } from "@/features/accounts/accounts.service";
import { SessionController } from "@/features/auth/core/session.controller";
import type { SandwormSession } from "@/features/auth/sandworm/sandworm-session.service";
import type { GasService } from "@/features/gas/gas.service";

jest.mock("@/features/auth/dynamic/identity", () => ({
  identify: async () => ({ id: "user-1", wallets: [] }),
  ProviderUnavailableError: class extends Error {},
}));
jest.mock("@/features/auth/core/token", () => ({
  signSession: async () => "session",
}));
// Coinbase's SDK is ESM that Jest can't load, and nothing here reaches it
jest.mock("@/infrastructure/coinbase-faucet/coinbase-faucet", () => ({
  createCoinbaseFaucet: jest.fn(),
}));

const signIn = async (hasAccount: boolean) => {
  const accounts = { exists: async () => hasAccount, ensure: jest.fn() };
  const reply = {
    header: jest.fn(),
    setCookie: jest.fn(),
    clearCookie: jest.fn(),
  };
  const controller = new SessionController(
    accounts as unknown as AccountsService,
    {} as SandwormSession,
    { afterSignIn: jest.fn() } as unknown as GasService
  );

  const answer = await controller.signIn(
    { token: "dynamic" },
    { headers: {} } as FastifyRequest,
    reply as unknown as FastifyReply
  );
  const cookies = reply.setCookie.mock.calls.map(([name]) => name);
  return { answer, cookies };
};

describe("signing in", () => {
  it("takes someone new through onboarding", async () => {
    const { answer, cookies } = await signIn(false);

    expect(answer.onboarded).toBe(false);
    expect(cookies).not.toContain("sw_onboarded");
  });

  it("skips onboarding for someone with an account", async () => {
    const { answer, cookies } = await signIn(true);

    expect(answer.onboarded).toBe(true);
    expect(cookies).toContain("sw_onboarded");
  });
});

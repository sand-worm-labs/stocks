import type { FastifyReply, FastifyRequest } from "fastify";

import { SandwormConnectController } from "@/features/auth/sandworm/sandworm-connect.controller";
import type { SandwormSession } from "@/features/auth/sandworm/sandworm-session.service";
import { seal } from "@/features/auth/sandworm/sandworm-token";
import { stubEnv, unstubAllEnvs } from "../../../support/env";

const ME = {
  ownerId: "11111111-1111-4111-8111-111111111111",
  isAgent: false,
  isAppAgent: false,
};

jest.mock("@/features/auth/sandworm/sandworm-connect", () => ({
  ...jest.requireActual("@/features/auth/sandworm/sandworm-connect"),
  startConnect: jest.fn().mockResolvedValue({
    url: "https://sandworm.test/api/oauth/authorize?x=1",
    sealed: "sealed-cookie",
  }),
  finishConnect: jest.fn(),
}));
import { finishConnect } from "@/features/auth/sandworm/sandworm-connect";

const keep = jest.fn();
const controller = new SandwormConnectController({
  keep,
} as unknown as SandwormSession);
const reply = () =>
  ({
    setCookie: jest.fn(),
    clearCookie: jest.fn(),
    redirect: jest.fn(),
  }) as unknown as FastifyReply &
    Record<"setCookie" | "clearCookie" | "redirect", jest.Mock>;
const request = (cookies: Record<string, string> = {}) =>
  ({ headers: {}, cookies }) as unknown as FastifyRequest;

beforeEach(() => {
  stubEnv("APP_URL", "https://stocks.test");
  stubEnv("AUTH_SECRET", "a-secret-that-is-at-least-thirty-two-characters");
  keep.mockReset();
  jest.mocked(finishConnect).mockReset();
});
afterEach(unstubAllEnvs);

describe("Connect Sandworm", () => {
  it("keeps what is needed to check the way back in a cookie, and sends them to Sandworm", async () => {
    const answer = reply();
    await controller.connect(ME, "/strategies", request(), answer);

    expect(answer.setCookie).toHaveBeenCalledWith(
      "sw_connect",
      "sealed-cookie",
      expect.objectContaining({ httpOnly: true, sameSite: "lax" })
    );
    expect(answer.redirect).toHaveBeenCalledWith(
      "https://sandworm.test/api/oauth/authorize?x=1",
      302
    );
  });

  it("keeps their login and sends them back to the page they left", async () => {
    const login = { access: { value: "a" } };
    jest
      .mocked(finishConnect)
      .mockResolvedValue({ login, returnTo: "/strategies/abc" });
    const sealed = await seal({ returnTo: "/strategies/abc" });
    const answer = reply();

    await controller.handleCallback(
      ME,
      { code: "c", state: "s" },
      request({ sw_connect: sealed }),
      answer
    );

    expect(keep).toHaveBeenCalledWith(ME.ownerId, login);
    expect(answer.clearCookie).toHaveBeenCalledWith("sw_connect", {
      path: "/",
    });
    expect(answer.redirect).toHaveBeenCalledWith(
      "https://stocks.test/strategies/abc?sandworm=connected",
      302
    );
  });

  it("sends them back, and keeps nothing, when it fails or they said no", async () => {
    jest
      .mocked(finishConnect)
      .mockRejectedValue(new Error("different account"));
    const failed = reply();
    await controller.handleCallback(
      ME,
      { code: "c", state: "s" },
      request(),
      failed
    );
    expect(failed.redirect).toHaveBeenCalledWith(
      "https://stocks.test/?sandworm=failed",
      302
    );

    const declined = reply();
    await controller.handleCallback(
      ME,
      { error: "access_denied", state: "s" },
      request(),
      declined
    );
    expect(declined.redirect).toHaveBeenCalledWith(
      "https://stocks.test/?sandworm=declined",
      302
    );
    expect(keep).not.toHaveBeenCalled();
  });

  it("brings them back to the page they left when it fails, and replaces an outcome left from an earlier try", async () => {
    jest.mocked(finishConnect).mockRejectedValue(new Error("Sandworm said no"));
    const sealed = await seal({ returnTo: "/strategies/abc?sandworm=failed" });
    const answer = reply();

    await controller.handleCallback(
      ME,
      { code: "c", state: "s" },
      request({ sw_connect: sealed }),
      answer
    );

    expect(answer.redirect).toHaveBeenCalledWith(
      "https://stocks.test/strategies/abc?sandworm=failed",
      302
    );
  });
});

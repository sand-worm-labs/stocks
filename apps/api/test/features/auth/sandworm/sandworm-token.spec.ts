import { stubEnv, unstubAllEnvs } from "../../../support/env";

import {
  open,
  openSandwormLogin,
  seal,
  sealSandwormLogin,
  isTokenUsable,
} from "@/features/auth/sandworm/sandworm-token";

beforeEach(() =>
  stubEnv("AUTH_SECRET", "a-secret-that-is-at-least-thirty-two-characters")
);
afterEach(unstubAllEnvs);

const inAnHour = () => Date.now() + 60 * 60 * 1000;

describe("the sealed Sandworm login", () => {
  it("is kept sealed, and read back", async () => {
    const sealed = await sealSandwormLogin({
      access: { value: "the-token", expiresAt: inAnHour() },
    });
    expect(sealed).not.toContain("the-token");
    expect((await openSandwormLogin(sealed))?.access?.value).toBe("the-token");
  });

  it("is not read back when tampered with or sealed under another secret", async () => {
    const sealed = await sealSandwormLogin({ access: { value: "t" } });
    expect(await openSandwormLogin(`${sealed}x`)).toBeUndefined();
    stubEnv("AUTH_SECRET", "another-secret-that-is-also-thirty-two-chars");
    expect(await openSandwormLogin(sealed)).toBeUndefined();
  });

  it("is nothing when there is nothing", async () => {
    expect(await openSandwormLogin(undefined)).toBeUndefined();
  });

  it("seals anything else that is a login to a person, such as a connection that is half done", async () => {
    const sealed = await seal({ state: "s", verifier: "v" });
    expect(sealed).not.toContain("verifier");
    expect(await open(sealed)).toEqual({ state: "s", verifier: "v" });
  });
});

describe("whether a token still works", () => {
  it("does while its end is ahead, and when no end was given", () => {
    expect(isTokenUsable({ value: "a", expiresAt: inAnHour() })).toBe(true);
    expect(isTokenUsable({ value: "a" })).toBe(true);
  });

  it("does not once its end has passed, or when there is none", () => {
    expect(isTokenUsable({ value: "a", expiresAt: 1 })).toBe(false);
    expect(isTokenUsable(undefined)).toBe(false);
  });
});

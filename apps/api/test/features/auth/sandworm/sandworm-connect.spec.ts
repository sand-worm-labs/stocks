import { SignJWT } from "jose";

import {
  CONNECT_COOKIE,
  finishConnect,
  outcomeOf,
  readReturnPath,
  toSafeReturnPath,
  startConnect,
} from "@/features/auth/sandworm/sandworm-connect";
import { stubEnv, unstubAllEnvs } from "../../../support/env";

const ME = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  stubEnv("AUTH_SECRET", "a-secret-that-is-at-least-thirty-two-characters");
  stubEnv("SANDWORM_API_URL", "https://sandworm.test/api");
  stubEnv("APP_URL", "https://stocks.test");
  stubEnv("SANDWORM_OAUTH_CLIENT_ID", "stocks");
  stubEnv(
    "SANDWORM_OAUTH_CLIENT_SECRET",
    "the-app-secret-of-at-least-32-characters"
  );
});
afterEach(() => {
  unstubAllEnvs();
  jest.restoreAllMocks();
});

const accessFor = (sub: string) =>
  new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(sub)
    .sign(new TextEncoder().encode("whatever"));

// Sandworm's token endpoint, stood in for
async function sandworm(sub: string, status = 200) {
  const sent: { body?: Record<string, string> } = {};
  jest.spyOn(global, "fetch").mockImplementation((async (
    _url: string,
    init: RequestInit
  ) => {
    sent.body = JSON.parse(String(init.body));
    return new Response(
      JSON.stringify({
        access_token: await accessFor(sub),
        refresh_token: "refresh-1",
        expires_in: 900,
      }),
      { status }
    );
  }) as typeof fetch);
  return sent;
}

describe("connecting Sandworm", () => {
  it("sends the person to Sandworm's authorize page as the app, with PKCE and a state to check on the way back", async () => {
    const { url } = await startConnect(ME, "/strategies");
    const asked = new URL(url);

    expect(`${asked.origin}${asked.pathname}`).toBe(
      "https://sandworm.test/api/oauth/authorize"
    );
    expect(Object.fromEntries(asked.searchParams)).toMatchObject({
      response_type: "code",
      client_id: "stocks",
      redirect_uri: "https://stocks.test/api/auth/sandworm/callback",
      code_challenge_method: "S256",
    });
    expect(asked.searchParams.get("state")).toBeTruthy();
    expect(asked.searchParams.get("code_challenge")).toBeTruthy();
    expect(url).not.toContain("the-app-secret");
  });

  it("says so when it isn't set up here", async () => {
    stubEnv("SANDWORM_OAUTH_CLIENT_SECRET", "");
    await expect(startConnect(ME, "/")).rejects.toMatchObject({ status: 503 });
  });

  it("swaps the code, with the app's secret and the verifier, for their login on Sandworm", async () => {
    const { url, sealed } = await startConnect(ME, "/strategies");
    const state = new URL(url).searchParams.get("state")!;
    const sent = await sandworm(ME);

    const { login, returnTo } = await finishConnect(
      { code: "the-code", state },
      sealed,
      ME
    );

    expect(sent.body).toMatchObject({
      grant_type: "authorization_code",
      code: "the-code",
      client_id: "stocks",
      client_secret: "the-app-secret-of-at-least-32-characters",
      redirect_uri: "https://stocks.test/api/auth/sandworm/callback",
    });
    expect(sent.body?.code_verifier).toBeTruthy();
    expect(login.refresh?.value).toBe("refresh-1");
    expect(login.access?.expiresAt).toBeGreaterThan(Date.now());
    expect(returnTo).toBe("/strategies");
  });

  it("refuses a state that isn't the one they left with, or a browser that didn't start it, without asking Sandworm", async () => {
    const { sealed } = await startConnect(ME, "/");
    const fetched = jest.spyOn(global, "fetch");

    await expect(
      finishConnect({ code: "c", state: "someone-elses" }, sealed, ME)
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      finishConnect({ code: "c", state: "x" }, undefined, ME)
    ).rejects.toMatchObject({ status: 400 });
    expect(fetched).not.toHaveBeenCalled();
  });

  it("refuses a login for another person's account, so one account can't be connected to another's", async () => {
    const { url, sealed } = await startConnect(ME, "/");
    const state = new URL(url).searchParams.get("state")!;
    await sandworm("22222222-2222-4222-8222-222222222222");

    await expect(
      finishConnect({ code: "c", state }, sealed, ME)
    ).rejects.toMatchObject({ status: 403 });
  });

  it("tells the page it was another account, and takes them back to where they were", async () => {
    const { url, sealed } = await startConnect(ME, "/strategies/abc");
    const state = new URL(url).searchParams.get("state")!;
    await sandworm("22222222-2222-4222-8222-222222222222");

    const failure = await finishConnect({ code: "c", state }, sealed, ME).catch(
      (error: unknown) => error
    );

    expect(outcomeOf(failure)).toBe("other-account");
    expect(outcomeOf(new Error("anything else"))).toBe("failed");
    expect(await readReturnPath(sealed)).toBe("/strategies/abc");
    expect(await readReturnPath(undefined)).toBe("/");
  });

  it("refuses a connection that was started by another signed-in person", async () => {
    const { url, sealed } = await startConnect(
      "22222222-2222-4222-8222-222222222222",
      "/"
    );
    const state = new URL(url).searchParams.get("state")!;

    await expect(
      finishConnect({ code: "c", state }, sealed, ME)
    ).rejects.toMatchObject({ status: 400 });
  });

  it("passes on Sandworm's refusal", async () => {
    const { url, sealed } = await startConnect(ME, "/");
    await sandworm(ME, 400);

    await expect(
      finishConnect(
        { code: "c", state: new URL(url).searchParams.get("state")! },
        sealed,
        ME
      )
    ).rejects.toMatchObject({ status: 400 });
  });
});

describe("where they are sent back to", () => {
  it("is a page on this site, and nothing else", () => {
    expect(toSafeReturnPath("/strategies/abc?x=1")).toBe("/strategies/abc?x=1");
    for (const wrong of [
      undefined,
      "",
      "https://evil.test",
      "//evil.test",
      "/\\evil.test",
      "strategies",
    ])
      expect(toSafeReturnPath(wrong)).toBe("/");
  });

  it("has a cookie of its own", () => {
    expect(CONNECT_COOKIE).toBe("sw_connect");
  });
});

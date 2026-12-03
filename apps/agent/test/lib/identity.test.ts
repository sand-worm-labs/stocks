import { describe, expect, it } from "vitest";

import { anonymousId, NotSignedIn, whoOwns } from "../../src/lib/identity";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });
const sending = (response: Response) =>
  (async () => response) as unknown as typeof fetch;

describe("who a token is for", () => {
  it("is what the API says", async () => {
    expect(
      await whoOwns(
        "http://api",
        "t",
        sending(json({ ok: true, ownerId: "owner-1" }))
      )
    ).toBe("owner-1");
  });

  it("is refused when the API says the token is no good", async () => {
    await expect(
      whoOwns("http://api", "t", sending(json({ error: "no" }, 401)))
    ).rejects.toBeInstanceOf(NotSignedIn);
  });

  it("is an error, not a guess, when the API does not say who", async () => {
    await expect(
      whoOwns("http://api", "t", sending(json({ ok: true })))
    ).rejects.toThrow();
  });
});

describe("what the model's provider is told about the person", () => {
  it("is the same string every time, and does not give the person away", () => {
    const id = anonymousId("owner-1");
    expect(id).toBe(anonymousId("owner-1"));
    expect(id).not.toContain("owner-1");
    expect(id).not.toBe(anonymousId("owner-2"));
  });
});

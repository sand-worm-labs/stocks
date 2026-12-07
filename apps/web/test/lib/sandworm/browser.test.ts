import { afterEach, describe, expect, it, vi } from "vitest";

import { callSandwormApi, callSandwormGraphql } from "@/lib/sandworm/browser";

const answer = (body: unknown, status = 200) =>
  vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));

afterEach(() => vi.unstubAllGlobals());

describe("calling Sandworm from the browser", () => {
  it("sends an API call through the Stocks API, with a body when it has one", async () => {
    const send = answer([{ id: "ws" }]);
    vi.stubGlobal("fetch", send);

    expect(
      await callSandwormApi("PUT", "/workspaces/ws/title", { title: "T" })
    ).toEqual([{ id: "ws" }]);
    expect(send).toHaveBeenCalledWith(
      "/api/sandworm/api/workspaces/ws/title",
      expect.objectContaining({ method: "PUT", body: '{"title":"T"}' })
    );
  });

  it("sends a GET with no body and no content type", async () => {
    const send = answer({});
    vi.stubGlobal("fetch", send);
    await callSandwormApi("GET", "workspaces");
    expect(send).toHaveBeenCalledWith(
      "/api/sandworm/api/workspaces",
      expect.objectContaining({ headers: undefined, body: undefined })
    );
  });

  it("says Sandworm's refusal as a sentence, with its status", async () => {
    vi.stubGlobal("fetch", answer({ message: "Not yours" }, 403));
    await expect(callSandwormApi("GET", "/x")).rejects.toMatchObject({
      message: "Not yours",
      status: 403,
    });
  });

  it("sends a GraphQL query and gives its data back", async () => {
    const send = answer({ data: { me: { id: "u" } } });
    vi.stubGlobal("fetch", send);

    expect(await callSandwormGraphql("query { me { id } }")).toEqual({
      me: { id: "u" },
    });
    expect(send).toHaveBeenCalledWith(
      "/api/sandworm/graphql",
      expect.objectContaining({ method: "POST" })
    );
  });

  it("throws the errors GraphQL says inside a 200", async () => {
    vi.stubGlobal("fetch", answer({ errors: [{ message: "No access" }] }));
    await expect(callSandwormGraphql("query { me { id } }")).rejects.toThrow(
      "No access"
    );
  });
});

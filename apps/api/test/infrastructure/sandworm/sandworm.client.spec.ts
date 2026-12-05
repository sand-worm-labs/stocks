import {
  createSandwormClient,
  SandwormError,
} from "@/infrastructure/sandworm/sandworm.client";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
const clientWith = (send: typeof fetch) =>
  createSandwormClient({
    baseUrl: "https://api.example.com/api",
    token: "secret",
    fetch: send,
  });

describe("any call to Sandworm's API", () => {
  it("is made as the person, with a body when there is one", async () => {
    const send = jest.fn().mockResolvedValue(json([{ id: "ws" }]));
    const answer = await clientWith(send).request<{ id: string }[]>(
      "POST",
      "/workspaces/search",
      { query: "a" }
    );

    expect(answer).toEqual([{ id: "ws" }]);
    const [url, init] = send.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.example.com/api/workspaces/search");
    expect(init.headers).toMatchObject({
      Cookie: "access_token=secret",
      "Content-Type": "application/json",
    });
    expect(init.body).toBe(JSON.stringify({ query: "a" }));
  });

  it("keeps what Sandworm answered, so a caller can tell a sign-out from a refusal", async () => {
    const signedOut = clientWith(jest.fn().mockResolvedValue(json({}, 401)));
    await expect(signedOut.request("GET", "/x")).rejects.toMatchObject({
      status: 401,
    });

    const refused = clientWith(jest.fn().mockResolvedValue(json({}, 403)));
    await expect(refused.request("GET", "/x")).rejects.toMatchObject({
      status: 403,
    });
  });

  it("runs a GraphQL query and says what it was refused with", async () => {
    const works = clientWith(
      jest.fn().mockResolvedValue(json({ data: { me: { id: "u" } } }))
    );
    expect(await works.graphql("query { me { id } }")).toEqual({
      me: { id: "u" },
    });

    const fails = clientWith(
      jest.fn().mockResolvedValue(json({ errors: [{ message: "No access" }] }))
    );
    await expect(fails.graphql("query { me { id } }")).rejects.toThrow(
      "No access"
    );
  });
});

describe("a call Sandworm never answers", () => {
  const failed = (code: string) =>
    new TypeError("fetch failed", { cause: { code } });

  it("is tried once more when the connection was never made", async () => {
    const send = jest
      .fn()
      .mockRejectedValueOnce(failed("UND_ERR_CONNECT_TIMEOUT"))
      .mockResolvedValueOnce(json({ id: "ws" }));
    expect(await clientWith(send).request("POST", "/x", {})).toEqual({
      id: "ws",
    });
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("is said as Sandworm being out of reach when it never connects", async () => {
    const send = jest.fn().mockRejectedValue(failed("ECONNREFUSED"));
    await expect(clientWith(send).request("GET", "/x")).rejects.toMatchObject({
      status: 502,
      message: "Sandworm could not be reached. Try again in a moment",
    });
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("is not tried again once it may have been sent, so nothing is done twice", async () => {
    const tooLong = new DOMException("Timed out", "TimeoutError");
    const send = jest.fn().mockRejectedValue(tooLong);
    await expect(
      clientWith(send).request("POST", "/x", {})
    ).rejects.toBeInstanceOf(SandwormError);
    await expect(clientWith(send).forward("POST", "/x")).rejects.toMatchObject({
      status: 504,
    });
    expect(send).toHaveBeenCalledTimes(2);
  });
});

describe("passing a call on to Sandworm", () => {
  it("gives Sandworm's status and body as they were, a refusal included", async () => {
    const refused = clientWith(
      jest.fn().mockResolvedValue(json({ message: "Not yours" }, 403))
    );
    expect(await refused.forward("GET", "/x")).toEqual({
      status: 403,
      body: { message: "Not yours" },
    });
  });

  it("keeps what is not JSON as text, and an empty answer as nothing", async () => {
    const text = clientWith(
      jest.fn().mockResolvedValue(new Response("Bad gateway", { status: 502 }))
    );
    expect(await text.forward("GET", "/x")).toEqual({
      status: 502,
      body: { message: "Bad gateway" },
    });

    const empty = clientWith(
      jest.fn().mockResolvedValue(new Response(null, { status: 204 }))
    );
    expect(await empty.forward("DELETE", "/x")).toEqual({
      status: 204,
      body: {},
    });
  });

  it("is the person's own sign-out when Sandworm says 401", async () => {
    await expect(
      clientWith(jest.fn().mockResolvedValue(json({}, 401))).forward(
        "GET",
        "/x"
      )
    ).rejects.toMatchObject({ status: 401 });
  });
});

describe("the workspace work is done in", () => {
  const refusedField = json(
    {
      errors: [
        {
          message: 'Cannot query field "getPersonalWorkspace" on type "Query".',
        },
      ],
    },
    400
  );

  it("is their personal workspace", async () => {
    const send = jest
      .fn()
      .mockResolvedValue(
        json({ data: { getPersonalWorkspace: { id: "personal" } } })
      );
    expect(await clientWith(send).workspaceId()).toBe("personal");
  });

  it("is the one they last had open when Sandworm has no personal workspace to ask for yet", async () => {
    const send = jest
      .fn()
      .mockResolvedValueOnce(refusedField)
      .mockResolvedValueOnce(
        json({ data: { getUserWorkspaceInfo: { id: "last" } } })
      );
    expect(await clientWith(send).workspaceId()).toBe("last");
  });

  it("is not guessed at for any other refusal", async () => {
    const send = jest.fn().mockResolvedValue(json({}, 500));
    await expect(clientWith(send).workspaceId()).rejects.toMatchObject({
      status: 500,
    });
    expect(send).toHaveBeenCalledTimes(1);
  });
});

describe("making a notebook", () => {
  // What Sandworm was asked to make
  async function asked(parentId?: string) {
    const send = jest
      .fn()
      .mockResolvedValueOnce(json({ data: { createDocument: { id: "doc" } } }))
      .mockResolvedValueOnce(json({}));
    await clientWith(send).createNotebook("ws", "Research", parentId);
    const [, { body }] = send.mock.calls[0] as [string, { body: string }];
    const { variables } = JSON.parse(body) as {
      variables: { input: Record<string, unknown> };
    };
    return variables.input;
  }

  it("puts one with no parent first in the sidebar", async () => {
    const input = await asked();

    expect(input.orderIndex).toBe(0);
    expect(input).not.toHaveProperty("parentId");
  });

  it("nests one under its parent, after its siblings", async () => {
    const input = await asked("overview");

    expect(input).toMatchObject({ parentId: "overview", orderIndex: -1 });
  });
});

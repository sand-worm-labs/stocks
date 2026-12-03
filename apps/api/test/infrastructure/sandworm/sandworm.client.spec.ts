import type { ChatEvent } from "@/infrastructure/sandworm/sandworm-chat";
import {
  createSandwormClient,
  SandwormError,
} from "@/infrastructure/sandworm/sandworm.client";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
const stream = (...frames: string[]) =>
  new Response(frames.join(""), {
    status: 200,
    headers: { "Content-Type": "text/event-stream" },
  });
const word = (text: string) =>
  `event: content_block_delta\ndata: ${JSON.stringify({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text } })}\n\n`;

const clientWith = (send: typeof fetch) =>
  createSandwormClient({
    baseUrl: "https://api.example.com/api",
    token: "secret",
    fetch: send,
  });

describe("Sandworm's workspace model", () => {
  it("is the one its chat is asked to use", async () => {
    const send = jest
      .fn()
      .mockResolvedValue(
        json({ data: { getWorkspace: { assistantModel: "a-model" } } })
      );
    expect(await clientWith(send).assistantModel("ws")).toBe("a-model");
  });

  it("says so when the workspace has none chosen", async () => {
    const send = jest
      .fn()
      .mockResolvedValue(
        json({ data: { getWorkspace: { assistantModel: "" } } })
      );
    await expect(clientWith(send).assistantModel("ws")).rejects.toThrow(
      /no AI model/
    );
  });
});

describe("opening Sandworm's chat on a notebook", () => {
  it("makes the chat with its first message and reads that message's id", async () => {
    const send = jest
      .fn()
      .mockResolvedValueOnce(json({ data: { createChat: { id: "chat-1" } } }))
      .mockResolvedValueOnce(
        json({ data: { chatMessages: [{ id: "m-1", role: "user" }] } })
      );

    const opened = await clientWith(send).startChat(
      "ws",
      "doc",
      "Do the research",
      "a-model",
      [{ id: "b1", title: "Brief", type: "markdown" }]
    );

    expect(opened).toEqual({ chatId: "chat-1", messageId: "m-1" });
    const [, init] = send.mock.calls[0] ?? [];
    expect(
      (JSON.parse(init.body) as { variables: { input: unknown } }).variables
        .input
    ).toEqual({
      workspaceId: "ws",
      documentId: "doc",
      message: "Do the research",
      model: "a-model",
      focusedBlocks: [{ id: "b1", title: "Brief", type: "markdown" }],
    });
    // As the person: their Sandworm login goes with every call
    expect(init.headers.Cookie).toBe("access_token=secret");
  });

  it("says so when the chat didn't keep the message", async () => {
    const send = jest
      .fn()
      .mockResolvedValueOnce(json({ data: { createChat: { id: "c" } } }))
      .mockResolvedValueOnce(json({ data: { chatMessages: [] } }));
    await expect(
      clientWith(send).startChat("ws", "doc", "x", "m")
    ).rejects.toBeInstanceOf(SandwormError);
  });
});

describe("the agent's answer", () => {
  it("is read from the chat's stream, as the person", async () => {
    const send = jest
      .fn()
      .mockResolvedValue(
        stream(word("Hello "), word("there"), "data: [DONE]\n\n")
      );
    const events: ChatEvent[] = [];

    await clientWith(send).streamAnswer("chat-1", "m-1", event =>
      events.push(event)
    );

    expect(events).toEqual([
      { type: "text", text: "Hello " },
      { type: "text", text: "there" },
    ]);
    const [url, init] = send.mock.calls[0] ?? [];
    expect(url).toBe(
      "https://api.example.com/api/chat/chat-1/m-1/stream?after=0"
    );
    expect(init.method).toBe("POST");
    expect(init.headers.Cookie).toBe("access_token=secret");
  });

  it("is carried on from where it got to when the connection drops, with nothing missed or said twice", async () => {
    const send = jest
      .fn()
      .mockResolvedValueOnce(stream(word("One "), word("two ")))
      .mockResolvedValueOnce(stream(word("three"), "data: [DONE]\n\n"));
    const events: ChatEvent[] = [];

    await clientWith(send).streamAnswer("c", "m", event => events.push(event));

    expect(
      events.map(event => (event.type === "text" ? event.text : "")).join("")
    ).toBe("One two three");
    expect(String(send.mock.calls[1]?.[0])).toContain("after=2");
  });

  it("is tried again when the server is restarting", async () => {
    const send = jest
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 502 }))
      .mockResolvedValueOnce(stream(word("ok"), "data: [DONE]\n\n"));
    const events: ChatEvent[] = [];
    await clientWith(send).streamAnswer("c", "m", event => events.push(event));
    expect(events).toHaveLength(1);
  });

  it("says the person was signed out", async () => {
    const send = jest.fn().mockResolvedValue(new Response("", { status: 401 }));
    await expect(
      clientWith(send).streamAnswer("c", "m", () => {})
    ).rejects.toThrow("signed you out");
  });

  it("is refused plainly when the chat says no", async () => {
    const send = jest.fn().mockResolvedValue(new Response("", { status: 404 }));
    await expect(
      clientWith(send).streamAnswer("c", "m", () => {})
    ).rejects.toThrow("answered 404");
  });
});

describe("what the notebook printed", () => {
  it("waits for what is still running, then reads every cell", async () => {
    const send = jest
      .fn()
      .mockResolvedValueOnce(json({ status: "running", cells: [] }))
      .mockResolvedValueOnce(
        json({
          status: "finished",
          cells: [
            {
              id: "x",
              state: "success",
              outputs: [{ type: "stdout", text: "hi" }],
            },
          ],
        })
      );

    const cells = await clientWith(send).results("ws", "doc");

    expect(cells).toHaveLength(1);
    expect(String(send.mock.calls[0]?.[0])).toContain(
      "/workspaces/ws/documents/doc/run?waitSeconds="
    );
    expect(send.mock.calls[0]?.[1].method).toBe("GET");
  });

  it("says so when it never finishes", async () => {
    // A fresh response each time: a response body can be read only once
    const send = jest
      .fn()
      .mockImplementation(async () => json({ status: "running", cells: [] }));
    await expect(clientWith(send).results("ws", "doc", 2)).rejects.toThrow(
      "taking too long"
    );
  });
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

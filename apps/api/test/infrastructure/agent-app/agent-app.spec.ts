import {
  AgentAppError,
  askAgentApp,
} from "@/infrastructure/agent-app/agent-app";

const ask = {
  token: "secret-token",
  sandwormToken: "sandworm-token",
  strategyId: "s1",
  model: "anthropic/claude-sonnet-4.5",
  message: "How is it doing?",
  earlier: [],
};
const answer = (status: number, body: unknown) =>
  (async () =>
    new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe("asking the agent", () => {
  it("closes the request when the person stops the answer", async () => {
    const stop = new AbortController();
    const send = ((_url: unknown, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(new Error("aborted"))
        );
      })) as typeof fetch;

    const stoppable = { ...ask, stop: stop.signal };
    const asked = askAgentApp("http://agent", stoppable, send);
    stop.abort();

    await expect(asked).rejects.toBeInstanceOf(AgentAppError);
  });

  it("sends the person’s token as the bearer, and the chat, the model and the words in the body", async () => {
    const seen: { url?: unknown; init?: RequestInit } = {};
    const send = (async (url: unknown, init?: RequestInit) => {
      seen.url = url;
      seen.init = init;
      return new Response(JSON.stringify({ text: " Up 2%. " }));
    }) as unknown as typeof fetch;

    expect(await askAgentApp("http://agent", ask, send)).toEqual({
      text: "Up 2%.",
      proposals: [],
      suggestions: [],
    });
    expect(seen.url).toBe("http://agent/chat");
    expect((seen.init?.headers as Record<string, string>).Authorization).toBe(
      "Bearer secret-token"
    );
    expect(JSON.parse(String(seen.init?.body))).toEqual({
      strategyId: "s1",
      model: "anthropic/claude-sonnet-4.5",
      message: "How is it doing?",
      earlier: [],
    });
  });

  it("sends the person’s Sandworm token in a header, and never in the body", async () => {
    const seen: { init?: RequestInit } = {};
    const send = (async (_url: unknown, init?: RequestInit) => {
      seen.init = init;
      return new Response(JSON.stringify({ text: "ok" }));
    }) as unknown as typeof fetch;

    await askAgentApp(
      "http://agent",
      { ...ask, sandwormToken: "sandworm-theirs" },
      send
    );
    expect(
      (seen.init?.headers as Record<string, string>)["X-Sandworm-Token"]
    ).toBe("sandworm-theirs");
    expect(String(seen.init?.body)).not.toContain("sandworm-theirs");
  });

  it("says what the agent refused with, and by what status", async () => {
    const error = await askAgentApp(
      "http://agent",
      ask,
      answer(402, { error: "Add your OpenRouter key" })
    ).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(AgentAppError);
    expect(error).toMatchObject({
      message: "Add your OpenRouter key",
      status: 402,
    });
  });

  it("is an error, not an empty answer, when the agent has nothing to say", async () => {
    await expect(
      askAgentApp("http://agent", ask, answer(200, { text: "  " }))
    ).rejects.toBeInstanceOf(AgentAppError);
  });

  it("is an error when the agent cannot be reached", async () => {
    const send = (async () => {
      throw new Error("connect ECONNREFUSED");
    }) as unknown as typeof fetch;
    await expect(askAgentApp("http://agent", ask, send)).rejects.toThrow(
      "could not be reached"
    );
  });
});

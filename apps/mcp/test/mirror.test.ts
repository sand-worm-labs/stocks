import { describe, expect, it, vi } from "vitest";

import { connect, fakeApi } from "./testing/connect";
import { ApiError } from "../src/api";

// The chat is told after the tool has answered, one step after another, so a test looks a moment later
const flush = () => new Promise(resolve => setTimeout(resolve, 0));
const logCalls = (api: ReturnType<typeof fakeApi>) =>
  api.post.mock.calls.filter(([path]) => String(path).endsWith("/agent/log"));
const bodies = (api: ReturnType<typeof fakeApi>) =>
  logCalls(api).map(([, body]) => body as Record<string, unknown>);

// What the person can read in the strategy's chat in the app, of what an agent did through this server
describe("telling the chat what the agent did", () => {
  it("tells the chat of the strategy a tool was about, as one sentence for the step", async () => {
    const api = fakeApi();
    api.put.mockResolvedValue({ changes: ["added Budget 2,000 USDC"] });
    const client = await connect(api);
    await client.callTool({
      name: "get_rules",
      arguments: { strategyId: "s1" },
    });
    await client.callTool({
      name: "edit_rules",
      arguments: {
        strategyId: "s1",
        rules: [
          { type: "budget", amount: 2000 },
          { type: "max-weight", limit: 0.25 },
        ],
      },
    });
    await flush();

    expect(logCalls(api).map(([path]) => path)).toEqual([
      "/strategies/s1/agent/log",
      "/strategies/s1/agent/log",
    ]);
    expect(bodies(api)[1]).toMatchObject({
      tool: "edit_rules",
      kind: "write",
      text: "Changed the rules: added Budget 2,000 USDC",
      isError: false,
      client: "test",
    });
  });

  it("says what kind of step it was, so the chat can tell reading from changing from moving money", async () => {
    const api = fakeApi();
    const client = await connect(api);
    await client.callTool({
      name: "get_status",
      arguments: { strategyId: "s1" },
    });
    await client.callTool({
      name: "sell",
      arguments: { strategyId: "s1", symbols: ["NVDAc"], share: 0.5 },
    });
    await flush();

    expect(bodies(api).map(({ kind }) => kind)).toEqual([
      "read",
      "destructive",
    ]);
  });

  it("keeps one session's steps together, so the chat has one message for them", async () => {
    const api = fakeApi();
    const client = await connect(api);
    await client.callTool({
      name: "get_status",
      arguments: { strategyId: "s1" },
    });
    await client.callTool({
      name: "get_rules",
      arguments: { strategyId: "s1" },
    });
    await flush();

    const [first, second] = bodies(api).map(({ session }) => session);
    expect(first).toBe(second);
  });

  it("says when a step was refused, in the words the app used", async () => {
    const api = fakeApi();
    api.put.mockRejectedValue(new ApiError("The rules are locked"));
    const client = await connect(api);
    await client.callTool({
      name: "edit_rules",
      arguments: { strategyId: "s1", rules: [{ type: "budget", amount: 1 }] },
    });
    await flush();

    expect(bodies(api)[0]).toMatchObject({
      text: "edit rules failed: The rules are locked",
      isError: true,
    });
  });

  it("tells the chat of a strategy the call has just made", async () => {
    const api = fakeApi();
    api.post.mockResolvedValueOnce({ id: "new-one", name: "Steady payers" });
    const client = await connect(api);
    await client.callTool({
      name: "create_strategy",
      arguments: { brief: "steady dividend payers" },
    });
    await flush();

    expect(logCalls(api).map(([path]) => path)).toEqual([
      "/strategies/new-one/agent/log",
    ]);
    expect(bodies(api)[0]!.text).toBe(
      'Made a strategy called "Steady payers" from the idea "steady dividend payers"'
    );
  });

  it("puts a call that names no strategy in the chat of the one the person is on", async () => {
    const api = fakeApi();
    api.post.mockResolvedValueOnce({ id: "food", name: "Food" });
    api.get.mockResolvedValue([]);
    const client = await connect(api);
    await client.callTool({
      name: "create_strategy",
      arguments: { brief: "food stocks", request: "make a food strategy" },
    });
    await client.callTool({
      name: "list_stocks",
      arguments: { buyableOnly: true, request: "pull the real stocks" },
    });
    await flush();

    expect(logCalls(api).map(([path]) => path)).toEqual([
      "/strategies/food/agent/log",
      "/strategies/food/agent/log",
    ]);
    expect(bodies(api)[1]).toMatchObject({
      tool: "list_stocks",
      text: "Listed the stocks",
      request: "pull the real stocks",
    });
  });

  it("carries on from one request to the next, as the app makes the server again for each", async () => {
    const api = fakeApi();
    api.get.mockResolvedValue([]);
    const first = await connect(api, "person-1");
    await first.callTool({
      name: "get_rules",
      arguments: { strategyId: "s1", request: "what are my rules?" },
    });
    const second = await connect(api, "person-1");
    await second.callTool({
      name: "get_status",
      arguments: { strategyId: "s1", request: "what are my rules?" },
    });
    await second.callTool({ name: "list_stocks", arguments: {} });
    await flush();

    const sessions = bodies(api).map(({ session }) => session);
    expect(new Set(sessions).size).toBe(1);
    expect(sessions).toHaveLength(3);
  });

  it("keeps one person's conversation from another's", async () => {
    const api = fakeApi();
    api.get.mockResolvedValue([]);
    const mine = await connect(api, "person-1");
    await mine.callTool({ name: "get_rules", arguments: { strategyId: "s1" } });
    const theirs = await connect(api, "person-2");
    await theirs.callTool({ name: "list_stocks", arguments: {} });
    await flush();

    expect(logCalls(api)).toHaveLength(1);
  });

  it("says nothing for a call that is not about one strategy, when none has been talked about", async () => {
    const api = fakeApi();
    const client = await connect(api);
    await client.callTool({ name: "list_strategies", arguments: {} });
    await client.callTool({ name: "get_market_summary", arguments: {} });
    await flush();

    expect(logCalls(api)).toEqual([]);
  });

  it("never gets in the agent's way when the chat can't be told", async () => {
    const api = fakeApi();
    api.post.mockRejectedValue(new ApiError("down"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const client = await connect(api);
    const result = await client.callTool({
      name: "get_rules",
      arguments: { strategyId: "s1" },
    });

    expect(result.isError).toBeFalsy();
  });
});

// What the person said travels with the calls, as it does in Sandworm, so the conversation is kept without the agent doing anything more
describe("what the person asked", () => {
  it("is taken by every tool, and is not the tool's own input", async () => {
    const api = fakeApi();
    const client = await connect(api);
    const { tools } = await client.listTools();
    for (const { name, inputSchema } of tools)
      expect(inputSchema.properties, name).toHaveProperty("request");

    await client.callTool({
      name: "edit_rules",
      arguments: {
        strategyId: "s1",
        rules: [{ type: "budget", amount: 1 }],
        request: "make the budget 1",
      },
    });
    expect(api.put).toHaveBeenCalledWith("/strategies/s1/rules", {
      rules: [{ type: "budget", amount: 1 }],
    });
  });

  it("goes to the chat with the call it came with", async () => {
    const api = fakeApi();
    const client = await connect(api);
    await client.callTool({
      name: "get_rules",
      arguments: { strategyId: "s1", request: "what are my rules?" },
    });
    await flush();

    expect(bodies(api)[0]).toMatchObject({ request: "what are my rules?" });
  });

  it("starts a new message when the person says something new, and keeps one when the agent only repeats it", async () => {
    const api = fakeApi();
    const client = await connect(api);
    await client.callTool({
      name: "get_rules",
      arguments: { strategyId: "s1", request: "what are my rules?" },
    });
    await client.callTool({
      name: "get_status",
      arguments: { strategyId: "s1", request: "What are my rules" },
    });
    await new Promise(resolve => setTimeout(resolve, 5));
    await client.callTool({
      name: "get_status",
      arguments: { strategyId: "s1", request: "and how is it doing?" },
    });
    await flush();

    const [first, repeated, next] = bodies(api).map(({ session }) => session);
    expect(repeated).toBe(first);
    expect(next).not.toBe(first);
  });
});

// The conversation itself: what the person asked and the agent's closing reply
describe("save_reply", () => {
  it("goes to the strategy the person is on when it names none", async () => {
    const api = fakeApi();
    const client = await connect(api);
    await client.callTool({
      name: "get_rules",
      arguments: { strategyId: "s1" },
    });
    await client.callTool({
      name: "save_reply",
      arguments: { request: "which stocks are food?", message: "Only two." },
    });

    expect(
      api.post.mock.calls.find(([path]) =>
        String(path).endsWith("/agent/reply")
      )?.[0]
    ).toBe("/strategies/s1/agent/reply");
  });

  it("makes the strategy it names the one the person is on", async () => {
    const api = fakeApi();
    api.get.mockResolvedValue([]);
    const client = await connect(api);
    await client.callTool({
      name: "save_reply",
      arguments: { strategyId: "s1", message: "Hi" },
    });
    await client.callTool({
      name: "save_reply",
      arguments: { message: "And again" },
    });

    expect(
      api.post.mock.calls
        .filter(([path]) => String(path).endsWith("/agent/reply"))
        .map(([path]) => path)
    ).toEqual(["/strategies/s1/agent/reply", "/strategies/s1/agent/reply"]);
  });

  it("is refused when there is no strategy to put it in", async () => {
    const api = fakeApi();
    const client = await connect(api);
    const result = await client.callTool({
      name: "save_reply",
      arguments: { message: "Hello" },
    });

    expect(result.isError).toBe(true);
  });

  it("puts the person's words and the reply in the chat, and ends the session", async () => {
    const api = fakeApi();
    const client = await connect(api);
    await client.callTool({
      name: "get_rules",
      arguments: { strategyId: "s1" },
    });
    await client.callTool({
      name: "save_reply",
      arguments: {
        strategyId: "s1",
        request: "lower the cap",
        message: "Done.",
      },
    });
    await flush();

    const reply = api.post.mock.calls.find(([path]) =>
      String(path).endsWith("/agent/reply")
    );
    expect(reply?.[0]).toBe("/strategies/s1/agent/reply");
    expect(reply?.[1]).toMatchObject({
      request: "lower the cap",
      message: "Done.",
      session: expect.any(String),
    });
    // It writes its own part of the chat, so it is not told twice
    expect(logCalls(api)).toHaveLength(1);
  });

  it("starts a new message for the next piece of work", async () => {
    const api = fakeApi();
    const client = await connect(api);
    await client.callTool({
      name: "get_rules",
      arguments: { strategyId: "s1" },
    });
    await client.callTool({
      name: "save_reply",
      arguments: { strategyId: "s1", message: "Done." },
    });
    await new Promise(resolve => setTimeout(resolve, 5));
    await client.callTool({
      name: "get_status",
      arguments: { strategyId: "s1" },
    });
    await flush();

    const [first, second] = bodies(api).map(({ session }) => session);
    expect(second).not.toBe(first);
  });
});

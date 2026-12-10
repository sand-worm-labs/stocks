import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { ApiError } from "../src/api";
import { findNotebookUrl, SHOWS_IN_CHAT } from "../src/notebook-calls";
import { SANDWORM_LIST_WAIT_MS } from "../src/sandworm";
import { createServer } from "../src/server";
import { fakeApi, textOf } from "./testing/connect";

// One server for an agent: the Stocks tools, and Sandworm's own MCP server beside them, as the same person. Sandworm's server is stood in for by a
// small one of its own, over a pipe in memory, so what is tested is how the two are put together.
function sandwormServer() {
  const server = new McpServer({ name: "sandworm", version: "0" });
  const run = vi.fn(async ({ notebookId }: { notebookId: string }) => ({
    content: [{ type: "text" as const, text: `ran ${notebookId}` }],
  }));
  const status = vi.fn(async () => ({
    content: [{ type: "text" as const, text: "sandworm status" }],
  }));
  server.registerTool(
    "run_notebook",
    {
      description: "Run a notebook",
      inputSchema: { notebookId: z.string().describe("Which notebook") },
    },
    run
  );
  // The same name as one of the Stocks tools
  server.registerTool(
    "get_status",
    { description: "Sandworm's own status" },
    status
  );
  return { server, run, status };
}

async function agent(
  options: { access?: unknown; fails?: boolean; hangs?: boolean } = {}
) {
  const sandworm = sandwormServer();
  const closed = vi.fn();
  const connectSandworm = vi.fn(async () => {
    if (options.fails) throw new Error("down");
    if (options.hangs) await new Promise<never>(() => {});
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    await sandworm.server.connect(serverSide);
    const client = new Client({ name: "stocks", version: "0" });
    await client.connect(clientSide);
    const close = client.close.bind(client);
    client.close = async () => (closed(), close());
    return client;
  });

  const api = fakeApi();
  api.get.mockImplementation(async (path: string) => {
    if (path !== "/sandworm/mcp-access") return { ok: true };
    if (options.access instanceof Error) throw options.access;
    return (
      options.access ?? {
        url: "https://sandworm.test/mcp",
        token: "their-sandworm-token",
      }
    );
  });

  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const stocks = createServer(api, "token", connectSandworm as never);
  await stocks.connect(serverSide);
  const client = new Client({ name: "agent", version: "0" });
  await client.connect(clientSide);
  return { client, sandworm, connectSandworm, api, closed };
}

const namesOf = async (client: Client) =>
  (await client.listTools()).tools.map(({ name }) => name);

describe("Sandworm's tools beside the Stocks ones", () => {
  it("lists both, with Sandworm's schemas as Sandworm gave them, and opens Sandworm as the person", async () => {
    const { client, connectSandworm } = await agent();
    const { tools } = await client.listTools();

    expect(tools.map(({ name }) => name)).toEqual(
      expect.arrayContaining(["get_attention", "get_report", "run_notebook"])
    );
    expect(tools.find(({ name }) => name === "run_notebook")).toMatchObject({
      description: "Run a notebook",
      inputSchema: {
        properties: {
          notebookId: { type: "string", description: "Which notebook" },
        },
        required: ["notebookId"],
      },
    });
    expect(connectSandworm).toHaveBeenCalledWith({
      url: "https://sandworm.test/mcp",
      token: "their-sandworm-token",
    });
  });

  it("calls Sandworm's tool with what the agent sent, and gives back what it answered", async () => {
    const { client, sandworm } = await agent();
    const result = await client.callTool({
      name: "run_notebook",
      arguments: { notebookId: "nb-1" },
    });

    expect(textOf(result)).toBe("ran nb-1");
    expect(sandworm.run).toHaveBeenCalledTimes(1);
  });

  it("still calls the Stocks tools as they were", async () => {
    const { client, api, sandworm } = await agent();
    api.get.mockImplementation(async (path: string) =>
      path === "/sandworm/mcp-access" ? { url: "u", token: "t" } : [{ id: "a" }]
    );
    const result = await client.callTool({
      name: "get_attention",
      arguments: {},
    });

    expect(api.get).toHaveBeenCalledWith(
      expect.stringContaining("/strategies/attention")
    );
    expect(JSON.parse(textOf(result))).toEqual([{ id: "a" }]);
    expect(sandworm.status).not.toHaveBeenCalled();
  });

  it("puts sandworm_ before a Sandworm tool that has the name of a Stocks one, and calls the right one by each name", async () => {
    const { client, sandworm, api } = await agent();
    expect(await namesOf(client)).toEqual(
      expect.arrayContaining(["get_status", "sandworm_get_status"])
    );

    expect(
      textOf(
        await client.callTool({ name: "sandworm_get_status", arguments: {} })
      )
    ).toBe("sandworm status");
    expect(sandworm.status).toHaveBeenCalledTimes(1);

    await client.callTool({
      name: "get_status",
      arguments: { strategyId: "s-1" },
    });
    expect(sandworm.status).toHaveBeenCalledTimes(1);
    expect(api.get).toHaveBeenCalledWith("/strategies/s-1/status");
  });

  it("lists the Stocks tools alone when Sandworm doesn't answer in time", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { client, connectSandworm } = await agent({ hangs: true });
    vi.useFakeTimers();

    const listing = namesOf(client);
    await vi.waitFor(() => expect(connectSandworm).toHaveBeenCalled());
    await vi.advanceTimersByTimeAsync(SANDWORM_LIST_WAIT_MS);
    const names = await listing;
    vi.useRealTimers();

    expect(names).toContain("get_attention");
    expect(names).not.toContain("run_notebook");
  });

  it("is the Stocks tools alone when the person hasn't connected Sandworm, and says how to when one of Sandworm's is asked for", async () => {
    const { client, connectSandworm } = await agent({
      access: new ApiError(
        "Sandworm has signed you out. Connect Sandworm again",
        401
      ),
    });

    const names = await namesOf(client);
    expect(names).toContain("get_attention");
    expect(names).not.toContain("run_notebook");
    expect(connectSandworm).not.toHaveBeenCalled();
    await expect(
      client.callTool({ name: "run_notebook", arguments: { notebookId: "x" } })
    ).rejects.toThrow(/connected Sandworm in the app/);
  });

  it("is the Stocks tools alone when Sandworm's server is not set up here, or can't be reached", async () => {
    const notSetUp = await agent({
      access: new ApiError("Sandworm's tools aren't set up here", 503),
    });
    expect(await namesOf(notSetUp.client)).not.toContain("run_notebook");

    const down = await agent({ fails: true });
    expect(await namesOf(down.client)).toEqual(
      expect.arrayContaining(["get_attention"])
    );
    expect(await namesOf(down.client)).not.toContain("run_notebook");
  });

  it("lets go of Sandworm's server when the agent's request is over", async () => {
    const { client, closed } = await agent();
    await namesOf(client);
    await client.close();

    await vi.waitFor(() => expect(closed).toHaveBeenCalled());
  });
});

describe("the notebook an agent is working in", () => {
  const url =
    "https://app.test/workspace/11111111-1111-1111-1111-111111111111/documents/22222222-2222-2222-2222-222222222222/notebook/edit";

  it("is read from what Sandworm answers, so the chat can draw it", () => {
    expect(findNotebookUrl(JSON.stringify({ notebookId: "n", url }))).toBe(url);
    expect(findNotebookUrl("ran n")).toBeUndefined();

    const other = url.replace(
      /documents\/[0-9a-f-]{36}/,
      `documents/${"9".repeat(8)}-9999-4999-8999-${"9".repeat(12)}`
    );
    const echoed = { cell: { source: `[earlier](${other})` }, url };
    expect(findNotebookUrl(JSON.stringify(echoed))).toBe(url);
  });

  it("is told after a change to it, not after only reading it", () => {
    expect(SHOWS_IN_CHAT.has("add_cell")).toBe(true);
    expect(SHOWS_IN_CHAT.has("get_notebook")).toBe(false);
  });
});

import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

import type { Config } from "../../src/config";
import { createHandler } from "../../src/server/http";

const servers: Server[] = [];
afterEach(() => {
  for (const server of servers.splice(0)) {
    server.closeAllConnections();
    server.close();
  }
});

async function listen(server: Server) {
  servers.push(server);
  await new Promise<void>(resolve => server.listen(0, resolve));
  return `http://localhost:${(server.address() as AddressInfo).port}`;
}

// What the model says, as an OpenAI-compatible server answers: nothing is paid for
const completion = (content: object) => ({
  id: "chat-1",
  created: 0,
  model: "stand-in",
  choices: [
    {
      index: 0,
      message: { role: "assistant", content: JSON.stringify(content) },
      finish_reason: "stop",
    },
  ],
  usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
});

// The API and the model, stood in for by one server
const standIn = () =>
  createServer((request, response) => {
    const answers: Record<string, unknown> = {
      "/oauth/whoami": { ownerId: "o1" },
      "/markets/stocks": [
        { symbol: "NVDAc", name: "NVIDIA", isBuyable: true, liquidity: 3 },
        { symbol: "JPMc", name: "JPMorgan", isBuyable: true, liquidity: 2 },
      ],
      "/markets/summary": { categories: [] },
    };
    const answer =
      answers[request.url ?? ""] ??
      completion({
        name: "Chips",
        symbol: "CHIP",
        weighting: "equal",
        symbols: ["NVDA", "MADEUP"],
        note: "One chip maker is listed.",
      });
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify(answer));
  });

async function ask(body: object) {
  const outside = await listen(standIn());
  const config: Config = {
    port: 0,
    apiUrl: outside,
    mcpUrl: `${outside}/mcp`,
    sandwormApiUrl: outside,
    modelUrl: `${outside}/v1`,
    legworkModel: "test/legwork",
    maxTokens: 100_000,
    logLevel: "error",
  };
  const agent = await listen(createServer(createHandler(config)));
  return fetch(`${agent}/basket`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer t",
      "x-sandworm-token": "k",
    },
    body: JSON.stringify(body),
  });
}

describe("the basket route", () => {
  it("answers with only the stocks that are listed", async () => {
    const response = await ask({
      request: "chip makers",
      model: "openrouter/auto",
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      name: "Chips",
      symbol: "CHIP",
      weighting: "equal",
      symbols: ["NVDAc"],
      note: "One chip maker is listed.",
    });
  });

  it("refuses a request with nothing asked", async () => {
    const response = await ask({ request: " ", model: "openrouter/auto" });
    expect(response.status).toBe(400);
  });
});

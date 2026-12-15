import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

import type { Config } from "../../src/config";
import { isOutOfCredit, isPersonsCredit } from "../../src/lib/out-of-credit";
import { createHandler } from "../../src/server/http";
import { standIns } from "../support/stand-ins";

const closers: (() => unknown)[] = [];
afterEach(async () => {
  for (const close of closers.splice(0)) await close();
});

async function listening(server: ReturnType<typeof createServer>) {
  await new Promise<void>(resolve => server.listen(0, resolve));
  closers.push(() => server.close());
  const { port } = server.address() as AddressInfo;
  return `http://localhost:${port}`;
}

// One message through the real chat route, with a model that refuses it
async function sendTo(status: number, refusal: string, shared?: string) {
  const stood = await standIns(() => ({ status, refusal }));
  closers.push(stood.close);
  const api = createServer((_request, response) => {
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ ownerId: "owner" }));
  });
  const config: Config = {
    port: 0,
    apiUrl: await listening(api),
    mcpUrl: stood.mcpUrl,
    sandwormApiUrl: "",
    modelUrl: stood.modelUrl,
    openrouterApiKey: shared,
    legworkModel: "test/legwork",
    maxTokens: 100_000,
    logLevel: "error",
  };
  const agent = await listening(createServer(createHandler(config)));
  return fetch(`${agent}/chat`, {
    method: "POST",
    headers: { Authorization: "Bearer t", "x-sandworm-token": "s" },
    body: JSON.stringify({
      message: "hi",
      strategyId: "s1",
      model: "stand-in/model",
    }),
  });
}

describe("a message the model refuses for want of credit", () => {
  it.each([
    [402, "Insufficient credits"],
    [403, "Key limit exceeded (total limit)"],
  ])(
    "is answered 402 when the provider says %i",
    async (status, refusal) => {
      const response = await sendTo(status, refusal);

      expect(response.status).toBe(402);
    },
    30_000
  );

  it("is an ordinary failure when it is this app's own key that ran out", async () => {
    const response = await sendTo(402, "Insufficient credits", "shared");

    expect(response.status).toBe(500);
  }, 30_000);
});

describe("telling a refusal for credit from any other", () => {
  it("is not every refusal", () => {
    expect(isOutOfCredit({ statusCode: 403, message: "Not allowed" })).toBe(
      false
    );
    expect(isOutOfCredit(new Error("402"))).toBe(false);
  });

  it("counts a person's own key as theirs, whatever else is set", () => {
    const config = { openrouterApiKey: "shared" } as Config;

    expect(isPersonsCredit(config, "theirs")).toBe(true);
    expect(isPersonsCredit(config)).toBe(false);
  });
});

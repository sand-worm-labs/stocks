import { afterEach, describe, expect, it, vi } from "vitest";

import type { Config } from "../../src/config";
import { runDesign } from "../../src/mastra/agents/design-agent";
import { answer, type Run } from "../../src/mastra/agents/stocks-agent";
import { type ModelCall, type Script, standIns } from "../support/stand-ins";

const PAGE = {
  url: "https://news.test/nvidia",
  title: "NVIDIA results",
  publishedDate: "2026-11-20",
  text: "Revenue rose.",
};

const isPlanner = ({ system }: ModelCall) =>
  system.includes("You write web search queries");
const isJudge = ({ system }: ModelCall) =>
  system.includes("You judge whether research");

// Exa answers from here, everything else is really asked
function standInExa(status = 200) {
  const real = globalThis.fetch;
  const asked: string[] = [];
  vi.stubGlobal(
    "fetch",
    (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      const address = input instanceof Request ? input.url : String(input);
      if (!address.startsWith("https://api.exa.ai")) return real(input, init);
      asked.push(typeof init?.body === "string" ? init.body : "");
      const body = JSON.stringify({ results: [PAGE] });
      return Promise.resolve(new Response(body, { status }));
    }
  );
  return asked;
}

const run: Run = {
  requestId: "e2e",
  token: "t",
  ownerId: "owner",
  strategyId: "s1",
  model: "stand-in/model",
  sandwormToken: "token",
  message: "Research NVIDIA",
  earlier: [],
};

let close: (() => Promise<void>) | undefined;
afterEach(async () => {
  vi.unstubAllGlobals();
  await close?.();
});

async function ask(script: Script, signal = new AbortController().signal) {
  const stood = await standIns(script);
  close = stood.close;
  const config: Config = {
    port: 0,
    apiUrl: "http://localhost:1",
    mcpUrl: stood.mcpUrl,
    sandwormApiUrl: "",
    modelUrl: stood.modelUrl,
    exaApiKey: "exa-key",
    maxSteps: 8,
    maxSeconds: 30,
    logLevel: "error",
  };
  const answered = await answer(config, run, signal);
  return { answered, calls: stood.calls };
}

const researcher =
  (judged: string[]): Script =>
  call => {
    if (isPlanner(call))
      return { text: '{"queries":["nvidia revenue","nvidia risks"]}' };
    if (isJudge(call)) return { text: judged.shift() ?? judged[0]! };
    if (!call.results.length)
      return { tool: "research", args: { question: "How is NVIDIA?" } };
    return { text: "Revenue rose [news.test](https://news.test/nvidia)." };
  };

const ENOUGH = '{"isSufficient":true,"gaps":[]}';
const MISSING = '{"isSufficient":false,"gaps":["margins"]}';

describe("a research request, from message to answer", () => {
  it("plans, searches, judges and answers from what was found", async () => {
    const asked = standInExa();

    const { answered, calls } = await ask(researcher([ENOUGH]));

    expect(answered.text).toContain("Revenue rose");
    // Two planned searches and one deep one
    expect(asked).toHaveLength(3);
    const written = calls.at(-1)!.results.join("\n");
    expect(written).toContain("https://news.test/nvidia");
    expect(written).toContain("What was found answers the question");
  });

  it("goes round again for what is missing", async () => {
    standInExa();

    const { calls } = await ask(researcher([MISSING, ENOUGH]));

    expect(calls.filter(isPlanner)).toHaveLength(2);
    expect(calls.filter(isJudge)).toHaveLength(2);
  });

  it("is given the tools of a chat and the research step", async () => {
    standInExa();

    const { calls } = await ask(() => ({ text: "Hello." }));

    expect(calls[0]!.tools).toEqual(
      expect.arrayContaining([
        "stocks_get_status",
        "stocks_add_rule",
        "research",
        "web_search",
        "web_scrape_as_markdown",
        "suggest_replies",
      ])
    );
  });

  it("says the search is broken, not that there is nothing, when Exa refuses", async () => {
    standInExa(401);

    const { calls } = await ask(researcher([ENOUGH]));

    expect(calls.at(-1)!.results.join("\n")).toContain("The web search failed");
  });

  it("still answers when the model would go on calling tools", async () => {
    standInExa();
    const never: Script = ({ results }) =>
      results.length < 7
        ? { tool: "stocks_get_status", args: { strategyId: "s1" } }
        : { text: "Here is where it stands." };

    const { answered, calls } = await ask(never);

    expect(answered.text).toBe("Here is where it stands.");
    expect(calls.length).toBeLessThanOrEqual(8);
  });

  it("stops when the person stops it", async () => {
    standInExa();

    const asking = ask(researcher([ENOUGH]), AbortSignal.abort());

    await expect(asking).rejects.toThrow();
  });
});

describe("a design that is stopped", () => {
  it("is not told as done", async () => {
    const stood = await standIns(() => ({ text: "Naming it." }));
    close = stood.close;
    const events: { type: string }[] = [];
    const config = {
      apiUrl: "http://localhost:1",
      modelUrl: stood.modelUrl,
      maxSteps: 4,
      maxSeconds: 5,
    } as Config;
    const design = { ...run, idea: "Buy food stocks" };

    const designing = runDesign(
      config,
      design,
      event => events.push(event),
      AbortSignal.abort()
    );

    await expect(designing).rejects.toThrow();
    expect(events.map(({ type }) => type)).not.toContain("done");
  });
});

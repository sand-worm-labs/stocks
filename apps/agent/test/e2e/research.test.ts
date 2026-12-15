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

const isLead = ({ system }: ModelCall) =>
  system.includes("You are the agent in Sandworm Stocks");
const isResearcher = ({ system }: ModelCall) =>
  system.includes("You research one part of a bigger question");
const isChecker = ({ system }: ModelCall) =>
  system.includes("You judge whether research notes");
const isWriter = ({ system }: ModelCall) =>
  system.includes("You write up web research");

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

// The cheaper model the researchers and the checker run on
const LEGWORK_MODEL = "stand-in/legwork";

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

async function ask(
  script: Script,
  {
    signal = new AbortController().signal,
    maxTokens = 100_000,
    earlier = run.earlier,
  } = {}
) {
  const stood = await standIns(script);
  close = stood.close;
  const config: Config = {
    port: 0,
    apiUrl: "http://localhost:1",
    mcpUrl: stood.mcpUrl,
    sandwormApiUrl: "",
    modelUrl: stood.modelUrl,
    exaApiKey: "exa-key",
    legworkModel: LEGWORK_MODEL,
    maxTokens,
    logLevel: "error",
  };
  const answered = await answer(config, { ...run, earlier }, signal);
  return { answered, calls: stood.calls };
}

const NOTES = "Revenue rose [news.test](https://news.test/nvidia).";
const WRITTEN =
  "**Revenue** Revenue rose [news.test](https://news.test/nvidia).";

// The lead hands a part to a researcher, the notes to the checker and then to the writer, and answers from the write-up
const leadSteps = [
  {
    tool: "agent-researcher",
    args: { prompt: "Find NVIDIA's latest revenue" },
  },
  {
    tool: "agent-checker",
    args: {
      prompt: "Question: How is NVIDIA?",
      contextFromRefs: ["researcher-1"],
    },
  },
  {
    tool: "agent-writer",
    args: {
      prompt: "Question: How is NVIDIA?",
      contextFromRefs: ["researcher-1"],
    },
  },
];
const lead = ({ results, toolChoice }: ModelCall) => {
  const step = toolChoice === "none" ? undefined : leadSteps[results.length];
  return step ?? { text: WRITTEN };
};

// A researcher searches once, then writes its notes
const researchPart = ({ results }: ModelCall) =>
  results.length
    ? { text: NOTES }
    : { tool: "search", args: { query: "nvidia revenue" } };

const team: Script = call => {
  if (isResearcher(call)) return researchPart(call);
  if (isChecker(call)) return { text: "Enough." };
  if (isWriter(call)) return { text: WRITTEN };
  return lead(call);
};

// Asks for tools until it may call none, then answers
const untilTold: Script = ({ toolChoice }) =>
  toolChoice === "none"
    ? { text: "Here is where it stands." }
    : { tool: "stocks_get_status", args: { strategyId: "s1" } };

// The whole agent with its sub-agents is many model calls, more than the usual five seconds allow when every test runs at once
const WHOLE_RUN_MS = 20_000;

describe(
  "a research request, from message to answer",
  { timeout: WHOLE_RUN_MS },
  () => {
    it("hands research to sub-agents and answers from what they found", async () => {
      const asked = standInExa();

      const { answered, calls } = await ask(team);

      expect(answered.text).toContain("Revenue rose");
      expect(asked).toHaveLength(1);
      expect(calls.filter(isResearcher)).toHaveLength(2);
      expect(calls.filter(isChecker)).toHaveLength(1);
      // The writer is handed the researcher's notes as they were written
      const [writer] = calls.filter(isWriter);
      expect(writer!.prompt).toContain(NOTES);
    });

    it("researches and checks on the legwork model, and leads and writes on the person's", async () => {
      standInExa();

      const { calls } = await ask(team);

      const modelsOf = (calls: ModelCall[]) =>
        new Set(calls.map(call => call.model));
      const legwork = calls.filter(
        call => isResearcher(call) || isChecker(call)
      );
      const theirs = calls.filter(call => isLead(call) || isWriter(call));
      expect(modelsOf(legwork)).toEqual(new Set([LEGWORK_MODEL]));
      expect(modelsOf(theirs)).toEqual(new Set([run.model]));
    });

    it("sends a sub-agent only what it is asked, not the conversation", async () => {
      standInExa();
      const earlier = [
        { role: "user" as const, content: "My cat is called Biscuit" },
      ];

      const { calls } = await ask(team, { earlier });

      expect(calls.find(isLead)!.prompt).toContain("Biscuit");
      const handedOver = calls.filter(call => !isLead(call));
      expect(handedOver.length).toBeGreaterThan(0);
      for (const call of handedOver)
        expect(call.prompt).not.toContain("Biscuit");
    });

    it("is given the tools of a chat and its sub-agents", async () => {
      standInExa();

      const { calls } = await ask(() => ({ text: "Hello." }));

      expect(calls[0]!.tools).toEqual(
        expect.arrayContaining([
          "stocks_get_status",
          "stocks_add_rule",
          "agent-researcher",
          "agent-checker",
          "agent-writer",
          "web_search",
          "web_scrape_as_markdown",
          "suggest_replies",
        ])
      );
    });

    it("tells the researcher the search is broken when Exa refuses", async () => {
      standInExa(401);

      const { calls } = await ask(team);

      const researched = calls.filter(isResearcher).at(-1)!;
      expect(researched.results.join("\n")).toContain("Exa answered 401");
    });

    it("answers once its tokens are spent, with no step or time limit", async () => {
      standInExa();

      // Each stand-in call is two tokens
      const { answered, calls } = await ask(untilTold, { maxTokens: 10 });

      expect(answered.text).toBe("Here is where it stands.");
      expect(calls).toHaveLength(6);
    });

    it("hands no more work over once its tokens are spent", async () => {
      standInExa();

      // The researcher's two calls and the lead's first spend all four
      const { answered, calls } = await ask(team, { maxTokens: 4 });

      expect(calls.filter(isResearcher)).toHaveLength(2);
      expect(calls.filter(isChecker)).toHaveLength(0);
      expect(answered.text).toBe(WRITTEN);
    });

    it("stops when the person stops it", async () => {
      standInExa();

      const asking = ask(team, { signal: AbortSignal.abort() });

      await expect(asking).rejects.toThrow();
    });
  }
);

describe("a design that is stopped", () => {
  it("is not told as done", async () => {
    const stood = await standIns(() => ({ text: "Naming it." }));
    close = stood.close;
    const events: { type: string }[] = [];
    // Only what a design reads, the rest of a config being of no use to it
    const config = {
      apiUrl: "http://localhost:1",
      modelUrl: stood.modelUrl,
      maxTokens: 100_000,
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

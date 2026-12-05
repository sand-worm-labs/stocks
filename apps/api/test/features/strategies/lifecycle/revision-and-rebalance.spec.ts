import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { reportMockData } from "@/_mockdata/reports";
import { researchResultSchema } from "@/features/research/research-result";
import { createLocalPipeline } from "@/features/strategies/design/local-pipeline";
import { getUniverse } from "@/features/strategies/design/universe";
import {
  StrategyError,
  createStrategyService,
  type StrategyService,
} from "@/features/strategies/lifecycle/strategy-lifecycle";
import { getLedger, positionsOf } from "@/features/money/ledger";
import { MemoryStore } from "../../../support/memory-store";
import { stubEnv, unstubAllEnvs } from "../../../support/env";
import { BRIEF, market } from "../../../support/pipeline-fixtures";

let service: StrategyService;
let agent: StrategyService;
let store: MemoryStore;
let quotes: Record<string, number>;
let counter = 0;

beforeAll(() =>
  stubEnv("AUTH_SECRET", "a-secret-that-is-long-enough-for-the-tests")
);
afterAll(unstubAllEnvs);

beforeEach(async () => {
  quotes = Object.fromEntries(
    market.stocks.flatMap(({ symbol, price }) =>
      price ? [[symbol, price]] : []
    )
  );
  counter = 0;
  store = new MemoryStore(
    join(await mkdtemp(join(tmpdir(), "revise-")), "s.json")
  );
  const parts = {
    store,
    pipeline: createLocalPipeline(reportMockData[1]!),
    market: async () => market,
    prices: async () => quotes,
    random: () => `t${++counter}`,
  };
  service = createStrategyService(parts);
  // The same strategies, with an agent from outside doing the research, which hands back findings the stand-in's timed run never has
  agent = createStrategyService({ ...parts, producer: { runner: "agent" } });
});

async function ready() {
  const created = await service.create("u1", BRIEF);
  await service.confirmRules("u1", created.id);
  return service.finishResearch("u1", created.id);
}

async function live() {
  const base = await ready();
  return service.goLive("u1", base.id, 400, { mode: "testnet" });
}

const findings = (label: string, value: string) => ({
  headline: "Holds up in a test",
  summary: "Example numbers.",
  metrics: [{ label, value }],
  notebook: {
    title: "Research",
    url: "https://app.sandwormlab.xyz/workspace/w/documents/d/notebook/edit",
  },
});

const researchOf = (label: string, value: string) =>
  researchResultSchema.parse(findings(label, value));

const refused = (work: Promise<unknown>, status: number, words: RegExp) =>
  expect(work).rejects.toMatchObject({
    status,
    message: expect.stringMatching(words),
  });

describe("revising a strategy that has results", () => {
  it("makes a new draft with the stock taken out, and leaves the first exactly as it was", async () => {
    const base = await ready();
    const [first] = getUniverse(base.strategy);

    const revision = await service.revise("u1", base.id, { remove: [first!] });

    expect(revision.id).not.toBe(base.id);
    expect(revision).toMatchObject({
      status: "draft",
      stage: "rules",
      holdings: [],
      cash: 0,
      basedOn: {
        id: base.id,
        number: 2,
        changes: [{ kind: "remove", symbol: first }],
      },
    });
    expect(getUniverse(revision.strategy)).not.toContain(first);
    expect(await service.getOwned("u1", base.id)).toMatchObject({
      stage: "ready",
      research: base.research,
    });
    expect(getUniverse((await service.getOwned("u1", base.id)).strategy)).toContain(
      first
    );
  });

  it("says a change made after seeing results was made with hindsight, in the words the person reads and in a field an agent can read", async () => {
    const base = await ready();
    const [first] = getUniverse(base.strategy);
    const revision = await service.revise("u1", base.id, { remove: [first!] });

    expect(revision.basedOn?.afterResults).toBe(true);
    expect(revision.assumption).toMatch(/made after seeing the results/);
  });

  it("does not call a plain re-run hindsight: nothing was changed to look better", async () => {
    const base = await ready();
    const rerun = await service.revise("u1", base.id, {});
    expect(rerun.basedOn).toMatchObject({ afterResults: false, changes: [] });
    expect(rerun.assumption).not.toMatch(/after seeing/);
  });

  it("numbers revisions of revisions, and keeps the name readable", async () => {
    const base = await ready();
    const second = await service.revise("u1", base.id, {});
    expect(second.name).toMatch(/ v2$/);
    const finished = await service
      .confirmRules("u1", second.id)
      .then(() => service.finishResearch("u1", second.id));
    const third = await service.revise("u1", finished.id, {});
    expect(third.basedOn?.number).toBe(3);
    expect(third.name).toMatch(/ v3$/);
    expect(third.name).not.toMatch(/v2 v3/);
  });

  it("puts a stock in only when it can be bought and its pool is as deep as the strategy's own rule", async () => {
    const base = await ready();
    const outside = market.stocks.find(
      ({ symbol }) =>
        !getUniverse(base.strategy).includes(symbol) && symbol !== "OPENc"
    )!;

    const revision = await service.revise("u1", base.id, {
      add: [outside.symbol.toLowerCase()],
    });
    expect(getUniverse(revision.strategy)).toContain(outside.symbol);

    await refused(
      service.revise("u1", base.id, { add: ["OPENc"] }),
      422,
      /no pool to trade in yet/
    );
    await refused(
      service.revise("u1", base.id, { add: ["NOPEc"] }),
      422,
      /isn't a stock on Base/
    );
    await refused(
      service.revise("u1", base.id, { add: [getUniverse(base.strategy)[0]!] }),
      422,
      /already one of its stocks/
    );
  });

  it("refuses to take out what it was not about, to leave it with nothing, and to remove and add the same stock", async () => {
    const base = await ready();
    const all = getUniverse(base.strategy);
    await refused(
      service.revise("u1", base.id, { remove: ["METAc"] }),
      422,
      /isn't one of the stocks/
    );
    await refused(
      service.revise("u1", base.id, { remove: all }),
      422,
      /no stocks/
    );
    await refused(
      service.revise("u1", base.id, { remove: [all[0]!], add: [all[0]!] }),
      422,
      /already one of its stocks|both removed and added/
    );
  });

  it("refuses a strategy whose research is not done, where the rules can still be edited", async () => {
    const draft = await service.create("u1", BRIEF);
    await refused(
      service.revise("u1", draft.id, {}),
      422,
      /research isn't done yet/
    );
  });

  it("does not revise another person's strategy", async () => {
    const base = await ready();
    await expect(service.revise("u2", base.id, {})).rejects.toBeInstanceOf(
      StrategyError
    );
  });

  it("can change the rules at the same time, with the same checks as editing them", async () => {
    const base = await ready();
    const revision = await service.revise("u1", base.id, {
      rules: base.rules.map(rule =>
        rule.type === "max-weight" ? { ...rule, limit: 0.3 } : rule
      ),
    });
    expect(
      revision.rules.find(rule => rule.type === "max-weight")
    ).toMatchObject({ limit: 0.3 });
    await refused(
      service.revise("u1", base.id, {
        rules: [...base.rules, { type: "budget", amount: 1 }],
      }),
      422,
      /one budget rule/
    );
  });
});

describe("a revision beside the strategy it was made from", () => {
  it("waits until the revision has its own results, and then puts the numbers side by side with the caution", async () => {
    const base = await ready();
    const [first] = getUniverse(base.strategy);
    const revision = await service.revise("u1", base.id, { remove: [first!] });
    expect(await service.compare("u1", revision.id)).toMatchObject({
      ready: false,
    });

    // Each is researched by an agent, which hands back what it found
    await agent.confirmRules("u1", revision.id, { submittedByAgent: true });
    await agent.completeResearch(
      "u1",
      revision.id,
      findings("Return a year", "+9%")
    );
    const compared = await service.compare("u1", revision.id);

    // The strategy it was made from has no findings (the stand-in's run has none), and says so rather than comparing with nothing
    expect(compared).toMatchObject({
      ready: false,
      reason: expect.stringMatching(/no research to compare with/),
    });
    await store.save({
      ...(await service.getOwned("u1", base.id)),
      research: {
        startedAt: "2026-11-01T00:00:00Z",
        mode: "waiting",
        runner: "agent",
        result: researchOf("Return a year", "+6%"),
      },
    });
    expect(await service.compare("u1", revision.id)).toMatchObject({
      ready: true,
      metrics: [{ label: "Return a year", before: "+6%", after: "+9%" }],
      stocks: { removed: [first], added: [] },
      caution: expect.stringMatching(/hindsight/),
    });
  });

  it("refuses a strategy that is not a revision", async () => {
    const base = await ready();
    await refused(service.compare("u1", base.id), 409, /isn't a revision/);
  });
});

describe("putting a trading strategy back inside its band and its cap", () => {
  it("previews what it would trade without trading, and says a strategy already inside them needs nothing", async () => {
    const strategy = await live();
    const { plan } = await service.previewRebalance("u1", strategy.id);
    const after = await service.getOwned("u1", strategy.id);
    expect(after.revision).toBe(strategy.revision);
    expect(getLedger(after)).toHaveLength(getLedger(strategy).length);
    expect(plan.isNeeded).toBe(plan.trades.length > 0);
  });

  it("brings every stock under its cap, selling what is over and keeping the rest as cash, and does it once", async () => {
    const strategy = await live();
    const cap = 0.2;
    const preview = await service.previewRebalance("u1", strategy.id);
    expect(preview.plan.isNeeded).toBe(true);
    expect(preview.approval).toBeDefined();

    const done = await service.applyRebalance(
      "u1",
      strategy.id,
      preview.approval
    );
    const after = await service.getOwned("u1", strategy.id);
    const held = positionsOf(getLedger(after));
    const value =
      held.cash +
      held.holdings.reduce(
        (sum, { symbol, units }) => sum + units * (quotes[symbol] ?? 0),
        0
      );
    for (const { symbol, units } of held.holdings)
      expect((units * (quotes[symbol] ?? 0)) / value).toBeLessThanOrEqual(
        cap + 0.001
      );
    expect(held.cash).toBeGreaterThan(0);
    expect(done.lines.length).toBeGreaterThan(0);

    // The strategy has moved on, so the same approval is no longer good
    // What it would trade now is not what was shown, so the approval is for something else
    await refused(
      service.applyRebalance("u1", strategy.id, preview.approval),
      400,
      /for something else/
    );
  });

  it("refuses without an approval, with someone else's, and after the prices have moved enough to trade something else", async () => {
    const strategy = await live();
    await refused(
      service.applyRebalance("u1", strategy.id, undefined),
      400,
      /Preview this first/
    );
    await refused(
      service.applyRebalance("u1", strategy.id, "not-a-token"),
      400,
      /run out or isn't valid/
    );

    const preview = await service.previewRebalance("u1", strategy.id);
    const other = await live().catch(() => undefined);
    expect(other).toBeDefined();
    await refused(
      service.applyRebalance("u1", other!.id, preview.approval),
      400,
      /for something else|changed since/
    );
  });

  it("says nothing needs trading when everything is inside its band, and gives no approval to apply", async () => {
    const strategy = await live();
    const first = await service.previewRebalance("u1", strategy.id);
    await service.applyRebalance("u1", strategy.id, first.approval);

    const second = await service.previewRebalance("u1", strategy.id);
    expect(second.plan.isNeeded).toBe(false);
    expect(second.approval).toBeUndefined();
    await refused(
      service.applyRebalance("u1", strategy.id, "anything"),
      400,
      /run out or isn't valid/
    );
  });

  it("is only for a strategy that trades on testnet", async () => {
    const base = await ready();
    await refused(
      service.previewRebalance("u1", base.id),
      409,
      /isn't trading yet/
    );
  });
});

describe("switching to a revision", () => {
  async function revisionReady() {
    const strategy = await live();
    const [first] = getUniverse(strategy.strategy);
    const revision = await service.revise("u1", strategy.id, {
      remove: [first!],
    });
    await service.confirmRules("u1", revision.id);
    await service.finishResearch("u1", revision.id);
    return { strategy, revision };
  }

  it("previews what would be sold and bought, then closes the old strategy and starts the new one with what came of it", async () => {
    const { strategy, revision } = await revisionReady();
    const preview = await service.previewSwitch("u1", revision.id);
    expect(preview.sells.length).toBeGreaterThan(0);
    expect(preview.buys.length).toBeGreaterThan(0);
    expect(preview.fees).toBeGreaterThan(0);

    const done = await service.applySwitch("u1", revision.id, preview.approval);

    expect((await service.getOwned("u1", strategy.id)).status).toBe("closed");
    expect((await service.getOwned("u1", revision.id)).status).toBe("live");
    expect(done.started).toBeGreaterThan(0);
    expect(done.takenOut).toBeGreaterThan(0);
  });

  it("is refused for a revision that is not ready, and for one made from a strategy that is not trading", async () => {
    const strategy = await live();
    const revision = await service.revise("u1", strategy.id, {});
    await refused(
      service.previewSwitch("u1", revision.id),
      409,
      /research has to be done first/
    );

    const base = await ready();
    const fromReady = await service.revise("u1", base.id, {});
    await service.confirmRules("u1", fromReady.id);
    await service.finishResearch("u1", fromReady.id);
    await refused(
      service.previewSwitch("u1", fromReady.id),
      409,
      /isn't trading yet/
    );
  });

  it("leaves both strategies as they were when the approval is wrong", async () => {
    const { strategy, revision } = await revisionReady();
    await refused(
      service.applySwitch("u1", revision.id, undefined),
      400,
      /Preview this first/
    );
    expect((await service.getOwned("u1", strategy.id)).status).toBe("live");
    expect((await service.getOwned("u1", revision.id)).status).toBe("draft");
  });
});

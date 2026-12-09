import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { reportMockData } from "@/_mockdata/reports";
import { answer } from "@/features/agent/conversation/answer";
import type { Context } from "@/features/agent/conversation/context";
import { TEXT } from "@/features/agent/conversation/conversation.constants";
import { listMilestones } from "@/features/agent/conversation/milestones";
import { computeStanding } from "@/features/money/standing";
import { INTENT_OF_TOOL } from "@/features/agent/conversation/tool-intents";
import {
  toStageKey,
  getSuggestions,
  keepUsableSuggestions,
} from "@/features/agent/conversation/suggestions";
import { readIntent } from "@/features/agent/conversation/understand";
import type { AgentBlock } from "@/features/agent/types/agent-message.types";
import { describeRecordCoverage } from "@/features/strategies/brief/idea-coverage";
import { createLocalPipeline } from "@/features/strategies/design/local-pipeline";
import {
  createStrategyService,
  type StrategyService,
} from "@/features/strategies/lifecycle/strategy-lifecycle";
import { buildRulesView } from "@/features/strategies/rules/rules-view";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";
import { MemoryStore } from "../../../support/memory-store";
import { BRIEF, market } from "../../../support/pipeline-fixtures";

let service: StrategyService;

beforeEach(async () => {
  service = createStrategyService({
    store: new MemoryStore(
      join(await mkdtemp(join(tmpdir(), "agent-")), "s.json")
    ),
    pipeline: createLocalPipeline(reportMockData[1]!),
    market: async () => market,
    random: () => "t1",
  });
});

const stocks = market.stocks;

async function draft() {
  return service.create("u1", BRIEF);
}

async function live(mode: "testnet" | "live" = "testnet") {
  const created = await draft();
  await service.confirmRules("u1", created.id);
  const ready = await service.finishResearch("u1", created.id);
  return service.goLive("u1", ready.id, 400, { mode });
}

const contextOf = (record: StrategyRecord): Context => ({
  record,
  stocks,
  rules: buildRulesView(record, stocks),
  coverage: describeRecordCoverage(record, market),
  now: new Date("2026-11-26T12:00:00Z"),
});

function ask(record: StrategyRecord, message: string) {
  const held = computeStanding(record, stocks).positions;
  return answer(
    readIntent(message, { held, listed: stocks }),
    contextOf(record)
  );
}

const blockOf = <T extends AgentBlock["type"]>(blocks: AgentBlock[], type: T) =>
  blocks.find(
    (block): block is Extract<AgentBlock, { type: T }> => block.type === type
  );
const textOf = (blocks: AgentBlock[]) =>
  blocks
    .flatMap(block => (block.type === "text" ? [block.text] : []))
    .join(" ");

describe("what the person asks for", () => {
  const held = [
    { symbol: "AMZNc", name: "Amazon" },
    { symbol: "TSLAc", name: "Tesla" },
  ];
  const listed = [...held, { symbol: "NVDAc", name: "NVIDIA" }];
  const kindOf = (message: string) =>
    readIntent(message, { held, listed }).kind;

  it.each([
    ["How is it doing?", "standing"],
    ["what's my worth", "standing"],
    ["What do I hold?", "holdings"],
    ["what are my rules?", "rules"],
    ["where does the cap stand", "rules"],
    ["how did the research go", "research"],
    ["how much cash is there", "cash"],
    ["Add 100 USDC", "add-funds"],
    ["deposit $250", "add-funds"],
    ["withdraw 20", "take-out-cash"],
    ["sell half of Tesla", "sell"],
    ["Sell everything", "sell"],
    ["Put 40% in Tesla.", "more-of"],
    ["OK. Add more NVIDIA with the cash then.", "more-of"],
    ["raise the cap to 30%", "change-rules"],
    ["set a stop-loss", "change-rules"],
    ["Swap Tesla for Apple", "change-stocks"],
    ["add more stocks", "change-stocks"],
    ["confirm it", "confirm"],
    ["Confirm the rules.", "confirm"],
    ["before I confirm the rules, what are they?", "rules"],
    ["what can you do", "help"],
    ["blah blah", "unknown"],
  ])('reads "%s" as %s', (message, kind) => {
    expect(kindOf(message)).toBe(kind);
  });

  it("takes the amount, the stock and the share out of what was said", () => {
    expect(readIntent("add $1,250 please", { held, listed })).toEqual({
      kind: "add-funds",
      amount: 1250,
    });
    expect(readIntent("Put 40% in Tesla", { held, listed })).toEqual({
      kind: "more-of",
      symbol: "TSLAc",
      named: undefined,
      target: 0.4,
    });
    expect(readIntent("sell half of Amazon", { held, listed })).toEqual({
      kind: "sell",
      symbols: ["AMZNc"],
      named: undefined,
      share: 0.5,
      isEverything: false,
    });
    expect(readIntent("sell 25% of AMZN", { held, listed })).toMatchObject({
      symbols: ["AMZNc"],
      share: 0.25,
    });
  });

  it('does not take "all" for a stock', () => {
    const withAll = [...listed, { symbol: "ALLc", name: "Allstate" }];
    expect(readIntent("sell all", { held, listed: withAll })).toMatchObject({
      kind: "sell",
      symbols: [],
      share: 1,
    });
  });
});

describe("a strategy that is trading on testnet", () => {
  it("says how it is doing, from what it holds", async () => {
    const record = await live();
    const { blocks } = ask(record, "How is it doing?");
    expect(textOf(blocks)).toMatch(/is worth .* USDC now/);
    expect(blockOf(blocks, "facts")?.rows.length).toBeGreaterThan(2);
  });

  it("says where each rule stands, as locked", async () => {
    const record = await live();
    const rules = blockOf(ask(record, "What are my rules?").blocks, "rules");
    expect(rules?.note).toBe("Locked");
    expect(rules?.rules.length).toBeGreaterThan(2);
  });

  it("says when a rule is over its limit, in the rules and when asked how it is doing", async () => {
    const live$ = await live();
    // A cap that the strategy's biggest stock is already past
    const record = {
      ...live$,
      rules: [{ type: "max-weight" as const, limit: 0.05 }],
    };

    const rules = blockOf(ask(record, "What are my rules?").blocks, "rules");
    expect(rules?.rules[0]).toMatchObject({
      state: "broken",
      detail: expect.stringMatching(/^Biggest is/),
    });

    const warning = blockOf(ask(record, "How is it doing?").blocks, "note");
    expect(warning).toMatchObject({ label: "Over its limit", tone: "warning" });
    expect(warning?.text).toMatch(
      /^Rule 1, Max 5% in any one stock: Biggest is/
    );
  });

  it("has no warning when every rule holds", async () => {
    const record = {
      ...(await live()),
      rules: [{ type: "max-weight" as const, limit: 1 }],
    };
    expect(
      blockOf(ask(record, "How is it doing?").blocks, "note")
    ).toBeUndefined();
  });

  it("refuses to put more in a stock than the rules' cap allows, and says which rule", async () => {
    const record = await live();
    const result = ask(record, "Put 40% in Tesla.");
    const refusal = blockOf(result.blocks, "note");
    expect(refusal).toMatchObject({ tone: "negative" });
    expect(refusal?.label).toMatch(/^Refused · rule \d+ · max 20%/);
    expect(refusal?.text).toMatch(/can't change a locked rule/);
    expect(result.proposal).toBeUndefined();
  });

  it("says a stock that isn't in the strategy can't be added by chat", async () => {
    const record = await live();
    const result = ask(record, "buy more OpenAI");
    expect(textOf(result.blocks)).toMatch(/isn't in this strategy/);
    expect(result.proposal).toBeUndefined();
  });

  it("proposes no purchase: money goes in from the wallet, which signs it on the page", async () => {
    const record = await live();
    for (const message of ["Add 100 USDC", "add funds"]) {
      const result = ask(record, message);
      expect(result.proposal).toBeUndefined();
      expect(blockOf(result.blocks, "note")?.text).toMatch(/from your wallet/);
    }
  });

  it("proposes selling half of one stock, priced and with its fee", async () => {
    const record = await live();
    const { proposal } = ask(record, "sell half of Tesla");
    expect(proposal?.step).toEqual({
      kind: "sell",
      symbols: ["TSLAc"],
      share: 0.5,
    });
    expect(proposal?.rows.map(({ label }) => label)).toEqual(
      expect.arrayContaining(["You receive", "Fees"])
    );
  });

  it("sells the whole of a stock when no share is said, and everything when asked", async () => {
    const record = await live();
    expect(ask(record, "sell Tesla").proposal?.step).toEqual({
      kind: "sell",
      symbols: ["TSLAc"],
      share: 1,
    });
    expect(ask(record, "sell everything").proposal).toMatchObject({
      title: "Sell everything",
      step: { kind: "sell", share: 1 },
    });
  });

  it("sells a share of everything when that is what was said", async () => {
    const record = await live();
    expect(ask(record, "sell half of everything").proposal).toMatchObject({
      step: { kind: "sell", symbols: undefined, share: 0.5 },
    });
  });

  it("asks which stock when a sale names none", async () => {
    const record = await live();
    const result = ask(record, "sell some");
    expect(result.proposal).toBeUndefined();
    expect(textOf(result.blocks)).toMatch(/Which stock/);
  });

  it("will not take out more cash than there is, and says so", async () => {
    const record = await live();
    const result = ask(record, "withdraw 5000");
    expect(result.proposal).toBeUndefined();
    expect(blockOf(result.blocks, "note")?.label).toBe("Not enough cash");
  });

  it("won't change locked rules or the stocks from chat, and points to where they can be changed", async () => {
    const record = await live();
    for (const message of ["raise the cap to 30%", "swap Tesla for Apple"]) {
      const result = ask(record, message);
      expect(result.proposal).toBeUndefined();
      expect(textOf(result.blocks)).toMatch(/locked/);
      expect(blockOf(result.blocks, "actions")?.actions[0]).toMatchObject({
        route: "rules",
        slug: record.id,
      });
    }
  });

  it("says what it can do when it doesn't understand", async () => {
    const record = await live();
    expect(textOf(ask(record, "what is the weather").blocks)).toMatch(
      /I can tell you how this strategy is doing/
    );
  });
});

describe("a strategy that trades from a wallet", () => {
  it("answers questions, and proposes the money steps as cards its wallet signs", async () => {
    const record = await live("live");
    expect(ask(record, "How is it doing?").blocks.length).toBeGreaterThan(0);

    const added = ask(record, "Add 100 USDC");
    expect(added.proposal).toMatchObject({
      title: "Add 100.00 USDC",
      step: { kind: "wallet-trade", trade: { action: "buy", amount: 100 } },
    });
    expect(textOf(added.blocks)).toMatch(/wallet signs this/);

    const sold = ask(record, "sell half of everything");
    expect(sold.proposal?.step).toMatchObject({
      kind: "wallet-trade",
      trade: { action: "sell", share: 0.5 },
    });

    expect(ask(record, "close it").proposal?.step).toEqual({
      kind: "wallet-trade",
      trade: { action: "close" },
    });
  });

  it("proposes putting a strategy back in balance, naming what is over its cap, and says when nothing is", async () => {
    const record = await live("live");
    const [first] = record.holdings;
    // One stock has grown to three times what it was, so it is past its band
    const grown = {
      ...record,
      holdings: record.holdings.map(holding =>
        holding.symbol === first!.symbol
          ? {
              ...holding,
              units: holding.units * 3,
              cost: holding.cost * 3,
              value: holding.value * 3,
            }
          : holding
      ),
    };
    const { proposal } = answer({ kind: "rebalance" }, contextOf(grown));
    expect(proposal).toMatchObject({
      title: "Put it back in balance",
      step: { kind: "wallet-trade", trade: { action: "rebalance" } },
    });
    expect(proposal?.rows.map(({ label }) => label)).toEqual(
      expect.arrayContaining(["Sells", "Fees", "Signed by"])
    );

    // Where its plan put every stock, and with no cap to be over
    const uncapped = {
      ...record,
      rules: record.rules.filter(({ type }) => type !== "max-weight"),
    };
    const none = answer({ kind: "rebalance" }, contextOf(uncapped));
    expect(none.proposal).toBeUndefined();
    expect(textOf(none.blocks)).toMatch(/nothing to put back/);
  });

  it("reads rebalancing in the ways it is said", () => {
    for (const message of [
      "rebalance it",
      "trim what is over its cap",
      "put it back in balance",
    ])
      expect(readIntent(message, { held: [], listed: stocks }).kind).toBe(
        "rebalance"
      );
  });

  it("reads buying and trading as putting money in", () => {
    for (const message of ["trade", "buy it", "buy 100 USDC", "deploy it"])
      expect(readIntent(message, { held: [], listed: stocks }).kind).toBe(
        "add-funds"
      );
  });

  it("asks how much when none was said, and never moves cash out, which a wallet strategy does not hold", async () => {
    const record = await live("live");
    const asked = ask(record, "add funds");
    expect(asked.proposal).toBeUndefined();
    expect(textOf(asked.blocks)).toMatch(/How much/);
    expect(ask(record, "take out 50").proposal).toBeUndefined();
  });

  it("proposes buying a strategy that is ready, for its budget at most", async () => {
    const created = await draft();
    await service.confirmRules("u1", created.id);
    const ready = await service.finishResearch("u1", created.id);
    const { proposal } = answer({ kind: "add-funds" }, contextOf(ready));
    expect(proposal?.step).toMatchObject({
      kind: "wallet-trade",
      trade: { action: "buy", amount: 400 },
    });
    const over = answer({ kind: "add-funds", amount: 900 }, contextOf(ready));
    expect(over.proposal).toBeUndefined();
    expect(blockOf(over.blocks, "note")?.text).toMatch(/budget is 400/);
  });
});

// An agent from outside works through the MCP's tools; the chat shows what the app's own agent would say to the same thing
describe("what an agent from outside says through its tools", () => {
  it("is answered as the chat answers the same question, so the two read alike", async () => {
    const record = await draft();
    expect(answer(INTENT_OF_TOOL.get_status!, contextOf(record))).toEqual(
      ask(record, "How is it doing?")
    );
  });

  it("does not list the rules of a draft, which the page already shows", async () => {
    const { blocks } = ask(await draft(), "what are my rules?");
    expect(blockOf(blocks, "rules")).toBeUndefined();
    expect(textOf(blocks)).toMatch(/in the diagram/);
  });

  it("says how a strategy that is trading is doing, as the chat does", async () => {
    const record = await live();
    expect(answer(INTENT_OF_TOOL.get_status!, contextOf(record))).toEqual(
      ask(record, "How is it doing?")
    );
  });

  it("has an answer only for the tools the app's own agent also answers", () => {
    expect(Object.keys(INTENT_OF_TOOL).sort()).toEqual([
      "get_report",
      "get_status",
    ]);
  });
});

describe("closing and deleting", () => {
  const closed = async () => {
    const record = await live();
    return service.close("u1", record.id);
  };

  it("proposes closing as one step to confirm: everything sold at today's prices and the cash taken out", async () => {
    const record = await live();
    const { proposal, blocks } = ask(record, "close it");
    expect(proposal).toMatchObject({
      title: "Close strategy",
      step: { kind: "close" },
    });
    expect(proposal?.rows.map(({ label }) => label)).toEqual(
      expect.arrayContaining(["Fees", "You take out"])
    );
    expect(textOf(blocks)).toMatch(/Nothing moves until you confirm/);
    expect((await service.getOwned("u1", record.id)).status).toBe("live");
  });

  it("understands the ways of saying it, without taking a sale for a close", async () => {
    const record = await live();
    for (const message of [
      "stop trading",
      "wind it down",
      "close this strategy",
    ])
      expect(ask(record, message).proposal?.step).toEqual({ kind: "close" });
    expect(ask(record, "sell everything").proposal?.step).toMatchObject({
      kind: "sell",
    });
  });

  it("says a strategy that is trading must be closed before it is deleted, and where a closed one is deleted", async () => {
    const record = await live();
    const trading = ask(record, "delete this strategy");
    expect(trading.proposal).toBeUndefined();
    expect(textOf(trading.blocks)).toMatch(/Close it first/);

    const done = await service.close("u1", record.id);
    expect(textOf(ask(done.record, "delete it").blocks)).toMatch(
      /Manage menu.*30 days/
    );
  });

  it("says what a closed strategy came to, and moves no money for it", async () => {
    const { record } = await closed();
    expect(textOf(ask(record, "how is it doing?").blocks)).toMatch(
      /was closed.*You put in .* and took out .* USDC.*It holds nothing now/
    );
    for (const message of ["add 100 USDC", "sell everything", "close it"]) {
      const result = ask(record, message);
      expect(result.proposal).toBeUndefined();
      expect(textOf(result.blocks)).toMatch(/is closed/);
    }
  });

  it("tells the closing into the story, once the strategy is closed", async () => {
    const { record } = await closed();
    expect(listMilestones(record).map(({ key }) => key)).toEqual([
      "idea",
      "live",
      "closed",
    ]);
    expect(getSuggestions(record)).toEqual([
      "How did it do?",
      "What are my rules?",
    ]);
  });
});

describe("an idea that names what is not on Base", () => {
  const OIL =
    "Grow 1,000 USDC in oil stocks (Exxon, Chevron, Shell and similar). Max 20% in one stock. Ask before buying.";

  it("is said when the rules are asked about, and no stock is put in its place", async () => {
    const record = await service.create("u1", OIL);
    const heads = blockOf(ask(record, "What are my rules?").blocks, "note");
    expect(heads).toMatchObject({
      label: expect.stringMatching(/^Nothing on Base matches oil/),
      tone: "warning",
    });
    expect(heads?.text).toMatch(/No stocks were added/);
    await expect(service.confirmRules("u1", record.id)).rejects.toMatchObject({
      status: 400,
    });
  });

  it("is written into the strategy itself, so no page has to say it for it", async () => {
    const record = await service.create("u1", OIL);
    expect(record.assumption).toMatch(/Nothing on Base matches oil/);
    expect(
      record.summary.find(({ label }) => label === "Include")?.value
    ).toMatch(/^No stocks \(nothing on Base for oil/);
  });
});

describe("a strategy that is not trading yet", () => {
  it("says where it is and what to do next, and moves no money", async () => {
    const record = await draft();
    const result = ask(record, "sell everything");
    expect(result.proposal).toBeUndefined();
    expect(blockOf(result.blocks, "actions")?.actions[0]).toMatchObject({
      route: "rules",
    });
  });

  it("lets the rules be changed while they are not locked", async () => {
    const record = await draft();
    const text = textOf(ask(record, "raise the cap to 30%").blocks);
    expect(text).toMatch(/aren't locked yet/);
  });

  it("suggests nothing of its own while the rules are on the screen", async () => {
    expect(getSuggestions(await draft())).toEqual([]);
  });
});

describe("what is suggested", () => {
  it("is what the model offered under the last message, even when that is nothing", async () => {
    const record = await live("testnet");
    const stage = toStageKey(record);
    const items = ["Why did NVDA drop?"];
    expect(getSuggestions(record, { items, stage })).toEqual(items);
    expect(getSuggestions(record, { items: [], stage })).toEqual([]);
  });

  it("drops what the model offered once the strategy has moved on", async () => {
    const record = await live("testnet");
    const offered = { items: ["Raise my budget"], stage: "draft:rules" };
    expect(getSuggestions(record, offered)).toEqual(getSuggestions(record));
  });

  it("is at most four buttons, each said once and none a paragraph", () => {
    const written = [" a ", "a", "", "b", "x".repeat(121), "c", "d", "e"];
    expect(keepUsableSuggestions(written)).toEqual(["a", "b", "c", "d"]);
  });

  it.each(["testnet", "live"] as const)(
    "never suggests adding funds to a %s strategy, which the chat cannot do",
    async mode => {
      expect(getSuggestions(await live(mode))).not.toContain("Add 100 USDC");
    }
  );
});

describe("a strategy's story in the conversation", () => {
  it("starts with the idea, and says how it started with the real numbers", async () => {
    const record = await live();
    const [idea, ...rest] = listMilestones(record);
    expect(idea).toMatchObject({ key: "idea", from: "user" });
    expect(blockOf(idea!.blocks, "text")?.text).toBe(BRIEF);

    const started = rest.at(-1)!;
    expect(started.key).toBe("live");
    expect(textOf(started.blocks)).toMatch(
      /^Started on testnet: bought \d+ stocks? for [\d.,]+ USDC on \d+ \w+\./
    );
  });

  it("keeps the milestones in the order they happened, whatever times the events were kept with", async () => {
    const record = await live();
    const times = listMilestones(record).map(({ at }) => at.getTime());
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });

  it("has nothing to say before the strategy trades", async () => {
    expect(listMilestones(await draft()).map(({ key }) => key)).toEqual([
      "idea",
    ]);
  });
});

describe("before the rules are confirmed", () => {
  it("says where to confirm them, and confirms nothing itself", async () => {
    const record = await draft();
    const said = ask(record, "confirm it");

    expect(textOf(said.blocks)).toBe(TEXT.rules.howToConfirm);
    expect(said.proposal).toBeUndefined();
  });

  it("never calls the rules locked", async () => {
    const record = await draft();
    const said = ask(record, "blah blah");

    expect(textOf(said.blocks)).toContain("aren't locked yet");
  });
});

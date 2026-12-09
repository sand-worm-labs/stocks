import { buildQuestions } from "@/features/agent/questions/build-questions";
import {
  checkAnswers,
  findStillAsked,
} from "@/features/agent/questions/check-answers";
import { asNow } from "@/features/agent/questions/questions-now";
import type { AgentMessage } from "@/features/agent/types/agent-message.types";
import { assembleDesign } from "@/features/strategies/design/assemble";
import { draftFromIdea } from "@/features/strategies/design/draft-from-idea";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";

import { market } from "../../../support/pipeline-fixtures";

const IDEA = "put it somewhere";
const design = assembleDesign(IDEA, draftFromIdea(IDEA), market);
const items = buildQuestions(design, market);
const asked = (field: string) => items.find(each => each.field === field)!;

const check = (questionId: string, value: string | number | string[]) =>
  checkAnswers(items, items, [{ questionId, value }]);

describe("the questions built without a model", () => {
  it("asks for what is missing, each with the input that fits it", () => {
    const kinds = items.map(({ field, input }) => [field, input.kind]);
    expect(kinds).toEqual([
      ["stocks", "stocks"],
      ["budget", "money"],
      ["goal", "choice"],
      ["horizon", "choice"],
      ["portfolio-stop", "percent"],
      ["max-weight", "percent"],
    ]);
  });

  it("recommends nothing", () => {
    expect(items.filter(({ recommendation }) => recommendation)).toEqual([]);
  });

  it("leaves out stocks when there are none to pick", () => {
    const none = buildQuestions(design, { ...market, stocks: [] });
    expect(none.map(({ field }) => field)).not.toContain("stocks");
  });

  it("drops a question once its rule is set some other way", () => {
    const settled = {
      ...design,
      rules: [{ type: "budget" as const, amount: 50 }],
    };
    expect(findStillAsked(items, settled).map(({ id }) => id)).not.toContain(
      "budget"
    );
  });
});

describe("what a person picked", () => {
  it("becomes rules, a goal and stocks", () => {
    const symbol =
      asked("stocks").input.kind === "stocks" ? market.stocks[0]!.symbol : "";
    const checked = checkAnswers(items, items, [
      { questionId: "budget", value: 500 },
      { questionId: "max-weight", value: 0.3 },
      { questionId: "portfolio-stop", value: 0.2 },
      { questionId: "goal", value: "  Retire early " },
      { questionId: "stocks", value: [symbol] },
    ]);
    expect(checked).toEqual({
      answers: {
        rules: [
          { type: "budget", amount: 500 },
          { type: "max-weight", limit: 0.3 },
          { type: "portfolio-stop", limit: 0.2, pause: 63 },
        ],
        goal: "Retire early",
        include: [symbol],
      },
    });
  });

  it.each([
    ["budget", 0],
    ["budget", -5],
    ["budget", "500"],
    ["budget", Number.NaN],
    ["max-weight", 30],
    ["portfolio-stop", 0],
    ["goal", "   "],
    ["goal", "x".repeat(41)],
    ["stocks", []],
    ["stocks", ["NOTONBASE"]],
  ])("refuses %s answered with %p", (questionId, value) => {
    expect(check(questionId, value)).toHaveProperty("error");
  });

  it("saves nothing when one of several is bad", () => {
    const checked = checkAnswers(items, items, [
      { questionId: "budget", value: 500 },
      { questionId: "max-weight", value: 4 },
    ]);
    expect(checked).toEqual({ error: "Per stock is out of range" });
  });

  it("leaves out an answer to what was settled since", () => {
    const open = items.filter(({ id }) => id !== "budget");
    const checked = checkAnswers(items, open, [
      { questionId: "budget", value: 900 },
    ]);
    expect(checked).toEqual({ answers: { rules: [] } });
  });

  it("refuses an answer to a question that wasn't asked", () => {
    expect(check("take-profit", 0.5)).toHaveProperty("error");
  });
});

describe("a card read back", () => {
  const message: AgentMessage = {
    id: "m",
    from: "agent",
    at: "2026-12-03T10:00:00.000Z",
    blocks: [{ type: "questions", id: "m", items, status: "open" }],
  };
  const record = (more: Partial<StrategyRecord>) =>
    ({
      ...design,
      status: "draft",
      stage: "rules",
      ...more,
    }) as unknown as StrategyRecord;

  it("is closed once the rules are confirmed", () => {
    const [block] = asNow(message, record({ stage: "researching" })).blocks;
    expect(block).toMatchObject({ status: "locked" });
  });

  it("stays open with only what is still to be chosen", () => {
    const rules = [{ type: "budget" as const, amount: 5 }];
    const [block] = asNow(message, record({ rules })).blocks;
    expect(block).toMatchObject({ status: "open" });
    expect(block).not.toMatchObject({
      items: expect.arrayContaining([
        expect.objectContaining({ id: "budget" }),
      ]),
    });
  });
});

describe("a trade card for the wallet, as the strategy stands now", () => {
  const card: AgentMessage = {
    id: "t",
    from: "agent",
    at: "2026-12-03T10:00:00.000Z",
    blocks: [
      {
        type: "proposal",
        id: "t",
        title: "Buy 100.00 USDC",
        rows: [],
        status: "pending",
        confirmLabel: "Buy 100.00 USDC",
        trade: { action: "buy", amount: 100 },
      },
    ],
  };
  const traded = (at: string, status = "live") =>
    ({ status, ledger: [{ at }] }) as unknown as StrategyRecord;

  it("stays pending, however long it waits, as its prices come when it is signed", () => {
    const [block] = asNow(card, traded("2026-12-03T09:00:00.000Z")).blocks;
    expect(block).toMatchObject({ status: "pending" });
  });

  it("is taken off the table once the strategy has been traded another way, so it can't trade twice", () => {
    const [block] = asNow(card, traded("2026-12-03T11:00:00.000Z")).blocks;
    expect(block).toMatchObject({ status: "cancelled" });
  });

  it("is taken off the table once the strategy is closed", () => {
    const [block] = asNow(
      card,
      traded("2026-12-03T09:00:00.000Z", "closed")
    ).blocks;
    expect(block).toMatchObject({ status: "cancelled" });
  });
});

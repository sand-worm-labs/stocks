import {
  applyStep,
  emptyDraft,
  fillFromFallback,
  stepFromAgent,
  listDraftSteps,
} from "@/features/design/design-steps";
import { draftFromIdea } from "@/features/strategies/design/draft-from-idea";

describe("a step from the agent", () => {
  it("is taken when it is one the app knows", () => {
    expect(stepFromAgent({ type: "name", name: "Food staples" })).toEqual({
      type: "name",
      name: "Food staples",
    });
    expect(
      stepFromAgent({ type: "text", text: "Reading your idea. " })
    ).toEqual({ type: "text", text: "Reading your idea. " });
  });

  it("carries a rule in plain words, as the page shows it", () => {
    expect(
      stepFromAgent({ type: "rule", rule: { type: "budget", amount: 500 } })
    ).toEqual({
      type: "rule",
      rule: { type: "budget", amount: 500 },
      label: "Budget 500 USDC",
    });
  });

  it("gives a loss limit the pause one read from an idea has", () => {
    const step = stepFromAgent({
      type: "rule",
      rule: { type: "portfolio-stop", limit: 0.2 },
    });
    expect(step).toMatchObject({
      rule: { type: "portfolio-stop", limit: 0.2, pause: 63 },
    });
  });

  it("is dropped when the app would not take it from a person", () => {
    expect(
      stepFromAgent({ type: "rule", rule: { type: "max-weight", limit: 20 } })
    ).toBeUndefined();
    expect(
      stepFromAgent({ type: "rule", rule: { type: "teleport" } })
    ).toBeUndefined();
    expect(stepFromAgent({ type: "name", name: "" })).toBeUndefined();
    expect(stepFromAgent("not a step")).toBeUndefined();
  });
});

describe("the draft the steps make", () => {
  it("keeps the first rule of each kind and everything the AI said", () => {
    const steps = [
      { type: "text" as const, text: "Naming it. " },
      {
        type: "rule" as const,
        rule: { type: "budget" as const, amount: 500 },
        label: "",
      },
      {
        type: "rule" as const,
        rule: { type: "budget" as const, amount: 900 },
        label: "",
      },
    ];
    const draft = steps.reduce(applyStep, emptyDraft());
    expect(draft.rules).toEqual([{ type: "budget", amount: 500 }]);
    expect(draft.said).toBe("Naming it. ");
  });

  it("keeps what the AI said last, not each line before a step", () => {
    const steps = [
      { type: "text" as const, text: "Naming it." },
      { type: "name" as const, name: "Robots" },
      { type: "text" as const, text: "Read the rules " },
      { type: "text" as const, text: "and confirm." },
    ];
    const draft = steps.reduce(applyStep, emptyDraft());
    expect(draft.said).toBe("Read the rules and confirm.");
  });

  it("keeps a limit price for each stock, and each different condition", () => {
    const isAbove = (value: number) => ({
      type: "buy-when",
      condition: {
        left: { symbol: "AAPLc", indicator: { kind: "price" } },
        op: ">",
        right: { value },
      },
    });
    const steps = [
      { type: "limit-buy", symbol: "AAPLc", price: 90 },
      { type: "limit-buy", symbol: "NVDAc", price: 80 },
      { type: "limit-buy", symbol: "aaplc", price: 70 },
      isAbove(100),
      isAbove(200),
      isAbove(100),
    ].flatMap(rule => stepFromAgent({ type: "rule", rule }) ?? []);
    const draft = steps.reduce(applyStep, emptyDraft());

    expect(draft.rules).toHaveLength(4);
    expect(draft.rules.slice(0, 2)).toMatchObject([
      { symbol: "AAPLc", price: 90 },
      { symbol: "NVDAc", price: 80 },
    ]);
  });

  it("is filled from the idea only where the AI left it empty", () => {
    const fallback = draftFromIdea("Grow 500 USDC with robotics over 3+ years");
    const fromAi = applyStep(emptyDraft(), {
      type: "name",
      name: "Robots, slowly",
    });
    const { missing, draft } = fillFromFallback(fromAi, fallback);
    expect(draft.name).toBe("Robots, slowly");
    expect(missing.map(({ type }) => type)).not.toContain("name");
    expect(draft.rules).toEqual(fallback.rules);
  });

  it("is told for a draft read by fixed rules the way the AI tells one", () => {
    const types = listDraftSteps(
      draftFromIdea("Grow 500 USDC with robotics")
    ).map(({ type }) => type);
    expect(types[0]).toBe("name");
    expect(types[1]).toBe("focus");
    expect(types).toContain("rule");
  });
});

describe("two fall rules in one design", () => {
  const stepFor = (rule: object) => stepFromAgent({ type: "rule", rule })!;

  it("are both kept when they say different things, and one when not", () => {
    const all = { type: "sell-on-fall", fall: 0.15, days: 21 };
    const half = { type: "sell-on-fall", fall: 0.1, days: 15, share: 0.5 };
    const steps = [stepFor(all), stepFor(half), stepFor(all)];
    const draft = steps.reduce(applyStep, emptyDraft());
    expect(draft.rules).toEqual([all, half]);
  });
});

describe("the stocks the AI chose", () => {
  it("are taken as Base writes them, once each", () => {
    const step = stepFromAgent({
      type: "stocks",
      symbols: ["METAc", "METAc", "RDDTc"],
      reason: "Social media",
    });
    expect(step).toEqual({
      type: "stocks",
      symbols: ["METAc", "METAc", "RDDTc"],
      reason: "Social media",
    });
    expect(step && applyStep(emptyDraft(), step).symbols).toEqual([
      "METAc",
      "RDDTc",
    ]);
  });

  it("make the design the AI's, with its stocks", () => {
    const draft = applyStep(emptyDraft(), {
      type: "stocks",
      symbols: ["METAc"],
      reason: "",
    });
    const { draft: complete } = fillFromFallback(
      draft,
      draftFromIdea("social stocks")
    );
    expect(complete).toMatchObject({ by: "ai", symbols: ["METAc"] });
  });

  it("leave a design the AI wrote nothing of to the fixed rules", () => {
    const { draft } = fillFromFallback(
      emptyDraft(),
      draftFromIdea("social stocks")
    );
    expect(draft.by).toBe("rules");
  });
});

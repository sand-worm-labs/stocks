import {
  readAnswers,
  HORIZON_ROW,
  findMissingFields,
  NOT_SET,
  withRow,
} from "@/features/strategies/brief/follow-up";
import {
  assembleDesign,
  withFocus,
} from "@/features/strategies/design/assemble";
import { draftFromIdea } from "@/features/strategies/design/draft-from-idea";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";

import { market } from "../../../support/pipeline-fixtures";

const IDEA =
  "need a bucket mixed with 1 big tech, 1 food, 1 oil and 1 social stock. put the one that are likely to generate more profit";

describe("an idea that gives no numbers", () => {
  const design = assembleDesign(IDEA, draftFromIdea(IDEA), market);

  it("gets no rules, and no horizon or loss limit chosen for it", () => {
    expect(design.rules).toEqual([]);
    expect(design.summary).toContainEqual({ label: "Horizon", value: NOT_SET });
    expect(design.summary).toContainEqual(
      expect.objectContaining({
        label: "Loss you can live with",
        value: NOT_SET,
      })
    );
  });

  it("is asked for each of them", () => {
    expect(findMissingFields(design)).toEqual([
      "stocks",
      "budget",
      "horizon",
      "portfolio-stop",
      "max-weight",
    ]);
  });

  it("takes them all from one reply", () => {
    const answers = readAnswers(
      "500 USDC to grow over 3 years, sell everything at −20%, max 30% per stock",
      design
    );
    expect(answers?.horizon).toBe("3+ years");
    expect(answers?.rules).toEqual([
      { type: "budget", amount: 500 },
      { type: "max-weight", limit: 0.3 },
      { type: "portfolio-stop", limit: 0.2, pause: 63 },
    ]);
    // The idea already said what it is for, so that is not taken again
    expect(answers?.goal).toBeUndefined();
    const filled = {
      rules: answers!.rules,
      summary: withRow(design.summary, HORIZON_ROW, answers!.horizon!),
    };
    expect(findMissingFields(filled)).toEqual([]);
  });

  it("asks again only for what a reply left out", () => {
    const answers = readAnswers("500 USDC", design)!;
    const missing = findMissingFields({
      rules: answers.rules,
      summary: design.summary,
    });
    expect(missing).not.toContain("budget");
    expect(missing).toContain("horizon");
  });

  it("leaves a question, and a rule already set, alone", () => {
    expect(readAnswers("what if it drops 20%?", design)).toBeUndefined();
    expect(
      readAnswers("900 USDC", {
        ...design,
        rules: [{ type: "budget", amount: 500 }],
      })
    ).toBeUndefined();
  });

  it("takes what to invest in and what it is for from a reply", () => {
    const empty = assembleDesign("200 usdc", draftFromIdea("200 usdc"), market);
    expect(findMissingFields(empty)).toEqual(
      expect.arrayContaining(["stocks", "goal"])
    );
    const answers = readAnswers(
      "put it in tesla and apple, to grow",
      empty,
      market
    );
    expect(answers).toMatchObject({
      goal: "Growth",
      include: ["TSLAc", "AAPLc"],
    });

    const focused = withFocus(
      empty as unknown as StrategyRecord,
      { include: ["Tesla", "Apple"] },
      market
    );
    expect(focused?.focus?.symbols).toEqual(["TSLAc", "AAPLc"]);
    expect(
      withFocus(
        empty as unknown as StrategyRecord,
        { include: ["oil"] },
        market
      )
    ).toBeUndefined();
  });
});

describe("a message about testing", () => {
  const design = assembleDesign(IDEA, draftFromIdea(IDEA), market);

  it("is left for the agent, its days not read as how long they will hold", () => {
    expect(readAnswers("backtest the last 90 days", design)).toBeUndefined();
    expect(readAnswers("a 90 day back-test please", design)).toBeUndefined();
  });
});

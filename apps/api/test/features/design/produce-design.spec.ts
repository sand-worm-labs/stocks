import {
  produceDesign,
  type DesignDeps,
} from "@/features/design/produce-design";
import type { DesignStep } from "@/features/design/types/design-step.types";
import type { DesignReply } from "@/features/design/produce-design";
import type { Design } from "@/features/strategies/design/pipeline.types";

import { market } from "../../support/pipeline-fixtures";

const IDEA = "invest in food stock around 500$";

async function* agentSaying(...events: unknown[]) {
  yield* events;
}

function design(
  agentSteps?: DesignDeps["agentSteps"],
  isStopped?: DesignDeps["isStopped"],
  brief = IDEA
) {
  const steps: DesignStep[] = [];
  const kept: { design?: Design; reply?: DesignReply } = {};
  const deps: DesignDeps = {
    brief,
    agentSteps,
    isStopped,
    market: async () => market,
    finish: async made => void (kept.design = made),
    keepReply: async reply => void (kept.reply = reply),
    warn: () => undefined,
  };
  return {
    run: () => produceDesign(deps, step => steps.push(step)),
    steps,
    kept,
  };
}

describe("designing a strategy in front of the person", () => {
  it("sets no rule with a number the idea never gave", async () => {
    const { run, kept } = design(() =>
      agentSaying(
        { type: "focus", focus: { include: ["food"], avoid: [] } },
        { type: "rule", rule: { type: "min-liquidity", amount: 40000 } },
        { type: "done" }
      )
    );
    await run();

    const types = kept.design?.rules.map(({ type }) => type);
    expect(types).not.toContain("min-liquidity");
  });

  it("passes on the AI's words and steps in order, and keeps what it made", async () => {
    const { run, steps, kept } = design(
      () =>
        agentSaying(
          { type: "text", text: "Naming it. " },
          { type: "name", name: "Food on the table" },
          {
            type: "focus",
            focus: {
              goal: "Growth",
              horizon: "3+ years",
              include: ["food"],
              avoid: [],
            },
          },
          { type: "rule", rule: { type: "budget", amount: 500 } },
          { type: "rule", rule: { type: "max-weight", limit: 0.25 } },
          { type: "note", text: "I added a 25% cap on one stock." },
          { type: "done" }
        ),
      undefined,
      `${IDEA}, at most 25% in one stock`
    );
    await run();

    expect(steps.map(({ type }) => type)).toEqual([
      "text",
      "name",
      "focus",
      "rule",
      "rule",
      "note",
      "done",
    ]);
    expect(kept.design?.name).toBe("Food on the table");
    expect(kept.design?.rules).toEqual([
      { type: "budget", amount: 500 },
      { type: "max-weight", limit: 0.25 },
    ]);
    expect(kept.design?.budget).toBe(500);
    expect(kept.design?.assumption).toContain("I added a 25% cap");
    expect(kept.reply?.said).toBe("Naming it.");
    expect(kept.reply?.steps.map(({ text }) => text)).toEqual([
      "Named it “Food on the table”",
      "Building around food",
      "Added a rule: Budget 500 USDC",
      "Added a rule: Max 25% in any one stock",
      "Left you a note",
    ]);
  });

  it("reads the idea by fixed rules when the AI cannot be asked, and says so", async () => {
    const { run, steps, kept } = design(undefined);
    await run();

    expect(steps[0]).toMatchObject({ type: "fallback" });
    expect(steps.map(({ type }) => type)).toContain("name");
    expect(steps.at(-1)).toEqual({ type: "done" });
    expect(kept.design?.rules).toEqual([{ type: "budget", amount: 500 }]);
    // What was shown is kept too, the reason first, so the chat says the same once the rules are drawn
    expect(kept.reply?.said).toBe("");
    expect(kept.reply?.steps[0]).toMatchObject({ isError: true });
    expect(kept.reply?.steps.length).toBeGreaterThan(1);
  });

  it("says the person stopped it, and still finishes the design", async () => {
    const { run, steps, kept } = design(
      async function* () {
        throw new Error("aborted");
      },
      () => true
    );
    await run();

    expect(steps[0]).toEqual({
      type: "fallback",
      reason: "You stopped your AI, so I read the rest from your idea.",
    });
    expect(steps.at(-1)).toEqual({ type: "done" });
    expect(kept.design).toBeDefined();
  });

  it("keeps what the AI made before it failed, and fills in the rest", async () => {
    const { run, steps, kept } = design(async function* () {
      yield { type: "name", name: "Food on the table" };
      throw new Error("The model went away");
    });
    await run();

    expect(kept.design?.name).toBe("Food on the table");
    expect(kept.design?.rules).toEqual([{ type: "budget", amount: 500 }]);
    expect(steps.filter(({ type }) => type === "name")).toHaveLength(1);
    expect(steps.map(({ type }) => type)).toContain("fallback");
  });

  it("doesn't ask again for an amount the idea says and the AI left out", async () => {
    const { run, kept } = design(() =>
      agentSaying(
        { type: "name", name: "Food" },
        { type: "focus", focus: { include: ["food"], avoid: [] } },
        { type: "rule", rule: { type: "max-weight", limit: 0.25 } }
      )
    );
    await run();

    expect(kept.design?.budget).toBe(500);
    const asked = kept.reply?.questions?.map(({ field }) => field);
    expect(asked).not.toContain("budget");
  });

  it("takes the fall they'd panic at as the whole strategy's limit, and doesn't ask for it", async () => {
    const wrongly = { type: "rule", rule: { type: "stop-loss", limit: 0.2 } };
    for (const events of [
      [wrongly],
      [{ type: "rule", rule: { type: "max-weight", limit: 0.2 } }],
    ]) {
      const { run, kept } = design(
        () => agentSaying(...events),
        undefined,
        "Grow 500 USDC with robotics. I'd panic at −20%."
      );
      await run();

      const types = kept.design?.rules.map(({ type }) => type);
      expect(types).toContain("portfolio-stop");
      expect(types).not.toContain("stop-loss");
      const asked = kept.reply?.questions?.map(({ field }) => field);
      expect(asked).not.toContain("portfolio-stop");
    }
  });

  it("keeps a stop-loss the idea asks for by name", async () => {
    const { run, kept } = design(
      () =>
        agentSaying({
          type: "rule",
          rule: { type: "stop-loss", limit: 0.2 },
        }),
      undefined,
      "Food, with a stop-loss of 20% on each stock"
    );
    await run();

    expect(kept.design?.rules.map(({ type }) => type)).toContain("stop-loss");
  });

  it("drops a step the app wouldn't take, and doesn't show a second rule of a kind", async () => {
    const { run, steps } = design(() =>
      agentSaying(
        { type: "name", name: "Food" },
        {
          type: "focus",
          focus: {
            goal: "Growth",
            horizon: "3+ years",
            include: ["food"],
            avoid: [],
          },
        },
        { type: "rule", rule: { type: "budget", amount: 500 } },
        { type: "rule", rule: { type: "budget", amount: 9000 } },
        { type: "rule", rule: { type: "max-weight", limit: 25 } }
      )
    );
    await run();

    expect(steps.filter(({ type }) => type === "rule")).toHaveLength(1);
  });
});

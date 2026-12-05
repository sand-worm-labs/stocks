import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { reportMockData } from "@/_mockdata/reports";
import { BRIEF, market } from "../../../support/pipeline-fixtures";
import { createLocalPipeline } from "@/features/strategies/design/local-pipeline";
import type { RuleSpec } from "@/features/strategies/rules/spec";
import { MemoryStore as FileStore } from "../../../support/memory-store";
import {
  explainFixedRules,
  findRepeatedKinds,
  explainRepeatedKinds,
} from "@/features/strategies/rules/rules-edit";
import {
  createStrategyService,
  type StrategyService,
} from "@/features/strategies/lifecycle/strategy-lifecycle";

let service: StrategyService;

beforeEach(async () => {
  service = createStrategyService({
    store: new FileStore(
      join(await mkdtemp(join(tmpdir(), "rules-edit-")), "s.json")
    ),
    pipeline: createLocalPipeline(reportMockData[1]),
    market: async () => market,
    random: () => "t1",
  });
});

const newRules: RuleSpec[] = [
  { type: "budget", amount: 2_000 },
  { type: "max-weight", limit: 0.2 },
  { type: "portfolio-stop", limit: 0.15, pause: 42 },
];

describe("editing a strategy's rules", () => {
  it("replaces them, and the budget and the loss row follow", async () => {
    const draft = await service.create("u1", BRIEF);
    const edited = await service.editRules("u1", draft.id, newRules);

    expect(edited.rules).toEqual(newRules);
    expect(edited.budget).toBe(2_000);
    expect(
      edited.summary.find(({ label }) => label === "Loss you can live with")
        ?.value
    ).toBe("−15%");
    expect((await service.getOwned("u1", draft.id)).rules).toEqual(newRules);
  });

  it("drops the loss row when the new rules have no portfolio stop", async () => {
    const draft = await service.create("u1", BRIEF);
    const edited = await service.editRules("u1", draft.id, [
      { type: "budget", amount: 500 },
    ]);
    expect(
      edited.summary.some(({ label }) => label === "Loss you can live with")
    ).toBe(false);
  });

  it("changes confirmed rules, and drops the research done on the old ones", async () => {
    const draft = await service.create("u1", BRIEF);
    await service.confirmRules("u1", draft.id);
    await service.finishResearch("u1", draft.id);

    const edited = await service.editRules("u1", draft.id, newRules);

    expect(edited).toMatchObject({ rules: newRules, stage: "rules" });
    expect(edited.research).toBeUndefined();
    expect(edited.report).toBeUndefined();
    expect(edited.orders).toBeUndefined();
  });

  it("keeps the research when confirmed rules are saved unchanged", async () => {
    const draft = await service.create("u1", BRIEF);
    const confirmed = await service.confirmRules("u1", draft.id);

    const saved = await service.editRules("u1", draft.id, confirmed.rules);

    expect(saved.stage).toBe("researching");
    expect(saved.research).toEqual(confirmed.research);
  });

  it("refuses once the strategy has traded", async () => {
    const draft = await service.create("u1", BRIEF);
    await service.confirmRules("u1", draft.id);
    const ready = await service.finishResearch("u1", draft.id);
    const spend = ready.orders!.reduce((sum, order) => sum + order.spend, 0);
    await service.goLive("u1", draft.id, spend, { mode: "testnet" });

    await expect(
      service.editRules("u1", draft.id, newRules)
    ).rejects.toMatchObject({ status: 409 });
  });

  it("refuses a rule said twice", async () => {
    const draft = await service.create("u1", BRIEF);
    const twice: RuleSpec[] = [
      { type: "budget", amount: 500 },
      { type: "budget", amount: 900 },
    ];
    await expect(
      service.editRules("u1", draft.id, twice)
    ).rejects.toMatchObject({ status: 400 });
  });

  it("is for the owner only", async () => {
    const draft = await service.create("u1", BRIEF);
    await expect(
      service.editRules("someone-else", draft.id, newRules)
    ).rejects.toMatchObject({ status: 404 });
  });
});

describe("changing what a confirmed strategy invests in", () => {
  it("keeps the research when only the goal is said in other words", async () => {
    const draft = await service.create("u1", BRIEF);
    const confirmed = await service.confirmRules("u1", draft.id);

    const focused = await service.setFocus("u1", draft.id, { goal: "Growth" });

    expect(focused.stage).toBe("researching");
    expect(focused.research).toEqual(confirmed.research);
  });
});

describe("adding one rule to a strategy's rules", () => {
  it("keeps the rules it had and puts the new one after them", async () => {
    const draft = await service.create("u1", BRIEF);
    const before = (await service.getOwned("u1", draft.id)).rules;
    const added = await service.addRule("u1", draft.id, {
      type: "stop-loss",
      limit: 0.1,
    });

    expect(added.rules).toEqual([...before, { type: "stop-loss", limit: 0.1 }]);
  });

  it("lets a kind that may repeat be added twice", async () => {
    const draft = await service.create("u1", BRIEF);
    await service.addRule("u1", draft.id, { type: "stop-loss", limit: 0.1 });
    const again = await service.addRule("u1", draft.id, {
      type: "stop-loss",
      limit: 0.2,
    });

    expect(again.rules.filter(rule => rule.type === "stop-loss")).toHaveLength(
      2
    );
  });

  it("puts a kind the strategy has one of in place of the one it had", async () => {
    const draft = await service.create("u1", BRIEF);
    await service.editRules("u1", draft.id, newRules);

    const set = await service.addRule("u1", draft.id, {
      type: "budget",
      amount: 900,
    });

    expect(set.rules).toEqual(
      newRules.map(rule =>
        rule.type === "budget" ? { type: "budget", amount: 900 } : rule
      )
    );
    expect(set.budget).toBe(900);
  });

  it("doesn't keep the same rule twice", async () => {
    const draft = await service.create("u1", BRIEF);
    const rule = { type: "sell-on-fall", fall: 0.15, days: 21 } as const;
    const first = await service.addRule("u1", draft.id, rule);
    const again = await service.addRule("u1", draft.id, rule);

    expect(again.rules).toEqual(first.rules);
  });

  // A model sends two changes at once, and neither may be lost or refused
  it("keeps both of two rules set at the same moment", async () => {
    const draft = await service.create("u1", BRIEF);
    await service.editRules("u1", draft.id, [{ type: "budget", amount: 500 }]);

    await Promise.all([
      service.addRule("u1", draft.id, { type: "stop-loss", limit: 0.1 }),
      service.addRule("u1", draft.id, { type: "approval" }),
    ]);

    const { rules } = await service.getOwned("u1", draft.id);
    expect(rules.map(rule => rule.type).sort()).toEqual([
      "approval",
      "budget",
      "stop-loss",
    ]);
  });

  it("adds to confirmed rules, which then need confirming again", async () => {
    const draft = await service.create("u1", BRIEF);
    await service.confirmRules("u1", draft.id);

    const added = await service.addRule("u1", draft.id, {
      type: "stop-loss",
      limit: 0.1,
    });

    expect(added.stage).toBe("rules");
  });

  it("is for the owner only", async () => {
    const draft = await service.create("u1", BRIEF);
    await expect(
      service.addRule("someone-else", draft.id, { type: "approval" })
    ).rejects.toMatchObject({ status: 404 });
  });
});

describe("removing a rule", () => {
  const FALLS: RuleSpec[] = [
    { type: "budget", amount: 1_000 },
    { type: "sell-on-fall", fall: 0.15, days: 21 },
    { type: "sell-on-fall", fall: 0.1, days: 15, share: 0.5 },
  ];

  const withFalls = async () => {
    const draft = await service.create("u1", BRIEF);
    await service.editRules("u1", draft.id, FALLS);
    return draft.id;
  };

  it("takes out the kind named and leaves the rest", async () => {
    const id = await withFalls();
    const left = await service.removeRule("u1", id, { type: "sell-on-fall" });

    expect(left.rules).toEqual([FALLS[0]]);
  });

  it("takes out only the one its fields name", async () => {
    const id = await withFalls();
    const left = await service.removeRule("u1", id, {
      type: "sell-on-fall",
      days: 15,
    });

    expect(left.rules).toEqual([FALLS[0], FALLS[1]]);
  });

  it("refuses a rule the strategy doesn't have, and says what it has", async () => {
    const id = await withFalls();
    const removing = service.removeRule("u1", id, { type: "stop-loss" });

    await expect(removing).rejects.toMatchObject({ status: 404 });
    await expect(
      service.removeRule("u1", id, { type: "stop-loss" })
    ).rejects.toThrow(/nothing was removed/);
    expect((await service.getOwned("u1", id)).rules).toEqual(FALLS);
  });

  it("is for the owner only", async () => {
    const id = await withFalls();
    await expect(
      service.removeRule("someone-else", id, { type: "budget" })
    ).rejects.toMatchObject({ status: 404 });
  });
});

describe("repeatedKinds", () => {
  it("names the kinds that appear more than once", () => {
    expect(
      findRepeatedKinds([
        { type: "approval" },
        { type: "approval" },
        { type: "stop-loss", limit: 0.1 },
        { type: "stop-loss", limit: 0.2 },
      ])
    ).toEqual(["approval"]);
  });
});

describe("an AI that sets the rules from the idea", () => {
  it("starts the strategy from its rules, and says they are its own, so the person can tell them from what they set", async () => {
    const draft = await service.create("u1", BRIEF, {
      rules: newRules,
      setBy: "agent",
    });

    expect(draft.rules).toEqual(newRules);
    expect(draft.budget).toBe(2_000);
    expect(draft.stage).toBe("rules");
    expect(draft.assumption).toMatch(/your AI set/);
    expect((await service.getOwned("u1", draft.id)).rules).toEqual(newRules);
  });

  it("reads the idea itself when it is given no rules, as before", async () => {
    const draft = await service.create("u1", BRIEF);
    expect(draft.assumption).not.toMatch(/your AI set/);
    expect(draft.rules.length).toBeGreaterThan(0);
  });

  it("holds its rules to the same limits as a person's: one of each kind, and an idea that can be read", async () => {
    const twice: RuleSpec[] = [
      { type: "budget", amount: 100 },
      { type: "budget", amount: 200 },
    ];
    await expect(
      service.create("u1", BRIEF, { rules: twice, setBy: "agent" })
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      service.create("u1", "hello", { rules: newRules, setBy: "agent" })
    ).rejects.toMatchObject({ status: 422 });
  });

  it("says whose the rules are when they are changed afterwards, by it or by the person", async () => {
    const draft = await service.create("u1", BRIEF);

    expect(
      (await service.editRules("u1", draft.id, newRules, "agent")).assumption
    ).toMatch(/your AI set/);
    expect(
      (
        await service.addRule(
          "u1",
          draft.id,
          { type: "stop-loss", limit: 0.1 },
          "person"
        )
      ).assumption
    ).toMatch(/as you set them/);
    expect(
      (await service.editRules("u1", draft.id, newRules)).assumption
    ).toMatch(/as you set them/);
  });
});

describe("refusing a rule change", () => {
  it("says why a list that repeats a kind is refused", async () => {
    const draft = await service.create("u1", BRIEF);

    const editing = service.editRules("u1", draft.id, [
      ...newRules,
      { type: "budget", amount: 3_000 },
    ]);

    await expect(editing).rejects.toThrow(explainRepeatedKinds(["budget"]));
  });

  it.each([
    ["live", "is trading"],
    ["closed", "is closed"],
    ["unbuildable", "couldn't be built"],
  ] as const)(
    "says what a %s strategy is, not that it traded",
    (status, is) => {
      expect(explainFixedRules(status)).toContain(`This strategy ${is}`);
      expect(explainFixedRules(status)).toContain("make a revision");
    }
  );
});

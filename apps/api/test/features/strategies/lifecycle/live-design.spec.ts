import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { reportMockData } from "@/_mockdata/reports";
import { assembleDesign } from "@/features/strategies/design/assemble";
import { draftFromIdea } from "@/features/strategies/design/draft-from-idea";
import { createLocalPipeline } from "@/features/strategies/design/local-pipeline";
import {
  createStrategyService,
  StrategyError,
  type StrategyService,
} from "@/features/strategies/lifecycle/strategy-lifecycle";

import { market } from "../../../support/pipeline-fixtures";
import { MemoryStore } from "../../../support/memory-store";

let service: StrategyService;
let counter = 0;

beforeEach(async () => {
  const store = new MemoryStore(
    join(await mkdtemp(join(tmpdir(), "strategies-")), "s.json")
  );
  service = createStrategyService({
    store,
    pipeline: createLocalPipeline(reportMockData[1]),
    market: async () => market,
    random: () => `t${++counter}`,
  });
});

const IDEA = "invest in food stock around 500$";
const designOf = (brief: string) =>
  assembleDesign(
    brief,
    { ...draftFromIdea(brief), name: "Food on the table" },
    market
  );

describe("a strategy designed in front of the person", () => {
  it("starts blank, being designed, whatever the idea says", async () => {
    const record = await service.create("u1", "something vague", {
      isDesignedLive: true,
    });
    expect(record.stage).toBe("designing");
    expect(record.rules).toEqual([]);
  });

  it("still refuses an idea no strategy can plan for", async () => {
    await expect(
      service.create("u1", "turn 500 usdc into 50000 in a month", {
        isDesignedLive: true,
      })
    ).rejects.toThrow(StrategyError);
  });

  it("takes its design once, and then has rules to confirm", async () => {
    const { id } = await service.create("u1", IDEA, { isDesignedLive: true });
    const designed = await service.finishDesign("u1", id, designOf(IDEA));
    expect(designed.stage).toBe("rules");
    expect(designed.name).toBe("Food on the table");
    expect(designed.id).toBe(id);
    await expect(
      service.finishDesign("u1", id, designOf(IDEA))
    ).rejects.toThrow("already been designed");
  });

  it("can't have its rules changed while it is being designed", async () => {
    const { id } = await service.create("u1", IDEA, { isDesignedLive: true });
    await expect(
      service.editRules("u1", id, [{ type: "approval" }])
    ).rejects.toThrow(StrategyError);
  });

  it("is someone else's to design only if it is theirs", async () => {
    const { id } = await service.create("u1", IDEA, { isDesignedLive: true });
    await expect(
      service.finishDesign("u2", id, designOf(IDEA))
    ).rejects.toThrow("wasn't found");
  });
});

describe("a strategy designed at once", () => {
  it("is still read from the idea and refused when it can't be read", async () => {
    await expect(service.create("u1", "something vague")).rejects.toThrow(
      "couldn't find an investment idea"
    );
  });
});

describe("the address of a strategy designed live", () => {
  it("is made from the first words of its idea, as it has no name yet", async () => {
    const { id } = await service.create(
      "u1",
      "invest in food stock around 500$ please",
      { isDesignedLive: true }
    );
    expect(id).toMatch(/^invest-in-food-stock-around-t\d+$/);
  });
});

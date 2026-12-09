import { DataSource } from "typeorm";

import { Profile } from "@/features/accounts/entities/profile.entity";
import { StrategyNotebook } from "@/features/strategies/entities/strategy-notebook.entity";
import { Strategy } from "@/features/strategies/entities/strategy.entity";
import { StrategyNotebooks } from "@/features/strategies/notebooks/strategy-notebooks.service";
import { dataSourceOptions } from "@/infrastructure/database/data-source";
import { SandwormError } from "@/infrastructure/sandworm/sandworm.client";

import { ownDatabase } from "../../../support/own-database";

const ME = "11111111-1111-4111-8111-111111111111";
const WORKSPACE = "0f8fad5b-d9cb-469f-a165-70867728950e";
const STRATEGY = { id: "a", name: "Robotics" };

// A Sandworm that numbers the notebooks it makes
function fakeSandworm() {
  let made = 0;
  return {
    workspaceId: jest.fn().mockResolvedValue(WORKSPACE),
    createNotebook: jest.fn(
      async (workspaceId: string, _title: string, _parentId?: string) => {
        made += 1;
        const id = `00000000-0000-4000-8000-${String(made).padStart(12, "0")}`;
        const url = `https://sandworm.test/workspace/${workspaceId}/documents/${id}/notebook/edit`;
        return { id, url };
      }
    ),
  };
}

const url = process.env.TEST_DATABASE_URL;
(url ? describe : describe.skip)("a strategy's folder of notebooks", () => {
  let dataSource: DataSource;
  const notebooks = () => new StrategyNotebooks(dataSource);

  beforeAll(async () => {
    dataSource = await new DataSource({
      ...dataSourceOptions,
      url: await ownDatabase(url!, "stocks_notebooks_test"),
    }).initialize();
    await dataSource.getRepository(Profile).save({ userId: ME });
    await dataSource.getRepository(Strategy).save({
      id: STRATEGY.id,
      ownerId: ME,
      name: STRATEGY.name,
      brief: "Robotics stocks",
      status: "draft",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  });
  afterAll(() => dataSource.destroy());
  beforeEach(() => dataSource.getRepository(StrategyNotebook).clear());

  it("makes one folder, and each notebook inside it once", async () => {
    const sandworm = fakeSandworm();
    const kept = notebooks();

    const [research, again] = await Promise.all([
      kept.open(sandworm, STRATEGY, "research"),
      kept.open(sandworm, STRATEGY, "research"),
    ]);
    await kept.open(sandworm, STRATEGY, "report");

    expect(again).toEqual(research);
    const folder = await kept.find(STRATEGY.id, "folder");
    expect(sandworm.createNotebook.mock.calls).toEqual([
      [WORKSPACE, "Robotics"],
      [WORKSPACE, "Research", folder?.id],
      [WORKSPACE, "Report", folder?.id],
    ]);
  });

  it("gives each run a new notebook and keeps the latest", async () => {
    const sandworm = fakeSandworm();
    const kept = notebooks();

    const first = await kept.renew(sandworm, STRATEGY, "backtest");
    const second = await kept.renew(sandworm, STRATEGY, "backtest");

    expect(second.id).not.toBe(first.id);
    expect(await kept.find(STRATEGY.id, "backtest")).toEqual(second);
    expect(sandworm.createNotebook.mock.calls.at(-1)?.[1]).toMatch(
      /^Backtest · \d{4}-\d{2}-\d{2}$/
    );
  });

  it("starts a new folder when Sandworm no longer takes the old one, and forgets none of the notebooks", async () => {
    const sandworm = fakeSandworm();
    const kept = notebooks();
    const research = await kept.open(sandworm, STRATEGY, "research");
    const old = await kept.find(STRATEGY.id, "folder");
    sandworm.createNotebook.mockRejectedValueOnce(
      new SandwormError("Parent not found")
    );

    await kept.open(sandworm, STRATEGY, "report");

    const folder = await kept.find(STRATEGY.id, "folder");
    expect(folder?.id).not.toBe(old?.id);
    expect(await kept.find(STRATEGY.id, "research")).toEqual(research);
  });

  it("keeps the folder when Sandworm can't be reached", async () => {
    const sandworm = fakeSandworm();
    const kept = notebooks();
    await kept.open(sandworm, STRATEGY, "research");
    sandworm.createNotebook.mockRejectedValueOnce(
      new SandwormError("Sandworm answered 500", 500)
    );

    await expect(kept.open(sandworm, STRATEGY, "report")).rejects.toThrow(
      "500"
    );

    expect(await kept.find(STRATEGY.id, "research")).toBeDefined();
  });
});

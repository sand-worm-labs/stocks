import { DataSource } from "typeorm";

import { Profile } from "@/features/accounts/entities/profile.entity";
import { AgentMessageRow } from "@/features/agent/entities/agent-message.entity";
import { ResearchNotes } from "@/features/agent/research-notes.service";
import type { SandwormApi } from "@/features/auth/sandworm/sandworm-api.service";
import { Strategy } from "@/features/strategies/entities/strategy.entity";
import type { StrategyEngine } from "@/features/strategies/strategy-engine.service";
import { dataSourceOptions } from "@/infrastructure/database/data-source";

import { ownDatabase } from "../../support/own-database";

const ME = "11111111-1111-4111-8111-111111111111";
const ID = "0f8fad5b-d9cb-469f-a165-70867728950e";
const URL_OF_MADE = `https://sandworm.test/workspace/${ID}/documents/${ID}/notebook/edit`;
const NOTE = "Orders rose ([a.com](https://a.com/x)).";

const url = process.env.TEST_DATABASE_URL;
(url ? describe : describe.skip)("keeping an answer in the research", () => {
  let dataSource: DataSource;
  const sandworm = {
    workspaceId: jest.fn().mockResolvedValue(ID),
    createNotebook: jest.fn().mockResolvedValue({ id: ID, url: URL_OF_MADE }),
    addCells: jest.fn().mockResolvedValue([]),
  };
  const engine = {
    steps: { owned: jest.fn().mockResolvedValue({ name: "Robotics" }) },
  };
  const notes = () =>
    new ResearchNotes(
      dataSource,
      // Only what it asks of them is stood in for
      engine as unknown as StrategyEngine,
      { as: async () => sandworm } as unknown as SandwormApi
    );

  beforeAll(async () => {
    dataSource = await new DataSource({
      ...dataSourceOptions,
      url: await ownDatabase(url!, "stocks_researchnotes_test"),
    }).initialize();
    // A message belongs to a strategy and a strategy to a person, so both have to be there
    await dataSource.getRepository(Profile).save({ userId: ME });
    await dataSource.getRepository(Strategy).save({
      id: "a",
      ownerId: ME,
      name: "Robotics",
      brief: "Robotics stocks",
      status: "draft",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  });
  afterAll(() => dataSource.destroy());
  beforeEach(async () => {
    await dataSource.getRepository(AgentMessageRow).clear();
    jest.clearAllMocks();
  });

  it("makes the notebook once, then adds to it, and never the same twice", async () => {
    const first = await notes().add(ME, "a", NOTE);
    const again = await notes().add(ME, "a", NOTE);
    await notes().add(ME, "a", "Margins fell.");

    expect(first).toEqual({ notebookUrl: URL_OF_MADE, isAlreadyAdded: false });
    expect(again.isAlreadyAdded).toBe(true);
    expect(sandworm.createNotebook).toHaveBeenCalledTimes(1);
    expect(sandworm.addCells).toHaveBeenCalledTimes(2);
    expect(sandworm.addCells.mock.calls[0]?.[2]).toEqual([
      { type: "markdown", title: "Saved from the chat", content: NOTE },
    ]);
  });

  it("says nothing was added when Sandworm refuses", async () => {
    sandworm.addCells.mockRejectedValueOnce(new Error("No"));

    await expect(notes().add(ME, "a", NOTE)).rejects.toThrow("No");

    expect(await dataSource.getRepository(AgentMessageRow).count()).toBe(0);
  });
});

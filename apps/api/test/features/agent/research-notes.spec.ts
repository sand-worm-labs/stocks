import { DataSource } from "typeorm";

import { Profile } from "@/features/accounts/entities/profile.entity";
import { AgentMessageRow } from "@/features/agent/entities/agent-message.entity";
import { AgentNotebooks } from "@/features/agent/agent-notebooks.service";
import { ResearchNotes } from "@/features/agent/research-notes.service";
import type { SandwormApi } from "@/features/auth/sandworm/sandworm-api.service";
import type { NotebookPublisher } from "@/features/sandworm/notebook/notebook-publisher.service";
import { StrategyNotebook } from "@/features/strategies/entities/strategy-notebook.entity";
import { Strategy } from "@/features/strategies/entities/strategy.entity";
import { StrategyNotebooks } from "@/features/strategies/notebooks/strategy-notebooks.service";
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
    steps: {
      getOwned: jest.fn().mockResolvedValue({ id: "a", name: "Robotics" }),
    },
  };
  const publishQuietly = jest.fn();
  const notes = () => {
    // Only what they ask of these is stood in for
    const steps = engine as unknown as StrategyEngine;
    const signedIn = { as: async () => sandworm } as unknown as SandwormApi;
    const folders = new StrategyNotebooks(dataSource);
    const publisher = { publishQuietly } as unknown as NotebookPublisher;
    const found = new AgentNotebooks(
      dataSource,
      steps,
      signedIn,
      folders,
      publisher
    );
    return new ResearchNotes(dataSource, steps, signedIn, folders, found);
  };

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
    await dataSource.getRepository(StrategyNotebook).clear();
    jest.clearAllMocks();
  });

  it("makes the notebook once, then adds to it, and never the same twice", async () => {
    const first = await notes().add(ME, "a", NOTE);
    const again = await notes().add(ME, "a", NOTE);
    await notes().add(ME, "a", "Margins fell.");

    expect(first).toEqual({ notebookUrl: URL_OF_MADE, isAlreadyAdded: false });
    expect(again.isAlreadyAdded).toBe(true);
    // The strategy's folder, the research notebook in it, and the Sources that the note's link went to
    expect(sandworm.createNotebook.mock.calls).toEqual([
      [ID, "Robotics"],
      [ID, "Research", ID],
      [ID, "Sources", ID],
    ]);
    expect(sandworm.addCells.mock.calls.map(call => call[2])).toEqual([
      [{ type: "markdown", title: "Saved from the chat", content: NOTE }],
      [
        {
          type: "markdown",
          title: expect.stringMatching(/^Found for v1 · \d{4}-\d{2}-\d{2}$/),
          content: "- [a.com](https://a.com/x)",
        },
      ],
      [
        {
          type: "markdown",
          title: "Saved from the chat",
          content: "Margins fell.",
        },
      ],
    ]);
  });

  it("says nothing was added when Sandworm refuses", async () => {
    sandworm.addCells.mockRejectedValueOnce(new Error("No"));

    await expect(notes().add(ME, "a", NOTE)).rejects.toThrow("No");

    expect(await dataSource.getRepository(AgentMessageRow).count()).toBe(0);
  });
});

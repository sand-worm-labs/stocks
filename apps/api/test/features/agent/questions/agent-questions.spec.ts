import { AgentNotebooks } from "@/features/agent/agent-notebooks.service";
import { StrategyNotebooks } from "@/features/strategies/notebooks/strategy-notebooks.service";
import type { SandwormApi } from "@/features/auth/sandworm/sandworm-api.service";
import type { NotebookPublisher } from "@/features/sandworm/notebook/notebook-publisher.service";
import { DataSource } from "typeorm";

import { AgentThread } from "@/features/agent/agent-thread.service";
import { ModelChat } from "@/features/agent/model-chat.service";
import { ModelKeys } from "@/features/credits/model-keys.service";
import { AgentQuestions } from "@/features/agent/questions/agent-questions.service";
import type { Question } from "@/features/agent/types/question.types";
import type { StocksService } from "@/features/market/stocks.service";
import type { Answers } from "@/features/strategies/brief/follow-up";
import { StrategiesService } from "@/features/strategies/strategies.service";
import type { StrategyEngine } from "@/features/strategies/strategy-engine.service";
import { StrategyRecord } from "@/features/strategies/types/kept-record";
import { dataSourceOptions } from "@/infrastructure/database/data-source";

import { ownDatabase } from "../../../support/own-database";
import { emptyTables } from "../../../support/empty-tables";
import { StrategyQueue } from "@/features/strategies/queue/strategy-queue.service";

const ME = "11111111-1111-4111-8111-111111111111";

const draft: StrategyRecord = {
  id: "q",
  ownerId: ME,
  name: "Strategy q",
  brief: "somewhere",
  status: "draft",
  stage: "rules",
  rules: [],
  strategy: { name: "S", schedule: "monthly", root: { type: "cash" } },
  summary: [],
  assumption: "",
  budget: 0,
  holdings: [],
  cash: 0,
  events: [{ kind: "created", at: "2026-12-03T09:00:00.000Z" }],
  createdAt: "2026-12-03T09:00:00.000Z",
  updatedAt: "2026-12-03T09:00:00.000Z",
};

const budget: Question = {
  id: "budget",
  field: "budget",
  prompt: "How much?",
  input: { kind: "money", currency: "USDC", min: 1, suggestions: [] },
};

const url = process.env.TEST_DATABASE_URL;
(url ? describe : describe.skip)("a card of questions in the chat", () => {
  let dataSource: DataSource;
  let questions: AgentQuestions;
  let thread: AgentThread;
  let current: StrategyRecord;
  let given: Answers[];
  let isSaveBroken: boolean;

  beforeAll(async () => {
    dataSource = await new DataSource({
      ...dataSourceOptions,
      url: await ownDatabase(url!, "stocks_questions_test"),
    }).initialize();
  });
  afterAll(() => dataSource.destroy());

  beforeEach(async () => {
    given = [];
    current = { ...draft };
    isSaveBroken = false;
    await emptyTables(dataSource);
    await new StrategiesService(dataSource).save(draft);
    // Only what the card uses is stood in for
    const steps = {
      getOwned: async () => current,
      settle: async (record: StrategyRecord) => record,
      fillSettings: async (_o: string, _id: string, answers: Answers) => {
        if (isSaveBroken) throw new Error("the database is down");
        given.push(answers);
        current = { ...current, rules: [...current.rules, ...answers.rules] };
        return current;
      },
    };
    const engine = { steps } as unknown as StrategyEngine;
    questions = new AgentQuestions(dataSource, engine, new StrategyQueue());
    const notebooks = new AgentNotebooks(
      dataSource,
      engine,
      // Nothing here makes a notebook
      {} as SandwormApi,
      new StrategyNotebooks(dataSource),
      // Nothing here publishes one
      {} as NotebookPublisher
    );
    thread = new AgentThread(
      dataSource,
      engine,
      {} as StocksService,
      new ModelChat(dataSource, notebooks, new ModelKeys(dataSource)),
      new StrategyQueue()
    );
    await thread.keepDesign(ME, "q", {
      said: "Done.",
      steps: [],
      questions: [budget],
    });
  });

  const openId = async () => (await questions.open(ME, "q")).messageId!;
  const answered = [{ questionId: "budget", value: 500 }];

  it("is kept open with the design", async () => {
    const open = await questions.open(ME, "q");
    expect(open.questions).toEqual([budget]);
  });

  it("ends the chat alone, without the AI's closing words", async () => {
    const { messages } = await questions.answer(ME, "q", await openId(), []);
    expect(messages[0]!.blocks).not.toContainEqual(
      expect.objectContaining({ type: "text", text: "Done." })
    );
  });

  it("is applied once, however many times it is sent", async () => {
    const id = await openId();
    await Promise.all([
      questions.answer(ME, "q", id, answered),
      questions.answer(ME, "q", id, answered),
    ]);
    expect(given).toEqual([{ rules: [{ type: "budget", amount: 500 }] }]);
    expect(await questions.open(ME, "q")).toEqual({ questions: [] });
  });

  it("closes with nothing set when every question is skipped", async () => {
    const id = await openId();
    const { messages } = await questions.answer(ME, "q", id, []);
    expect(given).toEqual([]);
    expect(messages[0]!.blocks).toContainEqual(
      expect.objectContaining({ type: "questions", status: "skipped" })
    );
  });

  it("stays open when an answer is bad", async () => {
    const id = await openId();
    await expect(
      questions.answer(ME, "q", id, [{ questionId: "budget", value: -1 }])
    ).rejects.toThrow("Budget is out of range");
    expect(await openId()).toBe(id);
  });

  it("stays open when saving fails", async () => {
    const id = await openId();
    isSaveBroken = true;
    await expect(questions.answer(ME, "q", id, answered)).rejects.toThrow();
    expect(await openId()).toBe(id);
  });

  it("is refused once the rules are confirmed", async () => {
    const id = await openId();
    current = { ...current, stage: "researching" };
    await expect(questions.answer(ME, "q", id, answered)).rejects.toThrow(
      "confirmed"
    );
    expect(given).toEqual([]);
  });

  it("gives way to a newer card", async () => {
    const older = await openId();
    await thread.keepDesign(ME, "q", {
      said: "",
      steps: [],
      questions: [budget],
    });
    expect(await openId()).not.toBe(older);
    await questions.answer(ME, "q", older, answered);
    expect(given).toEqual([]);
  });
});

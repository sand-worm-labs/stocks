import { AgentNotebooks } from "@/features/agent/agent-notebooks.service";
import { StrategyNotebooks } from "@/features/strategies/notebooks/strategy-notebooks.service";
import type { SandwormApi } from "@/features/auth/sandworm/sandworm-api.service";
import type { NotebookPublisher } from "@/features/sandworm/notebook/notebook-publisher.service";
import { DataSource } from "typeorm";

import {
  AgentThread,
  type ToolTold,
} from "@/features/agent/agent-thread.service";
import { TEXT } from "@/features/agent/conversation/conversation.constants";
import { toMessage } from "@/features/agent/conversation/message-rows";
import { AgentMessageRow } from "@/features/agent/entities/agent-message.entity";
import { ModelChat } from "@/features/agent/model-chat.service";
import { ModelKeys } from "@/features/credits/model-keys.service";
import type { StocksService } from "@/features/market/stocks.service";
import type { Answers } from "@/features/strategies/brief/follow-up";
import { StrategyError } from "@/features/strategies/lifecycle/strategy-lifecycle";
import { StrategyNotebook } from "@/features/strategies/entities/strategy-notebook.entity";
import { StrategiesService } from "@/features/strategies/strategies.service";
import type { StrategyEngine } from "@/features/strategies/strategy-engine.service";
import { StrategyRecord } from "@/features/strategies/types/kept-record";
import { dataSourceOptions } from "@/infrastructure/database/data-source";
import { ownDatabase } from "../../support/own-database";
import { emptyTables } from "../../support/empty-tables";
import { stubEnv, unstubAllEnvs } from "../../support/env";
import { StrategyQueue } from "@/features/strategies/queue/strategy-queue.service";

const ME = "11111111-1111-4111-8111-111111111111";
const SOMEONE_ELSE = "22222222-2222-4222-8222-222222222222";
const SESSION = "2026-11-30T10:00:00.000Z";

const strategy: StrategyRecord = {
  id: "a",
  ownerId: ME,
  name: "Strategy a",
  brief: "Grow 500 USDC",
  status: "draft",
  stage: "rules",
  rules: [{ type: "budget", amount: 500 }],
  strategy: { name: "S", schedule: "monthly", root: { type: "cash" } },
  summary: [],
  assumption: "",
  budget: 500,
  holdings: [],
  cash: 0,
  events: [{ kind: "created", at: "2026-11-30T09:00:00.000Z" }],
  createdAt: "2026-11-30T09:00:00.000Z",
  updatedAt: "2026-11-30T09:00:00.000Z",
};

const NOTEBOOK_ID = "0f8fad5b-d9cb-469f-a165-70867728950e";

const url = process.env.TEST_DATABASE_URL;
(url ? describe : describe.skip)(
  "what an agent from outside did, told to the strategy's chat",
  () => {
    let dataSource: DataSource;
    let thread: AgentThread;
    let given: Answers[];
    let current: StrategyRecord;

    beforeAll(async () => {
      // A database of its own, as another spec empties the tables of the shared one while this one runs
      dataSource = await new DataSource({
        ...dataSourceOptions,
        url: await ownDatabase(url!, "stocks_agentthread_test"),
      }).initialize();
    });
    afterAll(() => dataSource.destroy());
    beforeEach(async () => {
      given = [];
      current = { ...strategy };
      await emptyTables(dataSource);
      await new StrategiesService(dataSource).save(strategy);
      // Only what these two steps use is stood in for: who the strategy belongs to. The thread itself is the real one.
      const steps = {
        getOwned: async (ownerId: string) => {
          if (ownerId !== ME)
            throw new StrategyError("Strategy not found", 404);
          return current;
        },
        settle: async (record: StrategyRecord) => record,
        fillSettings: async (
          _ownerId: string,
          _id: string,
          answers: Answers
        ) => {
          given.push(answers);
          const rows = [
            ...(answers.goal ? [{ label: "Goal", value: answers.goal }] : []),
            ...(answers.horizon
              ? [{ label: "Horizon", value: answers.horizon }]
              : []),
          ];
          current = {
            ...current,
            rules: [...current.rules, ...answers.rules],
            summary: [...current.summary, ...rows],
          };
          return current;
        },
      };
      // The market is only read for what it adds to an answer, and an answer is given without it when it is down
      const stocks = {
        readMarket: async () => ({ stocks: [], categories: [] }),
      } as unknown as StocksService;
      const engine = {
        steps,
        readPoolPrices: async () => ({}),
      } as unknown as StrategyEngine;
      const notebooks = new AgentNotebooks(
        dataSource,
        engine,
        // Nothing here makes a notebook
        {} as SandwormApi,
        new StrategyNotebooks(dataSource),
        // Nothing here publishes one
        {} as NotebookPublisher
      );
      // No management key is set, so no key is made: these specs are not about the model
      thread = new AgentThread(
        dataSource,
        engine,
        stocks,
        new ModelChat(dataSource, notebooks, new ModelKeys(dataSource)),
        new StrategyQueue()
      );
    });

    const messages = async () =>
      (
        await dataSource
          .getRepository(AgentMessageRow)
          .find({ where: { strategyId: "a" }, order: { createdAt: "ASC" } })
      ).map(toMessage);
    const step = (
      tool: string,
      text: string,
      more: Partial<ToolTold> = {}
    ): ToolTold => ({ tool, kind: "write", text, isError: false, ...more });
    const isRulesCard = ({ blocks }: { blocks: { type: string }[] }) =>
      blocks.some(({ type }) => type === "rules");

    it("says which of the strategy's notebooks are not its research", async () => {
      const at = (id: string) =>
        `https://sandworm.test/workspace/${NOTEBOOK_ID}/documents/${id}/notebook/edit`;
      const ids = {
        research: "00000000-0000-4000-8000-000000000001",
        report: "00000000-0000-4000-8000-000000000002",
      };
      await dataSource.getRepository(StrategyNotebook).save([
        { strategyId: "a", kind: "research", url: at(ids.research) },
        { strategyId: "a", kind: "report", url: at(ids.report) },
      ]);

      const { otherNotebooks } = await thread.open(ME, "a");

      expect(otherNotebooks).toEqual([ids.report]);
    });

    it("is one message for a session, drawn as the agent at work, and it grows with each step", async () => {
      await thread.tell(
        ME,
        "a",
        SESSION,
        step("get_rules", "Read the rules", {
          kind: "read",
          client: "Claude Code",
        })
      );
      await thread.tell(
        ME,
        "a",
        SESSION,
        step("edit_rules", "Changed the rules: budget $2,000")
      );

      const [only, ...rest] = (await messages()).filter(
        message => !isRulesCard(message)
      );
      expect(rest).toEqual([]);
      expect(only).toMatchObject({ from: "agent", at: SESSION });
      expect(only!.blocks).toEqual([
        {
          type: "tool-run",
          client: "Claude Code",
          steps: [
            {
              tool: "get_rules",
              kind: "read",
              text: "Read the rules",
              isError: false,
            },
            {
              tool: "edit_rules",
              kind: "write",
              text: "Changed the rules: budget $2,000",
              isError: false,
            },
          ],
        },
      ]);
    });

    it("sets what the person gives of what was still missing, and asks for the rest", async () => {
      const { messages: kept } = await thread.say(ME, "a", "max 30% per stock");

      expect(given).toEqual([
        { rules: [{ type: "max-weight", limit: 0.3 }], horizon: undefined },
      ]);
      const said = kept
        .at(-1)!
        .blocks.map(block => (block.type === "text" ? block.text : ""));
      expect(said[0]).toBe("Set: Max 30% in any one stock.");
      expect(said[1]).toContain("Horizon");
      expect(said[1]).not.toContain("Per stock");
    });

    it("ends with the strategy summary and how to start the research, once nothing is missing", async () => {
      current.strategy = {
        name: "S",
        schedule: "monthly",
        root: { type: "asset", symbol: "TSLAc" },
      };
      const reply =
        "500 USDC, to grow over 3 years, sell everything at −20%, max 30% per stock";
      const { messages: kept } = await thread.say(ME, "a", reply);

      const last = kept.at(-1)!.blocks;
      expect(last.map(({ type }) => type)).toEqual(["text", "facts"]);
      expect(last[0]).toMatchObject({
        text: expect.stringContaining("Run backtest"),
      });
    });

    it("answers an edited message in place of the old one and all that followed it", async () => {
      await thread.say(ME, "a", "How is it doing?");
      const { messages: asked } = await thread.say(ME, "a", "Buy more");
      await thread.say(ME, "a", "What are the rules?");
      const replaces = asked[0]!.id;

      await thread.say(ME, "a", "What do I hold?", { replaces });

      const said = (await messages())
        .filter(({ from }) => from === "user")
        .map(({ blocks }) => blocks[0]);
      expect(said).toEqual([
        { type: "text", text: "How is it doing?" },
        { type: "text", text: "What do I hold?" },
      ]);
      expect(await messages()).toHaveLength(4);
    });

    it("edits only what the person said themselves", async () => {
      const { messages: kept } = await thread.say(ME, "a", "How is it doing?");
      const replaces = kept.at(-1)!.id;

      await expect(
        thread.say(ME, "a", "Something else", { replaces })
      ).rejects.toMatchObject({ status: 404 });
      expect(await messages()).toHaveLength(2);
    });

    it("asks the person to reconnect Sandworm, when that is why no model was asked", async () => {
      stubEnv("AGENT_APP_URL", "http://agent.test");
      const ask = { model: "openai/gpt-5" };
      const { messages: kept } = await thread.say(ME, "a", "buy them", ask);
      unstubAllEnvs();

      expect(kept.at(-1)!.blocks).toEqual([
        {
          type: "error",
          text: TEXT.signedOut.unanswered,
          fix: "connect-sandworm",
        },
      ]);
    });

    it("says the person is out of AI credit, and tells the app", async () => {
      stubEnv("AGENT_APP_URL", "http://agent.test");
      stubEnv("AUTH_SECRET", "a".repeat(32));
      const realFetch = globalThis.fetch;
      const body = JSON.stringify({
        error:
          "You're out of AI credit, so the AI couldn't answer that. Buy credits in Sandworm under Settings > Credits.",
      });
      globalThis.fetch = async () => new Response(body, { status: 402 });
      const ask = { model: "openai/gpt-5", sandwormToken: "s" };

      const answered = await thread.say(ME, "a", "buy them", ask);
      globalThis.fetch = realFetch;
      unstubAllEnvs();

      expect(answered).toMatchObject({ isOutOfCredit: true });
      expect(answered.messages.at(-1)!.blocks).toEqual([
        { type: "error", text: TEXT.outOfCredit.unanswered },
      ]);
    });

    it("answers the idea once, without keeping it a second time", async () => {
      await thread.say(ME, "a", "", { isIdea: true });

      const found = await messages();
      expect(found.map(({ from }) => from)).toEqual(["agent"]);
      await expect(
        thread.say(ME, "a", "again", { isIdea: true })
      ).rejects.toThrow("answered already");
    });

    it("keeps every step of a session when they are told at once", async () => {
      const texts = ["One", "Two", "Three", "Four", "Five"];
      await Promise.all(
        texts.map(text =>
          thread.tell(ME, "a", SESSION, step("share_report", text))
        )
      );

      const [only, ...rest] = await messages();
      expect(rest).toEqual([]);
      const [run] = only!.blocks as { steps: { text: string }[] }[];
      expect(run!.steps.map(({ text }) => text).sort()).toEqual(
        [...texts].sort()
      );
    });

    it("settles a proposed step once, however many answers arrive at once", async () => {
      const repository = dataSource.getRepository(AgentMessageRow);
      const { id } = await repository.save({
        strategyId: "a",
        ownerId: ME,
        author: "agent",
        blocks: [],
        proposal: {
          step: { kind: "close" },
          title: "Close the strategy",
          rows: [],
          confirmLabel: "Confirm",
          status: "pending",
        },
        createdAt: new Date(),
      });

      const answers = await Promise.all(
        [1, 2, 3].map(() => thread.decide(ME, "a", id, "cancel"))
      );

      // Only the answer that found it pending says anything
      const said = answers.filter(answer => answer.messages.length > 1);
      expect(said).toHaveLength(1);
      const row = await repository.findOneByOrFail({ id });
      expect(row.proposal).toMatchObject({
        title: "Close the strategy",
        status: "cancelled",
      });
    });

    it("is a message of its own for each session", async () => {
      await thread.tell(
        ME,
        "a",
        SESSION,
        step("share_report", "Made a link to the report")
      );
      await thread.tell(
        ME,
        "a",
        "2026-11-30T12:00:00.000Z",
        step("share_report", "Made a link to the report")
      );
      expect(await messages()).toHaveLength(2);
    });

    it("keeps the person's words just before the agent's work, once however many calls carry them", async () => {
      await thread.tell(
        ME,
        "a",
        SESSION,
        step("share_report", "Made a link", { request: "Share the report" })
      );
      await thread.tell(
        ME,
        "a",
        SESSION,
        step("share_report", "Made a link", { request: "share  the REPORT" })
      );

      const found = await messages();
      expect(found.map(({ from, blocks }) => [from, blocks[0]!.type])).toEqual([
        ["user", "text"],
        ["agent", "tool-run"],
      ]);
      expect(found[0]!.blocks[0]).toEqual({
        type: "text",
        text: "Share the report",
      });
    });

    it("keeps the closing reply after the agent's work, and the person's words only once", async () => {
      await thread.tell(
        ME,
        "a",
        SESSION,
        step("share_report", "Made a link", { request: "lower the cap to 20%" })
      );
      await thread.keepReply(ME, "a", {
        request: "lower the cap to 20%",
        message: "Done. The cap is 20%.",
        session: SESSION,
      });

      const found = await messages();
      expect(found.map(({ from, blocks }) => [from, blocks[0]!.type])).toEqual([
        ["user", "text"],
        ["agent", "tool-run"],
        ["agent", "text"],
      ]);
      expect(found[2]!.blocks[0]).toEqual({
        type: "text",
        text: "Done. The cap is 20%.",
      });
    });

    it("never shows as the person's what the app's own agent says they asked", async () => {
      await thread.tell(
        ME,
        "a",
        SESSION,
        step("share_report", "Made a link", {
          request: "I confirm to share the report",
          isAppAgent: true,
        })
      );
      expect((await messages()).map(({ from }) => from)).toEqual(["agent"]);
    });

    it("adds no card beside the words of the app's own agent", async () => {
      await thread.tell(
        ME,
        "a",
        SESSION,
        step("get_status", "Read the status", {
          kind: "read",
          isAppAgent: true,
        })
      );
      expect(await messages()).toHaveLength(1);
    });

    it("keeps just the reply when the person asked nothing it was given", async () => {
      await thread.keepReply(ME, "a", { message: "Nothing to change." });
      expect((await messages()).map(({ from }) => from)).toEqual(["agent"]);
    });

    it("does not put the list of rules in the chat when the tool was about the rules", async () => {
      await thread.tell(
        ME,
        "a",
        SESSION,
        step("edit_rules", "Changed the rules")
      );
      await thread.tell(
        ME,
        "a",
        SESSION,
        step("get_rules", "Read the rules", { kind: "read" })
      );

      expect((await messages()).filter(isRulesCard)).toEqual([]);
    });

    it("adds no card for a tool the app's own agent has nothing to say about, or for a step that was refused", async () => {
      await thread.tell(
        ME,
        "a",
        SESSION,
        step("share_report", "Made a link to the report")
      );
      await thread.tell(
        ME,
        "a",
        SESSION,
        step("edit_rules", "edit rules failed: locked", { isError: true })
      );
      expect((await messages()).filter(isRulesCard)).toEqual([]);
    });

    it("adds nothing to a strategy that isn't theirs", async () => {
      await expect(
        thread.tell(
          SOMEONE_ELSE,
          "a",
          SESSION,
          step("get_rules", "Read the rules")
        )
      ).rejects.toThrow("Strategy not found");
      await expect(
        thread.keepReply(SOMEONE_ELSE, "a", { message: "Hello" })
      ).rejects.toThrow("Strategy not found");
      expect(await messages()).toEqual([]);
    });
  }
);

import { isSandwormLink } from "@/features/research/sandworm-link";
import { Injectable, Logger } from "@nestjs/common";
import { isDeepStrictEqual } from "node:util";
import { DataSource, IsNull, MoreThanOrEqual } from "typeorm";

import { settings } from "@/config/settings";
import { StocksService } from "@/features/market/stocks.service";
import { priceStocks, toValuedRecord } from "@/features/money/venue-prices";
import {
  readAnswers,
  isMissingSettings,
} from "@/features/strategies/brief/follow-up";
import { describeRecordCoverage } from "@/features/strategies/brief/idea-coverage";
import { listSymbols } from "@/features/strategies/language/evaluate";
import { StrategyNotebook } from "@/features/strategies/entities/strategy-notebook.entity";
import { findNotebookAt } from "@/features/strategies/notebooks/notebook-at";
import { StrategyEngine } from "@/features/strategies/strategy-engine.service";
import { StrategyQueue } from "@/features/strategies/queue/strategy-queue.service";
import { StrategyError } from "@/features/strategies/lifecycle/strategy-lifecycle";
import { buildRulesView } from "@/features/strategies/rules/rules-view";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";

import { answer } from "./conversation/answer";
import { TEXT } from "./conversation/conversation.constants";
import type { Context } from "./conversation/context";
import { listMilestones } from "./conversation/milestones";
import {
  withoutModelReply,
  type WhyNoModel,
} from "./conversation/without-model-reply";
import { executeStep } from "./conversation/carry-out";
import { nextStepsOf, withNextSteps } from "./conversation/next-steps";
import { findResearchNotebook } from "./conversation/research-notebook";
import { buildFilledReply } from "./conversation/filled-reply";
import {
  moveCards,
  toRow,
  supersedePending,
  supersedeQuestions,
  getTimeAfter,
  toMessage,
} from "./conversation/message-rows";
import { note, offer, reply, say, textOfReply } from "./conversation/replies";
import { asNow } from "./questions/questions-now";
import type { Question } from "./types/question.types";
import { computeStanding } from "@/features/money/standing";
import { deployPaceWords } from "./conversation/deploy-pace";
import { describeStanding } from "./conversation/standing-words";
import { toStageKey, getSuggestions } from "./conversation/suggestions";
import {
  isReadyForResearch,
  buildSummaryReply,
} from "./conversation/summary-reply";
import { INTENT_OF_TOOL } from "./conversation/tool-intents";
import { readIntent } from "./conversation/understand";
import { walletTradeReply } from "./conversation/wallet-trade-proposal";
import { MOST_MESSAGES, PROPOSAL_LIFETIME_MS } from "./agent.constants";
import { versionOf } from "@/features/strategies/lifecycle/versions";
import { AgentMessageRow } from "./entities/agent-message.entity";
import { ModelChat } from "./model-chat.service";
import type {
  AgentBlock,
  AgentMessage,
  ProposalStatus,
  ProposedStep,
  Reply,
  ToolStep,
  WalletTrade,
} from "./types/agent-message.types";

export type Thread = {
  messages: AgentMessage[];
  suggestions: string[];
  // Notebooks of the strategy that are not its research, which the page must not show as if they were
  otherNotebooks: string[];
  // Something is running or waiting in the strategy's queue, so the page can show it is at work and offer to stop it
  isWorking: boolean;
};

// A step an agent from outside took, as the MCP server tells it: what to say of it, what kind of step it was, and, when they came with it, what
// the person asked and which agent it is
export type ToolTold = ToolStep & {
  // The agent in the app's own chat, whose conversation is already kept as it happens
  isAppAgent?: boolean;
  request?: string;
  client?: string;
  notebookUrl?: string;
};

// The conversation a person has with the agent about one of their strategies. It is kept, so it is the same whenever and wherever they open
// the strategy, and everything the agent says comes from that strategy as it stands: its rules, what it holds, what it has done.
// What a message is answered with: the model chosen, the person's Sandworm login, whether it is the idea, and the message itself when it
// was kept to wait its turn
type AnswerAsk = {
  model?: string;
  sandwormToken?: string;
  isIdea?: boolean;
  asked?: AgentMessageRow;
  replaces?: string;
};

@Injectable()
export class AgentThread {
  private readonly log = new Logger(AgentThread.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly engine: StrategyEngine,
    private readonly stocks: StocksService,
    private readonly modelChat: ModelChat,
    private readonly queue: StrategyQueue
  ) {}

  private get messages() {
    return this.dataSource.getRepository(AgentMessageRow);
  }

  /// The conversation so far, with what has happened to the strategy put into it
  async open(ownerId: string, strategyId: string): Promise<Thread> {
    const record = await this.getStrategy(ownerId, strategyId);
    await this.noteMilestones(record);
    const rows = await this.messages.find({
      where: { strategyId },
      order: { createdAt: "DESC", id: "DESC" },
      take: MOST_MESSAGES,
    });
    // Newest first as read, so the first is the chat's last message
    const [last] = rows;
    const offered = getSuggestions(record, last?.suggestions);
    const oldestFirst = rows.toReversed();
    const notebooks = await this.findNotebooks(strategyId);
    const others = notebooks.filter(({ kind }) => kind !== "research");
    const otherNotebooks = others.flatMap(
      ({ url }) => findNotebookAt(url)?.id ?? []
    );

    // A strategy from before it had a folder has its research notebook only in the chat
    const said = oldestFirst.flatMap(({ blocks }) => blocks);
    const otherUrls = others.map(({ url }) => url);
    const toldResearch = findResearchNotebook(said, record.research, otherUrls);
    const kinds = notebooks.map(({ kind }) => kind);
    const steps = nextStepsOf(record, {
      hasResearch:
        notebooks.some(
          ({ kind, version }) =>
            kind === "research" && version === versionOf(record)
        ) ||
        // Only the first version can have research told in the chat before there were folders
        (versionOf(record) === 1 && Boolean(toldResearch)),
      // A report of an earlier version is kept, but this version still needs its own
      hasReport: notebooks.some(
        ({ kind, version }) =>
          kind === "report" && version === versionOf(record)
      ),
    });
    const suggestions = withNextSteps(steps, offered);

    return {
      messages: oldestFirst.map(row => asNow(toMessage(row), record)),
      suggestions,
      otherNotebooks,
      isWorking: this.queue.isBusy(strategyId),
    };
  }

  // The strategy's folder and the notebooks in it
  private findNotebooks(strategyId: string) {
    const repository = this.dataSource.getRepository(StrategyNotebook);
    return repository.findBy({ strategyId });
  }

  /// One thing the person says, and the agent's answer to it. The model chosen for this message answers everything, and asks for a step
  /// that moves money as a card the person confirms. The rules answer in its place when no model was chosen or the app has none. A model
  /// that fails, or can't be asked because the person is signed out of Sandworm, which it is run through, is said to have given no answer.
  /// The idea a strategy was made from is answered once, in its own words as the strategy holds them, and is not kept again: the chat
  /// already has it as the person's first message.
  /// When the answer filled in the last thing that was missing, the strategy's summary and the way to start the research follow it.
  /// An edited message is answered as a new one, in place of the old one and all that followed it. What was already done to the
  /// strategy stays done.
  /// A message is answered in the strategy's queue, after whatever was asked for before it. One that has to wait is kept at once and
  /// answered later, so the person sees it in the chat and the answer comes when its turn does.
  async say(
    ownerId: string,
    strategyId: string,
    said: string,
    ask: Omit<AnswerAsk, "asked"> = {}
  ) {
    await this.getStrategy(ownerId, strategyId);
    const isWaiting = this.queue.isBusy(strategyId);
    // An edit takes messages away, which can't be done under an answer still being written
    if (isWaiting && ask.replaces)
      throw new StrategyError("Wait for the answer before editing", 409);
    const asked =
      isWaiting && !ask.isIdea
        ? await this.keepWaitingWords(ownerId, strategyId, said)
        : undefined;
    const answered = this.queue.add(strategyId, "chat", stop =>
      this.answerInTurn(ownerId, strategyId, said, { ...ask, asked }, stop)
    );
    if (!isWaiting) return answered;

    answered.catch(error => this.sayCouldNotAnswer(ownerId, strategyId, error));
    const messages = asked ? [toMessage(asked)] : [];
    return { messages, superseded: [], isQueued: true };
  }

  private keepWaitingWords(ownerId: string, strategyId: string, text: string) {
    const row = this.messages.create({
      strategyId,
      ownerId,
      author: "user",
      blocks: [say(text)],
      createdAt: new Date(),
    });
    return this.messages.save(row);
  }

  // A message that waited is no longer anyone's request to answer, so what went wrong with it is said in the chat
  private async sayCouldNotAnswer(
    ownerId: string,
    strategyId: string,
    error: unknown
  ) {
    this.log.warn(
      `A queued message for strategy ${strategyId} was not answered: ${error instanceof Error ? error.message : String(error)}`
    );
    const why =
      error instanceof StrategyError
        ? error.message
        : TEXT.modelFailed.unanswered;
    const said = reply(note("I couldn't answer that", why, "negative"));
    const row = this.messages.create(
      toRow(ownerId, strategyId, said, new Date())
    );
    await this.messages.save(row).catch(() => undefined);
  }

  private async answerInTurn(
    ownerId: string,
    strategyId: string,
    said: string,
    ask: AnswerAsk,
    stop: AbortSignal
  ) {
    if (ask.replaces) await this.removeFrom(ownerId, strategyId, ask.replaces);
    const before = await this.getStrategy(ownerId, strategyId);
    const buildDecisionReply = await this.answerTo(
      ownerId,
      strategyId,
      said,
      ask,
      stop
    );
    if (isReadyForResearch(before)) return buildDecisionReply;

    const after = await this.getStrategy(ownerId, strategyId);
    if (!isReadyForResearch(after)) return buildDecisionReply;
    const summary = this.messages.create(
      toRow(
        ownerId,
        strategyId,
        buildSummaryReply(after),
        getTimeAfter(buildDecisionReply.messages)
      )
    );
    const kept = await this.messages.save(summary);
    return {
      ...buildDecisionReply,
      messages: [...buildDecisionReply.messages, toMessage(kept)],
    };
  }

  // The person's message and everything said after it
  private async removeFrom(
    ownerId: string,
    strategyId: string,
    messageId: string
  ) {
    const edited = await this.messages.findOneBy({
      id: messageId,
      strategyId,
      ownerId,
      author: "user",
      // The idea the strategy was made from is the app's to keep, and would only be put back
      milestone: IsNull(),
    });
    if (!edited)
      throw new StrategyError("That is no longer in the conversation", 404);
    await this.messages.delete({
      strategyId,
      createdAt: MoreThanOrEqual(edited.createdAt),
    });
  }

  /// Stops what is running for this strategy and everything waiting behind it, if there is anything
  async stop(ownerId: string, strategyId: string) {
    await this.getStrategy(ownerId, strategyId);
    return { stopped: this.queue.stop(strategyId) };
  }

  private async answerTo(
    ownerId: string,
    strategyId: string,
    said: string,
    ask: AnswerAsk,
    stop: AbortSignal
  ) {
    const agentUrl = settings().agentApp.url;
    const { model, sandwormToken, isIdea = false, asked } = ask;
    // The idea, or a message kept when it was sent to wait its turn
    const isAlreadyKept = isIdea || Boolean(asked);
    const text = isIdea
      ? await this.findIdeaToAnswer(ownerId, strategyId)
      : said;

    // A reply that settles what was asked for is set here, with or without a model, so what is kept is the person's own words
    const filled = isIdea
      ? undefined
      : await this.fillFrom(ownerId, strategyId, text);
    if (filled)
      return this.sayFromRules(
        ownerId,
        strategyId,
        text,
        filled,
        isAlreadyKept
      );

    if (!agentUrl || !model) {
      const said = await this.answerByRules(ownerId, strategyId, text);
      return this.sayFromRules(ownerId, strategyId, text, said, isAlreadyKept);
    }
    if (!sandwormToken) {
      const why = TEXT.signedOut;
      const said = await this.sayNoModel(ownerId, strategyId, text, why);
      return this.sayFromRules(ownerId, strategyId, text, said, isAlreadyKept);
    }

    const readStage = async () => {
      const record = await this.getStrategy(ownerId, strategyId);
      return toStageKey(record);
    };
    const answerWithoutModel = (isOutOfCredit: boolean) => {
      const why = isOutOfCredit ? TEXT.outOfCredit : TEXT.modelFailed;
      return this.sayNoModel(ownerId, strategyId, text, why);
    };
    const record = await this.getStrategy(ownerId, strategyId);
    const countMessageNumber = await this.countMessageNumber(
      strategyId,
      isAlreadyKept
    );
    const pace = deployPaceWords(record, countMessageNumber);
    const standing = [describeStanding(record), pace].filter(Boolean).join(" ");
    return this.modelChat.say(
      {
        backtest: record.research,
        version: record.version,
        standing,
        agentUrl,
        ownerId,
        sandwormToken,
        strategyId,
        text,
        model,
        isAlreadyKept,
        asked,
      },
      answerWithoutModel,
      readStage,
      stop
    );
  }

  // Which of the person's messages is being answered. The idea is kept before it is answered, any other message after.
  private async countMessageNumber(strategyId: string, isAlreadyKept: boolean) {
    const kept = await this.messages.countBy({ strategyId, author: "user" });
    return isAlreadyKept ? kept : kept + 1;
  }

  // Sets what the person's words give of what their strategy still lacks, and says what that was and what is left to give
  private async fillFrom(ownerId: string, strategyId: string, text: string) {
    const record = await this.getStrategy(ownerId, strategyId);
    const isBeingLookedOver =
      record.status === "draft" && record.stage === "rules";
    if (!isBeingLookedOver || !isMissingSettings(record)) return undefined;
    // The market is only for companies named outright, which are looked for while there are no stocks. Without it the rest is still read.
    const needsStocks = !listSymbols(record.strategy.root).length;
    const market = needsStocks
      ? await this.stocks.readMarket().catch(() => undefined)
      : undefined;
    const answers = readAnswers(text, record, market);
    if (!answers) return undefined;

    const filled = await this.engine.steps.fillSettings(
      ownerId,
      strategyId,
      answers
    );
    return buildFilledReply(answers, filled);
  }

  // Only a chat nobody has answered yet takes the idea, so opening the strategy twice can't make it answer twice
  private async findIdeaToAnswer(ownerId: string, strategyId: string) {
    const record = await this.getStrategy(ownerId, strategyId);
    await this.noteMilestones(record);
    const hasAgentSpoken = await this.messages.exists({
      where: { strategyId, author: "agent" },
    });
    if (hasAgentSpoken)
      throw new StrategyError("The idea has been answered already", 409);
    return record.brief;
  }

  // What the app's own rules say to it, from the strategy as it stands
  private async answerByRules(
    ownerId: string,
    strategyId: string,
    text: string
  ) {
    const { intent, context } = await this.readBy(ownerId, strategyId, text);
    return answer(intent, context);
  }

  // What is said to it when there is no answer from the model
  private async sayNoModel(
    ownerId: string,
    strategyId: string,
    text: string,
    why: WhyNoModel
  ) {
    const { intent, context } = await this.readBy(ownerId, strategyId, text);
    const fromRules = () => answer(intent, context);
    return withoutModelReply(why, intent, text, fromRules);
  }

  // What the rules take a message to ask, with what they answer it from
  private async readBy(ownerId: string, strategyId: string, text: string) {
    const context = await this.buildContext(ownerId, strategyId);
    const standing = computeStanding(context.record, context.stocks);
    const intent = readIntent(text, {
      held: standing.positions,
      listed: context.stocks,
    });
    return { intent, context };
  }

  private sayFromRules(
    ownerId: string,
    strategyId: string,
    text: string,
    said: Reply,
    isAlreadyKept = false
  ) {
    const askedAt = new Date();
    const answeredAt = new Date(askedAt.getTime() + 1);
    return this.dataSource.transaction(async tx => {
      const rows = tx.getRepository(AgentMessageRow);
      const superseded = said.proposal
        ? await supersedePending(tx, strategyId)
        : [];
      const asked = isAlreadyKept
        ? undefined
        : await rows.save(
            rows.create({
              strategyId,
              ownerId,
              author: "user",
              blocks: [say(text)],
              createdAt: askedAt,
            })
          );
      const buildDecisionReply = await rows.save(
        rows.create(toRow(ownerId, strategyId, said, answeredAt))
      );
      const kept = asked ? [asked, buildDecisionReply] : [buildDecisionReply];
      return { messages: kept.map(toMessage), superseded };
    });
  }

  /// One step an agent from outside took on the strategy, added to the chat: the person's words if they came with it, then the step in the
  /// message for its session, which grows as the agent works. For a tool whose answer the app's own agent gives too (the rules, how it is doing),
  /// the chat also gets that answer, so it reads the same whoever asked.
  async tell(
    ownerId: string,
    strategyId: string,
    session: string,
    told: ToolTold
  ) {
    await this.getStrategy(ownerId, strategyId);
    const { request, client, notebookUrl, isAppAgent, ...step } = told;
    // The person's own words are in the app's chat already. What its agent passes as theirs is its own retelling, never to be shown as them.
    if (request && !isAppAgent)
      await this.keepAsked(
        ownerId,
        strategyId,
        request,
        new Date(Date.parse(session) - 1)
      );
    // A link that doesn't lead to Sandworm is not one the app may draw from
    const notebook =
      notebookUrl && isSandwormLink(notebookUrl) ? notebookUrl : undefined;
    await this.addStep(ownerId, strategyId, session, step, {
      client,
      notebookUrl: notebook,
    });

    // The app's own agent answers in its own words, so a card beside them would answer twice
    if (isAppAgent) return;
    const intent = INTENT_OF_TOOL[step.tool];
    if (intent && !step.isError)
      await this.keepOnce(
        ownerId,
        strategyId,
        answer(intent, await this.buildContext(ownerId, strategyId))
      );
  }

  /// What the person asked an agent and its closing reply, kept as they were said. The question goes just before the agent's work, which began
  /// when its session did, so the chat reads in the order it happened.
  async keepReply(
    ownerId: string,
    strategyId: string,
    said: { request?: string; message: string; session?: string }
  ) {
    await this.getStrategy(ownerId, strategyId);
    const answeredAt = new Date();
    const askedAt = new Date(
      (said.session ? Date.parse(said.session) : answeredAt.getTime()) - 1
    );
    if (said.request)
      await this.keepAsked(ownerId, strategyId, said.request, askedAt);
    await this.messages.save(
      this.messages.create({
        strategyId,
        ownerId,
        author: "agent",
        blocks: [say(said.message)],
        createdAt: answeredAt,
      })
    );
  }

  /// A strategy's design, kept as the AI's answer to the idea (which the thread shows as the person's first message): what it said, each
  /// thing it did, then the questions about what the idea didn't say
  async keepDesign(
    ownerId: string,
    strategyId: string,
    design: { said: string; steps: ToolStep[]; questions?: Question[] }
  ) {
    const record = await this.getStrategy(ownerId, strategyId);
    const items = design.questions ?? [];
    const isReady = isReadyForResearch(record);
    // The chat ends on one message. The app's summary or questions say what comes next, so the AI's own closing words are kept only when
    // there is neither
    const isClosedByTheApp = isReady || items.length > 0;
    const blocks: AgentBlock[] = [
      ...(design.said && !isClosedByTheApp ? [say(design.said)] : []),
      ...(design.steps.length
        ? [{ type: "tool-run" as const, steps: design.steps }]
        : []),
      // An idea that said everything gets its summary straight away
      ...(isReady ? buildSummaryReply(record).blocks : []),
    ];
    if (!blocks.length && !items.length) return;
    if (items.length)
      await supersedeQuestions(this.dataSource.manager, strategyId);
    await this.messages.save(
      this.messages.create({
        strategyId,
        ownerId,
        author: "agent",
        blocks,
        questions: items.length ? { items, status: "open" } : null,
        createdAt: new Date(),
      })
    );
  }

  // What the person said to an agent, kept as their message. Agents pass it on several calls, not always letter for letter, so what was just
  // said is not said again.
  private async keepAsked(
    ownerId: string,
    strategyId: string,
    text: string,
    at: Date
  ) {
    const [last] = await this.messages.find({
      where: { strategyId, author: "user" },
      order: { createdAt: "DESC", id: "DESC" },
      take: 1,
    });
    const normalizeWords = (blocks: AgentMessageRow["blocks"]) =>
      blocks
        .map(block => (block.type === "text" ? block.text : ""))
        .join(" ")
        .replace(/\s+/g, " ")
        .trim()
        .toLowerCase();
    if (last && normalizeWords(last.blocks) === normalizeWords([say(text)]))
      return;
    await this.messages.save(
      this.messages.create({
        strategyId,
        ownerId,
        author: "user",
        blocks: [say(text)],
        createdAt: at,
      })
    );
  }

  // One step added to the message of its session. The message is locked while it grows, so steps told together can't overwrite one another.
  private async addStep(
    ownerId: string,
    strategyId: string,
    session: string,
    step: ToolStep,
    { client, notebookUrl }: { client?: string; notebookUrl?: string }
  ) {
    const milestone = `mcp-session:${session}`;
    await this.dataSource.transaction(async tx => {
      const rows = tx.getRepository(AgentMessageRow);
      // The first step of a session makes its message; any other finds it there
      await rows
        .createQueryBuilder()
        .insert()
        .values({
          strategyId,
          ownerId,
          author: "agent",
          blocks: [{ type: "tool-run", client, steps: [] }],
          milestone,
          createdAt: new Date(session),
        })
        .orIgnore()
        .execute();

      const row = await rows.findOneOrFail({
        where: { strategyId, milestone },
        lock: { mode: "pessimistic_write" },
      });
      const [run] = row.blocks;
      if (run?.type !== "tool-run") return;
      run.steps.push(step);
      run.notebookUrl = notebookUrl ?? run.notebookUrl;
      await rows.save(row);
    });
  }

  /// A trade for the person's wallet, put in the chat as a card. An agent that is asked to buy or sell calls this, and the person confirms the card
  /// with one press. A trade the strategy can't make says why, to be passed on, and puts nothing in the chat.
  async proposeTrade(ownerId: string, strategyId: string, trade: WalletTrade) {
    const context = await this.buildContext(ownerId, strategyId);
    const said = walletTradeReply(context, trade);
    if (!said.proposal) return { isProposed: false, reason: textOfReply(said) };

    await this.dataSource.transaction(async tx => {
      await supersedePending(tx, strategyId);
      const rows = tx.getRepository(AgentMessageRow);
      await rows.save(
        rows.create(toRow(ownerId, strategyId, said, new Date()))
      );
    });
    const { title, rows } = said.proposal;
    return { isProposed: true, title, rows };
  }

  /// The person's answer to a step the agent proposed. A step is carried out once, by the first confirm, and only while it is fresh.
  async decide(
    ownerId: string,
    strategyId: string,
    messageId: string,
    decision: "confirm" | "cancel"
  ) {
    await this.getStrategy(ownerId, strategyId);
    const proposed = await this.messages.findOneBy({
      id: messageId,
      strategyId,
      ownerId,
    });
    if (!proposed?.proposal)
      throw new StrategyError("That is no longer in the conversation", 404);

    // A trade for the wallet is priced as it is signed, so waiting doesn't make its numbers old
    const isStale =
      proposed.proposal.step.kind !== "wallet-trade" &&
      Date.now() - proposed.createdAt.getTime() > PROPOSAL_LIFETIME_MS;
    if (decision === "cancel" || isStale) {
      const isClaimed = await this.claim(messageId, "pending", "cancelled");
      const text =
        decision === "cancel"
          ? "Cancelled. Nothing was changed."
          : "That was a while ago and prices have moved, so I did not do it. Ask me again and I will work it out afresh.";
      return this.buildDecisionReply(
        ownerId,
        strategyId,
        messageId,
        isClaimed ? reply(say(text), offer("How is it doing?")) : undefined
      );
    }

    // Two confirms at once (a double click, two tabs) are one: only the first finds it pending
    const isFirst = await this.claim(messageId, "pending", "working");
    if (!isFirst)
      return this.buildDecisionReply(ownerId, strategyId, messageId, undefined);

    // Carried out in the strategy's queue. One that has to wait shows as being worked on, and its answer comes when its turn does.
    const { step } = proposed.proposal;
    const isWaiting = this.queue.isBusy(strategyId);
    const done = this.queue.add(strategyId, "confirmed step", () =>
      this.carryOut(ownerId, strategyId, messageId, step)
    );
    if (!isWaiting) return done;
    done.catch(error => this.sayCouldNotAnswer(ownerId, strategyId, error));
    return this.buildDecisionReply(ownerId, strategyId, messageId, undefined);
  }

  private async carryOut(
    ownerId: string,
    strategyId: string,
    messageId: string,
    step: ProposedStep
  ) {
    try {
      const runTool = (tool: string, args: Record<string, unknown>) =>
        this.modelChat.runTool(ownerId, tool, args);
      const done = await executeStep(
        this.engine.steps,
        ownerId,
        strategyId,
        step,
        runTool
      );
      await this.claim(messageId, "working", "done");
      return this.buildDecisionReply(ownerId, strategyId, messageId, done);
    } catch (error) {
      await this.claim(messageId, "working", "failed");
      if (!(error instanceof StrategyError)) throw error;
      return this.buildDecisionReply(
        ownerId,
        strategyId,
        messageId,
        reply(
          note("That didn't go through", error.message, "negative"),
          offer("How is it doing?")
        )
      );
    }
  }

  private async getStrategy(ownerId: string, strategyId: string) {
    const { steps } = this.engine;
    return steps.settle(await steps.getOwned(ownerId, strategyId));
  }

  private async buildContext(
    ownerId: string,
    strategyId: string
  ): Promise<Context> {
    const record = await this.getStrategy(ownerId, strategyId);
    // The agent answers without prices when the market is down: what was paid stands in for them
    const market = await this.stocks
      .readMarket()
      .catch(() => ({ stocks: [], categories: [] }));
    // A wallet's strategy is spoken of at the prices it can sell at
    const pools = await this.engine.readPoolPrices([record]);
    const stocks = priceStocks(
      record,
      market.stocks,
      pools
    ) as typeof market.stocks;
    const valued = toValuedRecord(record, pools);
    return {
      record: valued,
      stocks,
      rules: buildRulesView(valued, record.status === "live" ? stocks : []),
      coverage: describeRecordCoverage(record, market),
      now: new Date(),
    };
  }

  // Said twice running, an answer is one: an agent often reads the rules again right after it changed them
  private async keepOnce(ownerId: string, strategyId: string, said: Reply) {
    const [last] = await this.messages.find({
      where: { strategyId },
      order: { createdAt: "DESC", id: "DESC" },
      take: 1,
    });
    // Compared as the database holds them: it keeps an object's keys in its own order and drops a field that is undefined, so the same card read
    // back is not the same string, and is not the same object until it has been through JSON as well
    const asStored = JSON.parse(JSON.stringify(said.blocks)) as unknown;
    if (last && isDeepStrictEqual(last.blocks, asStored)) return;
    await this.messages.save(
      this.messages.create(toRow(ownerId, strategyId, said, new Date()))
    );
  }

  // Moves a step from one state to the next if it is in the one expected, which is how a step is done once. Says whether it was.
  private async claim(
    messageId: string,
    from: ProposalStatus,
    to: ProposalStatus
  ) {
    const claimed = await moveCards(
      this.dataSource.manager,
      "proposal",
      { id: messageId },
      from,
      to
    );
    return claimed.length > 0;
  }

  // The proposal's own message as it stands now, and the agent's answer to the decision when there is one
  private async buildDecisionReply(
    ownerId: string,
    strategyId: string,
    messageId: string,
    said?: Reply
  ) {
    const proposal = await this.messages.findOneByOrFail({ id: messageId });
    const messages = [toMessage(proposal)];
    if (!said) return { messages };

    const row = await this.messages.save(
      this.messages.create(toRow(ownerId, strategyId, said, new Date()))
    );
    return { messages: [...messages, toMessage(row)] };
  }

  // What happened to the strategy, put into the conversation once each, at the time it happened. Only a strategy that is trading has a story
  // beyond what its own pages say.
  private async noteMilestones(record: StrategyRecord) {
    if (record.status !== "live" && record.status !== "closed") return;
    const rows = listMilestones(record).map(({ key, from, blocks, at }) => ({
      strategyId: record.id,
      ownerId: record.ownerId,
      author: from,
      blocks,
      milestone: key,
      createdAt: at,
    }));
    // A strategy has each milestone once, so asking again, or two pages asking at once, adds nothing
    await this.messages
      .createQueryBuilder()
      .insert()
      .values(rows)
      .orIgnore()
      .execute();
  }
}

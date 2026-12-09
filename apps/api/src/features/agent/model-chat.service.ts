import { Injectable, Logger } from "@nestjs/common";
import { DataSource } from "typeorm";

import { StoppableRuns } from "@/common/stoppable-runs";
import { settings } from "@/config/settings";
import { issueAppAgentToken } from "@/features/auth/mcp-oauth/oauth";
import { ModelKeys } from "@/features/credits/model-keys.service";
import { StrategyError } from "@/features/strategies/lifecycle/strategy-lifecycle";
import type { ResearchRun } from "@/features/strategies/types/strategy-record";
import {
  AgentAppError,
  runAgentTool,
} from "@/infrastructure/agent-app/agent-app";
import { OUT_OF_CREDIT_STATUS } from "@/infrastructure/agent-app/agent-app.constants";

import { HISTORY_ROWS_READ } from "./agent.constants";
import { TEXT } from "./conversation/conversation.constants";
import {
  toRow,
  supersedePending,
  toMessage,
} from "./conversation/message-rows";
import { reply, say } from "./conversation/replies";
import { AgentNotebooks } from "./agent-notebooks.service";
import { AgentMessageRow } from "./entities/agent-message.entity";
import { toEarlierTurns, askModel } from "./model-reply";
import type { Reply, Suggestions } from "./types/agent-message.types";

// One message from the person, for the model to answer
export type ModelChatRequest = {
  agentUrl: string;
  ownerId: string;
  // The person's login on Sandworm, which the model is run through
  sandwormToken: string;
  strategyId: string;
  text: string;
  model: string;
  // The strategy's backtest, whose notebook research is kept out of
  backtest?: ResearchRun;
  // The version of the strategy the person is on, whose research notebook is the one to work in
  version?: number;
  standing?: string;
  // The words are in the chat already (the idea a strategy was made from), so they are answered but not kept again
  isAlreadyKept?: boolean;
};

// What is said of a run that was ended, by the person or for taking too long. Nothing else may answer it: the rules could
// act on the same words again.
function buildEndedReply(error: AgentAppError, stop: AbortSignal) {
  if (stop.aborted) return reply(say(TEXT.stopped));
  if (error.status === 504) return reply(say(error.message));
  return undefined;
}

// A turn of the conversation answered by the model. The steps it takes on the way are told to the chat by the MCP server as
// it takes them, so they read between the person's words and the model's closing answer. A step that moves money is not
// taken: it comes back as a card, and is run only when the person confirms it.
@Injectable()
export class ModelChat {
  private readonly log = new Logger(ModelChat.name);
  private readonly runs = new StoppableRuns();

  constructor(
    private readonly dataSource: DataSource,
    private readonly notebooks: AgentNotebooks,
    private readonly modelKeys: ModelKeys
  ) {}

  private get messages() {
    return this.dataSource.getRepository(AgentMessageRow);
  }

  /// The person's message and the model's answer to it, both kept. If the model can't be asked, `fallback` answers in its
  /// place, so the person is never left with a message nobody replied to. `stageNow` is asked once the model is done, as
  /// what it did may have moved the strategy on.
  async say(
    request: ModelChatRequest,
    fallback: (isOutOfCredit: boolean) => Promise<Reply>,
    stageNow: () => Promise<string>
  ) {
    // Two answers at once work on one strategy and one notebook, each unaware of what the other changed
    if (this.runs.isRunning(request.strategyId))
      throw new StrategyError(
        "I'm still answering your last message. Wait for it, or press stop",
        409
      );
    const run = this.runs.begin(request.strategyId);
    try {
      return await this.turn(request, fallback, stageNow, run.signal);
    } finally {
      run.end();
    }
  }

  /// Stops what is being answered in one strategy's chat. The caller has checked the strategy is the person's.
  stop(strategyId: string) {
    return this.runs.stop(strategyId);
  }

  private async turn(
    request: ModelChatRequest,
    fallback: (isOutOfCredit: boolean) => Promise<Reply>,
    stageNow: () => Promise<string>,
    stop: AbortSignal
  ) {
    const { ownerId, strategyId, text } = request;

    // Read before the person's own message is kept, so the model is not told the same words twice
    const listEarlier = await this.listEarlier(strategyId);
    const asked = request.isAlreadyKept
      ? undefined
      : await this.keepPersonsWords(ownerId, strategyId, text);
    const { replies, offered, isOutOfCredit } = await this.answer(
      request,
      listEarlier,
      fallback,
      stop
    );
    const suggestions = offered && {
      items: offered,
      stage: await stageNow(),
    };
    const kept = await this.keepReplies(
      ownerId,
      strategyId,
      asked,
      replies,
      suggestions
    );
    return { ...kept, isOutOfCredit };
  }

  /// A step the person confirmed, run through the agent as them. What the tool refuses with is for the person to read.
  async runTool(ownerId: string, tool: string, args: Record<string, unknown>) {
    const agentUrl = settings().agentApp.url;
    if (!agentUrl)
      throw new StrategyError(
        "The agent is not set up, so that step cannot be run",
        503
      );

    const token = await issueAppAgentToken(ownerId);
    this.log.log(`Running the confirmed step ${tool}`);
    try {
      return await runAgentTool(agentUrl, { token, tool, args });
    } catch (error) {
      if (!(error instanceof AgentAppError)) throw error;
      this.log.warn(
        `The confirmed step ${tool} did not go through: ${error.message} [${error.status ?? "no status"}]`
      );
      throw new StrategyError(error.message, 422);
    }
  }

  private async listEarlier(strategyId: string) {
    const newestFirst = await this.messages.find({
      where: { strategyId },
      order: { createdAt: "DESC", id: "DESC" },
      take: HISTORY_ROWS_READ,
    });
    return toEarlierTurns(newestFirst.reverse());
  }

  // Kept before the model starts, so what it does on the way reads after the person's words
  private keepPersonsWords(ownerId: string, strategyId: string, text: string) {
    const row = this.messages.create({
      strategyId,
      ownerId,
      author: "user",
      blocks: [say(text)],
      createdAt: new Date(),
    });
    return this.messages.save(row);
  }

  // What the model said, then the card it asked the person to confirm, in that order. Only one card is ever live.
  private async keepReplies(
    ownerId: string,
    strategyId: string,
    asked: AgentMessageRow | undefined,
    replies: Reply[],
    suggestions?: Suggestions
  ) {
    const hasCard = replies.some(each => each.proposal);
    const superseded = hasCard
      ? await supersedePending(this.dataSource.manager, strategyId)
      : [];

    const startedAt = Date.now();
    const kept: AgentMessageRow[] = [];
    for (const [index, said] of replies.entries()) {
      // A millisecond apart, so they are read back in the order they were said
      const at = new Date(startedAt + index);
      // The chat offers what its last message carries
      const isLast = index === replies.length - 1;
      const row = this.messages.create({
        ...toRow(ownerId, strategyId, said, at),
        suggestions: (isLast && suggestions) || null,
      });
      kept.push(await this.messages.save(row));
    }
    return {
      messages: [...(asked ? [asked] : []), ...kept].map(toMessage),
      superseded,
    };
  }

  private async answer(
    request: ModelChatRequest,
    earlier: ReturnType<typeof toEarlierTurns>,
    fallback: (isOutOfCredit: boolean) => Promise<Reply>,
    stop: AbortSignal
  ): Promise<{
    replies: Reply[];
    offered?: string[];
    isOutOfCredit?: boolean;
  }> {
    const { agentUrl, ownerId, sandwormToken, strategyId, text, model } =
      request;
    const { backtest, version, standing } = request;
    const startedAt = Date.now();
    const where = `strategy ${strategyId}, model ${model}`;
    this.log.log(
      `Asking the agent (${where}, ${earlier.length} earlier turns)`
    );

    try {
      const notebookUrl = await this.notebooks.findResearchUrl(strategyId, {
        research: backtest,
        version,
      });
      const modelKey = await this.modelKeys.keyFor(ownerId);
      const ask = {
        modelKey,
        notebookUrl,
        standing,
        ownerId,
        sandwormToken,
        strategyId,
        text,
        model,
        earlier,
        stop,
      };
      const answered = await askModel(agentUrl, ask);
      const { said, proposal, dropped, suggestions } = answered;
      this.log.log(
        `The agent answered (${where}) in ${Date.now() - startedAt}ms${proposal ? ", with a step to confirm" : ""}`
      );
      if (dropped)
        this.log.warn(
          `The agent asked for ${dropped + 1} steps at once; only the first is shown (${where})`
        );
      const replies = [said, proposal].filter((each): each is Reply =>
        Boolean(each)
      );
      return { replies, offered: suggestions };
    } catch (error) {
      // The agent is down or refused, or Sandworm would not run the model: that is said. Anything else is a bug.
      if (!(error instanceof AgentAppError)) throw error;
      const ended = buildEndedReply(error, stop);
      if (ended) {
        this.log.warn(`The answer was stopped (${where}): ${error.message}`);
        return { replies: [ended] };
      }
      const status = error.status ?? "no status";
      this.log.warn(
        `The agent could not answer (${where}) after ${Date.now() - startedAt}ms: ${error.message} [${status}]`
      );
      const isOutOfCredit = error.status === OUT_OF_CREDIT_STATUS;
      const said = await fallback(isOutOfCredit);
      return { replies: [said], isOutOfCredit };
    }
  }
}

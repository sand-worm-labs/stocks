import { Injectable, Logger } from "@nestjs/common";
import { DataSource } from "typeorm";

import { settings } from "@/config/settings";
import { issueAppAgentToken } from "@/features/auth/mcp-oauth/oauth";
import { StrategyError } from "@/features/strategies/lifecycle/strategy-lifecycle";
import {
  AgentAppError,
  runAgentTool,
} from "@/infrastructure/agent-app/agent-app";

import { HISTORY_ROWS_READ } from "./agent.constants";
import {
  rowOf,
  supersedePending,
  toMessage,
} from "./conversation/message-rows";
import { say } from "./conversation/replies";
import { AgentMessageRow } from "./entities/agent-message.entity";
import { earlierTurns, modelReply } from "./model-reply";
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
  // The words are in the chat already (the idea a strategy was made from), so they are answered but not kept again
  isAlreadyKept?: boolean;
};

// A turn of the conversation answered by the model. The steps it takes on the way are told to the chat by the MCP server as
// it takes them, so they read between the person's words and the model's closing answer. A step that moves money is not
// taken: it comes back as a card, and is run only when the person confirms it.
@Injectable()
export class ModelChat {
  private readonly log = new Logger(ModelChat.name);

  constructor(private readonly dataSource: DataSource) {}

  private get messages() {
    return this.dataSource.getRepository(AgentMessageRow);
  }

  /// The person's message and the model's answer to it, both kept. If the model can't be asked, `fallback` answers in its
  /// place, so the person is never left with a message nobody replied to. `stageNow` is asked once the model is done, as
  /// what it did may have moved the strategy on.
  async say(
    request: ModelChatRequest,
    fallback: () => Promise<Reply>,
    stageNow: () => Promise<string>
  ) {
    const { ownerId, strategyId, text } = request;

    // Read before the person's own message is kept, so the model is not told the same words twice
    const earlier = await this.earlier(strategyId);
    const asked = request.isAlreadyKept
      ? undefined
      : await this.keepPersonsWords(ownerId, strategyId, text);
    const { replies, offered } = await this.answer(request, earlier, fallback);
    const suggestions = offered && {
      items: offered,
      stage: await stageNow(),
    };
    return this.keepReplies(ownerId, strategyId, asked, replies, suggestions);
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

  private async earlier(strategyId: string) {
    const newestFirst = await this.messages.find({
      where: { strategyId },
      order: { createdAt: "DESC", id: "DESC" },
      take: HISTORY_ROWS_READ,
    });
    return earlierTurns(newestFirst.reverse());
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
        ...rowOf(ownerId, strategyId, said, at),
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
    earlier: ReturnType<typeof earlierTurns>,
    fallback: () => Promise<Reply>
  ): Promise<{ replies: Reply[]; offered?: string[] }> {
    const { agentUrl, ownerId, sandwormToken, strategyId, text, model } =
      request;
    const startedAt = Date.now();
    const where = `strategy ${strategyId}, model ${model}`;
    this.log.log(
      `Asking the agent (${where}, ${earlier.length} earlier turns)`
    );

    try {
      const { said, proposal, dropped, suggestions } = await modelReply(
        agentUrl,
        {
          ownerId,
          sandwormToken,
          strategyId,
          text,
          model,
          earlier,
        }
      );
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
      // The agent is down or refused, or Sandworm would not run the model: the rules answer. Anything else is a bug.
      if (!(error instanceof AgentAppError)) throw error;
      const status = error.status ?? "no status";
      this.log.warn(
        `The agent could not answer (${where}) after ${Date.now() - startedAt}ms, so the rules did: ${error.message} [${status}]`
      );
      return { replies: [await fallback()] };
    }
  }
}

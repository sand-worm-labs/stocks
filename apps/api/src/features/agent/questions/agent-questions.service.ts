import { Injectable, Logger } from "@nestjs/common";
import { DataSource } from "typeorm";

import type { Answers } from "@/features/strategies/brief/follow-up";
import { StrategyError } from "@/features/strategies/lifecycle/strategy-lifecycle";
import { StrategyEngine } from "@/features/strategies/strategy-engine.service";
import { StrategyQueue } from "@/features/strategies/queue/strategy-queue.service";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";

import {
  describeAnswered,
  buildFilledReply,
} from "../conversation/filled-reply";
import {
  moveCards,
  toRow,
  getTimeAfter,
  toMessage,
} from "../conversation/message-rows";
import { say } from "../conversation/replies";
import {
  isReadyForResearch,
  buildSummaryReply,
} from "../conversation/summary-reply";
import { AgentMessageRow } from "../entities/agent-message.entity";
import type { AgentMessage, Reply } from "../types/agent-message.types";
import type { Answer, QuestionSetStatus } from "../types/question.types";
import { checkAnswers, findStillAsked } from "./check-answers";
import { asNow } from "./questions-now";

// The cards of questions in a strategy's chat: the one still open, and what the person picked on it
@Injectable()
export class AgentQuestions {
  private readonly log = new Logger(AgentQuestions.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly engine: StrategyEngine,
    private readonly queue: StrategyQueue
  ) {}

  private get messages() {
    return this.dataSource.getRepository(AgentMessageRow);
  }

  /// The newest card still waiting for answers, with only what is still to be chosen; nothing when there is none
  async open(ownerId: string, strategyId: string) {
    const record = await this.getStrategy(ownerId, strategyId);
    const rows = await this.messages.find({
      where: { strategyId, author: "agent" },
      order: { createdAt: "DESC", id: "DESC" },
    });
    const row = rows.find(({ questions }) => questions?.status === "open");
    if (!row?.questions) return { questions: [] };

    const isBeingLookedOver =
      record.status === "draft" && record.stage === "rules";
    const questions = isBeingLookedOver
      ? findStillAsked(row.questions.items, record)
      : [];
    return { messageId: row.id, questions };
  }

  /// What the person picked, applied once. An empty list closes the card with nothing set.
  async answer(
    ownerId: string,
    strategyId: string,
    messageId: string,
    given: Answer[]
  ): Promise<{ messages: AgentMessage[] }> {
    const record = await this.getStrategy(ownerId, strategyId);
    const row = await this.messages.findOneBy({
      id: messageId,
      strategyId,
      ownerId,
    });
    if (!row?.questions)
      throw new StrategyError("That is no longer in the conversation", 404);
    // A second tab or a double click finds it settled, and is shown how it stands
    if (row.questions.status !== "open")
      return this.showMessage(row.id, record);
    if (record.status !== "draft" || record.stage !== "rules")
      throw new StrategyError(
        "Its rules are confirmed, so they stay as they are",
        409
      );

    const { items } = row.questions;
    const checked = checkAnswers(items, findStillAsked(items, record), given);
    if ("error" in checked) throw new StrategyError(checked.error, 422);

    const status = given.length ? "answered" : "skipped";
    const isFirst = await this.claim(messageId, "open", status);
    if (!isFirst) return this.showMessage(messageId, record);
    if (!given.length) return this.showMessage(messageId, record);

    // Saved in the strategy's queue. Picks that have to wait show the card as answered, and are set when their turn comes.
    const isWaiting = this.queue.isBusy(strategyId);
    const applied = this.queue.add(strategyId, "answered questions", () =>
      this.apply(ownerId, strategyId, messageId, checked.answers)
    );
    if (!isWaiting) return applied;
    // `apply` opens the card again when nothing was saved, so the person can send the picks again
    applied.catch((error: unknown) =>
      this.log.warn(
        `Answers for strategy ${strategyId} were not saved: ${error instanceof Error ? error.message : String(error)}`
      )
    );
    return this.showMessage(messageId, record);
  }

  // Saved, then said in the chat: the person's picks as their message, and what was set as the answer
  private async apply(
    ownerId: string,
    strategyId: string,
    messageId: string,
    answers: Answers
  ) {
    const filled = await this.engine.steps
      .fillSettings(ownerId, strategyId, answers)
      .catch(async (error: unknown) => {
        // Nothing was saved, so the card is the person's to send again
        await this.claim(messageId, "answered", "open");
        throw error;
      });

    const card = await this.showMessage(messageId, filled);
    const asked = await this.messages.save(
      this.messages.create({
        strategyId,
        ownerId,
        author: "user",
        blocks: [say(describeAnswered(answers))],
        createdAt: new Date(),
      })
    );
    const said = await this.keep(
      ownerId,
      strategyId,
      buildFilledReply(answers, filled),
      [toMessage(asked)]
    );
    if (!isReadyForResearch(filled))
      return { messages: [...card.messages, toMessage(asked), said] };

    const summary = await this.keep(
      ownerId,
      strategyId,
      buildSummaryReply(filled),
      [said]
    );
    return { messages: [...card.messages, toMessage(asked), said, summary] };
  }

  private async keep(
    ownerId: string,
    strategyId: string,
    reply: Reply,
    after: AgentMessage[]
  ) {
    const row = this.messages.create(
      toRow(ownerId, strategyId, reply, getTimeAfter(after))
    );
    const kept = await this.messages.save(row);
    return toMessage(kept);
  }

  private async showMessage(messageId: string, record: StrategyRecord) {
    const row = await this.messages.findOneByOrFail({ id: messageId });
    return { messages: [asNow(toMessage(row), record)] };
  }

  // Moves a card from one state to the next if it is in the one expected, which is how it is applied once. Says whether it was.
  private async claim(
    messageId: string,
    from: QuestionSetStatus,
    to: QuestionSetStatus
  ) {
    const claimed = await moveCards(
      this.dataSource.manager,
      "questions",
      { id: messageId },
      from,
      to
    );
    return claimed.length > 0;
  }

  private async getStrategy(ownerId: string, strategyId: string) {
    const { steps } = this.engine;
    return steps.settle(await steps.getOwned(ownerId, strategyId));
  }
}

import { Injectable, Logger } from "@nestjs/common";

import { LiveFeed } from "@/common/live-feed";
import { StoppableRuns } from "@/common/stoppable-runs";
import { settings } from "@/config/settings";
import { AgentThread } from "@/features/agent/agent-thread.service";
import { issueAppAgentToken } from "@/features/auth/mcp-oauth/oauth";
import { SandwormSession } from "@/features/auth/sandworm/sandworm-session.service";
import { ModelKeys } from "@/features/credits/model-keys.service";
import { StocksService } from "@/features/market/stocks.service";
import { StrategyError } from "@/features/strategies/lifecycle/strategy-error";
import { StrategyEngine } from "@/features/strategies/strategy-engine.service";
import { StrategyQueue } from "@/features/strategies/queue/strategy-queue.service";
import type { StrategyRecord } from "@/features/strategies/types/strategy-record";
import { streamAgentDesign } from "@/infrastructure/agent-app/agent-design";

import {
  DEFAULT_DESIGN_MODEL,
  FALLBACK_REASON,
  FINISHED_RUN_KEPT_MS,
} from "./design.constants";
import { produceDesign, type DesignDeps } from "./produce-design";
import type { DesignStep } from "./types/design-step.types";

// The designs going on, one a strategy, each kept from its first step. Whoever opens the strategy while it is being designed follows the
// same run from the start, so a second tab or a reload never pays for a second design. They are kept in this process: a design that was
// going when the API stopped is started again by the next page that opens it.
@Injectable()
export class DesignRuns {
  private readonly log = new Logger(DesignRuns.name);
  private readonly runs = new Map<string, LiveFeed<DesignStep>>();
  private readonly stoppable = new StoppableRuns();

  constructor(
    private readonly engine: StrategyEngine,
    private readonly stocks: StocksService,
    private readonly sandworm: SandwormSession,
    private readonly thread: AgentThread,
    private readonly modelKeys: ModelKeys,
    private readonly queue: StrategyQueue
  ) {}

  /// The design of one of the person's strategies, from its first step. A strategy already designed has nothing to watch, so it is `done`.
  async follow(
    ownerId: string,
    id: string,
    model = DEFAULT_DESIGN_MODEL
  ): Promise<LiveFeed<DesignStep>> {
    const record = await this.getOwned(ownerId, id);
    const running = this.runs.get(id);
    // A run that ended with the strategy still undesigned failed: asking again starts it over rather than replaying the failure
    const hasFailed = running?.ended && record.stage === "designing";
    if (running && !hasFailed) return running;
    if (record.stage !== "designing") return createFinishedFeed();
    return this.start(record, model);
  }

  /// Stops the AI designing one of the person's strategies. The design still ends: what the AI had made is kept, and the rest is
  /// read from the idea.
  async stop(ownerId: string, id: string) {
    await this.getOwned(ownerId, id);
    return { stopped: this.stoppable.stop(id) };
  }

  private async getOwned(ownerId: string, id: string) {
    const record = await this.engine.store.get(id);
    if (!record || record.ownerId !== ownerId || record.deletedAt)
      throw new StrategyError("That strategy wasn't found", 404);
    return record;
  }

  private start(record: StrategyRecord, model: string) {
    const feed = new LiveFeed<DesignStep>();
    this.runs.set(record.id, feed);
    const run = this.stoppable.begin(record.id);
    this.log.log(`Designing ${record.id} on ${model}`);

    // In the strategy's queue, like everything else done to it. Its own stop button and the queue's both end it.
    const design = (queueStop: AbortSignal) => {
      const stop = AbortSignal.any([run.signal, queueStop]);
      return this.buildDeps(record, model, stop).then(deps =>
        produceDesign(deps, step => feed.push(step))
      );
    };
    this.queue
      .add(record.id, "design", design)
      .catch((error: unknown) => {
        this.log.error(
          `The design of ${record.id} failed`,
          error instanceof Error ? error.stack : String(error)
        );
        feed.push({
          type: "error",
          message:
            "The design couldn't be kept. Open the strategy again to start it over.",
        });
      })
      .finally(() => {
        feed.end();
        run.end();
        // Kept a moment after it ends, for a page that opened just as it finished, then let go
        setTimeout(
          () => this.runs.delete(record.id),
          FINISHED_RUN_KEPT_MS
        ).unref();
      });
    return feed;
  }

  private async buildDeps(
    { id, ownerId, brief }: StrategyRecord,
    model: string,
    stop: AbortSignal
  ): Promise<DesignDeps> {
    return {
      brief,
      ...(await this.findAgent(ownerId, brief, model, stop)),
      isStopped: () => stop.aborted,
      market: () => this.stocks.readMarket(),
      finish: async design =>
        void (await this.engine.steps.finishDesign(ownerId, id, design)),
      keepReply: reply => this.thread.keepDesign(ownerId, id, reply),
      warn: message =>
        this.log.warn(`The AI's design of ${id} ended early: ${message}`),
    };
  }

  // The AI, when it can be asked: the agent app is set up, and the person is signed in to Sandworm, which the model runs through. When it
  // can't be, why, for the person.
  private async findAgent(
    ownerId: string,
    idea: string,
    model: string,
    stop: AbortSignal
  ): Promise<Pick<DesignDeps, "agentSteps" | "whyNoAgent">> {
    const agentUrl = settings().agentApp.url;
    if (!agentUrl) return { whyNoAgent: FALLBACK_REASON.notSetUp };
    const sandwormToken = await this.sandworm
      .tokenOf(ownerId)
      .catch(() => undefined);
    if (!sandwormToken) return { whyNoAgent: FALLBACK_REASON.signedOut };

    const token = await issueAppAgentToken(ownerId);
    const ask = { token, sandwormToken, idea, model, stop };
    // The key is had as the design starts, so one that can't be had ends the AI's part as any other failure of it does
    const streamAgentSteps = async function* (modelKeys: ModelKeys) {
      const modelKey = await modelKeys.keyFor(ownerId);
      yield* streamAgentDesign(agentUrl, { ...ask, modelKey });
    };
    return { agentSteps: () => streamAgentSteps(this.modelKeys) };
  }
}

// A design that has already finished: only its end is told
function createFinishedFeed() {
  const feed = new LiveFeed<DesignStep>();
  feed.push({ type: "done" });
  feed.end();
  return feed;
}

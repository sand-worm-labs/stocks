import { Injectable, Logger } from "@nestjs/common";
import PQueue from "p-queue";

import { StrategyError } from "@/features/strategies/lifecycle/strategy-error";

import { QUEUE_LIMIT_MS, type QueuedWork } from "./strategy-queue.constants";

// Everything done for a strategy at a person's asking, one at a time and in the order it was asked for: chat answers, confirmed steps,
// edits, research, backtests, reports and designs. Two at once would work on one strategy and one notebook, each unaware of what the
// other changed. One p-queue for each strategy, as Sandworm keeps one for each document (`document-tree.service.ts`), in this process,
// as the work itself is.
//
// Only what a person starts goes in. What the agent does while a job runs (its notes, notebooks and steps, through the MCP server) comes
// back to the API on routes that never queue, or the job would wait on itself.
@Injectable()
export class StrategyQueue {
  private readonly log = new Logger(StrategyQueue.name);
  private readonly queues = new Map<string, PQueue>();
  // What is running or waiting, so the stop button reaches all of it
  private readonly runs = new Map<string, Set<AbortController>>();

  /// Runs `work` once everything added before it for this strategy is done, and gives what it returns. Its signal aborts when the person
  /// stops it or it runs past its kind's limit; past the limit the next job goes on, whether or not this one has noticed.
  add<T>(
    strategyId: string,
    kind: QueuedWork,
    work: (stop: AbortSignal) => Promise<T>
  ): Promise<T> {
    const run = new AbortController();
    const runs = this.runs.get(strategyId) ?? new Set();
    runs.add(run);
    this.runs.set(strategyId, runs);

    const job = async () => {
      try {
        return await this.runInTime(strategyId, kind, run, work);
      } finally {
        runs.delete(run);
      }
    };
    return this.queueOf(strategyId).add(job);
  }

  /// Whether a new job for this strategy would have to wait
  isBusy(strategyId: string) {
    const queue = this.queues.get(strategyId);
    if (!queue) return false;
    return queue.size + queue.pending > 0;
  }

  /// Stops what is running for this strategy and everything waiting behind it. A job that is waiting still has its turn, with its signal
  /// already aborted, so it can say it was stopped. Whether there was anything to stop.
  stop(strategyId: string) {
    const runs = this.runs.get(strategyId);
    if (!runs?.size) return false;
    runs.forEach(run => run.abort());
    return true;
  }

  private queueOf(strategyId: string) {
    const known = this.queues.get(strategyId);
    if (known) return known;
    const queue = new PQueue({ concurrency: 1 });
    this.queues.set(strategyId, queue);
    return queue;
  }

  // p-queue's own timeout lets the next job go but tells the late one nothing, so the limit is kept here, where it can abort the job
  private async runInTime<T>(
    strategyId: string,
    kind: QueuedWork,
    run: AbortController,
    work: (stop: AbortSignal) => Promise<T>
  ) {
    const limitMs = QUEUE_LIMIT_MS[kind];
    if (!limitMs) return work(run.signal);

    let timer: NodeJS.Timeout | undefined;
    const tooLong = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        run.abort();
        this.log.warn(
          `The ${kind} for strategy ${strategyId} ran past ${limitMs / 1000}s, so the next in line goes on`
        );
        reject(new StrategyError("That took too long and was given up", 504));
      }, limitMs);
    });
    try {
      return await Promise.race([work(run.signal), tooLong]);
    } finally {
      clearTimeout(timer);
    }
  }
}

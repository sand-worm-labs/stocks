import { StrategyQueue } from "@/features/strategies/queue/strategy-queue.service";
import { QUEUE_LIMIT_MS } from "@/features/strategies/queue/strategy-queue.constants";

// A job that finishes only when the test says so
function heldJob() {
  let finish: () => void = () => undefined;
  const isDone = new Promise<void>(resolve => {
    finish = resolve;
  });
  return { work: () => isDone, finish };
}

describe("a strategy's queue", () => {
  afterEach(() => jest.useRealTimers());

  it("runs a strategy's work one at a time, in the order it was asked for", async () => {
    const queue = new StrategyQueue();
    const backtest = heldJob();
    const started: string[] = [];

    const first = queue.add("a", "research", async () => {
      started.push("backtest");
      await backtest.work();
    });
    const second = queue.add("a", "chat", async () => {
      started.push("chat");
    });
    const third = queue.add("a", "edit", async () => {
      started.push("edit");
    });
    await Promise.resolve();

    expect(started).toEqual(["backtest"]);
    expect(queue.isBusy("a")).toBe(true);
    backtest.finish();
    await Promise.all([first, second, third]);
    expect(started).toEqual(["backtest", "chat", "edit"]);
    expect(queue.isBusy("a")).toBe(false);
  });

  it("keeps each strategy's work apart", async () => {
    const queue = new StrategyQueue();
    const backtest = heldJob();
    void queue.add("a", "research", backtest.work);

    await expect(queue.add("b", "chat", async () => "answered")).resolves.toBe(
      "answered"
    );
    backtest.finish();
  });

  it("goes on to the next when one fails", async () => {
    const queue = new StrategyQueue();
    const failed = queue.add("a", "chat", async () => {
      throw new Error("the agent is down");
    });
    const next = queue.add("a", "edit", async () => "renamed");

    await expect(failed).rejects.toThrow("the agent is down");
    await expect(next).resolves.toBe("renamed");
  });

  it("stops what is running and everything waiting behind it", async () => {
    const queue = new StrategyQueue();
    const signals: AbortSignal[] = [];
    const running = queue.add("a", "chat", stop => {
      signals.push(stop);
      return new Promise<void>(resolve =>
        stop.addEventListener("abort", () => resolve())
      );
    });
    const waiting = queue.add("a", "chat", async stop => {
      signals.push(stop);
    });

    expect(queue.stop("a")).toBe(true);
    await Promise.all([running, waiting]);
    expect(signals.map(each => each.aborted)).toEqual([true, true]);
    expect(queue.stop("a")).toBe(false);
  });

  it("lets the next go on when one hangs past its limit", async () => {
    jest.useFakeTimers();
    const queue = new StrategyQueue();
    let stopped: AbortSignal | undefined;
    const hung = queue.add("a", "research", stop => {
      stopped = stop;
      return new Promise<never>(() => undefined);
    });
    const next = queue.add("a", "edit", async () => "renamed");
    const hungResult = expect(hung).rejects.toThrow("took too long");

    await jest.advanceTimersByTimeAsync(QUEUE_LIMIT_MS.research!);

    await hungResult;
    await expect(next).resolves.toBe("renamed");
    expect(stopped?.aborted).toBe(true);
  });

  it("gives the agent's work no time limit, only the person's stop", async () => {
    jest.useFakeTimers();
    const queue = new StrategyQueue();
    let stopped: AbortSignal | undefined;
    const answering = queue.add("a", "chat", stop => {
      stopped = stop;
      return new Promise<string>(resolve =>
        stop.addEventListener("abort", () => resolve("stopped"))
      );
    });

    await jest.advanceTimersByTimeAsync(24 * 60 * 60 * 1000);

    expect(stopped?.aborted).toBe(false);
    queue.stop("a");
    await expect(answering).resolves.toBe("stopped");
  });
});

import { StoppableRuns } from "@/common/stoppable-runs";

describe("stopping work that is going on", () => {
  it("aborts every run of the one thing, and no other", () => {
    const runs = new StoppableRuns();
    const first = runs.begin("a");
    const second = runs.begin("a");
    const other = runs.begin("b");

    expect(runs.stop("a")).toBe(true);
    expect(first.signal.aborted).toBe(true);
    expect(second.signal.aborted).toBe(true);
    expect(other.signal.aborted).toBe(false);
  });

  it("says when there is nothing to stop", () => {
    const runs = new StoppableRuns();
    const run = runs.begin("a");
    run.end();

    expect(runs.stop("a")).toBe(false);
    expect(run.signal.aborted).toBe(false);
  });
});

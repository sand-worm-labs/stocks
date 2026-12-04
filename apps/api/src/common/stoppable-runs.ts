// The work going on that a person can stop, by what it is about (a strategy's chat answer, its design). Kept in this process, as
// the work itself is.
export class StoppableRuns {
  private readonly runs = new Map<string, Set<AbortController>>();

  // `signal` aborts when the person stops the work. `end` is called however it finished.
  begin(key: string) {
    const run = new AbortController();
    const ofKey = this.runs.get(key) ?? new Set();
    ofKey.add(run);
    this.runs.set(key, ofKey);
    const end = () => {
      ofKey.delete(run);
      if (!ofKey.size) this.runs.delete(key);
    };
    return { signal: run.signal, end };
  }

  isRunning(key: string) {
    return this.runs.has(key);
  }

  // Whether there was anything to stop
  stop(key: string) {
    const ofKey = this.runs.get(key);
    if (!ofKey) return false;
    ofKey.forEach(run => run.abort());
    return true;
  }
}

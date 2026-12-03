export function cachedFor<Args extends unknown[], Result>(
  milliseconds: number,
  fetchIt: (...args: Args) => Promise<Result>,
  now: () => number = Date.now
): (...args: Args) => Promise<Result> {
  const kept = new Map<string, { at: number; result: Promise<Result> }>();

  return (...args) => {
    const key = JSON.stringify(args);
    const found = kept.get(key);
    if (found && now() - found.at < milliseconds) return found.result;

    const result = fetchIt(...args);
    kept.set(key, { at: now(), result });
    result.catch(() => kept.delete(key));
    return result;
  };
}
